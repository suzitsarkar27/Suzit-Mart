import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Package,
  ShoppingBag,
  Gift,
  Settings,
  Globe,
  Truck,
  Users,
  AlertTriangle,
  Check,
  Plus,
  Edit2,
  Trash2,
  Shield,
  FileText,
  Save,
  RefreshCw,
  Eye,
  DollarSign,
  ExternalLink,
  MessageSquare,
  Send,
  Search,
  Lock,
  Download,
  Upload,
  CheckCircle2,
  SlidersHorizontal,
  Navigation,
  Copy,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { AdminOrdersView } from '../components/AdminOrdersView';
import { FraudRiskTrendChart } from '../components/FraudRiskTrendChart';
import { MetaAnalysisView } from '../components/MetaAnalysisView';
import { GoogleAnalyticsView } from '../components/GoogleAnalyticsView';
import { LandingPageStudioView } from '../components/LandingPageStudioView';
import {
  AdminRole,
  Product,
  Order,
  GiftProduct,
  RewardSettings,
  Banner,
  CMSPage,
  SupportTicket,
  ShippingSettings,
  CourierProvider,
  SteadfastWebhookLog,
  StaffUser,
  StaffRole,
  RegisteredUserWithRole,
  AuditLog,
  RedirectRule,
} from '../types';

