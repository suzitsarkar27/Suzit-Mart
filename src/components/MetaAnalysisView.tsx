import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  DollarSign,
  ExternalLink,
  Plus,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Target,
  Trash2,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import { initMetaPixel } from '../utils/metaPixel';
import { MetaAdSpendEntry, MetaPixelEventLog, MetaPixelSettings } from '../types';

interface MetaAnalysisViewProps {
  onNavigateOrders?: () => void;
}

type MetaSubTab = 'analytics' | 'settings' | 'events';
type RangeKey = '7d' | '14d' | '30d' | 'all';

const DEFAULT_SETTINGS_FORM: MetaPixelSettings = {
  enabled: false,
  pixelId: '',
  additionalPixelIds: [],
  capiEnabled: true,
  capiAccessToken: '',
  hasCapiAccessToken: false,
  capiAccessTokenMasked: '',
  testEventCode: '',
  domainVerificationCode: '',
  apiVersion: 'v21.0',
  advancedMatchingEnabled: true,
  autoConfigEnabled: true,
  deduplicationEnabled: true,
  captureFbpFbcCookies: true,
  captureUtmParams: true,
  events: {
    pageView: true,
    viewContent: true,
    search: true,
    addToCart: true,
    initiateCheckout: true,
    addPaymentInfo: true,
    purchase: true,
    lead: true,
  },
  currency: 'BDT',
  purchaseValueMode: 'total',
  firePurchaseOnStatus: 'order_created',
  capiSendOnManualOrders: true,
  contentIdFormat: 'id',
  catalogPrefix: '',
  usdToBdtRate: 122,
  targetRoas: 3.0,
  targetCpaBdt: 250,
  estimatedCogsPercent: 55,
};

function formatBdt(amount: number): string {
  return `৳${Math.round(amount || 0).toLocaleString('en-US')}`;
}

