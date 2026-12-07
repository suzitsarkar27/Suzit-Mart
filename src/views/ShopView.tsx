import React, { useState, useEffect, useMemo } from 'react';
import {
  Filter,
  Search,
  SlidersHorizontal,
  X,
  Star,
  ShoppingBag,
  Heart,
  ChevronDown,
} from 'lucide-react';
import { api } from '../services/api';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { Product, Category, Brand } from '../types';
import { trackMetaEvent } from '../utils/metaPixel';
import { trackGaEvent } from '../utils/googleAnalytics';

interface ShopViewProps {
  initialParam?: string;
  onNavigate: (view: string, param?: string) => void;
}

export const ShopView: React.FC<ShopViewProps> = ({ initialParam, onNavigate }) => {
  const { addToCart } = useCart();
  const { customer } = useAuth();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedBrand, setSelectedBrand] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<number>(250000);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'rating' | 'newest'>('featured');

  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [wishlistedIds, setWishlistedIds] = useState<Set<string>>(new Set());

  // Parse initial params (e.g. category=smartphones or search=sony)
  useEffect(() => {
    if (initialParam) {
      const params = new URLSearchParams(initialParam);
      const cat = params.get('category');
      const br = params.get('brand');
      const q = params.get('search');
      if (cat) setSelectedCategory(cat);
      if (br) setSelectedBrand(br);
      if (q) setSearch(q);
    }
  }, [initialParam]);

  useEffect(() => {
    setIsLoading(true);
    Promise.all([
      api.getProducts({ status: 'active' }),
      api.getCategories(),
      api.getBrands(),
    ]).then(([prodRes, catRes, brandRes]) => {
      setProducts(prodRes.products || []);
      setCategories(catRes.categories || []);
      setBrands(brandRes.brands || []);
      setIsLoading(false);
    });
  }, []);

  useEffect(() => {
    if (customer?.wishlistProductIds) {
      setWishlistedIds(new Set(customer.wishlistProductIds));
    }
  }, [customer]);

  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) return;
    const t = setTimeout(() => {
      trackMetaEvent('Search', { search_string: q }).catch(() => {});
      trackGaEvent('view_search_results', { search_term: q }).catch(() => {});
    }, 600);
    return () => clearTimeout(t);
  }, [search]);

  const toggleWishlist = async (productId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!customer) {
      alert('Please log in with your phone number to save items to your wishlist.');
      return;
    }
    const res = await api.toggleWishlist(customer.phone, productId);
    setWishlistedIds((prev) => {
      const next = new Set(prev);
      if (res.isWishlisted) next.add(productId);
      else next.delete(productId);
      return next;
    });
  };

  const filteredProducts = useMemo(() => {
    return products
      .filter((p) => {
        if (search.trim()) {
          const s = search.toLowerCase();
          const match =
            p.name.toLowerCase().includes(s) ||
            p.brandName.toLowerCase().includes(s) ||
            p.categoryName.toLowerCase().includes(s) ||
            p.sku.toLowerCase().includes(s);
          if (!match) return false;
        }
        if (selectedCategory && p.categorySlug !== selectedCategory) return false;
        if (selectedBrand && p.brandSlug !== selectedBrand) return false;
        const currentPrice = p.salePrice ?? p.price;
        if (currentPrice > maxPrice) return false;
        if (onlyInStock && p.stock <= 0) return false;
        return true;
      })
      .sort((a, b) => {
        const priceA = a.salePrice ?? a.price;
        const priceB = b.salePrice ?? b.price;
        if (sortBy === 'price-asc') return priceA - priceB;
        if (sortBy === 'price-desc') return priceB - priceA;
        if (sortBy === 'rating') return b.rating - a.rating;
        if (sortBy === 'newest') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        return (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0);
      });
  }, [products, search, selectedCategory, selectedBrand, maxPrice, onlyInStock, sortBy]);

  const resetFilters = () => {
    setSearch('');
    setSelectedCategory('');
    setSelectedBrand('');
    setMaxPrice(250000);
    setOnlyInStock(false);
    setSortBy('featured');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Shop Hardware Catalog</h1>
          <p className="text-xs text-slate-500 mt-1">
            Showing {filteredProducts.length} authentic products with verified local warranty
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Mobile Filter Button */}
          <button
            onClick={() => setMobileFilterOpen(true)}
            className="md:hidden flex items-center gap-2 bg-slate-100 hover:bg-slate-200 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-800"
          >
            <Filter className="w-4 h-4" />
            <span>Filters</span>
          </button>

          {/* Sort dropdown */}
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium hidden sm:inline">Sort by:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="bg-white border border-slate-200 rounded-xl px-3 py-2 font-semibold text-slate-800 text-xs focus:outline-hidden focus:border-indigo-500 cursor-pointer"
            >
              <option value="featured">Featured Picks</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="rating">Top Rated</option>
              <option value="newest">Newest Arrivals</option>
            </select>
          </div>
        </div>
      </div>

      {/* Active Filter Badges */}
      {(selectedCategory || selectedBrand || search || onlyInStock || maxPrice < 250000) && (
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <span className="text-slate-500 font-semibold">Active Filters:</span>
          {selectedCategory && (
            <span className="bg-indigo-50 text-indigo-700 font-semibold px-2.5 py-1 rounded-full border border-indigo-100 flex items-center gap-1">
              Category: {categories.find((c) => c.slug === selectedCategory)?.name || selectedCategory}
              <button onClick={() => setSelectedCategory('')}>
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {selectedBrand && (
            <span className="bg-indigo-50 text-indigo-700 font-semibold px-2.5 py-1 rounded-full border border-indigo-100 flex items-center gap-1">
              Brand: {brands.find((b) => b.slug === selectedBrand)?.name || selectedBrand}
              <button onClick={() => setSelectedBrand('')}>
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {search && (
            <span className="bg-indigo-50 text-indigo-700 font-semibold px-2.5 py-1 rounded-full border border-indigo-100 flex items-center gap-1">
              Keyword: &ldquo;{search}&rdquo;
              <button onClick={() => setSearch('')}>
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {onlyInStock && (
            <span className="bg-emerald-50 text-emerald-700 font-semibold px-2.5 py-1 rounded-full border border-emerald-100 flex items-center gap-1">
              In Stock Only
              <button onClick={() => setOnlyInStock(false)}>
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {maxPrice < 250000 && (
            <span className="bg-amber-50 text-amber-800 font-semibold px-2.5 py-1 rounded-full border border-amber-100 flex items-center gap-1">
              Max: ৳{maxPrice.toLocaleString()}
              <button onClick={() => setMaxPrice(250000)}>
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          <button onClick={resetFilters} className="text-indigo-600 hover:text-indigo-800 font-bold underline ml-2">
            Reset all
          </button>
        </div>
      )}

      {/* Main Grid: Sidebar + Product Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-8 items-start">
        {/* Left Filter Sidebar (Desktop) */}
        <div className="hidden md:block bg-white rounded-2xl border border-slate-200 p-5 space-y-6 sticky top-24">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
              <span>Filters</span>
            </h3>
            <button onClick={resetFilters} className="text-xs text-slate-400 hover:text-indigo-600 font-medium">
              Clear All
            </button>
          </div>

          {/* Search Box */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Search Keyword</label>
            <div className="relative">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Product, brand, SKU..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-hidden focus:border-indigo-500"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            </div>
          </div>

          {/* Categories */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Category</label>
            <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
              <button
                onClick={() => setSelectedCategory('')}
                className={`w-full text-left px-2 py-1.5 rounded-lg text-xs transition-colors flex justify-between ${
                  selectedCategory === '' ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>All Categories</span>
                <span>{products.length}</span>
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.slug)}
                  className={`w-full text-left px-2 py-1.5 rounded-lg text-xs transition-colors flex justify-between ${
                    selectedCategory === cat.slug
                      ? 'bg-indigo-50 text-indigo-700 font-bold'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{cat.name}</span>
                  <span className="text-slate-400 text-[11px]">{cat.productCount}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Brands */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Brand</label>
            <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
              <button
                onClick={() => setSelectedBrand('')}
                className={`w-full text-left px-2 py-1.5 rounded-lg text-xs transition-colors flex justify-between ${
                  selectedBrand === '' ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>All Brands</span>
              </button>
              {brands.map((brand) => (
                <button
                  key={brand.id}
                  onClick={() => setSelectedBrand(brand.slug)}
                  className={`w-full text-left px-2 py-1.5 rounded-lg text-xs transition-colors flex justify-between ${
                    selectedBrand === brand.slug
                      ? 'bg-indigo-50 text-indigo-700 font-bold'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{brand.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Price Range */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="font-bold text-slate-700 uppercase tracking-wider">Max Price</span>
              <span className="font-extrabold text-indigo-600">৳{maxPrice.toLocaleString()}</span>
            </div>
            <input
              type="range"
              min={1000}
              max={250000}
              step={2000}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full accent-indigo-600 cursor-pointer"
            />
          </div>

          {/* Stock Toggle */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <label htmlFor="stock-toggle" className="text-xs font-semibold text-slate-700 cursor-pointer">
              In Stock Only
            </label>
            <input
              type="checkbox"
              id="stock-toggle"
              checked={onlyInStock}
              onChange={(e) => setOnlyInStock(e.target.checked)}
              className="w-4 h-4 text-indigo-600 rounded-sm"
            />
          </div>
        </div>

        {/* Right Product Grid */}
        <div className="md:col-span-3">
          {isLoading ? (
            <div className="py-20 text-center text-slate-400">Loading catalog...</div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4">
              <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center text-slate-400 mx-auto">
                <Search className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">No matching products found</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Try clearing your search terms, broadening price filters, or exploring other categories.
              </p>
              <button
                onClick={resetFilters}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-5 py-2.5 rounded-full transition-colors cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.map((prod) => (
                <div
                  key={prod.id}
                  onClick={() => onNavigate('product', prod.slug)}
                  className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between group hover:border-indigo-500 hover:shadow-xl transition-all cursor-pointer"
                >
                  <div>
                    <div className="relative aspect-square rounded-xl overflow-hidden bg-slate-100 mb-3">
                      <img
                        src={prod.images[0]}
                        alt={prod.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      {prod.salePrice && (
                        <span className="absolute top-2 left-2 bg-rose-600 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-md shadow-xs">
                          SAVE ৳{(prod.price - prod.salePrice).toLocaleString()}
                        </span>
                      )}
                      <button
                        onClick={(e) => toggleWishlist(prod.id, e)}
                        className="absolute top-2 right-2 p-1.5 rounded-full bg-white/80 hover:bg-white text-slate-600 hover:text-rose-600 shadow-sm transition-colors"
                      >
                        <Heart
                          className={`w-4 h-4 ${wishlistedIds.has(prod.id) ? 'fill-rose-500 text-rose-500' : ''}`}
                        />
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="font-semibold text-indigo-600">{prod.brandName}</span>
                        <span className="flex items-center gap-1 text-amber-500 font-bold">
                          <Star className="w-3 h-3 fill-amber-400" />
                          {prod.rating}
                        </span>
                      </div>

                      <h3 className="font-bold text-sm text-slate-900 line-clamp-2 leading-snug group-hover:text-indigo-600 transition-colors">
                        {prod.name}
                      </h3>

                      <p className="text-[11px] text-slate-400">
                        {prod.stock > 0 ? (
                          <span className="text-emerald-600 font-medium">In Stock ({prod.stock} left)</span>
                        ) : (
                          <span className="text-rose-600 font-medium">Out of Stock</span>
                        )}
                        {' • '}{prod.warrantyInfo || 'Official Warranty'}
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 mt-4 flex items-center justify-between">
                    <div>
                      <span className="text-base font-extrabold text-slate-900">
                        ৳{(prod.salePrice ?? prod.price).toLocaleString()}
                      </span>
                      {prod.salePrice && (
                        <span className="block text-xs text-slate-400 line-through">
                          ৳{prod.price.toLocaleString()}
                        </span>
                      )}
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        addToCart(prod);
                      }}
                      className="bg-indigo-50 hover:bg-indigo-600 text-indigo-600 hover:text-white p-2.5 rounded-xl transition-colors cursor-pointer"
                      title="Add to Cart"
                    >
                      <ShoppingBag className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filter Modal */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div onClick={() => setMobileFilterOpen(false)} className="absolute inset-0 bg-slate-900/60" />
          <div className="relative ml-auto w-4/5 max-w-sm h-full bg-white p-6 overflow-y-auto space-y-6">
            <div className="flex items-center justify-between border-b pb-4">
              <h3 className="font-bold text-base text-slate-900">Filter Products</h3>
              <button onClick={() => setMobileFilterOpen(false)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            {/* Mobile Categories */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700">Categories</label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Mobile Brands */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700">Brands</label>
              <select
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs"
              >
                <option value="">All Brands</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.slug}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => setMobileFilterOpen(false)}
              className="w-full bg-indigo-600 text-white font-bold py-3 rounded-xl text-xs"
            >
              Apply Filters
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