interface AdminDashboardViewProps {
  onNavigate: (view: string, param?: string) => void;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({ onNavigate }) => {
  const { adminUser, updateAdminRole, staffRole } = useAuth();

  const [activeTab, setActiveTab] = useState<
    | 'overview'
    | 'orders'
    | 'products'
    | 'cms'
    | 'gifts'
    | 'seo'
    | 'meta'
    | 'ga'
    | 'landing-pages'
    | 'tickets'
    | 'users'
  >('overview');

  // Stats
  const [stats, setStats] = useState<{
    totalRevenue: number;
    totalOrders: number;
    totalProducts: number;
    lowStockCount: number;
    pendingOrdersCount: number;
    openTicketsCount: number;
  }>({
    totalRevenue: 0,
    totalOrders: 0,
    totalProducts: 0,
    lowStockCount: 0,
    pendingOrdersCount: 0,
    openTicketsCount: 0,
  });

  // Core Data states
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [gifts, setGifts] = useState<GiftProduct[]>([]);
  const [rewardSettings, setRewardSettings] = useState<RewardSettings | null>(null);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [cmsPages, setCmsPages] = useState<CMSPage[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [shippingSettings, setShippingSettings] = useState<ShippingSettings | null>(null);
  const [couriers, setCouriers] = useState<CourierProvider[]>([]);
  const [steadfastStatus, setSteadfastStatus] = useState<{
    baseUrl: string;
    webhookPath: string;
    hasApiKey: boolean;
    hasSecretKey: boolean;
    hasWebhookToken: boolean;
    envConfigured: { apiKey: boolean; secretKey: boolean; webhookToken: boolean };
  } | null>(null);
  const [steadfastWebhooks, setSteadfastWebhooks] = useState<SteadfastWebhookLog[]>([]);
  const [steadfastBalance, setSteadfastBalance] = useState<number | null>(null);
  const [isRefreshingBalance, setIsRefreshingBalance] = useState(false);
  const [webhookUrlCopied, setWebhookUrlCopied] = useState(false);
  const [seoAudit, setSeoAudit] = useState<{
    stats: {
      overallScore: number;
      totalIndexed: number;
      missingTitles: number;
      missingDescriptions: number;
      missingOgImages: number;
      duplicateTitles: number;
      sitemapStatus: string;
      robotsStatus: string;
    };
    redirects: RedirectRule[];
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Search & Filter states
  const [productSearch, setProductSearch] = useState<string>('');
  const [ticketFilter, setTicketFilter] = useState<string>('all');
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUserWithRole[]>([]);
  const [availableRoles, setAvailableRoles] = useState<StaffRole[]>([]);
  const [userSearch, setUserSearch] = useState<string>('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'admin' | 'customer'>('all');
  const [selectedRoleByUser, setSelectedRoleByUser] = useState<Record<string, string>>({});
  const [roleActionUserId, setRoleActionUserId] = useState<string | null>(null);

  // Modals & Action states
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showBannerModal, setShowBannerModal] = useState(false);
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [ticketReplyText, setTicketReplyText] = useState('');
  const [showRedirectModal, setShowRedirectModal] = useState(false);

  // Forms
  const [newProduct, setNewProduct] = useState({
    name: '',
    brandName: '',
    categoryName: '',
    price: 0,
    salePrice: 0,
    stock: 10,
    description: '',
    images: ['https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&q=80'],
  });

  const [newBanner, setNewBanner] = useState({
    title: '',
    subtitle: '',
    badgeText: 'New Launch',
    imageUrl: 'https://images.unsplash.com/photo-1550009158-9ebf69173e03?w=1600&q=80',
    ctaText: 'Explore Now',
    link: '/shop',
  });

  const [newGift, setNewGift] = useState({
    name: '',
    description: 'Exclusive reward gift for SuzitMart members',
    requiredPoints: 500,
    stock: 20,
    image: 'https://images.unsplash.com/photo-1583394838336-acd977736f90?w=600&q=80',
  });

  const [newRedirect, setNewRedirect] = useState({
    fromPath: '',
    toPath: '',
    statusCode: 301 as 301 | 302,
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadAllData = async () => {
    setIsLoading(true);
    try {
      const [
        ordRes,
        prodRes,
        giftRes,
        rewRes,
        cmsRes,
        pageRes,
        tktRes,
        shipRes,
        courRes,
        seoRes,
        usersRes,
        sfStatusRes,
        sfHooksRes,
      ] = await Promise.all([
        api.getOrders(),
        api.getProducts(),
        api.getGifts(),
        api.getRewardSettings(),
        api.getBanners(),
        api.getCMSPages(),
        api.getTickets(),
        api.getShippingSettings(),
        api.getCouriers(),
        api.getSeoAudit(),
        api.getAdminUsers().catch(() => ({ success: false, users: [] as RegisteredUserWithRole[], roles: [] as StaffRole[] })),
        api.getSteadfastStatus().catch(() => null),
        api.getSteadfastWebhooks().catch(() => ({ success: false, logs: [] as SteadfastWebhookLog[] })),
      ]);

      const ords = ordRes.orders || [];
      const prods = prodRes.products || [];
      const gfts = giftRes.gifts || [];
      const tkts = tktRes.tickets || [];
      const usersList = usersRes.users || [];
      const rolesList = usersRes.roles || [];

      setOrders(ords);
      setProducts(prods);
      setGifts(gfts);
      setRewardSettings(rewRes.settings || null);
      setBanners(cmsRes.banners || []);
      setCmsPages(pageRes.pages || []);
      setTickets(tkts);
      setShippingSettings(shipRes.settings || null);
      const courierList = Array.isArray(courRes) ? courRes : courRes.couriers || [];
      setCouriers(courierList);
      if (sfStatusRes && sfStatusRes.success) {
        setSteadfastStatus(sfStatusRes);
      }
      setSteadfastWebhooks(sfHooksRes?.logs || []);
      setSeoAudit(seoRes || null);
      setRegisteredUsers(usersList);
      setAvailableRoles(rolesList);

      const defaultRoleId = rolesList[0]?.id || 'role-superadmin';
      setSelectedRoleByUser((prev) => {
        const next: Record<string, string> = { ...prev };
        for (const u of usersList) {
          if (!next[u.id]) {
            next[u.id] = u.roleId || defaultRoleId;
          }
        }
        return next;
      });

      const revenue = ords.reduce((acc, o) => acc + (o.paymentStatus === 'paid' ? o.total : 0), 0);
      const lowStock = prods.filter((p) => p.stock <= 5).length;
      const pending = ords.filter((o) => o.orderStatus === 'Pending' || o.orderStatus === 'Confirmed').length;
      const openTkts = tkts.filter((t) => t.status === 'Open' || t.status === 'In progress').length;

      setStats({
        totalRevenue: revenue,
        totalOrders: ords.length,
        totalProducts: prods.length,
        lowStockCount: lowStock,
        pendingOrdersCount: pending,
        openTicketsCount: openTkts,
      });
    } catch (e) {
      console.error('Failed to load admin data', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
    const onOrderSync = () => {
      loadAllData();
    };
    window.addEventListener('suzitmart-order-created', onOrderSync);
    window.addEventListener('suzitmart-orders-updated', onOrderSync);
    return () => {
      window.removeEventListener('suzitmart-order-created', onOrderSync);
      window.removeEventListener('suzitmart-orders-updated', onOrderSync);
    };
  }, []);

  const handleGrantAdminAccess = async (user: RegisteredUserWithRole) => {
    const roleId = selectedRoleByUser[user.id] || user.roleId || availableRoles[0]?.id;
    if (!roleId) {
      showToast('Please select a role first.');
      return;
    }
    setRoleActionUserId(user.id);
    try {
      const res = await api.grantUserAdminAccess(
        user.id,
        roleId,
        adminUser?.name || 'Super Admin',
        adminUser?.role || 'super_admin'
      );
      if (res.user) {
        setRegisteredUsers((prev) => prev.map((u) => (u.id === user.id ? res.user! : u)));
        setSelectedRoleByUser((prev) => ({ ...prev, [user.id]: res.user!.roleId || roleId }));
      } else {
        await loadAllData();
      }
      window.dispatchEvent(new Event('suzitmart-moderators-updated'));
      const roleLabel = availableRoles.find((r) => r.id === roleId)?.name || 'Admin';
      showToast(`Granted "${roleLabel}" access to ${user.name}`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to grant admin access');
    } finally {
      setRoleActionUserId(null);
    }
  };

  const handleRevokeAdminAccess = async (user: RegisteredUserWithRole) => {
    setRoleActionUserId(user.id);
    try {
      const res = await api.revokeUserAdminAccess(
        user.id,
        adminUser?.name || 'Super Admin',
        adminUser?.role || 'super_admin'
      );
      if (res.user) {
        setRegisteredUsers((prev) => prev.map((u) => (u.id === user.id ? res.user! : u)));
      } else {
        await loadAllData();
      }
      window.dispatchEvent(new Event('suzitmart-moderators-updated'));
      showToast(`Revoked administrative access from ${user.name}`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to revoke admin access');
    } finally {
      setRoleActionUserId(null);
    }
  };

  const handleRefreshSteadfastBalance = async () => {
    setIsRefreshingBalance(true);
    try {
      const res = await api.getSteadfastBalance();
      setSteadfastBalance(res.current_balance);
      showToast(`Steadfast balance synced: ৳${Number(res.current_balance || 0).toLocaleString()}`);
      loadAllData();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to fetch Steadfast balance');
    } finally {
      setIsRefreshingBalance(false);
    }
  };

  const handleCopyWebhookUrl = () => {
    const url = `${window.location.origin}/steadfast/webhook`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setWebhookUrlCopied(true);
    setTimeout(() => setWebhookUrlCopied(false), 2000);
  };

  // Handler: Create Product SKU
  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProduct.name || !newProduct.price) return;
    const slug = newProduct.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    try {
      await api.saveProduct(
        {
          ...newProduct,
          slug,
          sku: `APX-${Math.floor(1000 + Math.random() * 9000)}`,
          shortDescription: newProduct.name,
          features: ['Genuine Official Warranty'],
          status: 'active',
          salePrice: newProduct.salePrice > 0 ? newProduct.salePrice : undefined,
        } as any,
        adminUser?.name || 'Admin'
      );
      setShowProductModal(false);
      setNewProduct({
        name: '',
        brandName: '',
        categoryName: '',
        price: 0,
        salePrice: 0,
        stock: 10,
        description: '',
        images: ['https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&q=80'],
      });
      showToast('Product SKU added to catalog!');
      loadAllData();
    } catch (e) {
      console.error(e);
      showToast('Failed to add product');
    }
  };

  // Handler: Quick Stock Update
  const handleQuickStockChange = async (prod: Product, delta: number) => {
    const updatedStock = Math.max(0, prod.stock + delta);
    try {
      await api.saveProduct({ ...prod, stock: updatedStock }, adminUser?.name || 'Admin');
      setProducts((prev) => prev.map((p) => (p.id === prod.id ? { ...p, stock: updatedStock } : p)));
      showToast(`Stock for ${prod.name} updated to ${updatedStock}`);
    } catch (e) {
      console.error(e);
    }
  };

  // Handler: Delete Product
  const handleDeleteProduct = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete SKU: ${name}?`)) return;
    try {
      await api.deleteProduct(id, adminUser?.name || 'Admin');
      showToast(`Product "${name}" deleted.`);
      loadAllData();
    } catch (e) {
      console.error(e);
      showToast('Failed to delete product');
    }
  };

  // Handler: Edit Product Save
  const handleSaveEditedProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    try {
      await api.saveProduct(editingProduct, adminUser?.name || 'Admin');
      setEditingProduct(null);
      showToast('Product updated successfully!');
      loadAllData();
    } catch (e) {
      console.error(e);
      showToast('Error saving product');
    }
  };

  // Handler: Add Banner
  const handleCreateBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.saveBanner(
        {
          ...newBanner,
          id: `ban-${Date.now()}`,
          isActive: true,
          displayOrder: banners.length + 1,
        } as any,
        adminUser?.name || 'Admin'
      );
      setShowBannerModal(false);
      showToast('Hero campaign banner published!');
      loadAllData();
    } catch (e) {
      console.error(e);
    }
  };

  // Handler: Delete Banner
  const handleDeleteBanner = async (id: string) => {
    if (!confirm('Delete this banner?')) return;
    try {
      await api.deleteBanner(id);
      showToast('Banner removed.');
      loadAllData();
    } catch (e) {
      console.error(e);
    }
  };

  // Handler: Add Gift
  const handleCreateGift = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.saveGift(
        {
          ...newGift,
          id: `gift-${Date.now()}`,
        },
        adminUser?.name || 'Admin'
      );
      setShowGiftModal(false);
      showToast('New redeemable gift added to Gift Center!');
      loadAllData();
    } catch (e) {
      console.error(e);
    }
  };

  // Handler: Delete Gift
  const handleDeleteGift = async (id: string) => {
    if (!confirm('Delete this gift item?')) return;
    try {
      await api.deleteGift(id);
      showToast('Gift deleted.');
      loadAllData();
    } catch (e) {
      console.error(e);
    }
  };

  // Handler: Save Reward Rules
  const handleSaveRewardSettings = async () => {
    if (!rewardSettings) return;
    try {
      await api.updateRewardSettings(rewardSettings, adminUser?.name || 'Admin');
      showToast('Loyalty points & tier rules saved!');
    } catch (e) {
      console.error(e);
      showToast('Error saving reward rules');
    }
  };

  // Handler: Save Shipping Settings
  const handleSaveShippingSettings = async () => {
    if (!shippingSettings) return;
    try {
      await api.updateShippingSettings(shippingSettings, adminUser?.name || 'Admin');
      showToast('Shipping rates & delivery rules saved!');
    } catch (e) {
      console.error(e);
      showToast('Error saving shipping settings');
    }
  };

  // Handler: Add Redirect Rule
  const handleCreateRedirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRedirect.fromPath || !newRedirect.toPath) return;
    try {
      await api.addRedirect(newRedirect);
      setShowRedirectModal(false);
      setNewRedirect({ fromPath: '', toPath: '', statusCode: 301 });
      showToast('301/302 Redirect rule active!');
      loadAllData();
    } catch (e) {
      console.error(e);
    }
  };

  // Handler: Delete Redirect
  const handleDeleteRedirect = async (id: string) => {
    try {
      await api.deleteRedirect(id);
      showToast('Redirect rule removed.');
      loadAllData();
    } catch (e) {
      console.error(e);
    }
  };

  // Handler: Support Ticket Reply
  const handleSendTicketReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !ticketReplyText.trim()) return;
    try {
      await api.replyTicket(selectedTicket.id, {
        text: ticketReplyText.trim(),
        sender: 'agent',
        senderName: adminUser?.name || 'Customer Support',
      });
      setTicketReplyText('');
      showToast('Reply dispatched to customer!');
      // Refresh ticket details
      const updatedTickets = await api.getTickets();
      setTickets(updatedTickets.tickets || []);
      const refetched = (updatedTickets.tickets || []).find((t) => t.id === selectedTicket.id);
      if (refetched) setSelectedTicket(refetched);
    } catch (e) {
      console.error(e);
    }
  };

  // Handler: Update Ticket Status
  const handleUpdateTicketStatus = async (ticketId: string, status: SupportTicket['status']) => {
    try {
      await api.updateTicketStatus(ticketId, { status, assignedAgent: adminUser?.name });
      showToast(`Ticket status updated to ${status}`);
      loadAllData();
      if (selectedTicket) {
        setSelectedTicket({ ...selectedTicket, status });
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Handler: Export Database Backup
  const handleExportBackup = async () => {
    try {
      const res = await api.getBackup();
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(res.backup, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', `suzitmart-backup-${new Date().toISOString().split('T')[0]}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      showToast('Database backup downloaded!');
    } catch (e) {
      console.error(e);
      showToast('Failed to export backup');
    }
  };

  const roles: Array<{ role: AdminRole; label: string; desc: string }> = [
    { role: 'super_admin', label: 'Super Admin', desc: 'Complete unrestricted control' },
    { role: 'catalog_manager', label: 'Catalog Manager', desc: 'Product, stock & CMS access' },
    { role: 'order_manager', label: 'Fulfillment Lead', desc: 'Orders, couriers & GPS routing' },
    { role: 'support_agent', label: 'Support Agent', desc: 'Tickets & customer assistance' },
  ];

  const currentRole = adminUser?.role || 'super_admin';

  // Filtered lists
  const filteredProducts = products.filter((p) => {
    if (!productSearch) return true;
    const q = productSearch.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.brandName.toLowerCase().includes(q) ||
      p.categoryName.toLowerCase().includes(q)
    );
  });

  const filteredTickets = tickets.filter((t) => {
    if (ticketFilter === 'all') return true;
    return t.status.toLowerCase() === ticketFilter.toLowerCase();
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-bold">{toastMessage}</span>
        </div>
      )}

      {/* Top Admin Header Bar */}
      <div className="bg-slate-900 rounded-3xl p-6 sm:p-8 text-white flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-xl border border-slate-800">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="bg-indigo-500 text-white text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-md">
              Admin Portal
            </span>
            <span className="text-xs text-slate-400 font-mono">Logged in as {adminUser?.name}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Enterprise Commerce Operations</h1>
          <p className="text-xs text-slate-400">
            Real-time management for catalog, orders, courier integrations, CMS, and RBAC permissions.
          </p>
        </div>

        {/* Reload Button */}
        <div className="flex items-center gap-3">
          <button
            onClick={loadAllData}
            className="p-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors cursor-pointer"
            title="Reload Data"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 2-Column Dashboard Layout: Left Column (Sidebar) + Right Column (Content Workspace) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Navigation Sidebar & Quick Status */}
        <aside className="lg:col-span-3 space-y-6 lg:sticky lg:top-24">
          <div className="bg-white rounded-3xl border border-slate-200 p-3 shadow-xs">
            <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-slate-100 mb-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                Operations Menu
              </span>
              <span className="text-[10px] bg-indigo-50 text-indigo-700 font-bold px-2 py-0.5 rounded-full">
                11 Modules
              </span>
            </div>

            <nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0">
              <button
                onClick={() => setActiveTab('overview')}
                className={`w-full text-left px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'overview'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <BarChart3 className="w-4 h-4" />
                  <span>Dashboard Overview</span>
                </div>
              </button>

              <button
                onClick={() => setActiveTab('orders')}
                className={`w-full text-left px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'orders'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Package className="w-4 h-4" />
                  <span>Orders</span>
                </div>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-black ${
                    activeTab === 'orders' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {orders.length}
                </span>
              </button>

              <button
                onClick={() => setActiveTab('products')}
                className={`w-full text-left px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'products'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <ShoppingBag className="w-4 h-4" />
                  <span>Catalog & Stock</span>
                </div>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-black ${
                    activeTab === 'products' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {products.length}
                </span>
              </button>

              <button
                onClick={() => setActiveTab('cms')}
                className={`w-full text-left px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'cms'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <FileText className="w-4 h-4" />
                  <span>Dynamic CMS</span>
                </div>
              </button>

              <button
                onClick={() => setActiveTab('gifts')}
                className={`w-full text-left px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'gifts'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Gift className="w-4 h-4" />
                  <span>Gift Center & Loyalty</span>
                </div>
              </button>

              <button
                onClick={() => setActiveTab('seo')}
                className={`w-full text-left px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'seo'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Globe className="w-4 h-4" />
                  <span>SEO & Sitemap</span>
                </div>
              </button>

              <button
                onClick={() => setActiveTab('meta')}
                className={`w-full text-left px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'meta'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <BarChart3 className="w-4 h-4" />
                  <span>Meta Analysis &amp; Pixel</span>
                </div>
              </button>

              <button
                onClick={() => setActiveTab('ga')}
                className={`w-full text-left px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'ga'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Search className="w-4 h-4" />
                  <span>Google Analytics &amp; GSC</span>
                </div>
              </button>

              <button
                onClick={() => setActiveTab('landing-pages')}
                className={`w-full text-left px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'landing-pages'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Globe className="w-4 h-4" />
                  <span>AI Landing Pages</span>
                </div>
              </button>

              <button
                onClick={() => setActiveTab('tickets')}
                className={`w-full text-left px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'tickets'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4" />
                  <span>Support Tickets</span>
                </div>
                {tickets.length > 0 && (
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-black ${
                      activeTab === 'tickets' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {tickets.length}
                  </span>
                )}
              </button>

              <button
                onClick={() => setActiveTab('users')}
                className={`w-full text-left px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'users'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Shield className="w-4 h-4" />
                  <span>User Roles & Access</span>
                </div>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-black ${
                    activeTab === 'users' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {registeredUsers.filter((u) => u.hasAdminAccess).length}
                </span>
              </button>
            </nav>
          </div>

          {/* Quick System Telemetry in Sidebar */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4 hidden lg:block">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-900">System Telemetry</span>
              <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>
            </div>

            <div className="space-y-2.5 text-xs text-slate-600 divide-y divide-slate-100">
              <div className="pt-2 flex items-center justify-between">
                <span className="text-slate-500 font-medium">Pending Orders:</span>
                <span className="font-bold text-slate-900">{stats.pendingOrdersCount}</span>
              </div>
              <div className="pt-2 flex items-center justify-between">
                <span className="text-slate-500 font-medium">Low Stock Alerts:</span>
                <span className={`font-bold ${stats.lowStockCount > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                  {stats.lowStockCount} SKUs
                </span>
              </div>
              <div className="pt-2 flex items-center justify-between">
                <span className="text-slate-500 font-medium">Active Couriers:</span>
                <span className="font-bold text-slate-900">{couriers.filter((c) => c.isActive).length} Partners</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <button
                onClick={() => onNavigate('home')}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                <span>Visit Storefront</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Right Column: Active Tab Content */}
        <main className="lg:col-span-9 min-w-0 space-y-6">

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          {/* Key Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-2 shadow-xs">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Sales Volume</span>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl sm:text-3xl font-black text-slate-900">
                  ৳{stats.totalRevenue.toLocaleString()}
                </span>
                <span className="text-xs text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-md">
                  Real BDT
                </span>
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-2 shadow-xs">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Orders</span>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl sm:text-3xl font-black text-slate-900">{stats.totalOrders}</span>
                <span className="text-xs text-indigo-600 font-bold bg-indigo-50 px-2 py-0.5 rounded-md">
                  {stats.pendingOrdersCount} in pipeline
                </span>
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-2 shadow-xs">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Active Catalog</span>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl sm:text-3xl font-black text-slate-900">{stats.totalProducts}</span>
                <span className="text-xs text-slate-500 font-semibold">SKUs</span>
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-2 shadow-xs">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Stock Alerts</span>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl sm:text-3xl font-black text-rose-600">{stats.lowStockCount}</span>
                <span className="text-xs text-rose-600 font-bold bg-rose-50 px-2 py-0.5 rounded-md">
                  ≤ 5 units left
                </span>
              </div>
            </div>
          </div>

          {/* Fraud Risk & Spike Trend Chart (Recharts) */}
          <FraudRiskTrendChart
            ordersCount={orders.length}
            onNavigateOrders={() => setActiveTab('orders')}
          />

          {/* Courier API Integrations & Shortcuts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-base text-slate-900">Recent Customer Orders</h3>
              </div>

              <div className="divide-y divide-slate-100 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-100 font-bold">
                      <th className="py-2.5">Order #</th>
                      <th className="py-2.5">Customer</th>
                      <th className="py-2.5">Amount</th>
                      <th className="py-2.5">Status</th>
                      <th className="py-2.5">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 font-medium">
                    {orders.slice(0, 5).map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50">
                        <td className="py-3 font-mono font-bold text-indigo-600">{o.orderNumber}</td>
                        <td className="py-3 text-slate-800">{o.customerName}</td>
                        <td className="py-3 font-bold text-slate-900">৳{o.total.toLocaleString()}</td>
                        <td className="py-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                            {o.orderStatus.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 text-slate-400">{new Date(o.createdAt).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-4 space-y-6">
              <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-extrabold text-base text-slate-900">Logistics & Courier Connectors</h3>
                  <button
                    type="button"
                    onClick={handleRefreshSteadfastBalance}
                    disabled={isRefreshingBalance}
                    className="px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${isRefreshingBalance ? 'animate-spin' : ''}`} />
                    <span>{isRefreshingBalance ? 'Checking...' : 'Check Balance'}</span>
                  </button>
                </div>
                <div className="space-y-3">
                  {couriers.map((cour) => (
                    <div
                      key={cour.id}
                      className="p-3 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-2.5 h-2.5 rounded-full ${
                            cour.isActive ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        />
                        <div>
                          <span className="font-bold text-slate-900 block">{cour.name}</span>
                          {cour.code === 'steadfast' && (steadfastBalance !== null || cour.lastKnownBalance != null) && (
                            <span className="text-[10px] font-bold text-emerald-700">
                              Balance: ৳{Number(steadfastBalance ?? cour.lastKnownBalance ?? 0).toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] bg-white border border-slate-200 px-2 py-0.5 rounded-md text-slate-600">
                        {cour.isLive ? 'LIVE' : 'SANDBOX'}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Steadfast Webhook Configuration & Event Logs */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800">Steadfast Webhook Callback</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        steadfastStatus?.hasWebhookToken
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {steadfastStatus?.hasWebhookToken ? 'HMAC Token Active' : 'Token Pending'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 truncate font-mono text-[10px] bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-slate-700">
                      {`${typeof window !== 'undefined' ? window.location.origin : ''}/steadfast/webhook`}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyWebhookUrl}
                      className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{webhookUrlCopied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap gap-2">
                    <span>
                      API Key: <strong>{steadfastStatus?.hasApiKey ? 'Set' : 'Missing'}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Secret Key: <strong>{steadfastStatus?.hasSecretKey ? 'Set' : 'Missing'}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Events: <strong>{steadfastWebhooks.length}</strong>
                    </span>
                  </div>
                  {steadfastWebhooks.length > 0 && (
                    <div className="max-h-36 overflow-y-auto space-y-1.5 pt-1">
                      {steadfastWebhooks.slice(0, 5).map((log) => (
                        <div
                          key={log.id}
                          className="p-2 bg-slate-50 border border-slate-200/80 rounded-xl text-[10px] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-bold text-slate-800">
                              #{log.consignmentId || log.invoice}
                            </span>
                            <span className="ml-1.5 text-slate-500 truncate">{log.trackingMessage}</span>
                          </div>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold uppercase shrink-0">
                            {log.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-3 shadow-xs">
                <h3 className="font-extrabold text-base text-slate-900">Quick Shortcuts</h3>
                <div className="space-y-2 text-xs">
                  <button
                    onClick={() => {
                      setActiveTab('products');
                      setShowProductModal(true);
                    }}
                    className="w-full p-3 rounded-2xl bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-bold flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span>Add New SKU</span>
                    <Plus className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => {
                      setActiveTab('cms');
                      setShowBannerModal(true);
                    }}
                    className="w-full p-3 rounded-2xl bg-purple-50 hover:bg-purple-100 text-purple-900 font-bold flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span>Create Campaign Banner</span>
                    <FileText className="w-4 h-4 text-purple-600" />
                  </button>

                  <button
                    onClick={handleExportBackup}
                    className="w-full p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span>Export JSON Database Backup</span>
                    <Download className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Overview 3-Column Highlights Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Column 1: Low Stock Alert Watchlist */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-500" />
                  <h4 className="font-extrabold text-sm text-slate-900">Low Stock Alert</h4>
                </div>
                <span className="text-[10px] font-black bg-rose-50 text-rose-600 px-2 py-0.5 rounded-md">
                  {stats.lowStockCount} items
                </span>
              </div>
              <p className="text-[11px] text-slate-500">Inventory with 5 or fewer units remaining in warehouse.</p>
              <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                {products
                  .filter((p) => p.stock <= 5)
                  .slice(0, 3)
                  .map((p) => (
                    <div key={p.id} className="py-2 flex items-center justify-between text-xs">
                      <div className="truncate pr-2">
                        <p className="font-bold text-slate-800 truncate">{p.name}</p>
                        <p className="text-[10px] text-slate-400">SKU: {p.sku}</p>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800">
                        {p.stock} left
                      </span>
                    </div>
                  ))}
                {products.filter((p) => p.stock <= 5).length === 0 && (
                  <p className="py-4 text-center text-xs text-slate-400 font-medium">
                    All inventory items are well-stocked
                  </p>
                )}
              </div>
              <button
                onClick={() => setActiveTab('products')}
                className="w-full text-center text-xs font-bold text-indigo-600 hover:text-indigo-800 pt-1 block cursor-pointer"
              >
                Go to Catalog Inventory →
              </button>
            </div>

            {/* Column 2: Customer Support Desk */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-amber-500" />
                  <h4 className="font-extrabold text-sm text-slate-900">Support Desk</h4>
                </div>
                <span className="text-[10px] font-black bg-amber-50 text-amber-700 px-2 py-0.5 rounded-md">
                  {tickets.filter((t) => t.status !== 'closed').length} open
                </span>
              </div>
              <p className="text-[11px] text-slate-500">Customer assistance requests awaiting response.</p>
              <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                {tickets.slice(0, 3).map((t) => (
                  <div key={t.id} className="py-2 text-xs">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-slate-800 truncate">{t.customerName}</p>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-black uppercase ${
                          t.priority === 'urgent' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {t.priority}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">{t.subject}</p>
                  </div>
                ))}
                {tickets.length === 0 && (
                  <p className="py-4 text-center text-xs text-slate-400 font-medium">No open tickets</p>
                )}
              </div>
              <button
                onClick={() => setActiveTab('tickets')}
                className="w-full text-center text-xs font-bold text-indigo-600 hover:text-indigo-800 pt-1 block cursor-pointer"
              >
                Open Support Tickets ({tickets.length}) →
              </button>
            </div>

            {/* Column 3: Storefront & SEO Health */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-emerald-500" />
                  <h4 className="font-extrabold text-sm text-slate-900">SEO & Health</h4>
                </div>
                <span className="text-[10px] font-black bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-md">
                  {seoAudit?.stats.overallScore || 92}% Score
                </span>
              </div>
              <p className="text-[11px] text-slate-500">Search engine indexing, schema health, and metadata status.</p>
              <div className="space-y-2 text-xs pt-1">
                <div className="flex justify-between items-center py-1 border-b border-slate-100">
                  <span className="text-slate-500 font-medium">Indexed URLs:</span>
                  <span className="font-bold text-slate-900">{seoAudit?.stats.indexedPages || 48} Pages</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-100">
                  <span className="text-slate-500 font-medium">Redirect Rules:</span>
                  <span className="font-bold text-slate-900">{(seoAudit?.redirects || []).length} Active</span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span className="text-slate-500 font-medium">Sitemap Status:</span>
                  <span className="font-bold text-emerald-600">Auto-Generated</span>
                </div>
              </div>
              <button
                onClick={() => setActiveTab('seo')}
                className="w-full text-center text-xs font-bold text-indigo-600 hover:text-indigo-800 pt-1 block cursor-pointer"
              >
                View SEO & Sitemap Details →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ORDERS */}
      {activeTab === 'orders' && <AdminOrdersView onNotify={showToast} />}

      {/* TAB 3: PRODUCTS & CATALOG */}
      {activeTab === 'products' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-black text-slate-900">Catalog & Real Stock Inventory</h2>
              <p className="text-xs text-slate-500">Add genuine hardware SKUs, adjust warehouse stock, and toggle pricing</p>
            </div>

            <div className="flex items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search SKU, brand..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  className="bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-semibold"
                />
              </div>

              <button
                onClick={() => setShowProductModal(true)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-md shadow-indigo-200 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add SKU</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="p-4">Product</th>
                    <th className="p-4">Category & Brand</th>
                    <th className="p-4">Price</th>
                    <th className="p-4">Sale Price</th>
                    <th className="p-4">Stock Level</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="p-4 flex items-center gap-3">
                        <img src={p.images[0]} alt={p.name} className="w-10 h-10 rounded-lg object-cover bg-slate-100" />
                        <div>
                          <p className="font-bold text-slate-900">{p.name}</p>
                          <p className="text-[10px] font-mono text-slate-400">SKU: {p.sku}</p>
                        </div>
                      </td>
                      <td className="p-4 text-slate-600">
                        {p.categoryName} • <strong>{p.brandName}</strong>
                      </td>
                      <td className="p-4 font-bold text-slate-900">৳{p.price.toLocaleString()}</td>
                      <td className="p-4 font-bold text-rose-600">
                        {p.salePrice ? `৳${p.salePrice.toLocaleString()}` : '—'}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-black ${
                              p.stock <= 5 ? 'text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md' : 'text-slate-800'
                            }`}
                          >
                            {p.stock}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleQuickStockChange(p, 1)}
                              className="w-5 h-5 rounded-md bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold text-slate-700"
                              title="Add 1"
                            >
                              +
                            </button>
                            <button
                              onClick={() => handleQuickStockChange(p, -1)}
                              className="w-5 h-5 rounded-md bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold text-slate-700"
                              title="Minus 1"
                            >
                              -
                            </button>
                          </div>
                        </div>
                      </td>
                      <td className="p-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            p.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="p-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          onClick={() => setEditingProduct(p)}
                          className="p-1.5 text-slate-600 hover:text-indigo-600 rounded-lg hover:bg-slate-100"
                          title="Edit"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(p.id, p.name)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onNavigate('product', p.slug)}
                          className="px-2.5 py-1 text-indigo-600 hover:text-indigo-800 font-bold"
                        >
                          Preview
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Add Product Modal */}
          {showProductModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
              <form
                onSubmit={handleCreateProduct}
                className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl"
              >
                <div className="flex justify-between items-center border-b pb-3">
                  <h3 className="font-black text-base text-slate-900">Add Authentic Product SKU</h3>
                  <button type="button" onClick={() => setShowProductModal(false)} className="text-slate-400">
                    ✕
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Product Title *</label>
                    <input
                      type="text"
                      required
                      value={newProduct.name}
                      onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                      placeholder="e.g. Sony WH-1000XM5 Noise Canceling Headphones"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Brand Name *</label>
                      <input
                        type="text"
                        required
                        value={newProduct.brandName}
                        onChange={(e) => setNewProduct({ ...newProduct, brandName: e.target.value })}
                        placeholder="Sony"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Category *</label>
                      <input
                        type="text"
                        required
                        value={newProduct.categoryName}
                        onChange={(e) => setNewProduct({ ...newProduct, categoryName: e.target.value })}
                        placeholder="Audio & Headphones"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Regular Price (৳) *</label>
                      <input
                        type="number"
                        required
                        value={newProduct.price || ''}
                        onChange={(e) => setNewProduct({ ...newProduct, price: Number(e.target.value) })}
                        placeholder="45000"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Sale Price (৳)</label>
                      <input
                        type="number"
                        value={newProduct.salePrice || ''}
                        onChange={(e) => setNewProduct({ ...newProduct, salePrice: Number(e.target.value) })}
                        placeholder="42000"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Initial Stock *</label>
                      <input
                        type="number"
                        required
                        value={newProduct.stock || ''}
                        onChange={(e) => setNewProduct({ ...newProduct, stock: Number(e.target.value) })}
                        placeholder="15"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Image URL</label>
                    <input
                      type="text"
                      value={newProduct.images[0]}
                      onChange={(e) => setNewProduct({ ...newProduct, images: [e.target.value] })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Product Description</label>
                    <textarea
                      rows={3}
                      value={newProduct.description}
                      onChange={(e) => setNewProduct({ ...newProduct, description: e.target.value })}
                      placeholder="High fidelity audio drivers, multi-point bluetooth, active noise cancellation..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-3 border-t">
                  <button
                    type="submit"
                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer"
                  >
                    Save SKU to Inventory
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowProductModal(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Edit Product Modal */}
          {editingProduct && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
              <form
                onSubmit={handleSaveEditedProduct}
                className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl"
              >
                <div className="flex justify-between items-center border-b pb-3">
                  <h3 className="font-black text-base text-slate-900">Edit SKU: {editingProduct.name}</h3>
                  <button type="button" onClick={() => setEditingProduct(null)} className="text-slate-400">
                    ✕
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Product Title</label>
                    <input
                      type="text"
                      required
                      value={editingProduct.name}
                      onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Price (৳)</label>
                      <input
                        type="number"
                        required
                        value={editingProduct.price}
                        onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Sale Price (৳)</label>
                      <input
                        type="number"
                        value={editingProduct.salePrice || ''}
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            salePrice: e.target.value ? Number(e.target.value) : undefined,
                          })
                        }
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Stock</label>
                      <input
                        type="number"
                        required
                        value={editingProduct.stock}
                        onChange={(e) => setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Status</label>
                    <select
                      value={editingProduct.status}
                      onChange={(e) => setEditingProduct({ ...editingProduct, status: e.target.value as any })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-semibold"
                    >
                      <option value="active">Active (Visible in Store)</option>
                      <option value="draft">Draft (Hidden)</option>
                      <option value="out_of_stock">Out of Stock</option>
                    </select>
                  </div>
                </div>

                <div className="flex gap-3 pt-3 border-t">
                  <button
                    type="submit"
                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer"
                  >
                    Save Changes
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CMS BANNERS & PAGES */}
      {activeTab === 'cms' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-black text-slate-900">Dynamic CMS & Promotional Banners</h2>
              <p className="text-xs text-slate-500">Manage hero slider campaigns, top announcements, and legal policies</p>
            </div>
            <button
              onClick={() => setShowBannerModal(true)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-md shadow-indigo-200 cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Add Hero Banner</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-xs">
              <h3 className="font-extrabold text-sm text-slate-900">Hero Slider Campaigns ({banners.length})</h3>
              <div className="space-y-3">
                {banners.map((b) => (
                  <div
                    key={b.id}
                    className="p-3 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <img src={b.imageUrl} alt={b.title} className="w-14 h-10 object-cover rounded-lg" />
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-xs text-slate-900 truncate">{b.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">{b.subtitle}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        Active
                      </span>
                      <button
                        onClick={() => handleDeleteBanner(b.id)}
                        className="text-slate-400 hover:text-rose-600 p-1"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-xs">
              <h3 className="font-extrabold text-sm text-slate-900">CMS Policy Pages ({cmsPages.length})</h3>
              <div className="space-y-2">
                {cmsPages.map((pg) => (
                  <div
                    key={pg.id}
                    onClick={() => onNavigate('page', pg.slug)}
                    className="p-3 bg-slate-50 hover:bg-slate-100 rounded-2xl border border-slate-200 flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <div>
                      <p className="font-bold text-xs text-slate-900">{pg.title}</p>
                      <p className="text-[10px] text-slate-400">/{pg.slug}</p>
                    </div>
                    <Eye className="w-4 h-4 text-slate-400" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Add Banner Modal */}
          {showBannerModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
              <form
                onSubmit={handleCreateBanner}
                className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl"
              >
                <div className="flex justify-between items-center border-b pb-3">
                  <h3 className="font-black text-base text-slate-900">Add Hero Campaign Banner</h3>
                  <button type="button" onClick={() => setShowBannerModal(false)} className="text-slate-400">
                    ✕
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Headline Title *</label>
                    <input
                      type="text"
                      required
                      value={newBanner.title}
                      onChange={(e) => setNewBanner({ ...newBanner, title: e.target.value })}
                      placeholder="e.g. Next-Gen Flagship Earbuds"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Subtitle</label>
                    <input
                      type="text"
                      value={newBanner.subtitle}
                      onChange={(e) => setNewBanner({ ...newBanner, subtitle: e.target.value })}
                      placeholder="Lossless LDAC audio, 40hr battery, active noise cancelling."
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Badge Tag</label>
                    <input
                      type="text"
                      value={newBanner.badgeText}
                      onChange={(e) => setNewBanner({ ...newBanner, badgeText: e.target.value })}
                      placeholder="Official Warranty"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Banner Image URL</label>
                    <input
                      type="text"
                      required
                      value={newBanner.imageUrl}
                      onChange={(e) => setNewBanner({ ...newBanner, imageUrl: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-3 border-t">
                  <button
                    type="submit"
                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer"
                  >
                    Publish Banner
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBannerModal(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: GIFTS & LOYALTY */}
      {activeTab === 'gifts' && (
        <div className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-black text-slate-900">Free Gift Center & Loyalty Rules Engine</h2>
              <p className="text-xs text-slate-500">Configure redeemable gifts, required points, and earn rate thresholds</p>
            </div>
            <button
              onClick={() => setShowGiftModal(true)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-md shadow-indigo-200 cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Add Redeemable Gift</span>
            </button>
          </div>

          {/* Loyalty Rules Editor */}
          {rewardSettings && (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-sm text-slate-900">Customer Points Earning Rules</h3>
                <button
                  onClick={handleSaveRewardSettings}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Points Rules</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Points Earned per ৳100 Spent</label>
                  <input
                    type="number"
                    value={rewardSettings.pointsPer100Spent}
                    onChange={(e) =>
                      setRewardSettings({ ...rewardSettings, pointsPer100Spent: Number(e.target.value) })
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Silver Tier Threshold (BDT)</label>
                  <input
                    type="number"
                    value={rewardSettings.tierThresholds.silver}
                    onChange={(e) =>
                      setRewardSettings({
                        ...rewardSettings,
                        tierThresholds: { ...rewardSettings.tierThresholds, silver: Number(e.target.value) },
                      })
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Gold Tier Threshold (BDT)</label>
                  <input
                    type="number"
                    value={rewardSettings.tierThresholds.gold}
                    onChange={(e) =>
                      setRewardSettings({
                        ...rewardSettings,
                        tierThresholds: { ...rewardSettings.tierThresholds, gold: Number(e.target.value) },
                      })
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Platinum Tier Threshold (BDT)</label>
                  <input
                    type="number"
                    value={rewardSettings.tierThresholds.platinum}
                    onChange={(e) =>
                      setRewardSettings({
                        ...rewardSettings,
                        tierThresholds: { ...rewardSettings.tierThresholds, platinum: Number(e.target.value) },
                      })
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Gifts Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {gifts.map((g) => (
              <div key={g.id} className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3 shadow-xs">
                <div className="aspect-video rounded-2xl overflow-hidden bg-slate-100 relative">
                  <img src={g.image} alt={g.name} className="w-full h-full object-cover" />
                  <button
                    onClick={() => handleDeleteGift(g.id)}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-white/90 text-slate-400 hover:text-rose-600 shadow-sm"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <h4 className="font-extrabold text-sm text-slate-900">{g.name}</h4>
                <p className="text-xs text-slate-500 line-clamp-2">{g.description}</p>
                <div className="flex items-center justify-between text-xs pt-2 border-t">
                  <span className="font-bold text-amber-600">{g.requiredPoints} Points</span>
                  <span className="font-semibold text-slate-600">Stock: {g.stock} units</span>
                </div>
              </div>
            ))}
          </div>

          {/* Add Gift Modal */}
          {showGiftModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
              <form
                onSubmit={handleCreateGift}
                className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl"
              >
                <div className="flex justify-between items-center border-b pb-3">
                  <h3 className="font-black text-base text-slate-900">Add Redeemable Reward Gift</h3>
                  <button type="button" onClick={() => setShowGiftModal(false)} className="text-slate-400">
                    ✕
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Gift Name *</label>
                    <input
                      type="text"
                      required
                      value={newGift.name}
                      onChange={(e) => setNewGift({ ...newGift, name: e.target.value })}
                      placeholder="SuzitMart Braided Cable"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Required Points *</label>
                      <input
                        type="number"
                        required
                        value={newGift.requiredPoints}
                        onChange={(e) => setNewGift({ ...newGift, requiredPoints: Number(e.target.value) })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Initial Stock *</label>
                      <input
                        type="number"
                        required
                        value={newGift.stock}
                        onChange={(e) => setNewGift({ ...newGift, stock: Number(e.target.value) })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Gift Photo URL</label>
                    <input
                      type="text"
                      required
                      value={newGift.image}
                      onChange={(e) => setNewGift({ ...newGift, image: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-3 border-t">
                  <button
                    type="submit"
                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer"
                  >
                    Save Gift
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowGiftModal(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB: SEO & SITEMAP */}
      {activeTab === 'seo' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-black text-slate-900">Dynamic Search Engine Optimization (SEO)</h2>
              <p className="text-xs text-slate-500">Live search engine health scores, 301 redirect engine, and sitemap generation</p>
            </div>
            <button
              onClick={() => setShowRedirectModal(true)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-md shadow-indigo-200 cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Add 301 Redirect Rule</span>
            </button>
          </div>

          {seoAudit && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-1 shadow-xs">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">SEO Health Score</span>
                <p className="text-3xl font-black text-emerald-600">{seoAudit.stats.overallScore} / 100</p>
                <p className="text-[11px] text-slate-500">Auto-calculated quality index</p>
              </div>
              <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-1 shadow-xs">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Indexed URLs</span>
                <p className="text-3xl font-black text-slate-900">{seoAudit.stats.totalIndexed}</p>
                <p className="text-[11px] text-slate-500">Products, categories & posts</p>
              </div>
              <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-1 shadow-xs">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Missing Meta Titles</span>
                <p className="text-3xl font-black text-rose-600">{seoAudit.stats.missingTitles}</p>
                <p className="text-[11px] text-slate-500">Items needing attention</p>
              </div>
              <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-1 shadow-xs">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Sitemap XML</span>
                <p className="text-sm font-bold text-emerald-700 mt-2">● Healthy (Live)</p>
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
                >
                  <span>Open Sitemap</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          )}

          {/* 301 Redirect Rules Table */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-xs">
            <h3 className="font-extrabold text-sm text-slate-900">301 / 302 URL Redirect Engine</h3>
            <div className="divide-y divide-slate-100 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="text-slate-400 font-bold border-b border-slate-100">
                    <th className="py-2.5">From Path</th>
                    <th className="py-2.5">To Destination</th>
                    <th className="py-2.5">Status Code</th>
                    <th className="py-2.5">Hits Redirected</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 font-medium">
                  {(seoAudit?.redirects || []).map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-3 font-mono text-indigo-600 font-bold">{r.fromPath}</td>
                      <td className="py-3 font-mono text-slate-800">{r.toPath}</td>
                      <td className="py-3 font-bold text-slate-700">{r.statusCode}</td>
                      <td className="py-3 text-slate-500">{r.hitCount} requests</td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => handleDeleteRedirect(r.id)}
                          className="text-slate-400 hover:text-rose-600 p-1"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Add Redirect Modal */}
          {showRedirectModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
              <form
                onSubmit={handleCreateRedirect}
                className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl"
              >
                <div className="flex justify-between items-center border-b pb-3">
                  <h3 className="font-black text-base text-slate-900">Add 301/302 Redirect Rule</h3>
                  <button type="button" onClick={() => setShowRedirectModal(false)} className="text-slate-400">
                    ✕
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Old Request Path *</label>
                    <input
                      type="text"
                      required
                      value={newRedirect.fromPath}
                      onChange={(e) => setNewRedirect({ ...newRedirect, fromPath: e.target.value })}
                      placeholder="/old-category/wireless-buds"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">New Destination Path *</label>
                    <input
                      type="text"
                      required
                      value={newRedirect.toPath}
                      onChange={(e) => setNewRedirect({ ...newRedirect, toPath: e.target.value })}
                      placeholder="/product/sony-wh-1000xm5"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">HTTP Status Code</label>
                    <select
                      value={newRedirect.statusCode}
                      onChange={(e) =>
                        setNewRedirect({ ...newRedirect, statusCode: Number(e.target.value) as 301 | 302 })
                      }
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
                    >
                      <option value={301}>301 Moved Permanently (SEO Recommended)</option>
                      <option value={302}>302 Found (Temporary Redirect)</option>
                    </select>
                  </div>
                </div>

                <div className="flex gap-3 pt-3 border-t">
                  <button
                    type="submit"
                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer"
                  >
                    Activate Redirect
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRedirectModal(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 8: SUPPORT DESK */}
      {activeTab === 'tickets' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-black text-slate-900">Customer Support Ticket Desk</h2>
              <p className="text-xs text-slate-500">Inbound customer tickets, return requests, and live agent replies</p>
            </div>

            {/* Filter pills */}
            <div className="flex gap-2 text-xs font-bold">
              {['all', 'Open', 'In progress', 'Resolved'].map((st) => (
                <button
                  key={st}
                  onClick={() => setTicketFilter(st)}
                  className={`px-3 py-1.5 rounded-xl border transition-colors cursor-pointer ${
                    ticketFilter === st
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {st === 'all' ? 'All Tickets' : st}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="p-4">Ticket #</th>
                    <th className="p-4">Customer</th>
                    <th className="p-4">Category</th>
                    <th className="p-4">Subject</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredTickets.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="p-4 font-mono font-bold text-indigo-600">{t.ticketNumber}</td>
                      <td className="p-4">
                        <p className="font-bold text-slate-900">{t.customerName}</p>
                        <p className="text-[11px] text-slate-400">{t.customerPhone}</p>
                      </td>
                      <td className="p-4 font-semibold text-slate-700">{t.category}</td>
                      <td className="p-4 text-slate-900 font-medium max-w-sm truncate">{t.subject}</td>
                      <td className="p-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            t.status === 'Open'
                              ? 'bg-rose-50 text-rose-700'
                              : t.status === 'In progress'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <button
                          onClick={() => setSelectedTicket(t)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs cursor-pointer"
                        >
                          Open Ticket
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Ticket Details & Reply Modal */}
          {selectedTicket && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
              <div className="bg-white rounded-3xl max-w-2xl w-full p-6 space-y-4 shadow-2xl flex flex-col max-h-[90vh]">
                <div className="flex justify-between items-center border-b pb-3 shrink-0">
                  <div>
                    <h3 className="font-black text-base text-slate-900">
                      Ticket {selectedTicket.ticketNumber}: {selectedTicket.subject}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Customer: <strong>{selectedTicket.customerName}</strong> ({selectedTicket.customerPhone})
                    </p>
                  </div>
                  <button onClick={() => setSelectedTicket(null)} className="text-slate-400 hover:text-slate-600">
                    ✕
                  </button>
                </div>

                {/* Status selector */}
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-bold text-slate-700">Ticket Status:</span>
                  {(['Open', 'In progress', 'Resolved'] as const).map((st) => (
                    <button
                      key={st}
                      onClick={() => handleUpdateTicketStatus(selectedTicket.id, st)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        selectedTicket.status === st
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                {/* Messages Transcript */}
                <div className="flex-1 overflow-y-auto space-y-3 p-4 bg-slate-50 rounded-2xl border border-slate-100 text-xs">
                  <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Customer Original Inquiry</span>
                    <p className="text-slate-800 leading-relaxed font-medium">{selectedTicket.description}</p>
                  </div>

                  {selectedTicket.messages?.map((m) => (
                    <div
                      key={m.id}
                      className={`p-3 rounded-xl max-w-md ${
                        m.sender === 'agent'
                          ? 'ml-auto bg-indigo-600 text-white'
                          : 'mr-auto bg-white border border-slate-200 text-slate-800'
                      }`}
                    >
                      <p className="text-[10px] font-bold opacity-75">{m.senderName}</p>
                      <p className="mt-1 leading-relaxed">{m.text}</p>
                    </div>
                  ))}
                </div>

                {/* Reply Form */}
                <form onSubmit={handleSendTicketReply} className="flex gap-2 shrink-0 pt-2 border-t">
                  <input
                    type="text"
                    required
                    placeholder="Type official support reply to customer..."
                    value={ticketReplyText}
                    onChange={(e) => setTicketReplyText(e.target.value)}
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Reply</span>
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 9: USER ROLE & ADMINISTRATIVE ACCESS MANAGEMENT */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-black text-slate-900">User Role & Administrative Access</h2>
              <p className="text-xs text-slate-500">
                Grant or revoke administrative roles for registered users across the platform
              </p>
            </div>
            <div className="flex gap-2 text-xs font-bold">
              {(['all', 'admin', 'customer'] as const).map((filterKey) => (
                <button
                  key={filterKey}
                  onClick={() => setUserRoleFilter(filterKey)}
                  className={`px-3 py-1.5 rounded-xl border transition-colors cursor-pointer ${
                    userRoleFilter === filterKey
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {filterKey === 'all' ? 'All Users' : filterKey === 'admin' ? 'Admin Access' : 'Customers Only'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-1 shadow-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Registered Users</span>
              <p className="text-3xl font-black text-slate-900">{registeredUsers.length}</p>
              <p className="text-[11px] text-slate-500">Customers & staff directory</p>
            </div>
            <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-1 shadow-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Admins</span>
              <p className="text-3xl font-black text-emerald-600">
                {registeredUsers.filter((u) => u.hasAdminAccess).length}
              </p>
              <p className="text-[11px] text-slate-500">Users with administrative access</p>
            </div>
            <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-1 shadow-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Standard Users</span>
              <p className="text-3xl font-black text-indigo-600">
                {registeredUsers.filter((u) => !u.hasAdminAccess).length}
              </p>
              <p className="text-[11px] text-slate-500">Storefront customer accounts</p>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-4 flex items-center gap-3 shadow-xs">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search registered users by name, phone, email, or role..."
              className="flex-1 text-xs bg-transparent outline-hidden text-slate-800 placeholder:text-slate-400"
            />
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="p-4">User</th>
                    <th className="p-4">Contact</th>
                    <th className="p-4">Access Status</th>
                    <th className="p-4">Assign Admin Role</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {registeredUsers
                    .filter((u) => {
                      if (userRoleFilter === 'admin' && !u.hasAdminAccess) return false;
                      if (userRoleFilter === 'customer' && u.hasAdminAccess) return false;
                      if (!userSearch.trim()) return true;
                      const q = userSearch.toLowerCase().trim();
                      return (
                        u.name.toLowerCase().includes(q) ||
                        (u.email || '').toLowerCase().includes(q) ||
                        (u.phone || '').toLowerCase().includes(q) ||
                        (u.roleName || '').toLowerCase().includes(q)
                      );
                    })
                    .map((u) => {
                      const chosenRoleId = selectedRoleByUser[u.id] || u.roleId || availableRoles[0]?.id || '';
                      const isBusy = roleActionUserId === u.id;
                      const roleChanged = u.hasAdminAccess && chosenRoleId && chosenRoleId !== u.roleId;
                      return (
                        <tr key={u.id} className="hover:bg-slate-50">
                          <td className="p-4">
                            <p className="font-bold text-slate-900">{u.name}</p>
                            <p className="text-[11px] text-slate-400">
                              {u.source === 'customer' ? `${u.tier} Customer` : 'Staff Account'}
                            </p>
                          </td>
                          <td className="p-4">
                            <p className="text-slate-800">{u.phone || '—'}</p>
                            <p className="text-[11px] text-slate-400">{u.email || 'No email'}</p>
                          </td>
                          <td className="p-4">
                            {u.hasAdminAccess ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <Shield className="w-3 h-3" />
                                <span>{u.roleName}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">
                                Customer (Standard)
                              </span>
                            )}
                          </td>
                          <td className="p-4">
                            <select
                              value={chosenRoleId}
                              disabled={isBusy}
                              onChange={(e) =>
                                setSelectedRoleByUser((prev) => ({ ...prev, [u.id]: e.target.value }))
                              }
                              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 outline-hidden"
                            >
                              {availableRoles.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              {(!u.hasAdminAccess || roleChanged) && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleGrantAdminAccess(u)}
                                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs cursor-pointer transition-colors"
                                >
                                  {u.hasAdminAccess ? 'Update Role' : 'Grant Admin'}
                                </button>
                              )}
                              {u.hasAdminAccess && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRevokeAdminAccess(u)}
                                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 border border-rose-200 font-bold text-xs cursor-pointer transition-colors"
                                >
                                  Revoke Access
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'meta' && (
        <MetaAnalysisView onNavigateOrders={() => setActiveTab('orders')} />
      )}

      {activeTab === 'ga' && (
        <GoogleAnalyticsView onNavigateSeoRedirects={() => setActiveTab('seo')} />
      )}

      {activeTab === 'landing-pages' && (
        <LandingPageStudioView
          onOpenLiveUrl={(slug, isDraft) =>
            onNavigate('lp', isDraft ? `${slug}?preview=1` : slug)
          }
        />
      )}

        </main>
      </div>
    </div>
  );
};
