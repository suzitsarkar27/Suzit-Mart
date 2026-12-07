import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, RefreshCw, ShieldAlert, TrendingUp } from 'lucide-react';
import { api } from '../services/api';

const BLACKLIST_KEY = 'suzitmart_fake_blacklist_v1';

export type FraudTrendRange = '7d' | '14d' | '30d' | 'all';

export interface FraudTrendPoint {
  date: string;
  label: string;
  totalOrders: number;
  highRisk: number;
  mediumRisk: number;
  safeOrders: number;
  flaggedRisk: number;
  riskRate: number;
  highRiskAmount: number;
  spikeDetected: boolean;
}

export interface FraudTrendSummary {
  totalOrders: number;
  highRiskCount: number;
  mediumRiskCount: number;
  safeCount: number;
  overallRiskRate: number;
  spikeThreshold: number;
  spikeDaysCount: number;
  peakDay: {
    date: string;
    label: string;
    highRisk: number;
    flaggedRisk: number;
    totalOrders: number;
  } | null;
}

interface FraudRiskTrendChartProps {
  ordersCount?: number;
  onNavigateOrders?: () => void;
}

function readLocalBlacklist(): string[] {
  try {
    const raw = localStorage.getItem(BLACKLIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const CustomTooltip = ({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: FraudTrendPoint }>;
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="bg-white border border-zinc-200 rounded-xl p-3 shadow-lg text-xs space-y-2" style={{ minWidth: 190 }}>
      <div className="flex items-center justify-between gap-3 border-b border-zinc-100 pb-2">
        <span className="font-bold text-zinc-900">{pt.label}</span>
        <span className="font-mono text-[11px] text-zinc-400 tabular-nums">{pt.date}</span>
      </div>
      <div className="space-y-1 text-[11px]">
        <div className="flex items-center justify-between gap-4">
          <span className="text-zinc-600">Total Orders</span>
          <span className="font-mono font-bold text-zinc-900 tabular-nums">{pt.totalOrders}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-red-600 font-semibold">High Risk</span>
          <span className="font-mono font-bold text-red-600 tabular-nums">{pt.highRisk}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-amber-700 font-semibold">Moderate Risk</span>
          <span className="font-mono font-bold text-amber-700 tabular-nums">{pt.mediumRisk}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-emerald-700">Safe Orders</span>
          <span className="font-mono font-semibold text-emerald-700 tabular-nums">{pt.safeOrders}</span>
        </div>
        <div className="flex items-center justify-between gap-4 pt-1 border-t border-zinc-100">
          <span className="text-zinc-500">Flagged Rate</span>
          <span className="font-mono font-bold text-zinc-900 tabular-nums">{pt.riskRate}%</span>
        </div>
        {pt.highRiskAmount > 0 && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-zinc-500">At-Risk Value</span>
            <span className="font-mono font-bold text-red-600 tabular-nums">
              ৳{pt.highRiskAmount.toLocaleString()}
            </span>
          </div>
        )}
      </div>
      {pt.spikeDetected && (
        <div className="pt-1 border-t border-red-100 text-[11px] font-bold text-red-600 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>High-risk order spike detected</span>
        </div>
      )}
    </div>
  );
};

export const FraudRiskTrendChart: React.FC<FraudRiskTrendChartProps> = ({
  ordersCount = 0,
  onNavigateOrders,
}) => {
  const [range, setRange] = useState<FraudTrendRange>('14d');
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const [series, setSeries] = useState<FraudTrendPoint[]>([]);
  const [summary, setSummary] = useState<FraudTrendSummary | null>(null);
  const [steadfastConfigured, setSteadfastConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTrends = useCallback(async (selectedRange: FraudTrendRange, silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const blacklist = readLocalBlacklist();
      const res = await api.getFraudTrends(selectedRange, blacklist);
      if (res && res.success) {
        setSeries(Array.isArray(res.series) ? res.series : []);
        setSummary(res.summary || null);
        setSteadfastConfigured(Boolean(res.steadfastConfigured));
      } else {
        setError('Unable to load fraud trend telemetry.');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch fraud trend data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTrends(range);
  }, [range, ordersCount, loadTrends]);

  useEffect(() => {
    const onRefresh = () => loadTrends(range, true);
    window.addEventListener('suzitmart-order-created', onRefresh);
    window.addEventListener('suzitmart-orders-updated', onRefresh);
    return () => {
      window.removeEventListener('suzitmart-order-created', onRefresh);
      window.removeEventListener('suzitmart-orders-updated', onRefresh);
    };
  }, [range, loadTrends]);

  const peakLabel = useMemo(() => {
    if (!summary?.peakDay) return 'No flagged spikes';
    return `${summary.peakDay.label} (${summary.peakDay.highRisk} high · ${summary.peakDay.flaggedRisk} total)`;
  }, [summary]);

  return (
    <section className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-xs space-y-5">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
            <h3 className="text-base font-bold text-zinc-900 tracking-tight">
              Fraud Risk & Spike Monitor
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <span>High-risk &amp; moderate-risk detections over time</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Spike threshold: {summary?.spikeThreshold ?? 2}+ high-risk/day
            </span>
            <span aria-hidden="true">·</span>
            <span>{steadfastConfigured ? 'Steadfast API + Store Signals' : 'Store Risk Signals'}</span>
          </div>
        </div>

        {/* Interactive Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg">
            {(
              [
                { key: '7d', label: '7D' },
                { key: '14d', label: '14D' },
                { key: '30d', label: '30D' },
                { key: 'all', label: 'All' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setRange(opt.key)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  range === opt.key
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg">
            <button
              type="button"
              onClick={() => setChartType('area')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                chartType === 'area'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Trend
            </button>
            <button
              type="button"
              onClick={() => setChartType('bar')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                chartType === 'bar'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Daily Bars
            </button>
          </div>

          <button
            type="button"
            onClick={() => loadTrends(range)}
            disabled={loading}
            title="Refresh fraud trend chart"
            className="p-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-600 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {onNavigateOrders && (
            <button
              type="button"
              onClick={onNavigateOrders}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Inspect Orders →
            </button>
          )}
        </div>
      </div>

      {/* Hairline Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-3 border-t border-b border-zinc-100">
        <div>
          <p className="text-[11px] font-semibold text-zinc-500">High-Risk Detections</p>
          <p className="text-xl font-black text-red-600 tabular-nums mt-0.5">
            {summary?.highRiskCount ?? 0}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold text-zinc-500">Moderate Risk</p>
          <p className="text-xl font-black text-amber-700 tabular-nums mt-0.5">
            {summary?.mediumRiskCount ?? 0}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold text-zinc-500">Spike Days</p>
          <div className="flex items-baseline gap-2 mt-0.5">
            <span className="text-xl font-black text-zinc-900 tabular-nums">
              {summary?.spikeDaysCount ?? 0}
            </span>
            <span className="text-[11px] text-zinc-500 truncate">{peakLabel}</span>
          </div>
        </div>
        <div>
          <p className="text-[11px] font-semibold text-zinc-500">Flagged Order Rate</p>
          <div className="flex items-baseline gap-2 mt-0.5">
            <span className="text-xl font-black text-zinc-900 tabular-nums">
              {summary?.overallRiskRate ?? 0}%
            </span>
            <span className="text-[11px] text-zinc-500 tabular-nums">
              of {summary?.totalOrders ?? 0} orders
            </span>
          </div>
        </div>
      </div>

      {/* Chart Body */}
      {loading && series.length === 0 ? (
        <div className="flex flex-col justify-between py-4 px-2 animate-pulse" style={{ height: 280 }}>
          <div className="h-3 w-1/3 bg-zinc-100 rounded" />
          <div className="flex items-end gap-3 h-48">
            <div className="flex-1 bg-zinc-100 rounded-t h-16" />
            <div className="flex-1 bg-zinc-100 rounded-t h-12" />
            <div className="flex-1 bg-zinc-100 rounded-t h-16" />
            <div className="flex-1 bg-zinc-100 rounded-t h-12" />
            <div className="flex-1 bg-zinc-100 rounded-t h-16" />
          </div>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center text-center gap-3 bg-zinc-50 rounded-xl border border-zinc-200 p-6" style={{ minHeight: 240 }}>
          <AlertTriangle className="w-6 h-6 text-amber-600" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-zinc-900">Could not load fraud trend data</p>
            <p className="text-xs text-zinc-500">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => loadTrends(range)}
            className="px-4 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : (summary?.totalOrders ?? 0) === 0 ? (
        <div className="flex flex-col items-center justify-center text-center gap-3 bg-zinc-50 rounded-xl border border-zinc-200 p-6" style={{ minHeight: 240 }}>
          <TrendingUp className="w-6 h-6 text-zinc-400" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-zinc-900">No order activity in this timeframe</p>
            <p className="text-xs text-zinc-500">
              Switch to a wider window to inspect historical fraud risk detections and order spikes.
            </p>
          </div>
          {range !== 'all' && (
            <button
              type="button"
              onClick={() => setRange('all')}
              className="px-4 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-semibold cursor-pointer"
            >
              Show All Recorded Activity
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="w-full" style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height={280}>
              <ComposedChart data={series} margin={{ top: 12, right: 12, left: -16, bottom: 4 }}>
                <defs>
                  <linearGradient id="szFraudHighGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#dc2626" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#dc2626" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="szFraudMedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#d97706" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#d97706" stopOpacity={0.01} />
                  </linearGradient>
                </defs>

                <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#71717a' }}
                  tickLine={false}
                  axisLine={{ stroke: '#e4e4e7' }}
                  minTickGap={18}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#71717a' }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<CustomTooltip />} />

                <ReferenceLine
                  y={summary?.spikeThreshold ?? 2}
                  stroke="#dc2626"
                  strokeDasharray="4 4"
                  strokeOpacity={0.65}
                  label={{
                    value: 'Spike Threshold',
                    position: 'insideTopRight',
                    fill: '#dc2626',
                    fontSize: 10,
                    fontWeight: 700,
                  }}
                />

                {chartType === 'area' ? (
                  <>
                    <Line
                      type="monotone"
                      dataKey="totalOrders"
                      name="Total Orders"
                      stroke="#94a3b8"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      dot={false}
                      activeDot={{ r: 4, fill: '#64748b' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="mediumRisk"
                      name="Moderate Risk"
                      stroke="#d97706"
                      strokeWidth={2}
                      fill="url(#szFraudMedGrad)"
                      dot={false}
                      activeDot={{ r: 4, fill: '#d97706' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="highRisk"
                      name="High Risk"
                      stroke="#dc2626"
                      strokeWidth={2.5}
                      fill="url(#szFraudHighGrad)"
                      dot={(dotProps: any) => {
                        const { cx, cy, payload, index } = dotProps;
                        if (!payload || !payload.spikeDetected) return <g key={`empty-${index}`} />;
                        return (
                          <circle
                            key={`spike-${index}`}
                            cx={cx}
                            cy={cy}
                            r={4.5}
                            fill="#dc2626"
                            stroke="#ffffff"
                            strokeWidth={2}
                          />
                        );
                      }}
                      activeDot={{ r: 5, fill: '#dc2626', stroke: '#ffffff', strokeWidth: 2 }}
                    />
                  </>
                ) : (
                  <>
                    <Bar
                      dataKey="totalOrders"
                      name="Total Orders"
                      fill="#e4e4e7"
                      radius={[4, 4, 0, 0]}
                      barSize={14}
                    />
                    <Bar
                      dataKey="mediumRisk"
                      name="Moderate Risk"
                      fill="#f59e0b"
                      radius={[4, 4, 0, 0]}
                      barSize={14}
                    />
                    <Bar
                      dataKey="highRisk"
                      name="High Risk"
                      fill="#dc2626"
                      radius={[4, 4, 0, 0]}
                      barSize={14}
                    />
                  </>
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* Clean Legend Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[11px] text-zinc-600">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-semibold text-red-600">
                <span className="w-2.5 h-2.5 rounded-sm bg-red-600 inline-block" />
                High Risk Orders
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
                Moderate Risk
              </span>
              <span className="inline-flex items-center gap-1.5 text-zinc-500">
                <span className="w-2.5 h-2.5 rounded-sm bg-zinc-300 inline-block" />
                Total Orders
              </span>
            </div>
            <span className="text-zinc-400">
              Spikes highlight days exceeding {summary?.spikeThreshold ?? 2} high-risk detections
            </span>
          </div>
        </div>
      )}
    </section>
  );
};
