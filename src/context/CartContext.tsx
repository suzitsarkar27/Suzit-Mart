import React, { createContext, useContext, useState, useEffect } from 'react';
import { Product, ProductVariant } from '../types';
import { buildMetaContentId, trackMetaEvent } from '../utils/metaPixel';
import { trackGaEvent } from '../utils/googleAnalytics';

export interface CartItem {
  productId: string;
  variantId?: string;
  name: string;
  variantName?: string;
  sku: string;
  price: number;
  quantity: number;
  image: string;
  maxStock: number;
}

interface CartContextType {
  items: CartItem[];
  addToCart: (product: Product, variant?: ProductVariant, quantity?: number) => void;
  addItemsToCart: (entries: Array<{ product: Product; variant?: ProductVariant; quantity: number }>) => void;
  updateQuantity: (productId: string, variantId: string | undefined, quantity: number) => void;
  removeFromCart: (productId: string, variantId?: string) => void;
  clearCart: () => void;
  subtotal: number;
  itemCount: number;
  couponCode: string;
  applyCoupon: (code: string) => { success: boolean; discount: number; message: string };
  removeCoupon: () => void;
  couponDiscount: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('suzit_cart') || localStorage.getItem('apex_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [couponCode, setCouponCode] = useState<string>('');
  const [couponDiscount, setCouponDiscount] = useState<number>(0);

  useEffect(() => {
    localStorage.setItem('suzit_cart', JSON.stringify(items));
  }, [items]);

  const mergeEntryIntoCart = (
    current: CartItem[],
    product: Product,
    variant: ProductVariant | undefined,
    quantity: number
  ): CartItem[] => {
    const existingIdx = current.findIndex(
      (i) => i.productId === product.id && i.variantId === (variant?.id || undefined)
    );

    const price = variant ? (variant.salePrice ?? variant.price) : (product.salePrice ?? product.price);
    const sku = variant ? variant.sku : product.sku;
    const image = variant?.image || product.images[0] || '';
    const maxStock = variant ? variant.stock : product.stock;

    if (maxStock <= 0 || quantity <= 0) {
      return current;
    }

    if (existingIdx >= 0) {
      const updated = [...current];
      const existing = updated[existingIdx];
      const newQty = Math.min(existing.quantity + quantity, maxStock);
      updated[existingIdx] = {
        ...existing,
        price,
        image: image || existing.image,
        maxStock,
        quantity: newQty,
      };
      return updated;
    }

    return [
      ...current,
      {
        productId: product.id,
        variantId: variant?.id,
        name: product.name,
        variantName: variant?.name,
        sku,
        price,
        quantity: Math.min(quantity, maxStock),
        image,
        maxStock,
      },
    ];
  };

  const addToCart = (product: Product, variant?: ProductVariant, quantity = 1) => {
    setItems((prev) => mergeEntryIntoCart(prev, product, variant, quantity));
    const unitPrice = variant ? (variant.salePrice ?? variant.price) : (product.salePrice ?? product.price);
    trackMetaEvent('AddToCart', {
      content_name: product.name,
      content_category: product.categoryName,
      content_ids: [buildMetaContentId({ id: product.id, sku: variant?.sku || product.sku })],
      content_type: 'product',
      value: unitPrice * quantity,
      currency: 'BDT',
      num_items: quantity,
    }).catch(() => {});
    trackGaEvent('add_to_cart', {
      currency: 'BDT',
      value: unitPrice * quantity,
      items: [
        {
          item_id: variant?.sku || product.sku || product.id,
          item_name: product.name,
          item_category: product.categoryName,
          price: unitPrice,
          quantity,
        },
      ],
    }).catch(() => {});
  };

  const addItemsToCart = (
    entries: Array<{ product: Product; variant?: ProductVariant; quantity: number }>
  ) => {
    setItems((prev) =>
      entries.reduce(
        (acc, entry) => mergeEntryIntoCart(acc, entry.product, entry.variant, entry.quantity),
        prev
      )
    );
  };

  const updateQuantity = (productId: string, variantId: string | undefined, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId, variantId);
      return;
    }
    setItems((prev) =>
      prev.map((i) => {
        if (i.productId === productId && i.variantId === variantId) {
          return { ...i, quantity: Math.min(quantity, i.maxStock) };
        }
        return i;
      })
    );
  };

  const removeFromCart = (productId: string, variantId?: string) => {
    setItems((prev) => prev.filter((i) => !(i.productId === productId && i.variantId === variantId)));
  };

  const clearCart = () => {
    setItems([]);
    setCouponCode('');
    setCouponDiscount(0);
  };

  const applyCoupon = (code: string) => {
    const clean = code.trim().toUpperCase();
    if (clean === 'SUZIT500' || clean === 'APEX500') {
      setCouponCode(clean);
      setCouponDiscount(500);
      return { success: true, discount: 500, message: '৳500 voucher applied successfully!' };
    }
    if (clean === 'DHAKA80') {
      setCouponCode(clean);
      setCouponDiscount(80);
      return { success: true, discount: 80, message: 'Free standard shipping coupon applied (৳80 off)!' };
    }
    return { success: false, discount: 0, message: 'Invalid or expired promotional code.' };
  };

  const removeCoupon = () => {
    setCouponCode('');
    setCouponDiscount(0);
  };

  const subtotal = items.reduce((acc, i) => acc + i.price * i.quantity, 0);
  const itemCount = items.reduce((acc, i) => acc + i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        addItemsToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        subtotal,
        itemCount,
        couponCode,
        applyCoupon,
        removeCoupon,
        couponDiscount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within a CartProvider');
  return context;
};
