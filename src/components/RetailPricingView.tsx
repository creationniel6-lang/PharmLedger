import React, { useCallback, useEffect, useState } from 'react';
import { Search, CheckCircle2, AlertCircle, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { MedicationItem } from '../types/pharmacy';
import { formatCurrency } from '../utils/formatters';

interface RetailPricingViewProps {
  onDataChanged: () => void;
}

export const RetailPricingView: React.FC<RetailPricingViewProps> = ({ onDataChanged }) => {
  const { apiFetch } = useAuth();
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<MedicationItem[]>([]);
  const [drafts, setDrafts] = useState<
    Record<number, { costDollars: string; retailDollars: string }>
  >({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPricing = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        search,
        page: '1',
        pageSize: '40',
        sort: 'sku',
      });
      const res = await apiFetch<{ items: MedicationItem[] }>(
        `/api/medications?${params.toString()}`
      );
      setItems(res.items);
      const initialDrafts: Record<number, { costDollars: string; retailDollars: string }> = {};
      for (const m of res.items) {
        initialDrafts[m.id] = {
          costDollars: ((m.costPriceCents ?? 0) / 100).toFixed(2),
          retailDollars: (m.unitPriceCents / 100).toFixed(2),
        };
      }
      setDrafts(initialDrafts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load pricing sheet.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, search]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadPricing();
    }, 180);
    return () => clearTimeout(t);
  }, [loadPricing]);

  const handleSaveRow = async (item: MedicationItem) => {
    const draft = drafts[item.id];
    if (!draft) return;
    const costCents = Math.round(Number.parseFloat(draft.costDollars) * 100);
    const retailCents = Math.round(Number.parseFloat(draft.retailDollars) * 100);

    if (!Number.isFinite(costCents) || costCents < 0 || !Number.isFinite(retailCents) || retailCents < 0) {
      setError('Prices must be valid non-negative numbers.');
      return;
    }

    setSavingId(item.id);
    setError(null);
    setBanner(null);
    try {
      await apiFetch(`/api/medications/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          costPriceCents: costCents,
          unitPriceCents: retailCents,
        }),
      });
      setBanner(`Updated pricing for ${item.sku} · ${item.name}.`);
      await loadPricing();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save pricing update.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">
          Retail &amp; Margin Pricing Control
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Adjust wholesale cost basis and retail counter pricing with real-time gross margin calculation.
        </p>
      </div>

      {banner && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{banner}</span>
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-center gap-2 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter SKU, medication name, or manufacturer..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            <div className="h-10 bg-slate-100 rounded animate-pulse" />
            <div className="h-10 bg-slate-100 rounded animate-pulse" />
            <div className="h-10 bg-slate-100 rounded animate-pulse" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Medication &amp; SKU</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Wholesale Cost (₱)</th>
                  <th className="py-3 px-4 text-right">Retail Price (₱)</th>
                  <th className="py-3 px-4 text-right">Margin</th>
                  <th className="py-3 px-4 text-right">Shelf Value</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {items.map((item) => {
                  const d = drafts[item.id] || { costDollars: '0.00', retailDollars: '0.00' };
                  const cVal = Number.parseFloat(d.costDollars) || 0;
                  const rVal = Number.parseFloat(d.retailDollars) || 0;
                  const marginPct = rVal > 0 ? Math.round(((rVal - cVal) / rVal) * 100) : 0;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{item.name}</div>
                        <div className="text-xs text-slate-500 font-mono">
                          {item.sku} · {item.manufacturer}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{item.category}</td>
                      <td className="py-2.5 px-4 text-right">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={d.costDollars}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [item.id]: { ...d, costDollars: e.target.value },
                            }))
                          }
                          className="w-24 px-2 py-1 text-right font-mono text-xs border border-slate-300 rounded-md"
                        />
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={d.retailDollars}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [item.id]: { ...d, retailDollars: e.target.value },
                            }))
                          }
                          className="w-24 px-2 py-1 text-right font-mono text-xs border border-slate-300 rounded-md"
                        />
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                        <span
                          className={
                            marginPct >= 25
                              ? 'text-emerald-700 font-semibold'
                              : marginPct >= 10
                              ? 'text-amber-700 font-semibold'
                              : 'text-red-600 font-semibold'
                          }
                        >
                          {marginPct}%
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                        {formatCurrency(Math.round(rVal * 100) * item.stockQty)}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={savingId === item.id}
                          onClick={() => handleSaveRow(item)}
                          className="py-1.5 px-3 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{savingId === item.id ? 'Saving...' : 'Save'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
