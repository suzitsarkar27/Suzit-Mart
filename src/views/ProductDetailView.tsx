import React, { useState, useEffect } from 'react';
import {
  Star,
  ShieldCheck,
  Truck,
  RotateCcw,
  ShoppingBag,
  Heart,
  Share2,
  Check,
  ChevronRight,
  AlertCircle,
  Zap,
} from 'lucide-react';
import { api } from '../services/api';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { Product, ProductVariant } from '../types';
import { applyViewMeta } from '../utils/metaManager';
import { buildMetaContentId, trackMetaEvent } from '../utils/metaPixel';
import { trackGaEvent } from '../utils/googleAnalytics';

interface ProductDetailViewProps {
  slug: string;
  onNavigate: (view: string, param?: string) => void;
  onOpenCart: () => void;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({ slug, onNavigate, onOpenCart }) => {
  const { addToCart } = useCart();
  const { customer } = useAuth();

  const [product, setProduct] = useState<Product | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [selectedImage, setSelectedImage] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState<'specs' | 'desc' | 'reviews'>('specs');
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    api.getProduct(slug).then((res) => {
      if (res.product) {
        setProduct(res.product);
        setSelectedImage(res.product.images[0] || '');
        if (res.product.variants && res.product.variants.length > 0) {
          setSelectedVariant(res.product.variants[0]);
          if (res.product.variants[0].image) setSelectedImage(res.product.variants[0].image);
        }

        // Fetch related products in same category
        api.getProducts({ category: res.product.categoryId }).then((relatedRes) => {
          setRelatedProducts(relatedRes.products.filter((p) => p.id !== res.product.id).slice(0, 4));
        });
      }
    });
  }, [slug]);

  useEffect(() => {
    if (customer && product) {
      setIsWishlisted(customer.wishlistProductIds.includes(product.id));
    }
  }, [customer, product]);

  useEffect(() => {
    if (!product) return;
    const seo = product.seo as (Product['seo'] & { metaDescription?: string }) | undefined;
    applyViewMeta('product', {
      param: product.slug || product.id,
      title: seo?.title || `${product.name} | SuzitMart`,
      description: seo?.metaDescription || seo?.description || product.shortDescription || product.description,
      canonicalPath: `/product/${product.slug || product.id}`,
      canonicalUrl: seo?.canonicalUrl,
      robots: seo?.robots,
      ogTitle: seo?.ogTitle,
      ogDescription: seo?.ogDescription,
      ogImage: seo?.ogImage || product.images?.[0],
    });
    const resolvedPrice = selectedVariant
      ? (selectedVariant.salePrice ?? selectedVariant.price)
      : (product.salePrice ?? product.price);
    trackMetaEvent('ViewContent', {
      content_name: product.name,
      content_category: product.categoryName,
      content_ids: [buildMetaContentId({ id: product.id, sku: product.sku })],
      content_type: 'product',
      value: resolvedPrice,
      currency: 'BDT',
    }).catch(() => {});
    trackGaEvent('view_item', {
      currency: 'BDT',
      value: resolvedPrice,
      items: [
        {
          item_id: selectedVariant?.sku || product.sku || product.id,
          item_name: product.name,
          item_category: product.categoryName,
          price: resolvedPrice,
          quantity: 1,
        },
      ],
    }).catch(() => {});
  }, [product, selectedVariant]);

  if (!product) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-sm font-semibold text-slate-600">Loading product specs & authentic stock...</p>
      </div>
    );
  }

  const currentPrice = selectedVariant
    ? (selectedVariant.salePrice ?? selectedVariant.price)
    : (product.salePrice ?? product.price);

  const originalPrice = selectedVariant ? selectedVariant.price : product.price;
  const currentStock = selectedVariant ? selectedVariant.stock : product.stock;
  const currentSku = selectedVariant ? selectedVariant.sku : product.sku;

  const handleVariantSelect = (variant: ProductVariant) => {
    setSelectedVariant(variant);
    if (variant.image) setSelectedImage(variant.image);
    setQuantity(1);
  };

  const handleAddToCart = () => {
    addToCart(product, selectedVariant || undefined, quantity);
  };

  const handleBuyNow = () => {
    addToCart(product, selectedVariant || undefined, quantity);
    onOpenCart();
  };

  const toggleWishlist = async () => {
    if (!customer) {
      alert('Please log in to save items to your wishlist.');
      return;
    }
    const res = await api.toggleWishlist(customer.phone, product.id);
    setIsWishlisted(res.isWishlisted);
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
      {/* Breadcrumbs */}
      <nav className="flex items-center space-x-2 text-xs text-slate-500 font-medium">
        <button onClick={() => onNavigate('home')} className="hover:text-indigo-600">
          Home
        </button>
        <ChevronRight className="w-3.5 h-3.5" />
        <button onClick={() => onNavigate('shop')} className="hover:text-indigo-600">
          Catalog
        </button>
        <ChevronRight className="w-3.5 h-3.5" />
        <button
          onClick={() => onNavigate('shop', `category=${product.categoryId}`)}
          className="hover:text-indigo-600"
        >
          {product.categoryName}
        </button>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-slate-900 font-bold truncate max-w-xs">{product.name}</span>
      </nav>

      {/* Product Hero: Left Images + Right Info */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left: Gallery */}
        <div className="lg:col-span-6 space-y-4">
          <div className="aspect-square bg-white rounded-3xl border border-slate-200 overflow-hidden relative shadow-xs">
            <img src={selectedImage} alt={product.name} className="w-full h-full object-cover object-center" />
            {product.salePrice && (
              <span className="absolute top-4 left-4 bg-rose-600 text-white text-xs font-black px-3 py-1 rounded-full shadow-md">
                SAVE ৳{(originalPrice - currentPrice).toLocaleString()}
              </span>
            )}
          </div>

          {/* Thumbnail list */}
          <div className="flex gap-3 overflow-x-auto pb-1">
            {product.images.map((img, idx) => (
              <button
                key={idx}
                onClick={() => setSelectedImage(img)}
                className={`w-20 h-20 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                  selectedImage === img ? 'border-indigo-600 ring-2 ring-indigo-100' : 'border-slate-200 opacity-70 hover:opacity-100'
                }`}
              >
                <img src={img} alt={`Thumb ${idx}`} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </div>

        {/* Right: Specs & Purchasing Box */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full">
                {product.brandName} • Official Genuine
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={toggleWishlist}
                  className="p-2 rounded-full border border-slate-200 hover:bg-slate-50 text-slate-600 transition-colors"
                  title="Save to wishlist"
                >
                  <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-rose-500 text-rose-500' : ''}`} />
                </button>
                <button
                  onClick={handleShare}
                  className="p-2 rounded-full border border-slate-200 hover:bg-slate-50 text-slate-600 transition-colors"
                  title="Share link"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-tight">
              {product.name}
            </h1>

            {/* Rating and SKU */}
            <div className="flex items-center gap-4 text-xs text-slate-500 pt-1">
              <div className="flex items-center gap-1 text-amber-500 font-bold">
                <Star className="w-4 h-4 fill-amber-400" />
                <span>{product.rating}</span>
                <span className="text-slate-400">({product.reviewCount} customer reviews)</span>
              </div>
              <span>•</span>
              <span className="font-mono text-slate-600">SKU: {currentSku}</span>
            </div>
          </div>

          {/* Pricing Row */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-baseline gap-4">
            <span className="text-3xl font-black text-slate-900">৳{currentPrice.toLocaleString()}</span>
            {product.salePrice && (
              <span className="text-base text-slate-400 line-through">৳{originalPrice.toLocaleString()}</span>
            )}
            <span className="text-xs text-emerald-700 font-semibold ml-auto flex items-center gap-1">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              VAT Included
            </span>
          </div>

          {/* Stock Status */}
          <div className="flex items-center gap-2 text-xs">
            {currentStock > 0 ? (
              <div className="flex items-center gap-1.5 text-emerald-700 font-bold">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>{currentStock} units available in Dhaka Central Hub</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-rose-600 font-bold">
                <AlertCircle className="w-4 h-4" />
                <span>Currently Out of Stock</span>
              </div>
            )}
          </div>

          {/* Variants Selector */}
          {product.variants && product.variants.length > 0 && (
            <div className="space-y-2.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Select Option / Variant:
              </label>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => handleVariantSelect(v)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      selectedVariant?.id === v.id
                        ? 'border-indigo-600 bg-indigo-50/70 text-indigo-900 font-bold shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span>{v.name}</span>
                    {v.salePrice && v.salePrice !== product.salePrice && (
                      <span className="ml-1 text-slate-500 text-[11px]">(৳{v.salePrice.toLocaleString()})</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quantity and Actions */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-4">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">Quantity:</span>
              <div className="flex items-center border border-slate-200 rounded-xl overflow-hidden bg-white">
                <button
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className="px-3 py-2 text-slate-600 hover:bg-slate-100"
                >
                  -
                </button>
                <span className="px-4 text-xs font-bold text-slate-900">{quantity}</span>
                <button
                  onClick={() => setQuantity(Math.min(currentStock, quantity + 1))}
                  disabled={quantity >= currentStock}
                  className="px-3 py-2 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                >
                  +
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                onClick={handleAddToCart}
                disabled={currentStock <= 0}
                className="w-full bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold py-3.5 px-4 rounded-xl flex items-center justify-center gap-2 text-xs shadow-md transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Add to Bag</span>
              </button>

              <button
                onClick={handleBuyNow}
                disabled={currentStock <= 0}
                className="w-full bg-indigo-600 hover:bg-indigo-700 active:scale-98 disabled:opacity-40 text-white font-bold py-3.5 px-4 rounded-xl flex items-center justify-center gap-2 text-xs shadow-lg shadow-indigo-200 transition-all cursor-pointer"
              >
                <Zap className="w-4 h-4" />
                <span>Instant Checkout</span>
              </button>
            </div>
          </div>

          {/* Dhaka Delivery & Warranty Highlights Box */}
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
            <div className="flex items-start gap-3">
              <Truck className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900">Express Delivery & Live GPS</p>
                <p className="text-slate-500 text-[11px] mt-0.5">
                  Dhaka delivery charge is <strong>৳80</strong> (delivered within 12–24h). Outside Dhaka is <strong>৳130</strong> via courier. Free delivery over ৳50,000.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 border-t border-slate-200/60 pt-3">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900">Official Brand Warranty</p>
                <p className="text-slate-500 text-[11px] mt-0.5">
                  {product.warrantyInfo || '1 Year Official Manufacturer Warranty'}. Free replacement for manufacturing defects within 7 days.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs: Specifications, Description, Reviews */}
      <div className="border-t border-slate-200 pt-8">
        <div className="flex border-b border-slate-200 gap-8 text-sm font-bold">
          <button
            onClick={() => setActiveTab('specs')}
            className={`pb-3 transition-colors cursor-pointer ${
              activeTab === 'specs' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Technical Specifications
          </button>
          <button
            onClick={() => setActiveTab('desc')}
            className={`pb-3 transition-colors cursor-pointer ${
              activeTab === 'desc' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Overview & Details
          </button>
          <button
            onClick={() => setActiveTab('reviews')}
            className={`pb-3 transition-colors cursor-pointer ${
              activeTab === 'reviews' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Customer Reviews ({product.reviewCount})
          </button>
        </div>

        <div className="py-6">
          {activeTab === 'specs' && (
            <div className="max-w-3xl bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <table className="w-full text-xs text-left">
                <tbody>
                  {Object.entries(product.specs).map(([key, val], idx) => (
                    <tr key={key} className={idx % 2 === 0 ? 'bg-slate-50' : 'bg-white'}>
                      <td className="p-3.5 font-bold text-slate-700 border-b border-slate-200/70 w-1/3">{key}</td>
                      <td className="p-3.5 text-slate-800 border-b border-slate-200/70">{val}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50">
                    <td className="p-3.5 font-bold text-slate-700 w-1/3">Warranty Period</td>
                    <td className="p-3.5 text-emerald-700 font-semibold">{product.warrantyInfo || '1 Year Official'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'desc' && (
            <div className="prose max-w-none text-slate-700 text-sm leading-relaxed space-y-4">
              <p>{product.description}</p>
              <div className="bg-indigo-50/70 border border-indigo-100 rounded-2xl p-5 text-xs text-indigo-950 space-y-2">
                <h4 className="font-bold text-sm">Authenticity Seal</h4>
                <p>
                  Every unit dispatched by SuzitMart includes genuine holographic serial seals, sealed accessories, and registration cards verifiable directly with {product.brandName} authorized service centers in Dhaka.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="space-y-4 max-w-2xl">
              <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 flex items-center gap-6">
                <div className="text-center">
                  <span className="text-4xl font-black text-slate-900">{product.rating}</span>
                  <div className="flex gap-1 text-amber-400 mt-1">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <Star key={i} className="w-4 h-4 fill-amber-400" />
                    ))}
                  </div>
                  <span className="text-[11px] text-slate-400 mt-1 block">{product.reviewCount} total ratings</span>
                </div>
                <div className="text-xs text-slate-600 border-l border-slate-200 pl-6 space-y-1">
                  <p className="font-bold text-slate-900">Verified Shopper Feedback</p>
                  <p>98% of customers recommended this product for genuine sound quality and build durability.</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <div className="border-t border-slate-200 pt-10 space-y-6">
          <h3 className="text-xl font-black text-slate-900">More From {product.categoryName}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {relatedProducts.map((p) => (
              <div
                key={p.id}
                onClick={() => onNavigate('product', p.slug)}
                className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between group hover:border-indigo-500 hover:shadow-lg transition-all cursor-pointer"
              >
                <div className="aspect-square rounded-xl overflow-hidden bg-slate-100 mb-3">
                  <img src={p.images[0]} alt={p.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                </div>
                <h4 className="font-bold text-sm text-slate-900 line-clamp-1 group-hover:text-indigo-600">
                  {p.name}
                </h4>
                <p className="text-sm font-extrabold text-slate-900 mt-2">
                  ৳{(p.salePrice ?? p.price).toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
