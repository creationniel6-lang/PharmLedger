import React, { useState } from 'react';
import { X, Upload, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { MedicationItem } from '../types/pharmacy';
import { processImageFileToDataUrl } from '../utils/formatters';

interface MedicationFormModalProps {
  existing?: MedicationItem | null;
  categories: string[];
  onClose: () => void;
  onSaved: () => void;
}

export const MedicationFormModal: React.FC<MedicationFormModalProps> = ({
  existing,
  categories,
  onClose,
  onSaved,
}) => {
  const { apiFetch } = useAuth();
  const isEdit = Boolean(existing);

  const [sku, setSku] = useState(existing?.sku || '');
  const [name, setName] = useState(existing?.name || '');
  const [genericName, setGenericName] = useState(existing?.genericName || '');
  const [category, setCategory] = useState(existing?.category || categories[0] || 'Antibiotics');
  const [dosageForm, setDosageForm] = useState(existing?.dosageForm || 'Tablet');
  const [strength, setStrength] = useState(existing?.strength || '');
  const [manufacturer, setManufacturer] = useState(existing?.manufacturer || '');
  const [batchNumber, setBatchNumber] = useState(existing?.batchNumber || 'BN-2612-1001');
  const [storageLocation, setStorageLocation] = useState(existing?.storageLocation || 'Aisle A-01');
  const [stockQty, setStockQty] = useState(String(existing?.stockQty ?? 0));
  const [reorderLevel, setReorderLevel] = useState(String(existing?.reorderLevel ?? 25));
  const [unitPriceDollars, setUnitPriceDollars] = useState(
    existing ? (existing.unitPriceCents / 100).toFixed(2) : '12.00'
  );
  const [costPriceDollars, setCostPriceDollars] = useState(
    existing && existing.costPriceCents !== undefined
      ? (existing.costPriceCents / 100).toFixed(2)
      : '6.50'
  );
  const [expiryDate, setExpiryDate] = useState(existing?.expiryDate || '2028-06-30');
  const [requiresPrescription, setRequiresPrescription] = useState(
    existing?.requiresPrescription ?? true
  );
  const [imageUrl, setImageUrl] = useState<string | null>(existing?.imageUrl ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await processImageFileToDataUrl(file);
      setImageUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        sku: sku.trim().toUpperCase(),
        name: name.trim(),
        genericName: genericName.trim(),
        category: category.trim(),
        dosageForm: dosageForm.trim(),
        strength: strength.trim(),
        manufacturer: manufacturer.trim(),
        batchNumber: batchNumber.trim(),
        storageLocation: storageLocation.trim(),
        stockQty: Number.parseInt(stockQty, 10) || 0,
        reorderLevel: Number.parseInt(reorderLevel, 10) || 25,
        unitPriceCents: Math.round((Number.parseFloat(unitPriceDollars) || 0) * 100),
        costPriceCents: Math.round((Number.parseFloat(costPriceDollars) || 0) * 100),
        expiryDate,
        requiresPrescription,
        imageUrl,
      };

      if (isEdit && existing) {
        await apiFetch(`/api/medications/${existing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/medications', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save medication.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-200">
          <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900">
            {isEdit ? `Edit Catalog Item · ${existing?.sku}` : 'Register New Pharmacy Item'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">SKU Code</label>
              <input
                type="text"
                required
                disabled={isEdit}
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="RX-0501"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Product Name &amp; Pack
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Amoxicillin 500mg (21s)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Generic / Brand Name
              </label>
              <input
                type="text"
                required
                value={genericName}
                onChange={(e) => setGenericName(e.target.value)}
                placeholder="Amoxicillin (Amoxil)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Dosage Form</label>
              <input
                type="text"
                required
                value={dosageForm}
                onChange={(e) => setDosageForm(e.target.value)}
                placeholder="Capsule"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Strength</label>
              <input
                type="text"
                required
                value={strength}
                onChange={(e) => setStrength(e.target.value)}
                placeholder="500mg (21s)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Manufacturer</label>
              <input
                type="text"
                required
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                placeholder="Novartis Pharma"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Stock Qty</label>
              <input
                type="number"
                min={0}
                required
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reorder Level</label>
              <input
                type="number"
                min={0}
                required
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Retail (₱)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={unitPriceDollars}
                onChange={(e) => setUnitPriceDollars(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Cost (₱)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={costPriceDollars}
                onChange={(e) => setCostPriceDollars(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Batch Number</label>
              <input
                type="text"
                required
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date</label>
              <input
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Shelf Location
              </label>
              <input
                type="text"
                required
                value={storageLocation}
                onChange={(e) => setStorageLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-200">
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={requiresPrescription}
                onChange={(e) => setRequiresPrescription(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>Requires Prescription (Rx)</span>
            </label>

            <div className="flex items-center gap-2">
              <label className="cursor-pointer py-1.5 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                <span>{imageUrl ? 'Change Photo' : 'Attach Photo'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl(null)}
                  className="p-1.5 text-slate-500 hover:text-red-600 border border-slate-300 rounded-lg"
                  title="Remove photo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="py-2 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="py-2 px-5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-60"
            >
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Register Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
