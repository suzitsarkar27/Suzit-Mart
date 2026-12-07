import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  FileSearch,
  Gauge,
  Globe,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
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
import { initGoogleAnalytics } from '../utils/googleAnalytics';
import { GoogleAnalyticsSettings, GoogleTelemetryEventLog, GscQuerySnapshotEntry } from '../types';

interface GoogleAnalyticsViewProps {
  onNavigateSeoRedirects?: () => void;
}

type GaSubTab = 'overview' | 'gsc' | 'seo' | 'settings';
type RangeKey = '7d' | '14d' | '30d' | 'all';

const DEFAULT_GA_FORM: GoogleAnalyticsSettings = {
  enabled: false,
  measurementId: '',
  gtmContainerId: '',
  mpEnabled: true,
  mpApiSecret: '',
  hasMpApiSecret: false,
  mpApiSecretMasked: '',
  propertyId: '',
  debugMode: false,
  enhancedEcommerce: true,
  anonymizeIp: true,
  gscEnabled: true,
  gscVerificationCode: '',
  gscSiteUrl: '',
  canonicalBaseUrl: '',
  robotsMode: 'standard',
  customRobotsTxt: '',
  structuredDataProduct: true,
  structuredDataOrg: true,
  serviceAccountJson: '',
  hasServiceAccountJson: false,
  serviceAccountEmail: '',
  events: {
    pageView: true,
    viewItem: true,
    search: true,
    addToCart: true,
    beginCheckout: true,
    addPaymentInfo: true,
    purchase: true,
    generateLead: true,
    scrollDepth: true,
  },
  currency: 'BDT',
  targetConversionRate: 2.5,
  targetOrganicSharePct: 35,
};

function formatBdt(amount: number): string {
  return `৳${Math.round(amount || 0).toLocaleString('en-US')}`;
}

