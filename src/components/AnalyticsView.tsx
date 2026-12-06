import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AnalyticsData, UserRole } from '../types/pharmacy';
import { formatCurrency, formatDateTime, formatNumber } from '../utils/formatters';

interface AnalyticsViewProps {
  effectiveRole: UserRole;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ effectiveRole }) => {
  const { apiFetch } = useAuth();
  const isAdmin = effectiveRole === 'admin';

  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AnalyticsData>('/api/analytics');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 bg-slate-200 rounded animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
        {error || 'Analytics data unavailable.'}
      </div>
    );
  }

  const maxCategoryRetail = Math.max(
    1,
    ...data.categoryBreakdown.map((c) => c.retailValueCents)
  );
  const totalExpiry =
    data.expiryBreakdown.expired +
    data.expiryBreakdown.within30 +
    data.expiryBreakdown.within90 +
    data.expiryBreakdown.healthy;

  const expirySeries = [
    {
      label: 'Expired Batches',
      count: data.expiryBreakdown.expired,
      color: 'bg-red-600',
      textColor: 'text-red-700',
    },
    {
      label: 'Expiring in 0–30 Days',
      count: data.expiryBreakdown.within30,
      color: 'bg-amber-500',
      textColor: 'text-amber-700',
    },
    {
      label: 'Expiring in 31–90 Days',
      count: data.expiryBreakdown.within90,
      color: 'bg-teal-600',
      textColor: 'text-teal-700',
    },
    {
      label: 'Healthy Horizon (90+ Days)',
      count: data.expiryBreakdown.healthy,
      color: 'bg-emerald-600',
      textColor: 'text-emerald-700',
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex items-start sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Inventory &amp; Dispensing Analytics
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {isAdmin
              ? 'Category valuation, wholesale margins, expiration distribution, and top-moving SKUs.'
              : 'Category stock volume, expiration distribution, and top-dispensed medications.'}
          </p>
        </div>

        <button
          type="button"
          onClick={loadAnalytics}
          className="p-2 min-h-[36px] min-w-[36px] border border-slate-300 bg-white hover:bg-slate-50 rounded-lg text-slate-600 shrink-0 inline-flex items-center justify-center"
          title="Refresh analytics"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
        {/* Category Stock & Valuation Chart */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-5">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Stock Valuation by Therapeutic Category
            </h3>
            <span className="text-xs text-slate-500 shrink-0">
              {data.categoryBreakdown.length} Categories
            </span>
          </div>

          <div className="space-y-3.5">
            {data.categoryBreakdown.map((cat) => {
              const pct = Math.max(
                4,
                Math.round((cat.retailValueCents / maxCategoryRetail) * 100)
              );
              return (
                <div key={cat.category} className="space-y-1">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 sm:gap-2 text-xs">
                    <span className="font-medium text-slate-800">{cat.category}</span>
                    <div className="font-mono text-slate-600 tabular-nums flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <span>{formatNumber(cat.totalUnits)} units</span>
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(cat.retailValueCents)}
                      </span>
                      {isAdmin && cat.costValueCents !== undefined && (
                        <span className="text-slate-400">
                          (Cost {formatCurrency(cat.costValueCents)})
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-700 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Expiration Horizon & Top Dispensed */}
        <div className="space-y-5 sm:space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
            <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
              Batch Expiration Horizon
            </h3>

            {/* Stacked Progress Bar */}
            <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-100 mb-5">
              {expirySeries.map((seg) => {
                const widthPct = totalExpiry > 0 ? (seg.count / totalExpiry) * 100 : 0;
                return (
                  <div
                    key={seg.label}
                    className={seg.color}
                    style={{ width: `${widthPct}%` }}
                    title={`${seg.label}: ${seg.count}`}
                  />
                );
              })}
            </div>

            <div className="space-y-3">
              {expirySeries.map((seg) => (
                <div
                  key={seg.label}
                  className="flex items-center justify-between gap-2 text-sm border-b border-slate-100 pb-2 last:border-none last:pb-0"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${seg.color}`} />
                    <span className="text-slate-700 truncate">{seg.label}</span>
                  </div>
                  <span className={`font-mono font-semibold tabular-nums shrink-0 ${seg.textColor}`}>
                    {seg.count}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
            <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
              Top Dispensed Medications
            </h3>
            {data.topDispensed.length === 0 ? (
              <p className="text-sm text-slate-500">No dispensing transactions recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {data.topDispensed.map((item, idx) => (
                  <div
                    key={item.medicationId}
                    className="flex items-center justify-between text-xs border-b border-slate-100 pb-2 last:border-none last:pb-0"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="font-medium text-slate-900 truncate">
                        {idx + 1}. {item.name}
                      </div>
                      <div className="text-slate-500 font-mono">{item.sku}</div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="font-semibold text-slate-900">
                        {item.unitsDispensed} units
                      </div>
                      <div className="text-slate-500">{formatCurrency(item.revenueCents)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Audit Trail */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Recent Inventory Audit Trail
          </h3>
        </div>

        <div className="md:hidden divide-y divide-slate-200">
          {data.recentMovements.slice(0, 15).map((m) => (
            <div key={m.id} className="p-4 space-y-1.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-slate-900 truncate">
                    {m.medicationName}
                  </div>
                  <div className="font-mono text-slate-500">
                    {m.referenceCode} · {m.sku}
                  </div>
                </div>
                <span
                  className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                    m.quantityDelta > 0 ? 'text-emerald-700' : 'text-slate-900'
                  }`}
                >
                  {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-500 pt-1">
                <span className="capitalize">
                  {m.actionType.replace('_', ' ')} · Bal: {m.newQty}
                </span>
                <span>
                  {m.userName} · {formatDateTime(m.occurredAt)}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Ref</th>
                <th className="py-3 px-4">Medication</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4 text-right">Delta</th>
                <th className="py-3 px-4 text-right">New Stock</th>
                <th className="py-3 px-4">Staff</th>
                <th className="py-3 px-4">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {data.recentMovements.slice(0, 15).map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-600">
                    {m.referenceCode}
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900">{m.medicationName}</div>
                    <div className="text-xs text-slate-500 font-mono">{m.sku}</div>
                  </td>
                  <td className="py-2.5 px-4 text-xs font-medium capitalize text-slate-700">
                    {m.actionType.replace('_', ' ')}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums ${
                      m.quantityDelta > 0 ? 'text-emerald-700' : 'text-slate-900'
                    }`}
                  >
                    {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                    {m.newQty}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">{m.userName}</td>
                  <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                    {formatDateTime(m.occurredAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
