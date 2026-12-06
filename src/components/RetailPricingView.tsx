import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  CheckCircle2,
  AlertCircle,
  Save,
  ImagePlus,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { MedicationItem, PaginationInfo } from '../types/pharmacy';
import {
  formatCurrency,
  formatNumber,
  processImageFileToDataUrl,
} from '../utils/formatters';

interface RetailPricingViewProps {
  onDataChanged: () => void;
}

export const RetailPricingView: React.FC<RetailPricingViewProps> = ({ onDataChanged }) => {
  const { apiFetch } = useAuth();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<MedicationItem[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo>({
    page: 1,
    pageSize: 25,
    total: 0,
    totalPages: 1,
  });
  const [drafts, setDrafts] = useState<
    Record<number, { costDollars: string; retailDollars: string }>
  >({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPricing = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        search,
        page: String(page),
        pageSize: '25',
        sort: 'sku',
      });
      const res = await apiFetch<{
        items: MedicationItem[];
        pagination: PaginationInfo;
      }>(`/api/medications?${params.toString()}`);
      setItems(res.items);
      setPagination(res.pagination);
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
  }, [apiFetch, search, page]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadPricing();
    }, 180);
    return () => clearTimeout(t);
  }, [loadPricing]);

  const handleImageUpload = async (
    item: MedicationItem,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingId(item.id);
    setError(null);
    setBanner(null);
    try {
      const dataUrl = await processImageFileToDataUrl(file);
      await apiFetch(`/api/medications/${item.id}/image`, {
        method: 'PATCH',
        body: JSON.stringify({ imageUrl: dataUrl }),
      });
      setBanner(`Product photo saved for ${item.sku} · ${item.name}.`);
      await loadPricing();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setUploadingId(null);
      e.target.value = '';
    }
  };

  const handleSaveRow = async (item: MedicationItem) => {
    const draft = drafts[item.id];
    if (!draft) return;
    const costCents = Math.round(Number.parseFloat(draft.costDollars) * 100);
    const retailCents = Math.round(Number.parseFloat(draft.retailDollars) * 100);

    if (
      !Number.isFinite(costCents) ||
      costCents < 0 ||
      !Number.isFinite(retailCents) ||
      retailCents < 0
    ) {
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
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-900">
          Retail &amp; Margin Pricing Control
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Adjust wholesale cost basis and retail counter pricing, and click any item thumbnail to attach a product photo.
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

      <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filter SKU, medication name, or manufacturer..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-4 sm:p-6 space-y-3">
            <div className="h-10 bg-slate-100 rounded animate-pulse" />
            <div className="h-10 bg-slate-100 rounded animate-pulse" />
            <div className="h-10 bg-slate-100 rounded animate-pulse" />
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No catalog items match your pricing filter.
          </div>
        ) : (
          <>
            {/* Mobile Card Layout (< md) */}
            <div className="md:hidden divide-y divide-slate-200">
              {items.map((item) => {
                const d = drafts[item.id] || { costDollars: '0.00', retailDollars: '0.00' };
                const cVal = Number.parseFloat(d.costDollars) || 0;
                const rVal = Number.parseFloat(d.retailDollars) || 0;
                const marginPct = rVal > 0 ? Math.round(((rVal - cVal) / rVal) * 100) : 0;
                const isUploading = uploadingId === item.id;

                return (
                  <div key={item.id} className="p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <label
                        className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 overflow-hidden cursor-pointer hover:border-emerald-600 transition-colors"
                        title={
                          item.imageUrl
                            ? 'Tap to replace photo'
                            : 'Tap to upload product photo'
                        }
                      >
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImagePlus className="w-4 h-4 text-slate-400" />
                        )}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          disabled={isUploading}
                          onChange={(e) => handleImageUpload(item, e)}
                          className="sr-only"
                        />
                      </label>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm text-slate-900">{item.name}</div>
                        <div className="text-xs text-slate-500 font-mono mt-0.5 truncate">
                          {item.sku} · {item.manufacturer}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">{item.category}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">
                          Wholesale Cost (₱)
                        </label>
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
                          className="w-full px-3 py-2 min-h-[38px] text-right font-mono text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">
                          Retail Price (₱)
                        </label>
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
                          className="w-full px-3 py-2 min-h-[38px] text-right font-mono text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                      <div>
                        <span className="text-slate-500">Margin: </span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            marginPct >= 25
                              ? 'text-emerald-700'
                              : marginPct >= 10
                              ? 'text-amber-700'
                              : 'text-red-600'
                          }`}
                        >
                          {marginPct}%
                        </span>
                      </div>
                      <div className="font-mono tabular-nums text-slate-700">
                        <span className="text-slate-500 font-sans">Shelf: </span>
                        {formatCurrency(Math.round(rVal * 100) * item.stockQty)}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={savingId === item.id}
                      onClick={() => handleSaveRow(item)}
                      className="w-full py-2 min-h-[38px] px-3 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingId === item.id ? 'Saving...' : 'Save Pricing'}</span>
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Tablet & Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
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
                    const isUploading = uploadingId === item.id;

                    return (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-3">
                            <label
                              className="w-11 h-11 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 overflow-hidden cursor-pointer hover:border-emerald-600 transition-colors"
                              title={
                                item.imageUrl
                                  ? 'Click to replace photo'
                                  : 'Click to upload product photo'
                              }
                            >
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <ImagePlus className="w-4 h-4 text-slate-400" />
                              )}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                disabled={isUploading}
                                onChange={(e) => handleImageUpload(item, e)}
                                className="sr-only"
                              />
                            </label>
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900">{item.name}</div>
                              <div className="text-xs text-slate-500 font-mono">
                                {item.sku} · {item.manufacturer}
                              </div>
                            </div>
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
          </>
        )}

        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <div className="font-mono tabular-nums">
            Page {pagination.page} of {pagination.totalPages} ({formatNumber(pagination.total)} items)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="py-1.5 px-3 min-h-[36px] bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-40 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              className="py-1.5 px-3 min-h-[36px] bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-40 inline-flex items-center gap-1"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