export const GoogleAnalyticsView: React.FC<GoogleAnalyticsViewProps> = ({ onNavigateSeoRedirects }) => {
  const [subTab, setSubTab] = useState<GaSubTab>('overview');
  const [range, setRange] = useState<RangeKey>('30d');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [report, setReport] = useState<Awaited<ReturnType<typeof api.getGoogleAnalyticsReport>> | null>(null);
  const [settingsForm, setSettingsForm] = useState<GoogleAnalyticsSettings>(DEFAULT_GA_FORM);
  const [secretInput, setSecretInput] = useState('');
  const [saJsonInput, setSaJsonInput] = useState('');
  const [showMpSecretEditor, setShowMpSecretEditor] = useState(false);
  const [showSaJsonEditor, setShowSaJsonEditor] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // Diagnostic MP Tester
  const [testEventName, setTestEventName] = useState('purchase');
  const [testingMp, setTestingMp] = useState(false);
  const [mpTestResult, setMpTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  // GSC Query Sync & CSV Importer
  const [syncingGsc, setSyncingGsc] = useState(false);
  const [showImportDrawer, setShowImportDrawer] = useState(false);
  const [csvImportText, setCsvImportText] = useState('');
  const [manualQuery, setManualQuery] = useState('');
  const [manualPage, setManualPage] = useState('/shop');
  const [manualClicks, setManualClicks] = useState('');
  const [manualImpressions, setManualImpressions] = useState('');
  const [manualPosition, setManualPosition] = useState('');
  const [importingGsc, setImportingGsc] = useState(false);
  const [gscFilter, setGscFilter] = useState('');

  // Technical SEO Filters
  const [seoStatusFilter, setSeoStatusFilter] = useState<'all' | 'critical' | 'warning' | 'healthy'>('all');
  const [seoTypeFilter, setSeoTypeFilter] = useState<'all' | 'Product' | 'Category' | 'Blog' | 'Page'>('all');
  const [seoSearch, setSeoSearch] = useState('');
  const [sitemapCheck, setSitemapCheck] = useState<{
    sitemapUrl: string;
    robotsUrl: string;
    totalUrls: number;
    robotsMode: string;
  } | null>(null);
  const [verifyingSitemap, setVerifyingSitemap] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4500);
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
      const [settingsRes, reportRes] = await Promise.all([
        api.getGoogleAnalyticsSettings(),
        api.getGoogleAnalyticsReport(range),
      ]);
      if (settingsRes?.settings) {
        setSettingsForm({
          ...DEFAULT_GA_FORM,
          ...settingsRes.settings,
          events: {
            ...DEFAULT_GA_FORM.events,
            ...(settingsRes.settings.events || {}),
          },
        });
        setSecretInput('');
        setSaJsonInput('');
      }
      if (reportRes) {
        setReport(reportRes);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load Google Analytics & Search Console telemetry.');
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
      const payload: Partial<GoogleAnalyticsSettings> = { ...settingsForm };
      if (secretInput.trim()) {
        payload.mpApiSecret = secretInput.trim();
      } else {
        delete payload.mpApiSecret;
      }
      if (saJsonInput.trim()) {
        payload.serviceAccountJson = saJsonInput.trim();
      } else {
        delete payload.serviceAccountJson;
      }

      const res = await api.updateGoogleAnalyticsSettings(payload);
      if (res?.settings) {
        setSettingsForm({
          ...DEFAULT_GA_FORM,
          ...res.settings,
          events: {
            ...DEFAULT_GA_FORM.events,
            ...(res.settings.events || {}),
          },
        });
        setSecretInput('');
        setSaJsonInput('');
        setShowMpSecretEditor(false);
        setShowSaJsonEditor(false);
      }
      flashNotice('Google Analytics 4 & Search Console settings saved and applied.');
      initGoogleAnalytics(true).catch(() => {});
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to save Google settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestMp = async () => {
    setTestingMp(true);
    setMpTestResult(null);
    try {
      const res = await api.testGoogleMeasurementProtocol(testEventName);
      setMpTestResult({
        ok: true,
        message: res.message || 'GA4 Measurement Protocol debug check passed.',
      });
      await loadAll();
    } catch (err: any) {
      setMpTestResult({
        ok: false,
        message: err?.message || 'GA4 Measurement Protocol test failed.',
      });
    } finally {
      setTestingMp(false);
    }
  };

  const handleSyncGoogleApi = async () => {
    setSyncingGsc(true);
    setError(null);
    try {
      const res = await api.syncGoogleSearchConsole(settingsForm.gscSiteUrl);
      flashNotice(res.message || 'Synced live Google Search Console query performance.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Search Console API sync failed.');
    } finally {
      setSyncingGsc(false);
    }
  };

  const handleImportGsc = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportingGsc(true);
    setError(null);
    try {
      if (csvImportText.trim()) {
        const res = await api.importGscQueries({ csvText: csvImportText });
        flashNotice(`Imported ${res.importedCount} Search Console query rows.`);
        setCsvImportText('');
      } else if (manualQuery.trim()) {
        const clicks = Math.max(0, Number(manualClicks) || 0);
        const imps = Math.max(0, Number(manualImpressions) || 0);
        const ctr = imps > 0 ? Number(((clicks / imps) * 100).toFixed(2)) : 0;
        const pos = Math.max(1, Number(manualPosition) || 1);
        await api.importGscQueries({
          rows: [
            {
              query: manualQuery.trim(),
              page: manualPage.trim() || '/',
              clicks,
              impressions: imps,
              ctr,
              position: pos,
              device: 'ALL',
            },
          ],
        });
        flashNotice(`Logged Search Console keyword "${manualQuery.trim()}".`);
        setManualQuery('');
        setManualClicks('');
        setManualImpressions('');
        setManualPosition('');
      } else {
        setError('Paste Search Console CSV data or enter a search query row.');
        setImportingGsc(false);
        return;
      }
      setShowImportDrawer(false);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to import Search Console data.');
    } finally {
      setImportingGsc(false);
    }
  };

  const handleVerifySitemap = async () => {
    setVerifyingSitemap(true);
    setError(null);
    try {
      const res = await api.verifyGoogleSitemap();
      setSitemapCheck(res);
      flashNotice(`Sitemap verified cleanly (${res.totalUrls} indexable URLs ready for Googlebot).`);
    } catch (err: any) {
      setError(err?.message || 'Failed to verify sitemap.');
    } finally {
      setVerifyingSitemap(false);
    }
  };

  const handleClearTelemetry = async () => {
    try {
      await api.clearGoogleTelemetryLogs();
      flashNotice('Google Analytics telemetry log cleared.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to clear telemetry log.');
    }
  };

  const handleClearGscQueries = async () => {
    try {
      await api.clearGscQueries();
      flashNotice('Search Console query table cleared.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to clear Search Console queries.');
    }
  };

  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const baseDomain = settingsForm.canonicalBaseUrl || originUrl;
  const sitemapUrl = `${baseDomain}/sitemap.xml`;
  const robotsUrl = `${baseDomain}/robots.txt`;

  const filteredGscQueries = useMemo(() => {
    const list = report?.gscQueries || [];
    const q = gscFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) => item.query.toLowerCase().includes(q) || item.page.toLowerCase().includes(q)
    );
  }, [report?.gscQueries, gscFilter]);

  const filteredAuditItems = useMemo(() => {
    const items = report?.seoAudit?.items || [];
    const q = seoSearch.trim().toLowerCase();
    return items.filter((it) => {
      if (seoStatusFilter !== 'all' && it.status !== seoStatusFilter) return false;
      if (seoTypeFilter !== 'all' && it.type !== seoTypeFilter) return false;
      if (q && !it.name.toLowerCase().includes(q) && !it.path.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [report?.seoAudit?.items, seoStatusFilter, seoTypeFilter, seoSearch]);

  const summary = report?.summary;
  const devicesTotal =
    (report?.devices?.mobile || 0) + (report?.devices?.desktop || 0) + (report?.devices?.tablet || 0);

  return (
    <div className="space-y-6">
      {/* Header & Top Navigation Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-zinc-900">
            Google Analytics 4 &amp; Search Console
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <span>
              GA4 ID:{' '}
              <strong className="font-mono text-zinc-800">
                {settingsForm.measurementId || 'Not configured'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                settingsForm.enabled && settingsForm.measurementId
                  ? 'text-emerald-700 font-semibold'
                  : 'text-amber-700 font-semibold'
              }
            >
              {settingsForm.enabled && settingsForm.measurementId ? 'GA4 Tag Active' : 'GA4 Paused'}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                settingsForm.gscVerificationCode ? 'text-emerald-700 font-semibold' : 'text-zinc-500'
              }
            >
              {settingsForm.gscVerificationCode ? 'Search Console Verified Tag Ready' : 'GSC Meta Tag Unset'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg border border-zinc-200">
            <button
              type="button"
              onClick={() => setSubTab('overview')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'overview'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>GA4 Overview</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('gsc')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'gsc'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search Console</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('seo')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'seo'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <FileSearch className="w-3.5 h-3.5" />
              <span>Technical SEO Audit</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('settings')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'settings'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>GA4 &amp; GSC Settings</span>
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

      {!loading && (!settingsForm.enabled || !settingsForm.measurementId) && subTab !== 'settings' && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-amber-950">
              Google Analytics 4 Property Tag Is Not Connected Yet
            </p>
            <p className="text-xs text-amber-800">
              Internal first-party tracking and Search Console SEO auditing are already running. Add your GA4 Measurement ID (G-...) and Search Console verification code to stream events directly to Google.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSubTab('settings')}
            className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            Configure GA4 &amp; GSC →
          </button>
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 1: GA4 TRAFFIC, REVENUE & E-COMMERCE FUNNEL */}
      {/* ======================================================= */}
      {subTab === 'overview' && (
        <div className="space-y-6">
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

            <div className="text-xs text-zinc-500 tabular-nums">
              Indexable URLs:{' '}
              <strong className="text-zinc-800">{summary?.totalIndexableUrls || 0}</strong>
              <span aria-hidden="true"> · </span>
              GA4 MP Delivered:{' '}
              <strong className="text-zinc-800">{summary?.mpSentCount || 0}</strong>
            </div>
          </div>

          {/* 4 Primary GA4 + GSC KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Sessions &amp; Active Users</span>
                <Activity className="w-4 h-4 text-zinc-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-zinc-900 font-mono tabular-nums">
                  {(summary?.totalSessions || 0).toLocaleString()}
                </span>
                <span className="text-xs text-zinc-500 tabular-nums">
                  {summary?.activeUsers || 0} users
                </span>
              </div>
              <div className="mt-2 text-xs text-zinc-500 tabular-nums">
                Engaged {summary?.engagementRate || 0}% · Bounce {summary?.bounceRate || 0}%
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Store Revenue &amp; Conv Rate</span>
                <BarChart3 className="w-4 h-4 text-zinc-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-zinc-900 font-mono tabular-nums">
                  {formatBdt(summary?.totalRevenue || 0)}
                </span>
                <span className="text-xs text-emerald-700 font-semibold tabular-nums">
                  {summary?.ecommerceConversionRate || 0}% CR
                </span>
              </div>
              <div className="mt-2 text-xs text-zinc-500 tabular-nums">
                {summary?.totalOrders || 0} orders · Organic Share {summary?.organicSharePct || 0}%
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Google Search Clicks</span>
                <Globe className="w-4 h-4 text-zinc-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-zinc-900 font-mono tabular-nums">
                  {(summary?.gscTotalClicks || 0).toLocaleString()}
                </span>
                <span className="text-xs text-zinc-500 tabular-nums">
                  {summary?.gscAvgCtr || 0}% CTR
                </span>
              </div>
              <div className="mt-2 text-xs text-zinc-500 tabular-nums">
                {(summary?.gscTotalImpressions || 0).toLocaleString()} impr · Avg Pos{' '}
                {summary?.gscAvgPosition ? `#${summary.gscAvgPosition}` : '—'}
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Core Web Vitals &amp; SEO</span>
                <Gauge className="w-4 h-4 text-zinc-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-zinc-900 font-mono tabular-nums">
                  {summary?.avgLcpMs ? `${(summary.avgLcpMs / 1000).toFixed(2)}s` : '—'}
                </span>
                <span className="text-xs text-emerald-700 font-semibold tabular-nums">
                  SEO {summary?.seoScore || 0}/100
                </span>
              </div>
              <div className="mt-2 text-xs text-zinc-500 tabular-nums">
                LCP {summary?.avgLcpMs ? `${summary.avgLcpMs}ms` : 'N/A'} · CLS{' '}
                {summary?.avgClsScore !== null && summary?.avgClsScore !== undefined
                  ? summary.avgClsScore
                  : 'N/A'}
              </div>
            </div>
          </div>

          {/* Chart + Funnel Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    Daily Traffic Sessions &amp; Organic Demand
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Total storefront sessions compared with pageviews &amp; organic search arrivals
                  </p>
                </div>
                <div className="text-xs text-zinc-500 tabular-nums">
                  Pageviews: <strong className="text-zinc-900">{summary?.pageviewCount || 0}</strong>
                </div>
              </div>

              <div className="h-72 w-full">
                {report?.dailySeries && report.dailySeries.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={report.dailySeries}
                      margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#71717a' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#71717a' }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="pageviews"
                        name="Pageviews"
                        stroke="#2563eb"
                        fill="#3b82f6"
                        fillOpacity={0.12}
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="sessions"
                        name="Sessions"
                        stroke="#059669"
                        fill="#10b981"
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="organicSessions"
                        name="Organic Search"
                        stroke="#d97706"
                        fill="#f59e0b"
                        fillOpacity={0.1}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-zinc-400">
                    Browse the storefront or enable GA4 to populate daily traffic graphs.
                  </div>
                )}
              </div>
            </div>

            {/* GA4 E-Commerce Funnel & Device Split */}
            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">GA4 E-Commerce Funnel</h3>
                <p className="text-xs text-zinc-500">User progression from landing view to order</p>
              </div>

              <div className="space-y-3">
                {(report?.funnel || []).map((step, idx) => {
                  const maxCount = Math.max(1, ...(report?.funnel || []).map((f) => f.count));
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

              <div className="pt-3 border-t border-zinc-100 space-y-1.5 text-xs text-zinc-600">
                <div className="font-semibold text-zinc-800">Device Split (Events)</div>
                <div className="flex justify-between tabular-nums">
                  <span>Mobile</span>
                  <strong className="font-mono text-zinc-900">
                    {devicesTotal > 0
                      ? `${Math.round(((report?.devices?.mobile || 0) / devicesTotal) * 100)}%`
                      : '0%'}{' '}
                    ({report?.devices?.mobile || 0})
                  </strong>
                </div>
                <div className="flex justify-between tabular-nums">
                  <span>Desktop</span>
                  <strong className="font-mono text-zinc-900">
                    {devicesTotal > 0
                      ? `${Math.round(((report?.devices?.desktop || 0) / devicesTotal) * 100)}%`
                      : '0%'}{' '}
                    ({report?.devices?.desktop || 0})
                  </strong>
                </div>
                <div className="flex justify-between tabular-nums">
                  <span>Tablet</span>
                  <strong className="font-mono text-zinc-900">
                    {devicesTotal > 0
                      ? `${Math.round(((report?.devices?.tablet || 0) / devicesTotal) * 100)}%`
                      : '0%'}{' '}
                    ({report?.devices?.tablet || 0})
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* Channels & Top Landing Pages */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">Default Channel Grouping</h3>
                <p className="text-xs text-zinc-500">
                  Sessions, conversion rate &amp; revenue grouped by Google / Organic / Paid / Direct
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 text-zinc-500">
                      <th className="pb-2 font-semibold">Channel</th>
                      <th className="pb-2 font-semibold text-right">Sessions</th>
                      <th className="pb-2 font-semibold text-right">Orders</th>
                      <th className="pb-2 font-semibold text-right">Conv %</th>
                      <th className="pb-2 font-semibold text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 tabular-nums">
                    {(report?.channels || []).length > 0 ? (
                      report!.channels.map((ch) => (
                        <tr key={ch.channel} className="hover:bg-zinc-50">
                          <td className="py-2.5 pr-2 font-semibold text-zinc-900">{ch.channel}</td>
                          <td className="py-2.5 text-right font-mono">{ch.sessions}</td>
                          <td className="py-2.5 text-right font-mono">{ch.conversions}</td>
                          <td className="py-2.5 text-right font-mono text-zinc-600">{ch.convRate}%</td>
                          <td className="py-2.5 text-right font-mono font-semibold text-zinc-900">
                            {formatBdt(ch.revenue)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-zinc-400">
                          No channel attribution data recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">Top Landing Pages &amp; Speed</h3>
                <p className="text-xs text-zinc-500">
                  Most visited storefront paths, organic views, LCP speed &amp; Search Console clicks
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 text-zinc-500">
                      <th className="pb-2 font-semibold">Page Path</th>
                      <th className="pb-2 font-semibold text-right">Views</th>
                      <th className="pb-2 font-semibold text-right">LCP</th>
                      <th className="pb-2 font-semibold text-right">GSC Clicks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 tabular-nums">
                    {(report?.topPages || []).length > 0 ? (
                      report!.topPages.map((pg) => (
                        <tr key={pg.path} className="hover:bg-zinc-50">
                          <td className="py-2.5 pr-2">
                            <div className="font-mono font-semibold text-zinc-900 truncate max-w-[200px]">
                              {pg.path}
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate max-w-[200px]">
                              {pg.title}
                            </div>
                          </td>
                          <td className="py-2.5 text-right font-mono">
                            {pg.views}
                            {pg.organicViews > 0 && (
                              <span className="text-zinc-400"> ({pg.organicViews} org)</span>
                            )}
                          </td>
                          <td className="py-2.5 text-right font-mono text-zinc-600">
                            {pg.avgLcpMs ? `${(pg.avgLcpMs / 1000).toFixed(2)}s` : '—'}
                          </td>
                          <td className="py-2.5 text-right font-mono font-semibold text-zinc-900">
                            {pg.gscClicks > 0 ? pg.gscClicks : '—'}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-zinc-400">
                          Visit storefront pages to populate landing page speed and view metrics.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 2: GOOGLE SEARCH CONSOLE QUERIES & SEARCH INTENT */}
      {/* ======================================================= */}
      {subTab === 'gsc' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-zinc-500">
              {settingsForm.lastGoogleSyncAt
                ? `Last Search Console API Sync: ${new Date(settingsForm.lastGoogleSyncAt).toLocaleString()}`
                : 'Sync automatically with Google Search Console API or import exported GSC CSV rows'}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowImportDrawer((v) => !v)}
                className="px-3.5 py-2 bg-white border border-zinc-200 hover:bg-zinc-50 text-zinc-800 text-xs font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import GSC CSV / Add Keyword</span>
              </button>
              <button
                type="button"
                onClick={handleSyncGoogleApi}
                disabled={syncingGsc}
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingGsc ? 'animate-spin' : ''}`} />
                <span>{syncingGsc ? 'Syncing Search Console...' : 'Sync Live Search Console API'}</span>
              </button>
            </div>
          </div>

          {/* Search Console 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs text-zinc-500">Total Search Clicks</div>
              <div className="mt-2 text-2xl font-bold font-mono text-zinc-900 tabular-nums">
                {(summary?.gscTotalClicks || 0).toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-zinc-500">Google Search organic clicks</div>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs text-zinc-500">Total Search Impressions</div>
              <div className="mt-2 text-2xl font-bold font-mono text-zinc-900 tabular-nums">
                {(summary?.gscTotalImpressions || 0).toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-zinc-500">Appearances in Google SERPs</div>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs text-zinc-500">Average Click-Through Rate</div>
              <div className="mt-2 text-2xl font-bold font-mono text-zinc-900 tabular-nums">
                {summary?.gscAvgCtr || 0}%
              </div>
              <div className="mt-1 text-xs text-zinc-500">Clicks / Impressions ratio</div>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs text-zinc-500">Average Search Position</div>
              <div className="mt-2 text-2xl font-bold font-mono text-zinc-900 tabular-nums">
                {summary?.gscAvgPosition ? `#${summary.gscAvgPosition}` : '—'}
              </div>
              <div className="mt-1 text-xs text-zinc-500">Mean ranking across tracked keywords</div>
            </div>
          </div>

          {/* Inline Import Search Console CSV / Manual Keyword Form */}
          {showImportDrawer && (
            <form
              onSubmit={handleImportGsc}
              className="bg-zinc-50 border border-zinc-200 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    Import Search Console Export (CSV) or Add Ranked Keyword
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Paste rows from Google Search Console → Performance → Export CSV (`Top queries, Clicks, Impressions, CTR, Position, Page`), or add a keyword manually.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowImportDrawer(false)}
                  className="text-xs font-semibold text-zinc-500 hover:text-zinc-900 cursor-pointer"
                >
                  Close
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                    Paste Search Console CSV Rows
                  </label>
                  <textarea
                    rows={4}
                    value={csvImportText}
                    onChange={(e) => setCsvImportText(e.target.value)}
                    placeholder={`Top queries,Clicks,Impressions,CTR,Position,Page\niphone 16 pro max price bd,145,2800,5.18,3.2,/product/iphone-16-pro-max`}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-zinc-200 rounded-lg"
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="text-[11px] font-semibold text-zinc-700">
                    Or Log Single Keyword Snapshot
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={manualQuery}
                      onChange={(e) => setManualQuery(e.target.value)}
                      placeholder="Keyword query"
                      className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
                    />
                    <input
                      type="text"
                      value={manualPage}
                      onChange={(e) => setManualPage(e.target.value)}
                      placeholder="/shop"
                      className="px-3 py-2 text-xs font-mono bg-white border border-zinc-200 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="number"
                      min="0"
                      value={manualClicks}
                      onChange={(e) => setManualClicks(e.target.value)}
                      placeholder="Clicks"
                      className="px-3 py-2 text-xs font-mono bg-white border border-zinc-200 rounded-lg"
                    />
                    <input
                      type="number"
                      min="0"
                      value={manualImpressions}
                      onChange={(e) => setManualImpressions(e.target.value)}
                      placeholder="Impressions"
                      className="px-3 py-2 text-xs font-mono bg-white border border-zinc-200 rounded-lg"
                    />
                    <input
                      type="number"
                      step="0.1"
                      min="1"
                      value={manualPosition}
                      onChange={(e) => setManualPosition(e.target.value)}
                      placeholder="Avg Pos"
                      className="px-3 py-2 text-xs font-mono bg-white border border-zinc-200 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={importingGsc}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {importingGsc ? 'Importing...' : 'Save Search Console Data'}
                </button>
              </div>
            </form>
          )}

          {/* GSC Search Queries + Storefront Search Terms */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">Google Search Console Top Queries</h3>
                  <p className="text-xs text-zinc-500">Keywords driving impressions and organic clicks to SuzitMart</p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={gscFilter}
                    onChange={(e) => setGscFilter(e.target.value)}
                    placeholder="Filter queries or URL..."
                    className="px-3 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                  {(report?.gscQueries || []).length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearGscQueries}
                      className="p-1.5 text-zinc-400 hover:text-rose-600 border border-zinc-200 rounded-lg cursor-pointer"
                      title="Clear Query Snapshots"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 text-zinc-500">
                      <th className="pb-2 font-semibold">Search Query</th>
                      <th className="pb-2 font-semibold">Landing Path</th>
                      <th className="pb-2 font-semibold text-right">Clicks</th>
                      <th className="pb-2 font-semibold text-right">Impr</th>
                      <th className="pb-2 font-semibold text-right">CTR</th>
                      <th className="pb-2 font-semibold text-right">Pos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 tabular-nums">
                    {filteredGscQueries.length > 0 ? (
                      filteredGscQueries.map((row: GscQuerySnapshotEntry) => (
                        <tr key={row.id} className="hover:bg-zinc-50">
                          <td className="py-2.5 pr-2 font-semibold text-zinc-900">{row.query}</td>
                          <td className="py-2.5 pr-2 font-mono text-[11px] text-zinc-500 truncate max-w-[160px]">
                            {row.page}
                          </td>
                          <td className="py-2.5 text-right font-mono font-semibold text-zinc-900">
                            {row.clicks.toLocaleString()}
                          </td>
                          <td className="py-2.5 text-right font-mono text-zinc-600">
                            {row.impressions.toLocaleString()}
                          </td>
                          <td className="py-2.5 text-right font-mono text-emerald-700">{row.ctr}%</td>
                          <td className="py-2.5 text-right font-mono font-semibold text-zinc-800">
                            #{row.position}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-zinc-400">
                          No Search Console queries synced yet. Click &ldquo;Sync Live Search Console API&rdquo; (with Service Account) or &ldquo;Import GSC CSV&rdquo;.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Real On-Site Customer Search Intent */}
            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">Storefront Search Keywords</h3>
                <p className="text-xs text-zinc-500">
                  Live `view_search_results` terms typed by shoppers inside SuzitMart
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 text-zinc-500">
                      <th className="pb-2 font-semibold">Keyword</th>
                      <th className="pb-2 font-semibold text-right">Searches</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 tabular-nums">
                    {(report?.topSearchTerms || []).length > 0 ? (
                      report!.topSearchTerms.map((t) => (
                        <tr key={t.term} className="hover:bg-zinc-50">
                          <td className="py-2 font-medium text-zinc-900">{t.term}</td>
                          <td className="py-2 text-right font-mono font-semibold text-zinc-800">
                            {t.searches}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={2} className="py-8 text-center text-zinc-400">
                          Shoppers searching in the navbar or catalog will populate keyword demand here automatically.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 3: TECHNICAL SEO, SITEMAP & INDEXABILITY AUDIT */}
      {/* ======================================================= */}
      {subTab === 'seo' && (
        <div className="space-y-6">
          {/* Technical SEO Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs text-zinc-500">Technical SEO Health Score</div>
              <div className="mt-2 text-2xl font-bold font-mono text-zinc-900 tabular-nums">
                {report?.seoAudit?.score || 0}/100
              </div>
              <div className="mt-1 text-xs text-zinc-500 tabular-nums">
                {report?.seoAudit?.healthyCount || 0} healthy · {report?.seoAudit?.warningCount || 0} warnings ·{' '}
                {report?.seoAudit?.criticalCount || 0} critical
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs text-zinc-500">Indexable Sitemap URLs</div>
              <div className="mt-2 text-2xl font-bold font-mono text-zinc-900 tabular-nums">
                {summary?.totalIndexableUrls || 0}
              </div>
              <div className="mt-1 text-xs text-zinc-500">
                Products, categories, brands, blogs &amp; pages
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs text-zinc-500">Schema JSON-LD &amp; Redirects</div>
              <div className="mt-2 text-2xl font-bold font-mono text-zinc-900 tabular-nums">
                {settingsForm.structuredDataProduct ? 'Enabled' : 'Paused'}
              </div>
              <div className="mt-1 text-xs text-zinc-500 tabular-nums">
                {report?.seoAudit?.redirectsCount || 0} active 301/302 redirect rules
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5 flex flex-col justify-between">
              <div className="text-xs text-zinc-500">Googlebot Crawl Check</div>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleVerifySitemap}
                  disabled={verifyingSitemap}
                  className="px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {verifyingSitemap ? 'Checking...' : 'Verify Sitemap & Robots'}
                </button>
                {onNavigateSeoRedirects && (
                  <button
                    type="button"
                    onClick={onNavigateSeoRedirects}
                    className="px-3 py-2 bg-white border border-zinc-200 hover:bg-zinc-50 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Redirects
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Sitemap & Robots.txt Endpoints */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">XML Sitemap for Search Console</h3>
                  <p className="text-xs text-zinc-500">
                    Submit this URL under Google Search Console → Indexing → Sitemaps
                  </p>
                </div>
                <Database className="w-4 h-4 text-zinc-400" />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={sitemapUrl}
                  className="flex-1 px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-700"
                />
                <button
                  type="button"
                  onClick={() => copyText(sitemapUrl, 'sitemap')}
                  className="px-3 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'sitemap' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'sitemap' ? 'Copied' : 'Copy'}</span>
                </button>
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-2 bg-white border border-zinc-200 hover:bg-zinc-50 text-zinc-700 text-xs font-semibold rounded-lg flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open</span>
                </a>
              </div>
              {sitemapCheck && (
                <div className="text-[11px] font-mono text-emerald-700">
                  Verified: {sitemapCheck.totalUrls} URLs live · robots mode: {sitemapCheck.robotsMode}
                </div>
              )}
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">Live Robots.txt Directives</h3>
                  <p className="text-xs text-zinc-500">
                    Controls search crawler access (`/admin`, `/cart`, `/checkout`, `/api/` blocked automatically)
                  </p>
                </div>
                <ShieldCheck className="w-4 h-4 text-zinc-400" />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={robotsUrl}
                  className="flex-1 px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-700"
                />
                <button
                  type="button"
                  onClick={() => copyText(robotsUrl, 'robots')}
                  className="px-3 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'robots' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'robots' ? 'Copied' : 'Copy'}</span>
                </button>
                <a
                  href="/robots.txt"
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-2 bg-white border border-zinc-200 hover:bg-zinc-50 text-zinc-700 text-xs font-semibold rounded-lg flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open</span>
                </a>
              </div>
            </div>
          </div>

          {/* Per-URL On-Page SEO Audit Table */}
          <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">
                  Per-URL SEO &amp; Indexing Diagnostics ({filteredAuditItems.length} URLs)
                </h3>
                <p className="text-xs text-zinc-500">
                  Audit Meta Title lengths, Meta Descriptions, OG Images &amp; Rich Snippet Schema across every page
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={seoSearch}
                  onChange={(e) => setSeoSearch(e.target.value)}
                  placeholder="Search URL or title..."
                  className="px-3 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg"
                />
                <select
                  value={seoTypeFilter}
                  onChange={(e) => setSeoTypeFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-lg cursor-pointer"
                >
                  <option value="all">All Types</option>
                  <option value="Product">Products</option>
                  <option value="Category">Categories</option>
                  <option value="Blog">Blog Posts</option>
                  <option value="Page">CMS Pages</option>
                </select>
                <select
                  value={seoStatusFilter}
                  onChange={(e) => setSeoStatusFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-lg cursor-pointer"
                >
                  <option value="all">All Statuses</option>
                  <option value="critical">Critical</option>
                  <option value="warning">Warnings</option>
                  <option value="healthy">Healthy</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-500">
                    <th className="pb-2 font-semibold">Page / Resource</th>
                    <th className="pb-2 font-semibold">Type</th>
                    <th className="pb-2 font-semibold text-right">Title Len</th>
                    <th className="pb-2 font-semibold text-right">Desc Len</th>
                    <th className="pb-2 font-semibold">OG / Schema</th>
                    <th className="pb-2 font-semibold">Audit Diagnostics</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 tabular-nums">
                  {filteredAuditItems.length > 0 ? (
                    filteredAuditItems.map((it) => (
                      <tr key={`${it.type}-${it.path}`} className="hover:bg-zinc-50">
                        <td className="py-2.5 pr-2">
                          <div className="font-semibold text-zinc-900 truncate max-w-[200px]">{it.name}</div>
                          <div className="text-[11px] font-mono text-zinc-400 truncate max-w-[200px]">
                            {it.path}
                          </div>
                        </td>
                        <td className="py-2.5 pr-2 text-zinc-700">{it.type}</td>
                        <td className="py-2.5 text-right font-mono">{it.titleLength} ch</td>
                        <td className="py-2.5 text-right font-mono">{it.descriptionLength} ch</td>
                        <td className="py-2.5 pr-2 text-[11px] text-zinc-600 whitespace-nowrap">
                          {it.hasOgImage ? 'OG OK' : 'No OG'} · {it.hasSchema ? 'JSON-LD' : 'No Schema'}
                        </td>
                        <td className="py-2.5">
                          {it.status === 'healthy' ? (
                            <span className="font-semibold text-emerald-700">Indexable · Optimal</span>
                          ) : (
                            <div
                              className={`text-[11px] font-semibold ${
                                it.status === 'critical' ? 'text-rose-700' : 'text-amber-700'
                              }`}
                            >
                              {it.issues.join(' · ')}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-zinc-400">
                        No URLs match the current filter criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 4: ADVANCED GA4, SEARCH CONSOLE & MP SETTINGS */}
      {/* ======================================================= */}
      {subTab === 'settings' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveSettings} className="space-y-6">
            {/* 01. GA4 & Measurement Protocol */}
            <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-4">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    01. Google Analytics 4 (GA4) &amp; Measurement Protocol
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Loads Google tag (`gtag.js`), optional Google Tag Manager, and server-side Measurement Protocol v2 events.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={settingsForm.enabled}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, enabled: e.target.checked }))}
                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-zinc-900">Enable Google Analytics 4</span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">
                    GA4 Measurement ID
                  </label>
                  <input
                    type="text"
                    value={settingsForm.measurementId}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, measurementId: e.target.value.trim().toUpperCase() }))
                    }
                    placeholder="G-XXXXXXXXXX"
                    className="w-full px-3.5 py-2.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">
                    Google Tag Manager ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={settingsForm.gtmContainerId}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, gtmContainerId: e.target.value.trim().toUpperCase() }))
                    }
                    placeholder="GTM-XXXXXXX"
                    className="w-full px-3.5 py-2.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-zinc-800">
                      GA4 Measurement Protocol API Secret (Server-Side)
                    </label>
                    <div className="flex items-center gap-2">
                      {settingsForm.mpVerified && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          Verified
                        </span>
                      )}
                      {settingsForm.hasMpApiSecret && (
                        <span className="text-[11px] font-mono text-emerald-700">
                          Saved: {settingsForm.mpApiSecretMasked}
                        </span>
                      )}
                    </div>
                  </div>
                  {settingsForm.hasMpApiSecret && !showMpSecretEditor ? (
                    <div className="px-3.5 py-2 bg-emerald-50/70 border border-emerald-200 rounded-lg flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-emerald-900 truncate">
                        {settingsForm.mpVerified ? '✓ API Secret Saved & Verified' : '✓ API Secret Saved'} ({settingsForm.mpApiSecretMasked || '••••'})
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowMpSecretEditor(true)}
                        className="px-2.5 py-1 bg-white hover:bg-zinc-50 border border-emerald-300 text-emerald-900 rounded text-[11px] font-semibold cursor-pointer shrink-0"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <input
                        type="password"
                        value={secretInput}
                        onChange={(e) => setSecretInput(e.target.value)}
                        placeholder={
                          settingsForm.hasMpApiSecret
                            ? 'Leave blank to keep existing API Secret, or paste new one'
                            : 'Create in GA4 Admin → Data Streams → Measurement Protocol API secrets'
                        }
                        className="w-full px-3.5 py-2.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
                      />
                      {settingsForm.hasMpApiSecret && (
                        <button
                          type="button"
                          onClick={() => {
                            setSecretInput('');
                            setShowMpSecretEditor(false);
                          }}
                          className="text-[11px] font-semibold text-zinc-500 hover:text-zinc-800 cursor-pointer"
                        >
                          Cancel change (keep saved secret)
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">
                    GA4 Numeric Property ID (Optional for Data API)
                  </label>
                  <input
                    type="text"
                    value={settingsForm.propertyId}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, propertyId: e.target.value.replace(/\D/g, '') }))
                    }
                    placeholder="e.g. 429183910"
                    className="w-full px-3.5 py-2.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                {[
                  { key: 'mpEnabled' as const, label: 'Server Measurement Protocol' },
                  { key: 'enhancedEcommerce' as const, label: 'Enhanced E-Commerce Items' },
                  { key: 'debugMode' as const, label: 'GA4 DebugView Mode' },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border border-zinc-200 hover:bg-zinc-50 cursor-pointer text-xs font-semibold text-zinc-800"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(settingsForm[opt.key])}
                      onChange={(e) => setSettingsForm((s) => ({ ...s, [opt.key]: e.target.checked }))}
                      className="w-4 h-4 accent-emerald-600 cursor-pointer"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>

              {/* Diagnostic MP Debug Test */}
              <div className="pt-4 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-zinc-600">
                  {settingsForm.mpVerified ? (
                    <span className="text-emerald-800 font-semibold">
                      ✓ GA4 Measurement Protocol Verified
                      {settingsForm.mpVerifiedAt ? ` (${new Date(settingsForm.mpVerifiedAt).toLocaleString()})` : ''}
                    </span>
                  ) : (
                    <>
                      <strong>Verify GA4 Measurement Protocol:</strong> Validate payload structure directly against Google&apos;s `/debug/mp/collect` server.
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={testEventName}
                    onChange={(e) => setTestEventName(e.target.value)}
                    className="px-3 py-2 text-xs font-semibold bg-zinc-50 border border-zinc-200 rounded-lg cursor-pointer"
                  >
                    <option value="purchase">purchase</option>
                    <option value="view_item">view_item</option>
                    <option value="add_to_cart">add_to_cart</option>
                    <option value="begin_checkout">begin_checkout</option>
                    <option value="page_view">page_view</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleTestMp}
                    disabled={testingMp}
                    className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 ${
                      settingsForm.mpVerified
                        ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-blue-700 hover:bg-blue-800 text-white'
                    }`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{testingMp ? 'Validating...' : settingsForm.mpVerified ? 'Re-verify GA4 MP' : 'Validate GA4 MP'}</span>
                  </button>
                </div>
              </div>

              {mpTestResult && (
                <div
                  className={`p-3 rounded-lg border text-xs ${
                    mpTestResult.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  <strong>{mpTestResult.ok ? 'GA4 MP Validated' : 'Validation Notice'}: </strong>
                  {mpTestResult.message}
                </div>
              )}
            </div>

            {/* 02. Google Search Console Verification, Robots & Schema */}
            <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
              <div className="border-b border-zinc-100 pb-4">
                <h3 className="text-sm font-bold text-zinc-900">
                  02. Google Search Console Verification, Robots.txt &amp; Structured Data
                </h3>
                <p className="text-xs text-zinc-500">
                  Injects `google-site-verification` meta tag automatically and controls live `/robots.txt` &amp; JSON-LD schema.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">
                    Search Console HTML Verification Code
                  </label>
                  <input
                    type="text"
                    value={settingsForm.gscVerificationCode}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, gscVerificationCode: e.target.value.trim() }))
                    }
                    placeholder="Paste verification content token (or full <meta> tag)"
                    className="w-full px-3.5 py-2.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">
                    Search Console Property URL
                  </label>
                  <input
                    type="text"
                    value={settingsForm.gscSiteUrl}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, gscSiteUrl: e.target.value.trim() }))}
                    placeholder="https://suzitmart.com/ or sc-domain:suzitmart.com"
                    className="w-full px-3.5 py-2.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">
                    Canonical Domain Base URL (for Sitemap &amp; Canonical)
                  </label>
                  <input
                    type="text"
                    value={settingsForm.canonicalBaseUrl}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, canonicalBaseUrl: e.target.value.trim() }))
                    }
                    placeholder="https://suzitmart.com (leave empty to auto-detect host)"
                    className="w-full px-3.5 py-2.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1">
                    Robots.txt Indexing Mode
                  </label>
                  <select
                    value={settingsForm.robotsMode}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, robotsMode: e.target.value as any }))
                    }
                    className="w-full px-3.5 py-2.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg cursor-pointer"
                  >
                    <option value="standard">Standard E-Commerce (Index catalog, block /admin &amp; /checkout)</option>
                    <option value="strict">Staging Lock (Disallow: /)</option>
                    <option value="custom">Custom Robots.txt Rules</option>
                  </select>
                </div>

                {settingsForm.robotsMode === 'custom' && (
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-zinc-800 mb-1">
                      Custom robots.txt Content
                    </label>
                    <textarea
                      rows={4}
                      value={settingsForm.customRobotsTxt}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, customRobotsTxt: e.target.value }))
                      }
                      className="w-full px-3.5 py-2.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                    />
                  </div>
                )}

                <div className="md:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-zinc-800">
                      Google Cloud Service Account JSON (Optional — For Live GSC API Query Sync)
                    </label>
                    <div className="flex items-center gap-2">
                      {settingsForm.saVerified && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          Verified
                        </span>
                      )}
                      {settingsForm.hasServiceAccountJson && (
                        <span className="text-[11px] font-mono text-emerald-700">
                          Connected: {settingsForm.serviceAccountEmail || 'Service Account Saved'}
                        </span>
                      )}
                    </div>
                  </div>
                  {settingsForm.hasServiceAccountJson && !showSaJsonEditor ? (
                    <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="text-xs text-emerald-950">
                        <span className="font-bold">
                          {settingsForm.saVerified ? 'Service Account JSON Saved & Verified (Locked)' : 'Service Account JSON Saved & Locked'}
                        </span>
                        <span className="ml-2 font-mono text-[11px] text-emerald-700">
                          ({settingsForm.serviceAccountEmail || 'Configured'})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowSaJsonEditor(true)}
                        className="px-3 py-1.5 bg-white hover:bg-zinc-50 border border-emerald-300 text-emerald-900 rounded-lg text-xs font-semibold cursor-pointer shrink-0"
                      >
                        Replace JSON
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <textarea
                        rows={3}
                        value={saJsonInput}
                        onChange={(e) => setSaJsonInput(e.target.value)}
                        placeholder={
                          settingsForm.hasServiceAccountJson
                            ? 'Leave blank to keep stored Service Account JSON (never sent back to browser)'
                            : '{"type":"service_account","client_email":"...","private_key":"..."}'
                        }
                        className="w-full px-3.5 py-2.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                      />
                      {settingsForm.hasServiceAccountJson && (
                        <button
                          type="button"
                          onClick={() => {
                            setSaJsonInput('');
                            setShowSaJsonEditor(false);
                          }}
                          className="text-[11px] font-semibold text-zinc-500 hover:text-zinc-800 cursor-pointer"
                        >
                          Cancel replacement (keep saved JSON)
                        </button>
                      )}
                    </div>
                  )}
                  <p className="text-[11px] text-zinc-500 mt-1">
                    Stored strictly on server. Grant this `client_email` Read access inside Google Search Console → Users and permissions to pull live Search Queries.
                  </p>
                </div>
              </div>
            </div>

            {/* 03. Event Toggles & Schema */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
                <div className="border-b border-zinc-100 pb-3">
                  <h3 className="text-sm font-bold text-zinc-900">03. GA4 Standard &amp; E-Commerce Events</h3>
                  <p className="text-xs text-zinc-500">Toggle recommended GA4 retail events</p>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {([
                    ['pageView', 'page_view'],
                    ['viewItem', 'view_item'],
                    ['search', 'view_search_results'],
                    ['addToCart', 'add_to_cart'],
                    ['beginCheckout', 'begin_checkout'],
                    ['addPaymentInfo', 'add_payment_info'],
                    ['purchase', 'purchase'],
                    ['generateLead', 'generate_lead'],
                  ] as const).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-zinc-200 hover:bg-zinc-50 cursor-pointer text-xs font-mono text-zinc-800"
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
                  <h3 className="text-sm font-bold text-zinc-900">04. Rich Results &amp; KPI Benchmarks</h3>
                  <p className="text-xs text-zinc-500">Structured data JSON-LD &amp; target benchmarks</p>
                </div>
                <div className="space-y-3">
                  <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-zinc-200 cursor-pointer text-xs font-semibold text-zinc-800">
                    <input
                      type="checkbox"
                      checked={settingsForm.structuredDataProduct}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, structuredDataProduct: e.target.checked }))
                      }
                      className="w-4 h-4 accent-emerald-600 cursor-pointer"
                    />
                    <span>Enable Product &amp; Offer Rich Snippets (JSON-LD)</span>
                  </label>
                  <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-zinc-200 cursor-pointer text-xs font-semibold text-zinc-800">
                    <input
                      type="checkbox"
                      checked={settingsForm.structuredDataOrg}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, structuredDataOrg: e.target.checked }))
                      }
                      className="w-4 h-4 accent-emerald-600 cursor-pointer"
                    />
                    <span>Enable Organization &amp; Breadcrumb Schema</span>
                  </label>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-800 mb-1">Target Conv Rate (%)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={settingsForm.targetConversionRate}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            targetConversionRate: Number(e.target.value) || 2.5,
                          }))
                        }
                        className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-800 mb-1">Target Organic Share (%)</label>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={settingsForm.targetOrganicSharePct}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            targetOrganicSharePct: Number(e.target.value) || 35,
                          }))
                        }
                        className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="px-6 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center gap-2 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{savingSettings ? 'Saving Settings...' : 'Save GA4 & Search Console Settings'}</span>
              </button>
            </div>
          </form>

          {/* Live Google Telemetry Event Log */}
          <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">Recent GA4 &amp; Core Web Vitals Stream</h3>
                <p className="text-xs text-zinc-500">Live browser &amp; Measurement Protocol events logged from storefront</p>
              </div>
              <button
                type="button"
                onClick={handleClearTelemetry}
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
                    <th className="pb-2 font-semibold">Path</th>
                    <th className="pb-2 font-semibold">Source / Medium</th>
                    <th className="pb-2 font-semibold">Device</th>
                    <th className="pb-2 font-semibold text-right">LCP</th>
                    <th className="pb-2 font-semibold">MP Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 tabular-nums">
                  {(report?.recentEvents || []).length > 0 ? (
                    report!.recentEvents.map((ev: GoogleTelemetryEventLog) => (
                      <tr key={ev.id} className="hover:bg-zinc-50">
                        <td className="py-2 pr-2 font-mono text-[11px] text-zinc-500 whitespace-nowrap">
                          {new Date(ev.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2 pr-2 font-mono font-semibold text-zinc-900">{ev.eventName}</td>
                        <td className="py-2 pr-2 font-mono text-[11px] text-zinc-600 truncate max-w-[160px]">
                          {ev.path}
                        </td>
                        <td className="py-2 pr-2 text-zinc-600">{ev.sourceMedium}</td>
                        <td className="py-2 pr-2 capitalize text-zinc-600">{ev.deviceCategory}</td>
                        <td className="py-2 pr-2 text-right font-mono text-zinc-600">
                          {ev.lcpMs ? `${ev.lcpMs}ms` : '—'}
                        </td>
                        <td className="py-2">
                          <span
                            className={`font-semibold ${
                              ev.mpStatus === 'sent'
                                ? 'text-emerald-700'
                                : ev.mpStatus === 'error'
                                ? 'text-rose-700'
                                : 'text-zinc-500'
                            }`}
                          >
                            {ev.mpStatus === 'sent'
                              ? 'Sent'
                              : ev.mpStatus === 'error'
                              ? `Error: ${ev.mpMessage || 'Failed'}`
                              : ev.mpMessage || 'Logged'}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-zinc-400">
                        No GA4 events logged yet. Browse the storefront or run &ldquo;Validate GA4 MP&rdquo;.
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