export const MetaAnalysisView: React.FC<MetaAnalysisViewProps> = ({ onNavigateOrders }) => {
  const [subTab, setSubTab] = useState<MetaSubTab>('analytics');
  const [range, setRange] = useState<RangeKey>('30d');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<Awaited<ReturnType<typeof api.getMetaPixelAnalytics>> | null>(null);
  const [settingsForm, setSettingsForm] = useState<MetaPixelSettings>(DEFAULT_SETTINGS_FORM);
  const [additionalPixelsInput, setAdditionalPixelsInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [showTokenEditor, setShowTokenEditor] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // Diagnostic CAPI tester state
  const [testEventName, setTestEventName] = useState('Purchase');
  const [testingCapi, setTestingCapi] = useState(false);
  const [capiTestResult, setCapiTestResult] = useState<{
    ok: boolean;
    message: string;
    fbtraceId?: string;
    eventId?: string;
    matchScore?: number;
  } | null>(null);

  // Ad Spend entry form state
  const [showSpendForm, setShowSpendForm] = useState(false);
  const [spendDate, setSpendDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [spendCampaign, setSpendCampaign] = useState('');
  const [spendAdSet, setSpendAdSet] = useState('');
  const [spendAmount, setSpendAmount] = useState('');
  const [spendCurrency, setSpendCurrency] = useState<'BDT' | 'USD'>('USD');
  const [spendImpressions, setSpendImpressions] = useState('');
  const [spendClicks, setSpendClicks] = useState('');
  const [savingSpend, setSavingSpend] = useState(false);

  // UTM Builder state
  const [utmCampaignName, setUtmCampaignName] = useState('eid_gadget_sale');
  const [utmAdSetName, setUtmAdSetName] = useState('broad_dhaka_25_44');
  const [utmLandingPath, setUtmLandingPath] = useState('/shop');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const copyText = (text: string, key: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [settingsRes, analyticsRes] = await Promise.all([
        api.getMetaPixelSettings(),
        api.getMetaPixelAnalytics(range),
      ]);
      if (settingsRes?.settings) {
        setSettingsForm({
          ...DEFAULT_SETTINGS_FORM,
          ...settingsRes.settings,
          events: {
            ...DEFAULT_SETTINGS_FORM.events,
            ...(settingsRes.settings.events || {}),
          },
        });
        setAdditionalPixelsInput((settingsRes.settings.additionalPixelIds || []).join(', '));
        setTokenInput('');
      }
      if (analyticsRes) {
        setAnalytics(analyticsRes);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load Meta Pixel & Ads Analytics.');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    try {
      const extraIds = additionalPixelsInput
        .split(',')
        .map((s) => s.replace(/\D/g, ''))
        .filter((s) => s.length >= 5);

      const payload: Partial<MetaPixelSettings> = {
        ...settingsForm,
        additionalPixelIds: extraIds,
      };
      if (tokenInput.trim()) {
        payload.capiAccessToken = tokenInput.trim();
      } else {
        delete payload.capiAccessToken;
      }

      const res = await api.updateMetaPixelSettings(payload);
      if (res?.settings) {
        setSettingsForm({
          ...DEFAULT_SETTINGS_FORM,
          ...res.settings,
          events: {
            ...DEFAULT_SETTINGS_FORM.events,
            ...(res.settings.events || {}),
          },
        });
        setTokenInput('');
        setShowTokenEditor(false);
      }
      flashNotice('Meta Pixel & Conversions API settings saved and activated.');
      initMetaPixel(true).catch(() => {});
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to save Meta Pixel settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestCapi = async () => {
    setTestingCapi(true);
    setCapiTestResult(null);
    try {
      const res = await api.testMetaCapi(testEventName, settingsForm.testEventCode);
      setCapiTestResult({
        ok: true,
        message: res.message || 'Event received by Meta Conversions API.',
        fbtraceId: res.fbtraceId,
        eventId: res.eventId,
        matchScore: res.matchScore,
      });
      await loadAll();
    } catch (err: any) {
      setCapiTestResult({
        ok: false,
        message: err?.message || 'Conversions API test failed.',
      });
    } finally {
      setTestingCapi(false);
    }
  };

  const handleAddSpend = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(spendAmount);
    if (!spendCampaign.trim() || !Number.isFinite(amt) || amt <= 0) {
      setError('Enter a campaign name and positive ad spend amount.');
      return;
    }
    setSavingSpend(true);
    setError(null);
    try {
      await api.addMetaAdSpend({
        date: spendDate,
        campaignName: spendCampaign.trim(),
        adSetName: spendAdSet.trim() || undefined,
        amount: amt,
        currency: spendCurrency,
        impressions: spendImpressions ? Number(spendImpressions) : undefined,
        clicks: spendClicks ? Number(spendClicks) : undefined,
      });
      setSpendCampaign('');
      setSpendAdSet('');
      setSpendAmount('');
      setSpendImpressions('');
      setSpendClicks('');
      setShowSpendForm(false);
      flashNotice('Meta Ad Spend logged and ROAS recalculated.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to log Ad Spend.');
    } finally {
      setSavingSpend(false);
    }
  };

  const handleDeleteSpend = async (id: string) => {
    try {
      await api.deleteMetaAdSpend(id);
      flashNotice('Ad spend entry removed.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete entry.');
    }
  };

  const handleClearLogs = async () => {
    try {
      await api.clearMetaPixelLogs();
      flashNotice('Meta event diagnostic log cleared.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to clear logs.');
    }
  };

  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const catalogFeedUrl = `${originUrl}/api/meta-pixel/catalog-feed.csv`;
  const generatedUtmUrl = useMemo(() => {
    const cleanPath = utmLandingPath.startsWith('/') ? utmLandingPath : `/${utmLandingPath}`;
    const p = new URLSearchParams({
      utm_source: 'facebook',
      utm_medium: 'paid_social',
      utm_campaign: utmCampaignName.trim() || 'campaign',
      utm_content: utmAdSetName.trim() || 'adset',
    });
    return `${originUrl}${cleanPath}?${p.toString()}`;
  }, [originUrl, utmLandingPath, utmCampaignName, utmAdSetName]);

  const summary = analytics?.summary;
  const health = analytics?.health;

  return (
    <div className="space-y-6">
      {/* Header & Top Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-zinc-900">
            Meta Pixel, CAPI &amp; Ads Analysis
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <span>
              Pixel: <strong className="font-mono text-zinc-800">{settingsForm.pixelId || 'Not configured'}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className={settingsForm.enabled && settingsForm.pixelId ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
              {settingsForm.enabled && settingsForm.pixelId ? 'Browser Pixel Active' : 'Browser Pixel Paused'}
            </span>
            <span aria-hidden="true">·</span>
            <span className={settingsForm.capiEnabled && settingsForm.hasCapiAccessToken ? 'text-emerald-700 font-semibold' : 'text-zinc-500'}>
              {settingsForm.capiEnabled && settingsForm.hasCapiAccessToken ? 'Server CAPI Connected' : 'CAPI Token Unset'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Segmented Sub-Tab Controls */}
          <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg border border-zinc-200">
            <button
              type="button"
              onClick={() => setSubTab('analytics')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'analytics' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Meta Analysis</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('settings')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'settings' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Advanced Pixel Settings</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('events')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'events' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Live Events &amp; Catalog</span>
            </button>
          </div>

          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="px-3 py-2 bg-white border border-zinc-200 rounded-lg text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Banners */}
      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Quick Setup Alert if Pixel not configured yet */}
      {!loading && (!settingsForm.enabled || !settingsForm.pixelId) && subTab !== 'settings' && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-amber-950">Meta Pixel Tracking is Not Active Yet</p>
            <p className="text-xs text-amber-800">
              Add your Facebook Meta Pixel ID and Conversions API (CAPI) Access Token in Advanced Settings to start firing PageView, ViewContent, AddToCart, InitiateCheckout, and deduplicated Purchase events.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSubTab('settings')}
            className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            Configure Meta Pixel →
          </button>
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 1: META ADS ANALYSIS & FUNNEL DASHBOARD */}
      {/* ======================================================= */}
      {subTab === 'analytics' && (
        <div className="space-y-6">
          {/* Range + Quick Ad Spend Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg border border-zinc-200">
              {(['7d', '14d', '30d', 'all'] as RangeKey[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                    range === r ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {r === 'all' ? 'All Time' : `Last ${r.replace('d', ' Days')}`}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {onNavigateOrders && (
                <button
                  type="button"
                  onClick={onNavigateOrders}
                  className="px-3.5 py-2 bg-white border border-zinc-200 rounded-lg text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Inspect Orders
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowSpendForm((v) => !v)}
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Meta Ad Spend</span>
              </button>
            </div>
          </div>

          {/* Add Ad Spend Inline Form */}
          {showSpendForm && (
            <form
              onSubmit={handleAddSpend}
              className="bg-zinc-50 border border-zinc-200 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">Log Daily Facebook / Meta Ad Spend</h3>
                  <p className="text-xs text-zinc-500">
                    Enter spend from Meta Ads Manager in USD (converted at ৳{settingsForm.usdToBdtRate}/$) or BDT for exact ROAS &amp; Net Profit calculation.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSpendForm(false)}
                  className="text-xs font-semibold text-zinc-500 hover:text-zinc-900 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={spendDate}
                    onChange={(e) => setSpendDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">Campaign Name</label>
                  <input
                    type="text"
                    required
                    value={spendCampaign}
                    onChange={(e) => setSpendCampaign(e.target.value)}
                    placeholder="e.g. eid_gadget_sale"
                    className="w-full px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">Spend Amount</label>
                  <div className="flex">
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={spendAmount}
                      onChange={(e) => setSpendAmount(e.target.value)}
                      placeholder="25.00"
                      className="w-full px-3 py-2 text-xs font-mono bg-white border border-zinc-200 rounded-l-lg"
                    />
                    <select
                      value={spendCurrency}
                      onChange={(e) => setSpendCurrency(e.target.value as 'BDT' | 'USD')}
                      className="px-2 py-2 text-xs font-bold bg-zinc-100 border border-l-0 border-zinc-200 rounded-r-lg cursor-pointer"
                    >
                      <option value="USD">USD</option>
                      <option value="BDT">BDT</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">Impressions (Opt)</label>
                  <input
                    type="number"
                    min="0"
                    value={spendImpressions}
                    onChange={(e) => setSpendImpressions(e.target.value)}
                    placeholder="18500"
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">Link Clicks (Opt)</label>
                  <input
                    type="number"
                    min="0"
                    value={spendClicks}
                    onChange={(e) => setSpendClicks(e.target.value)}
                    placeholder="420"
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-zinc-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-zinc-500 tabular-nums">
                  {spendAmount && Number(spendAmount) > 0
                    ? `Converted Spend: ${formatBdt(
                        spendCurrency === 'USD'
                          ? Number(spendAmount) * (settingsForm.usdToBdtRate || 122)
                          : Number(spendAmount)
                      )}`
                    : 'Enter amount to preview BDT equivalent'}
                </span>
                <button
                  type="submit"
                  disabled={savingSpend}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {savingSpend ? 'Saving...' : 'Save Ad Spend'}
                </button>
              </div>
            </form>
          )}

          {/* Primary KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Blended ROAS &amp; Ad Spend</span>
                <TrendingUp className="w-4 h-4 text-zinc-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-zinc-900 font-mono tabular-nums">
                  {summary?.blendedRoas ? `${summary.blendedRoas}x` : '—'}
                </span>
                <span className="text-xs text-zinc-500 tabular-nums">
                  Net {summary?.netConfirmRoas ? `${summary.netConfirmRoas}x` : '—'}
                </span>
              </div>
              <div className="mt-2 text-xs text-zinc-500 tabular-nums">
                Spend {formatBdt(summary?.totalAdSpendBdt || 0)} · Break-even {summary?.breakEvenRoas || 0}x
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Revenue &amp; Cancel Impact</span>
                <DollarSign className="w-4 h-4 text-zinc-400" />
              </div>
              <div className="mt-2 text-2xl font-bold text-zinc-900 font-mono tabular-nums">
                {formatBdt(summary?.grossRevenue || 0)}
              </div>
              <div className="mt-2 text-xs text-zinc-500 tabular-nums">
                {summary?.totalOrders || 0} orders · Cancelled {formatBdt(summary?.cancelledRevenue || 0)}
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Cost Per Purchase (CPA)</span>
                <Target className="w-4 h-4 text-zinc-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-zinc-900 font-mono tabular-nums">
                  {summary?.cpaBdt ? formatBdt(summary.cpaBdt) : '—'}
                </span>
                <span className="text-xs text-zinc-500 tabular-nums">
                  AOV {formatBdt(summary?.aov || 0)}
                </span>
              </div>
              <div className="mt-2 text-xs text-zinc-500 tabular-nums">
                CTR {summary?.ctr || 0}% · CPC {formatBdt(summary?.cpcBdt || 0)} · CPM {formatBdt(summary?.cpmBdt || 0)}
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Event Match Quality (EMQ)</span>
                <ShieldCheck className="w-4 h-4 text-zinc-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-zinc-900 font-mono tabular-nums">
                  {health?.avgEmq ? `${health.avgEmq}/10` : '—'}
                </span>
                <span className="text-xs text-emerald-700 font-semibold tabular-nums">
                  {health?.dedupRate || 0}% Dedup
                </span>
              </div>
              <div className="mt-2 text-xs text-zinc-500 tabular-nums">
                {health?.totalEventsTracked || 0} events · Phone hash {health?.phoneMatchPct || 0}%
              </div>
            </div>
          </div>

          {/* Chart + Funnel Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Revenue vs Ad Spend Area Chart */}
            <div className="lg:col-span-2 bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">Revenue vs Meta Ad Spend</h3>
                  <p className="text-xs text-zinc-500">Daily store revenue compared with logged Facebook Ads spend</p>
                </div>
                <div className="text-xs text-zinc-600 tabular-nums">
                  Est. Net Profit:{' '}
                  <strong className={(summary?.estNetProfitAfterAds || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                    {formatBdt(summary?.estNetProfitAfterAds || 0)}
                  </strong>
                </div>
              </div>

              <div className="h-72 w-full">
                {analytics?.dailySeries && analytics.dailySeries.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={analytics.dailySeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#71717a' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#71717a' }} />
                      <Tooltip
                        formatter={(value: any, name: any) => [
                          name === 'orders' ? `${value} orders` : formatBdt(Number(value)),
                          name === 'revenue' ? 'Revenue' : name === 'adSpend' ? 'Ad Spend' : 'Orders',
                        ]}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#059669"
                        fill="#10b981"
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="adSpend"
                        stroke="#2563eb"
                        fill="#3b82f6"
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-zinc-400">
                    No daily chart data in selected range yet.
                  </div>
                )}
              </div>
            </div>

            {/* Conversion Funnel */}
            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">Pixel Conversion Funnel</h3>
                <p className="text-xs text-zinc-500">Live browser &amp; CAPI progression · {summary?.abandonmentCount || 0} abandoned carts</p>
              </div>

              <div className="space-y-3">
                {(analytics?.funnel || []).map((step, idx) => {
                  const maxCount = Math.max(1, ...(analytics?.funnel || []).map((f) => f.count));
                  const barPct = Math.max(4, Math.round((step.count / maxCount) * 100));
                  return (
                    <div key={step.step} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-zinc-800">{step.label}</span>
                        <span className="font-mono text-zinc-700 tabular-nums">
                          {step.count.toLocaleString()}
                          {idx > 0 && <span className="text-zinc-400"> · {step.rateFromPrev}%</span>}
                        </span>
                      </div>
                      <div className="h-2 w-full bg-zinc-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            idx === 4 ? 'bg-emerald-600' : idx === 3 ? 'bg-blue-600' : 'bg-zinc-700'
                          }`}
                          style={{ width: `${step.count === 0 ? 0 : barPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-zinc-100 space-y-1 text-xs text-zinc-500">
                <div className="flex justify-between tabular-nums">
                  <span>CAPI Server Events Sent</span>
                  <strong className="text-zinc-800">{health?.capiSentCount || 0}</strong>
                </div>
                <div className="flex justify-between tabular-nums">
                  <span>Meta Attributed Orders (fbclid/UTM)</span>
                  <strong className="text-zinc-800">{summary?.metaAttributedOrders || 0}</strong>
                </div>
                <div className="flex justify-between tabular-nums">
                  <span>_fbp / _fbc Cookie Coverage</span>
                  <strong className="text-zinc-800">{health?.fbpFbcPct || 0}%</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Campaign Attribution & Top Products */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">Campaign &amp; UTM Attribution</h3>
                <p className="text-xs text-zinc-500">Orders &amp; ROAS grouped by `utm_campaign` and `fbclid`</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 text-zinc-500">
                      <th className="pb-2 font-semibold">Campaign</th>
                      <th className="pb-2 font-semibold text-right">Orders</th>
                      <th className="pb-2 font-semibold text-right">Spend</th>
                      <th className="pb-2 font-semibold text-right">Revenue</th>
                      <th className="pb-2 font-semibold text-right">ROAS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 tabular-nums">
                    {(analytics?.campaigns || []).length > 0 ? (
                      analytics!.campaigns.map((c) => (
                        <tr key={c.campaign} className="hover:bg-zinc-50">
                          <td className="py-2.5 pr-2">
                            <div className="font-semibold text-zinc-900 truncate max-w-[180px]">{c.campaign}</div>
                            <div className="text-[11px] text-zinc-400">
                              {c.source} · {c.cancelled} cancelled
                            </div>
                          </td>
                          <td className="py-2.5 text-right font-mono">{c.orders}</td>
                          <td className="py-2.5 text-right font-mono">{c.adSpendBdt ? formatBdt(c.adSpendBdt) : '—'}</td>
                          <td className="py-2.5 text-right font-mono font-semibold text-zinc-900">{formatBdt(c.revenue)}</td>
                          <td className="py-2.5 text-right font-mono font-bold text-emerald-700">
                            {c.roas > 0 ? `${c.roas}x` : '—'}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-zinc-400">
                          No orders or campaigns recorded in this date range.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">Winning Products for Meta Scaling</h3>
                <p className="text-xs text-zinc-500">Top products by revenue, COD cancel rate &amp; catalog ID</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 text-zinc-500">
                      <th className="pb-2 font-semibold">Product</th>
                      <th className="pb-2 font-semibold text-right">Units</th>
                      <th className="pb-2 font-semibold text-right">Cancel</th>
                      <th className="pb-2 font-semibold text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 tabular-nums">
                    {(analytics?.topProducts || []).length > 0 ? (
                      analytics!.topProducts.map((p) => (
                        <tr key={p.id} className="hover:bg-zinc-50">
                          <td className="py-2.5 pr-2">
                            <div className="font-semibold text-zinc-900 truncate max-w-[200px]">{p.name}</div>
                            <div className="text-[11px] text-zinc-400 font-mono">
                              ID: {settingsForm.contentIdFormat === 'sku' ? p.sku : p.id} · Stock: {p.stock}
                            </div>
                          </td>
                          <td className="py-2.5 text-right font-mono">{p.units}</td>
                          <td className="py-2.5 text-right font-mono text-rose-700">{p.cancelled}</td>
                          <td className="py-2.5 text-right font-mono font-semibold text-zinc-900">{formatBdt(p.revenue)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-zinc-400">
                          No product sales data yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Logged Ad Spend Table */}
          {analytics?.adSpendEntries && analytics.adSpendEntries.length > 0 && (
            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-zinc-900">Logged Meta Ad Spend History</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 text-zinc-500">
                      <th className="pb-2 font-semibold">Date</th>
                      <th className="pb-2 font-semibold">Campaign</th>
                      <th className="pb-2 font-semibold text-right">Original</th>
                      <th className="pb-2 font-semibold text-right">BDT Spend</th>
                      <th className="pb-2 font-semibold text-right">Impr / Clicks</th>
                      <th className="pb-2 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 tabular-nums">
                    {analytics.adSpendEntries.map((entry: MetaAdSpendEntry) => (
                      <tr key={entry.id} className="hover:bg-zinc-50">
                        <td className="py-2 font-mono text-zinc-600">{entry.date}</td>
                        <td className="py-2 font-semibold text-zinc-900">{entry.campaignName}</td>
                        <td className="py-2 text-right font-mono text-zinc-500">
                          {entry.spendCurrency === 'USD' ? `$${entry.spendOriginal}` : formatBdt(entry.spendBdt)}
                        </td>
                        <td className="py-2 text-right font-mono font-semibold text-zinc-900">{formatBdt(entry.spendBdt)}</td>
                        <td className="py-2 text-right font-mono text-zinc-500">
                          {(entry.impressions || 0).toLocaleString()} / {(entry.clicks || 0).toLocaleString()}
                        </td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteSpend(entry.id)}
                            className="p-1 text-zinc-400 hover:text-rose-600 cursor-pointer"
                            title="Delete Ad Spend Entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 2: ADVANCED META PIXEL & CAPI SETTINGS */}
      {/* ======================================================= */}
      {subTab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="space-y-6">
          {/* Section 1: Core Pixel & Conversions API Connection */}
          <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-4">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">01. Meta Pixel &amp; Conversions API (CAPI) Connection</h3>
                <p className="text-xs text-zinc-500">
                  Browser Pixel (`fbevents.js`) + Server-Side Graph API v21.0 with shared `event_id` deduplication.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={settingsForm.enabled}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, enabled: e.target.checked }))}
                  className="w-4 h-4 accent-emerald-600 cursor-pointer"
                />
                <span className="text-xs font-bold text-zinc-900">Enable Meta Pixel Tracking</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-800 mb-1">
                  Primary Meta Pixel ID (Dataset ID)
                </label>
                <input
                  type="text"
                  value={settingsForm.pixelId}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, pixelId: e.target.value.replace(/\s+/g, '') }))}
                  placeholder="e.g. 1084729104512345"
                  className="w-full px-3.5 py-2.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
                />
                <p className="text-[11px] text-zinc-500 mt-1">
                  Found in Meta Events Manager → Data Sources → Settings.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-800 mb-1">
                  Meta Domain Verification Code (Optional)
                </label>
                <input
                  type="text"
                  value={settingsForm.domainVerificationCode}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, domainVerificationCode: e.target.value.trim() }))}
                  placeholder="e.g. abcdef1234567890ghij"
                  className="w-full px-3.5 py-2.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
                />
                <p className="text-[11px] text-zinc-500 mt-1">
                  Injects <code>{'<meta name="facebook-domain-verification" />'}</code> automatically in site head.
                </p>
              </div>

              <div className="md:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-zinc-800">
                    Conversions API (CAPI) Access Token (Server-Side Secret)
                  </label>
                  <div className="flex items-center gap-2">
                    {settingsForm.capiVerified && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        Verified &amp; Connected
                      </span>
                    )}
                    {settingsForm.hasCapiAccessToken && (
                      <span className="text-[11px] font-mono text-emerald-700">
                        Saved: {settingsForm.capiAccessTokenMasked}
                      </span>
                    )}
                  </div>
                </div>
                {settingsForm.hasCapiAccessToken && !showTokenEditor ? (
                  <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-xs text-emerald-950">
                      <span className="font-bold">
                        {settingsForm.capiVerified
                          ? 'CAPI Token Saved & Verified (Locked)'
                          : 'CAPI Access Token Saved & Locked'}
                      </span>
                      <span className="ml-2 font-mono text-[11px] text-emerald-700">
                        ({settingsForm.capiAccessTokenMasked || '••••••••'})
                      </span>
                      {settingsForm.capiVerifiedAt && (
                        <div className="text-[11px] text-emerald-700 mt-0.5">
                          Last verified {new Date(settingsForm.capiVerifiedAt).toLocaleString()}
                          {settingsForm.capiVerificationMessage ? ` · ${settingsForm.capiVerificationMessage}` : ''}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowTokenEditor(true)}
                      className="px-3 py-1.5 bg-white hover:bg-zinc-50 border border-emerald-300 text-emerald-900 rounded-lg text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Change Token
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="password"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder={
                        settingsForm.hasCapiAccessToken
                          ? 'Paste new CAPI Access Token or leave blank to keep existing'
                          : 'EAA... (Generate inside Meta Events Manager → Settings → Generate access token)'
                      }
                      className="w-full px-3.5 py-2.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
                    />
                    {settingsForm.hasCapiAccessToken && (
                      <button
                        type="button"
                        onClick={() => {
                          setTokenInput('');
                          setShowTokenEditor(false);
                        }}
                        className="text-[11px] font-semibold text-zinc-500 hover:text-zinc-800 cursor-pointer"
                      >
                        Cancel token change (keep saved token)
                      </button>
                    )}
                  </div>
                )}
                <p className="text-[11px] text-zinc-500 mt-1">
                  Stored strictly on the server (never sent to customer browsers). Bypasses iOS 14+ ATT &amp; AdBlockers.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-800 mb-1">
                  Test Event Code (For Meta Test Events Tab)
                </label>
                <input
                  type="text"
                  value={settingsForm.testEventCode}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, testEventCode: e.target.value.trim() }))}
                  placeholder="e.g. TEST48219 (Clear when going live)"
                  className="w-full px-3.5 py-2.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-800 mb-1">
                  Backup / Additional Pixel IDs (Comma-separated)
                </label>
                <input
                  type="text"
                  value={additionalPixelsInput}
                  onChange={(e) => setAdditionalPixelsInput(e.target.value)}
                  placeholder="Optional second ad account Pixel ID"
                  className="w-full px-3.5 py-2.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
                />
              </div>
            </div>

            {/* CAPI Diagnostic Test Box */}
            <div className="pt-4 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-zinc-600">
                {settingsForm.capiVerified ? (
                  <span className="text-emerald-800 font-semibold">
                    ✓ CAPI Connection Verified ({settingsForm.apiVersion}) — Ready for automatic Purchase &amp; Funnel tracking.
                  </span>
                ) : (
                  <>
                    <strong>Verify CAPI Connection:</strong> Send a diagnostic server event directly to Meta Graph API ({settingsForm.apiVersion}).
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={testEventName}
                  onChange={(e) => setTestEventName(e.target.value)}
                  className="px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-lg cursor-pointer"
                >
                  <option value="PageView">PageView</option>
                  <option value="ViewContent">ViewContent</option>
                  <option value="AddToCart">AddToCart</option>
                  <option value="InitiateCheckout">InitiateCheckout</option>
                  <option value="Purchase">Purchase</option>
                </select>
                <button
                  type="button"
                  onClick={handleTestCapi}
                  disabled={testingCapi}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 ${
                    settingsForm.capiVerified
                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : 'bg-blue-700 hover:bg-blue-800 text-white'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{testingCapi ? 'Verifying...' : settingsForm.capiVerified ? 'Re-verify CAPI' : 'Verify CAPI Connection'}</span>
                </button>
              </div>
            </div>

            {capiTestResult && (
              <div
                className={`p-3 rounded-lg border text-xs ${
                  capiTestResult.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div className="font-bold">
                  {capiTestResult.ok ? 'CAPI Connection Verified' : 'CAPI Test Error'}
                </div>
                <div className="mt-1 font-mono text-[11px]">
                  {capiTestResult.message}
                  {capiTestResult.fbtraceId ? ` · fbtrace_id: ${capiTestResult.fbtraceId}` : ''}
                  {capiTestResult.matchScore ? ` · EMQ: ${capiTestResult.matchScore}/10` : ''}
                </div>
              </div>
            )}
          </div>

          {/* Section 2: Advanced Matching, Deduplication & E-Commerce Rules */}
          <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
            <div className="border-b border-zinc-100 pb-4">
              <h3 className="text-sm font-bold text-zinc-900">02. Advanced Matching, Deduplication &amp; BD COD Rules</h3>
              <p className="text-xs text-zinc-500">
                Boost Event Match Quality (EMQ) up to 9.0+/10 and keep ROAS accurate for Cash-on-Delivery orders.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  key: 'capiEnabled' as const,
                  title: 'Server-Side Conversions API (CAPI)',
                  desc: 'Send hashed server events alongside browser fbq() calls.',
                },
                {
                  key: 'deduplicationEnabled' as const,
                  title: 'Browser + Server Event Deduplication',
                  desc: 'Shares unique eventID so Meta counts each conversion once.',
                },
                {
                  key: 'advancedMatchingEnabled' as const,
                  title: 'Advanced Matching (SHA-256 PII)',
                  desc: 'Normalizes BD 8801XXXXXXXXX phone, name, email & city hashes.',
                },
                {
                  key: 'captureFbpFbcCookies' as const,
                  title: 'Capture _fbp, _fbc & fbclid Attribution',
                  desc: 'Links ad click IDs across pages directly onto orders.',
                },
                {
                  key: 'captureUtmParams' as const,
                  title: 'UTM Campaign Attribution Tracking',
                  desc: 'Stores utm_source, utm_campaign & utm_content per order.',
                },
                {
                  key: 'capiSendOnManualOrders' as const,
                  title: 'Send CAPI Purchase on Phone / Manual Orders',
                  desc: 'Tracks Messenger/WhatsApp/Phone orders created in Admin.',
                },
              ].map((opt) => (
                <label
                  key={opt.key}
                  className="flex items-start gap-3 p-3.5 rounded-lg border border-zinc-200 hover:bg-zinc-50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(settingsForm[opt.key])}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, [opt.key]: e.target.checked }))}
                    className="mt-0.5 w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                  <div>
                    <div className="text-xs font-semibold text-zinc-900">{opt.title}</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-800 mb-1">Purchase Value Mode</label>
                <select
                  value={settingsForm.purchaseValueMode}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, purchaseValueMode: e.target.value as 'total' | 'subtotal' }))
                  }
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg cursor-pointer"
                >
                  <option value="total">Order Total (incl. Shipping)</option>
                  <option value="subtotal">Product Subtotal Only</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-800 mb-1">CAPI Purchase Trigger</label>
                <select
                  value={settingsForm.firePurchaseOnStatus}
                  onChange={(e) =>
                    setSettingsForm((s) => ({
                      ...s,
                      firePurchaseOnStatus: e.target.value as 'order_created' | 'confirmed_only',
                    }))
                  }
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg cursor-pointer"
                >
                  <option value="order_created">On Checkout Placed (Instant)</option>
                  <option value="confirmed_only">Only When Admin Confirms Order</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-800 mb-1">Catalog Content ID Format</label>
                <select
                  value={settingsForm.contentIdFormat}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, contentIdFormat: e.target.value as 'id' | 'sku' }))
                  }
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg cursor-pointer"
                >
                  <option value="id">Product ID (Default)</option>
                  <option value="sku">Product SKU</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-800 mb-1">Currency &amp; Graph API</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={settingsForm.currency}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, currency: e.target.value.toUpperCase() }))}
                    className="w-1/2 px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                  <select
                    value={settingsForm.apiVersion}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, apiVersion: e.target.value }))}
                    className="w-1/2 px-2 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg cursor-pointer"
                  >
                    <option value="v21.0">v21.0</option>
                    <option value="v20.0">v20.0</option>
                    <option value="v19.0">v19.0</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Standard Events & ROAS Benchmarks */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
              <div className="border-b border-zinc-100 pb-3">
                <h3 className="text-sm font-bold text-zinc-900">03. Standard Events Control</h3>
                <p className="text-xs text-zinc-500">Choose which Meta Standard Events fire across the storefront</p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {([
                  ['pageView', 'PageView'],
                  ['viewContent', 'ViewContent (Product)'],
                  ['search', 'Search (Catalog)'],
                  ['addToCart', 'AddToCart'],
                  ['initiateCheckout', 'InitiateCheckout'],
                  ['addPaymentInfo', 'AddPaymentInfo'],
                  ['purchase', 'Purchase (Order)'],
                  ['lead', 'Lead / Contact'],
                ] as const).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-zinc-200 hover:bg-zinc-50 cursor-pointer text-xs font-medium text-zinc-800"
                  >
                    <input
                      type="checkbox"
                      checked={settingsForm.events[key]}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          events: { ...s.events, [key]: e.target.checked },
                        }))
                      }
                      className="w-4 h-4 accent-emerald-600 cursor-pointer"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
              <div className="border-b border-zinc-100 pb-3">
                <h3 className="text-sm font-bold text-zinc-900">04. ROAS &amp; Profit Benchmarks</h3>
                <p className="text-xs text-zinc-500">Configure USD conversion &amp; margins for Meta Analysis</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">USD → BDT Rate (৳)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="50"
                    value={settingsForm.usdToBdtRate}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, usdToBdtRate: Number(e.target.value) || 122 }))}
                    className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">Estimated COGS (%)</label>
                  <input
                    type="number"
                    min="5"
                    max="95"
                    value={settingsForm.estimatedCogsPercent}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, estimatedCogsPercent: Number(e.target.value) || 55 }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">Target ROAS (x)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    value={settingsForm.targetRoas}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, targetRoas: Number(e.target.value) || 3 }))}
                    className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">Target CPA (৳)</label>
                  <input
                    type="number"
                    min="10"
                    value={settingsForm.targetCpaBdt}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, targetCpaBdt: Number(e.target.value) || 250 }))}
                    className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center gap-2 disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{savingSettings ? 'Saving Settings...' : 'Save Advanced Meta Pixel Settings'}</span>
            </button>
          </div>
        </form>
      )}

      {/* ======================================================= */}
      {/* TAB 3: LIVE EVENTS, CATALOG FEED & UTM BUILDER */}
      {/* ======================================================= */}
      {subTab === 'events' && (
        <div className="space-y-6">
          {/* Catalog Feed & Ad URL Builder */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">Meta Commerce Catalog Feed (CSV)</h3>
                  <p className="text-xs text-zinc-500">
                    Connect this live product feed in Meta Commerce Manager for Dynamic Product &amp; Advantage+ Catalog Ads.
                  </p>
                </div>
                <Database className="w-4 h-4 text-zinc-400 shrink-0" />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={catalogFeedUrl}
                  className="flex-1 px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-700"
                />
                <button
                  type="button"
                  onClick={() => copyText(catalogFeedUrl, 'catalog')}
                  className="px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'catalog' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'catalog' ? 'Copied' : 'Copy Feed URL'}</span>
                </button>
                <a
                  href={catalogFeedUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-2 bg-white border border-zinc-200 hover:bg-zinc-50 text-zinc-700 text-xs font-semibold rounded-lg flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open</span>
                </a>
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">Facebook Ad UTM Link Builder</h3>
                  <p className="text-xs text-zinc-500">Generate tracked ad destination links for exact Campaign ROAS attribution.</p>
                </div>
                <Zap className="w-4 h-4 text-zinc-400 shrink-0" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={utmLandingPath}
                  onChange={(e) => setUtmLandingPath(e.target.value)}
                  placeholder="/shop"
                  className="px-2.5 py-1.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                />
                <input
                  type="text"
                  value={utmCampaignName}
                  onChange={(e) => setUtmCampaignName(e.target.value)}
                  placeholder="utm_campaign"
                  className="px-2.5 py-1.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                />
                <input
                  type="text"
                  value={utmAdSetName}
                  onChange={(e) => setUtmAdSetName(e.target.value)}
                  placeholder="utm_content"
                  className="px-2.5 py-1.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={generatedUtmUrl}
                  className="flex-1 px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-700"
                />
                <button
                  type="button"
                  onClick={() => copyText(generatedUtmUrl, 'utm')}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'utm' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'utm' ? 'Copied' : 'Copy Ad URL'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Live Event Stream Table */}
          <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">Recent Pixel &amp; Conversions API Event Stream</h3>
                <p className="text-xs text-zinc-500">Real-time deduplication log (`event_id`), match quality, and Meta Graph API status</p>
              </div>
              <button
                type="button"
                onClick={handleClearLogs}
                className="px-3 py-1.5 text-xs font-semibold text-zinc-600 hover:text-rose-700 border border-zinc-200 rounded-lg cursor-pointer"
              >
                Clear Log
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-500">
                    <th className="pb-2 font-semibold">Time</th>
                    <th className="pb-2 font-semibold">Event</th>
                    <th className="pb-2 font-semibold">Channel</th>
                    <th className="pb-2 font-semibold">Value</th>
                    <th className="pb-2 font-semibold">EMQ</th>
                    <th className="pb-2 font-semibold">UTM / Order</th>
                    <th className="pb-2 font-semibold">CAPI Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 tabular-nums">
                  {(analytics?.recentEvents || []).length > 0 ? (
                    analytics!.recentEvents.map((ev: MetaPixelEventLog) => (
                      <tr key={ev.id} className="hover:bg-zinc-50">
                        <td className="py-2.5 pr-2 font-mono text-[11px] text-zinc-500 whitespace-nowrap">
                          {new Date(ev.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-2">
                          <div className="font-semibold text-zinc-900">{ev.eventName}</div>
                          <div className="text-[10px] font-mono text-zinc-400 truncate max-w-[160px]">{ev.eventId}</div>
                        </td>
                        <td className="py-2.5 pr-2 text-zinc-700 whitespace-nowrap">
                          {ev.source === 'browser+capi'
                            ? 'Browser + CAPI'
                            : ev.source === 'capi_only'
                            ? 'Server CAPI'
                            : 'Browser Pixel'}
                        </td>
                        <td className="py-2.5 pr-2 font-mono text-zinc-900">
                          {ev.value !== undefined && ev.value > 0 ? formatBdt(ev.value) : '—'}
                        </td>
                        <td className="py-2.5 pr-2 font-mono font-semibold text-zinc-800">{ev.matchScore}/10</td>
                        <td className="py-2.5 pr-2 text-zinc-600">
                          {ev.orderId || ev.utmCampaign || (ev.fbclid ? 'fbclid' : 'Direct')}
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`font-semibold ${
                              ev.capiStatus === 'sent'
                                ? 'text-emerald-700'
                                : ev.capiStatus === 'error'
                                ? 'text-rose-700'
                                : 'text-zinc-500'
                            }`}
                          >
                            {ev.capiStatus === 'sent'
                              ? 'Sent'
                              : ev.capiStatus === 'error'
                              ? `Error: ${ev.capiMessage || 'Failed'}`
                              : 'Skipped (No Token)'}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-zinc-400">
                        No Meta Pixel events recorded yet. Enable your Pixel ID in Advanced Settings or browse the storefront to generate live events.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
