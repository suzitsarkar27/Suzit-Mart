import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { AuthModal } from './components/AuthModal';
import { ChatWidget } from './components/ChatWidget';
import { AdminAuthGate } from './components/AdminAuthGate';
import { applyViewMeta } from './utils/metaManager';
import { initMetaPixel, trackMetaEvent } from './utils/metaPixel';
import { initGoogleAnalytics, trackGaEvent } from './utils/googleAnalytics';

// Views
import { HomeView } from './views/HomeView';
import { ShopView } from './views/ShopView';
import { ProductDetailView } from './views/ProductDetailView';
import { GiftCenterView } from './views/GiftCenterView';
import { LiveTrackingView } from './views/LiveTrackingView';
import { RewardsView } from './views/RewardsView';
import { CustomerAccountView } from './views/CustomerAccountView';
import { BlogView, BlogPostDetailView } from './views/BlogView';
import { CMSPageView } from './views/CMSPageView';
import { SupportView } from './views/SupportView';
import { AdminDashboardView } from './views/AdminDashboardView';
import { LandingPagePublicView } from './components/LandingPagePublicView';

export default function App() {
  const [currentView, setCurrentView] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname.toLowerCase();
      if (p === '/tracking' || p.startsWith('/tracking/') || p === '/live-tracking' || p.startsWith('/live-tracking/')) {
        return 'tracking';
      }
      if (p.startsWith('/lp/')) return 'lp';
      if (p === '/account') return 'account';
    }
    return 'home';
  });
  const [viewParam, setViewParam] = useState<string | undefined>(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname.replace(/\/+$/, '');
      if (p.toLowerCase().startsWith('/tracking/')) return decodeURIComponent(p.slice('/tracking/'.length));
      if (p.toLowerCase().startsWith('/live-tracking/')) return decodeURIComponent(p.slice('/live-tracking/'.length));
      if (p.toLowerCase().startsWith('/lp/')) {
        const slug = decodeURIComponent(p.slice('/lp/'.length));
        return window.location.search.includes('preview=1') ? `${slug}?preview=1` : slug;
      }
    }
    return undefined;
  });
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  useEffect(() => {
    if (currentView !== 'lp') {
      applyViewMeta(currentView, { param: viewParam });
    }
    if (currentView !== 'admin') {
      initMetaPixel().then(() => {
        trackMetaEvent('PageView').catch(() => {});
      }).catch(() => {});
      initGoogleAnalytics().then(() => {
        trackGaEvent('page_view').catch(() => {});
      }).catch(() => {});
    }
  }, [currentView, viewParam]);

  useEffect(() => {
    const onPopState = () => {
      const p = window.location.pathname.replace(/\/+$/, '');
      const lower = p.toLowerCase();
      if (lower.startsWith('/tracking/')) {
        setCurrentView('tracking');
        setViewParam(decodeURIComponent(p.slice('/tracking/'.length)));
      } else if (lower === '/tracking') {
        setCurrentView('tracking');
        setViewParam(undefined);
      } else if (lower.startsWith('/lp/')) {
        const slug = decodeURIComponent(p.slice('/lp/'.length));
        setCurrentView('lp');
        setViewParam(window.location.search.includes('preview=1') ? `${slug}?preview=1` : slug);
      } else if (lower === '/account') {
        setCurrentView('account');
        setViewParam(undefined);
      } else if (lower === '' || lower === '/') {
        setCurrentView('home');
        setViewParam(undefined);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Sync with browser hash / navigation state
  const handleNavigate = (view: string, param?: string) => {
    setCurrentView(view);
    setViewParam(param);
    if (typeof window !== 'undefined') {
      let nextPath = view === 'home' ? '/' : `/${view}`;
      if (view === 'tracking' && param) {
        nextPath = `/tracking/${encodeURIComponent(param)}`;
      } else if (view === 'lp' && param) {
        const [rawSlug, qs] = param.split('?');
        nextPath = `/lp/${encodeURIComponent(rawSlug)}${qs ? `?${qs}` : ''}`;
      }
      if (window.location.pathname + window.location.search !== nextPath) {
        try {
          window.history.pushState({}, '', nextPath);
        } catch {
          // ignore sandbox history errors
        }
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isLandingPageView = currentView === 'lp' && Boolean(viewParam);
  const [lpSlug, lpQuery] = isLandingPageView && viewParam ? viewParam.split('?') : ['', ''];
  const isLpPreview = Boolean(lpQuery && lpQuery.includes('preview=1'));

  return (
    <AuthProvider>
      <CartProvider>
        <div className="min-h-screen flex flex-col bg-slate-50/50 text-slate-800 antialiased selection:bg-indigo-500 selection:text-white">
          {/* Main Navigation Header (hidden on dedicated /lp/ conversion pages) */}
          {!isLandingPageView && (
            <Navbar
              currentView={currentView}
              onNavigate={handleNavigate}
              onOpenCart={() => setIsCartOpen(true)}
              onOpenAuthModal={() => setIsAuthModalOpen(true)}
            />
          )}

          {/* Main Content Area */}
          <main className="flex-1">
            {isLandingPageView && (
              <LandingPagePublicView
                slug={lpSlug}
                isAdminPreview={isLpPreview}
                onNavigate={handleNavigate}
                onTrackConversion={(order, page) => {
                  trackMetaEvent('Purchase', {
                    content_ids: [page.linkedProductId || page.id],
                    content_name: page.productName,
                    value: order.total,
                    currency: 'BDT',
                    num_items: order.items?.reduce((s, i) => s + i.quantity, 0) || 1,
                  }).catch(() => {});
                  trackGaEvent('purchase', {
                    transaction_id: order.orderNumber,
                    value: order.total,
                    currency: 'BDT',
                    items: [
                      {
                        item_id: page.linkedProductId || page.id,
                        item_name: page.productName,
                        price: page.price,
                        quantity: order.items?.[0]?.quantity || 1,
                      },
                    ],
                  }).catch(() => {});
                }}
              />
            )}

            {currentView === 'home' && (
              <HomeView
                onNavigate={handleNavigate}
                onOpenCart={() => setIsCartOpen(true)}
              />
            )}

            {currentView === 'shop' && (
              <ShopView
                initialParam={viewParam}
                onNavigate={handleNavigate}
              />
            )}

            {currentView === 'product' && viewParam && (
              <ProductDetailView
                slug={viewParam}
                onNavigate={handleNavigate}
                onOpenCart={() => setIsCartOpen(true)}
              />
            )}

            {currentView === 'gifts' && (
              <GiftCenterView
                onNavigate={handleNavigate}
                onOpenAuthModal={() => setIsAuthModalOpen(true)}
              />
            )}

            {currentView === 'tracking' && (
              <LiveTrackingView
                initialOrderNumber={viewParam}
                onNavigate={handleNavigate}
              />
            )}

            {currentView === 'rewards' && (
              <RewardsView
                onNavigate={handleNavigate}
                onOpenAuthModal={() => setIsAuthModalOpen(true)}
              />
            )}

            {currentView === 'account' && (
              <CustomerAccountView
                initialTab={viewParam}
                onNavigate={handleNavigate}
                onOpenAuthModal={() => setIsAuthModalOpen(true)}
                onOpenCart={() => setIsCartOpen(true)}
              />
            )}

            {currentView === 'blog' && (
              <BlogView onNavigate={handleNavigate} />
            )}

            {currentView === 'blog-detail' && viewParam && (
              <BlogPostDetailView
                slug={viewParam}
                onNavigate={handleNavigate}
              />
            )}

            {currentView === 'page' && viewParam && (
              <CMSPageView
                slug={viewParam}
                onNavigate={handleNavigate}
              />
            )}

            {currentView === 'support' && (
              <SupportView />
            )}

            {currentView === 'admin' && <ProtectedAdminSection onNavigate={handleNavigate} />}
          </main>

          {/* Global Footer (hidden on dedicated /lp/ conversion pages) */}
          {!isLandingPageView && <Footer onNavigate={handleNavigate} />}

          {/* Global Cart Slide-Over Drawer with Delivery Calculation & Checkout */}
          <CartDrawer
            isOpen={isCartOpen}
            onClose={() => setIsCartOpen(false)}
            onNavigate={handleNavigate}
            onOpenAuthModal={() => setIsAuthModalOpen(true)}
          />

          {/* Customer Phone Authentication Modal */}
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={() => setIsAuthModalOpen(false)}
          />

          {/* AI Customer Concierge & Live Support Chatbot Widget */}
          <ChatWidget onNavigate={handleNavigate} />
        </div>
      </CartProvider>
    </AuthProvider>
  );
}

const ProtectedAdminSection: React.FC<{ onNavigate: (view: string, param?: string) => void }> = ({ onNavigate }) => {
  const { isAdminAuthenticated } = useAuth();
  if (!isAdminAuthenticated) {
    return <AdminAuthGate onBackToStore={() => onNavigate('home')} />;
  }
  return <AdminDashboardView onNavigate={onNavigate} />;
};
