import React, { useCallback, useEffect, useState } from 'react';
import { Search, ShoppingBag, CheckCircle2, AlertCircle, ImagePlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { InventoryMovement, MedicationItem } from '../types/pharmacy';
import { formatCurrency, formatDateTime, getExpiryStatus } from '../utils/formatters';

interface SellerPanelProps {
  onQuickUpdate: (item: MedicationItem) => void;
  onDataChanged: () => void;
}

interface CartLine {
  item: MedicationItem;
  qty: number;
}

export const SellerPanel: React.FC<SellerPanelProps> = ({
  onQuickUpdate,
  onDataChanged,
}) => {
  const { apiFetch, user } = useAuth();
  const [search, setSearch] = useState('');
  const [catalog, setCatalog] = useState<MedicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptMsg, setReceiptMsg] = useState<string | null>(null);
  const [recentSales, setRecentSales] = useState<InventoryMovement[]>([]);

  const loadSellerData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        search,
        page: '1',
        pageSize: '24',
        sort: 'name',
      });
      const [medRes, analyticsRes] = await Promise.all([
        apiFetch<{ items: MedicationItem[] }>(`/api/medications?${params.toString()}`),
        apiFetch<{ recentMovements: InventoryMovement[] }>('/api/analytics'),
      ]);
      setCatalog(medRes.items);
      setRecentSales(
        analyticsRes.recentMovements.filter((m) => m.actionType === 'dispense').slice(0, 8)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dispensary counter.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadSellerData();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadSellerData]);

  const addToCart = (item: MedicationItem) => {
    setReceiptMsg(null);
    setError(null);
    if (item.stockQty <= 0) {
      setError(`${item.name} is currently out of stock.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.item.id === item.id);
      if (existing) {
        if (existing.qty >= item.stockQty) return prev;
        return prev.map((c) =>
          c.item.id === item.id ? { ...c, qty: c.qty + 1 } : c
        );
      }
      return [...prev, { item, qty: 1 }];
    });
  };

  const updateCartQty = (id: number, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((c) => c.item.id !== id));
      return;
    }
    setCart((prev) =>
      prev.map((c) =>
        c.item.id === id
          ? { ...c, qty: Math.min(nextQty, c.item.stockQty) }
          : c
      )
    );
  };

  const cartTotalCents = cart.reduce(
    (sum, line) => sum + line.item.unitPriceCents * line.qty,
    0
  );

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setSubmitting(true);
    setError(null);
    setReceiptMsg(null);
    try {
      const refCodes: string[] = [];
      for (const line of cart) {
        const res = await apiFetch<{ movement: InventoryMovement }>(
          `/api/medications/${line.item.id}/stock-action`,
          {
            method: 'POST',
            body: JSON.stringify({
              actionType: 'dispense',
              quantity: line.qty,
              notes: notes.trim() || 'Dispensary counter sale',
            }),
          }
        );
        refCodes.push(res.movement.referenceCode);
      }
      setReceiptMsg(
        `Dispensed ${cart.length} line item(s) totaling ${formatCurrency(cartTotalCents)} · Ref: ${refCodes[0]}`
      );
      setCart([]);
      setNotes('');
      await loadSellerData();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dispensing transaction failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Seller Dispensary Counter
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Active operator: {user?.fullName} · Rapid OTC &amp; prescription dispensing with live shelf deduction.
          </p>
        </div>
      </div>

      {receiptMsg && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{receiptMsg}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-center gap-2.5 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Catalog Lookup Grid */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search medication name, generic, SKU, or batch..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-200 max-h-[540px] overflow-y-auto">
            {loading ? (
              <div className="p-6 space-y-3">
                <div className="h-12 bg-slate-100 rounded animate-pulse" />
                <div className="h-12 bg-slate-100 rounded animate-pulse" />
                <div className="h-12 bg-slate-100 rounded animate-pulse" />
              </div>
            ) : catalog.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No matching medications found in inventory.
              </div>
            ) : (
              catalog.map((item) => {
                const exp = getExpiryStatus(item.expiryDate);
                const expired = exp.daysLeft < 0;
                return (
                  <div
                    key={item.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => onQuickUpdate(item)}
                        className="w-11 h-11 rounded-lg border border-slate-200 bg-slate-50 shrink-0 overflow-hidden flex items-center justify-center hover:border-teal-600 transition-colors"
                        title="Upload photo or quick update"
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
                      </button>
                      <div className="min-w-0">
                        <div className="font-medium text-sm text-slate-900 truncate">
                          {item.name}
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono">{item.sku}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.storageLocation}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.requiresPrescription ? 'Rx Required' : 'OTC'}</span>
                          {expired && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-red-600 font-medium">Expired</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pl-14 sm:pl-0">
                      <div className="text-left sm:text-right">
                        <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(item.unitPriceCents)}
                        </div>
                        <div
                          className={`font-mono text-xs tabular-nums ${
                            item.stockQty === 0
                              ? 'text-red-600'
                              : item.stockQty <= item.reorderLevel
                              ? 'text-amber-700'
                              : 'text-slate-500'
                          }`}
                        >
                          {item.stockQty} in stock
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={item.stockQty === 0 || expired}
                        onClick={() => addToCart(item)}
                        className="py-2 sm:py-1.5 px-4 sm:px-3 min-h-[38px] sm:min-h-0 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:bg-slate-200 disabled:text-slate-400 transition-colors whitespace-nowrap"
                      >
                        {expired ? 'Expired' : item.stockQty === 0 ? 'Empty' : 'Add'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Dispensing Ticket */}
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-teal-700" />
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Dispensing Slip
                </h3>
              </div>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {cart.length} SKU(s)
              </span>
            </div>

            {cart.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                Select medications from the counter list to prepare a dispensing slip.
              </p>
            ) : (
              <div className="space-y-3">
                {cart.map((line) => (
                  <div
                    key={line.item.id}
                    className="flex items-center justify-between gap-3 py-2 border-b border-slate-100"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {line.item.name}
                      </div>
                      <div className="font-mono text-xs text-slate-500 tabular-nums">
                        {formatCurrency(line.item.unitPriceCents)} × {line.qty}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQty(line.item.id, line.qty - 1)}
                        className="w-8 h-8 sm:w-7 sm:h-7 rounded border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-mono"
                      >
                        -
                      </button>
                      <span className="w-7 text-center font-mono text-xs tabular-nums">
                        {line.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(line.item.id, line.qty + 1)}
                        className="w-8 h-8 sm:w-7 sm:h-7 rounded border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-mono"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Prescription / Counter Ref
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Rx # or walk-in counter sale"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                  <span className="text-sm font-medium text-slate-700">Total Retail Due</span>
                  <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(cartTotalCents)}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCheckout}
                  className="w-full py-2.5 px-4 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-60"
                >
                  {submitting ? 'Recording Dispense...' : 'Complete Dispense & Deduct Stock'}
                </button>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
              Recent Counter Activity
            </h3>
            <div className="space-y-2.5">
              {recentSales.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between text-xs border-b border-slate-100 pb-2 last:border-none last:pb-0"
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-medium text-slate-800 truncate">
                      {m.medicationName}
                    </div>
                    <div className="text-slate-500">
                      {m.referenceCode} · {formatDateTime(m.occurredAt)}
                    </div>
                  </div>
                  <div className="font-mono font-medium text-slate-900 tabular-nums shrink-0">
                    {Math.abs(m.quantityDelta)}u · {formatCurrency(m.totalValueCents)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
