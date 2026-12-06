import React, { useState } from 'react';
import { X, Upload, Trash2, PackagePlus, ShoppingBag, RotateCcw, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { MedicationItem, UserRole } from '../types/pharmacy';
import {
  formatCurrency,
  getExpiryStatus,
  getStockStatus,
  processImageFileToDataUrl,
} from '../utils/formatters';

interface QuickStockModalProps {
  item: MedicationItem;
  effectiveRole: UserRole;
  onClose: () => void;
  onUpdated: () => void;
}

export const QuickStockModal: React.FC<QuickStockModalProps> = ({
  item,
  effectiveRole,
  onClose,
  onUpdated,
}) => {
  const { apiFetch } = useAuth();
  const isAdmin = effectiveRole === 'admin';

  const [actionType, setActionType] = useState<
    'dispense' | 'restock' | 'return' | 'adjustment' | 'expired_writeoff'
  >(item.stockQty <= item.reorderLevel ? 'restock' : 'dispense');
  const [quantity, setQuantity] = useState<string>('1');
  const [batchNumber, setBatchNumber] = useState<string>(item.batchNumber);
  const [expiryDate, setExpiryDate] = useState<string>(item.expiryDate);
  const [notes, setNotes] = useState<string>('');
  const [previewImage, setPreviewImage] = useState<string | null>(item.imageUrl);
  const [savingStock, setSavingStock] = useState(false);
  const [savingImage, setSavingImage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imageMsg, setImageMsg] = useState<string | null>(null);

  const stockState = getStockStatus(item.stockQty, item.reorderLevel);
  const expiryState = getExpiryStatus(item.expiryDate);

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setImageMsg(null);
    setSavingImage(true);
    try {
      const dataUrl = await processImageFileToDataUrl(file);
      await apiFetch(`/api/medications/${item.id}/image`, {
        method: 'PATCH',
        body: JSON.stringify({ imageUrl: dataUrl }),
      });
      setPreviewImage(dataUrl);
      setImageMsg('Product image saved to catalog.');
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setSavingImage(false);
    }
  };

  const handleRemoveImage = async () => {
    setError(null);
    setImageMsg(null);
    setSavingImage(true);
    try {
      await apiFetch(`/api/medications/${item.id}/image`, {
        method: 'PATCH',
        body: JSON.stringify({ imageUrl: null }),
      });
      setPreviewImage(null);
      setImageMsg('Product image removed.');
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove image.');
    } finally {
      setSavingImage(false);
    }
  };

  const handleStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const qtyNum = Number.parseInt(quantity, 10);
    if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
      setError('Enter a valid positive quantity.');
      return;
    }

    setSavingStock(true);
    try {
      await apiFetch(`/api/medications/${item.id}/stock-action`, {
        method: 'POST',
        body: JSON.stringify({
          actionType,
          quantity: qtyNum,
          batchNumber: actionType === 'restock' ? batchNumber : undefined,
          expiryDate: actionType === 'restock' ? expiryDate : undefined,
          notes,
        }),
      });
      onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record stock update.');
    } finally {
      setSavingStock(false);
    }
  };

  const actionOptions = [
    { id: 'dispense' as const, label: 'Dispense / Sell', icon: ShoppingBag, adminOnly: false },
    { id: 'restock' as const, label: 'Put on Stock', icon: PackagePlus, adminOnly: false },
    { id: 'return' as const, label: 'Customer Return', icon: RotateCcw, adminOnly: false },
    { id: 'expired_writeoff' as const, label: 'Expired Write-off', icon: AlertTriangle, adminOnly: true },
  ].filter((opt) => !opt.adminOnly || isAdmin);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 px-4 py-4 sm:px-6 sm:py-5 border-b border-slate-200">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 font-mono">
              <span>{item.sku}</span>
              <span aria-hidden="true">·</span>
              <span>{item.category}</span>
              <span aria-hidden="true">·</span>
              <span>{item.storageLocation}</span>
            </div>
            <h3 className="font-display text-lg font-semibold text-slate-900 mt-1">
              {item.name}
            </h3>
            <p className="text-sm text-slate-500">
              {item.genericName} — {item.dosageForm} · {item.manufacturer}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 shrink-0"
            aria-label="Close quick update modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-6">
          {/* Current Stock & Image Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 items-start">
            <div className="sm:col-span-1">
              <div className="aspect-square w-full rounded-lg border border-slate-200 bg-slate-50 overflow-hidden flex flex-col items-center justify-center text-center p-3">
                {previewImage ? (
                  <img
                    src={previewImage}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover rounded"
                  />
                ) : (
                  <div className="space-y-1.5">
                    <div className="font-mono text-xs text-slate-400">{item.sku}</div>
                    <p className="text-xs text-slate-500">No product photo attached</p>
                  </div>
                )}
              </div>

              <div className="mt-2.5 flex items-center gap-2">
                <label className="flex-1 cursor-pointer py-1.5 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center justify-center gap-1.5 transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{savingImage ? 'Saving...' : previewImage ? 'Replace Photo' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleImageSelect}
                    disabled={savingImage}
                    className="sr-only"
                  />
                </label>
                {previewImage && (
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    disabled={savingImage}
                    className="p-1.5 text-slate-500 hover:text-red-600 border border-slate-300 rounded-lg hover:bg-red-50 transition-colors"
                    title="Remove photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {imageMsg && <p className="mt-1.5 text-xs text-teal-700">{imageMsg}</p>}
            </div>

            <div className="sm:col-span-2 space-y-4">
              <div className="grid grid-cols-2 gap-4 pb-4 border-b border-slate-200">
                <div>
                  <div className="text-xs text-slate-500">Current Shelf Stock</div>
                  <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-0.5">
                    {item.stockQty} <span className="text-sm font-normal text-slate-500">units</span>
                  </div>
                  <div
                    className={`text-xs font-medium mt-0.5 ${
                      stockState.tone === 'critical'
                        ? 'text-red-600'
                        : stockState.tone === 'warning'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {stockState.label} (Min {item.reorderLevel})
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Batch &amp; Expiration</div>
                  <div className="font-mono text-base font-semibold text-slate-900 tabular-nums mt-1">
                    {item.expiryDate}
                  </div>
                  <div
                    className={`text-xs font-medium mt-0.5 ${
                      expiryState.tone === 'critical'
                        ? 'text-red-600'
                        : expiryState.tone === 'warning'
                        ? 'text-amber-700'
                        : 'text-slate-500'
                    }`}
                  >
                    {expiryState.label} · {item.batchNumber}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500">Retail Unit Price</span>
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {formatCurrency(item.unitPriceCents)}
                </span>
              </div>
              {isAdmin && item.costPriceCents !== undefined && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500">Wholesale Cost</span>
                  <span className="font-mono font-medium text-slate-700 tabular-nums">
                    {formatCurrency(item.costPriceCents)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500">Dispensing Classification</span>
                <span className="text-slate-800 font-medium">
                  {item.requiresPrescription ? 'Prescription Required (Rx)' : 'Over-the-Counter (OTC)'}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Stock Action Form */}
          <form onSubmit={handleStockSubmit} className="pt-4 border-t border-slate-200 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Select Stock Action
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {actionOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = actionType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setActionType(opt.id)}
                      className={`py-2 px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-teal-700 border-teal-700 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Quantity (Units)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              {actionType === 'restock' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Updated Batch Code
                    </label>
                    <input
                      type="text"
                      value={batchNumber}
                      onChange={(e) => setBatchNumber(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      New Expiry Date
                    </label>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </>
              )}

              <div className={actionType === 'restock' ? 'sm:col-span-3' : 'sm:col-span-2'}>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Activity Note (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Prescription ref, PO invoice, or cycle check reason"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="py-2 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingStock}
                className="py-2 px-5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors disabled:opacity-60"
              >
                {savingStock ? 'Recording...' : 'Confirm Stock Update'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
