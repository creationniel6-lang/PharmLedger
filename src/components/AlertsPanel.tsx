import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Clock, PackageCheck, RefreshCw, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { MedicationItem, ReorderRequestItem, UserRole } from '../types/pharmacy';
import { formatDateTime, getExpiryStatus, getStockStatus } from '../utils/formatters';

interface AlertsPanelProps {
  effectiveRole: UserRole;
  onQuickUpdate: (item: MedicationItem) => void;
  onDataChanged: () => void;
}

export const AlertsPanel: React.FC<AlertsPanelProps> = ({
  effectiveRole,
  onQuickUpdate,
  onDataChanged,
}) => {
  const { apiFetch } = useAuth();
  const isAdmin = effectiveRole === 'admin';

  const [tab, setTab] = useState<'low_stock' | 'expiring' | 'requests'>('low_stock');
  const [lowStockItems, setLowStockItems] = useState<MedicationItem[]>([]);
  const [expiringItems, setExpiringItems] = useState<MedicationItem[]>([]);
  const [requests, setRequests] = useState<ReorderRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<number | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{
        lowStockItems: MedicationItem[];
        expiringItems: MedicationItem[];
        requests: ReorderRequestItem[];
      }>('/api/reorders');
      setLowStockItems(data.lowStockItems);
      setExpiringItems(data.expiringItems);
      setRequests(data.requests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load alerts.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const handleRequestReorder = async (item: MedicationItem) => {
    setActionBusyId(item.id);
    setBanner(null);
    setError(null);
    try {
      const suggestedQty = Math.max(30, item.reorderLevel * 2 - item.stockQty);
      await apiFetch('/api/reorders', {
        method: 'POST',
        body: JSON.stringify({
          medicationId: item.id,
          requestedQty: suggestedQty,
          supplierName: item.manufacturer,
          notes:
            item.stockQty === 0
              ? 'Urgent zero-stock replenishment'
              : `Below reorder threshold (${item.stockQty}/${item.reorderLevel})`,
        }),
      });
      setBanner(`Reorder request queued for ${item.name} (+${suggestedQty} units).`);
      await loadAlerts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit reorder request.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleUpdateOrderStatus = async (
    reqId: number,
    status: 'ordered' | 'received' | 'dismissed'
  ) => {
    setActionBusyId(reqId);
    setBanner(null);
    setError(null);
    try {
      await apiFetch(`/api/reorders/${reqId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setBanner(
        status === 'received'
          ? 'Purchase order received and shelf stock updated automatically.'
          : `Purchase order marked as ${status}.`
      );
      await loadAlerts();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update purchase order.');
    } finally {
      setActionBusyId(null);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Reorder &amp; Expiration Alerts
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Monitor safety stock thresholds, expiring batches within 60 days, and supplier reorders.
          </p>
        </div>

        <div className="flex items-center gap-2 min-w-0 max-w-full">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setTab('low_stock')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === 'low_stock'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Low &amp; Out of Stock ({lowStockItems.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('expiring')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === 'expiring'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Expiry Watch ({expiringItems.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('requests')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === 'requests'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Reorder Queue ({requests.filter((r) => r.status === 'pending' || r.status === 'ordered').length})
            </button>
          </div>
          <button
            type="button"
            onClick={loadAlerts}
            className="p-2 min-h-[36px] min-w-[36px] border border-slate-300 bg-white hover:bg-slate-50 rounded-lg text-slate-600 shrink-0 inline-flex items-center justify-center"
            title="Refresh alerts"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {banner && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {banner}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-3">
          <div className="h-5 bg-slate-100 rounded w-1/3 animate-pulse" />
          <div className="h-10 bg-slate-100 rounded animate-pulse" />
          <div className="h-10 bg-slate-100 rounded animate-pulse" />
          <div className="h-10 bg-slate-100 rounded animate-pulse" />
        </div>
      ) : tab === 'low_stock' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {lowStockItems.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              All catalog items are currently above their minimum reorder levels.
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-200">
                {lowStockItems.map((item) => {
                  const st = getStockStatus(item.stockQty, item.reorderLevel);
                  return (
                    <div key={item.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900">{item.name}</div>
                          <div className="text-xs text-slate-500 font-mono mt-0.5">
                            {item.sku} · {item.manufacturer}
                          </div>
                          <div className="text-xs text-slate-500">
                            {item.category} · {item.storageLocation}
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${
                            st.tone === 'critical' ? 'text-red-600' : 'text-amber-700'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {st.label}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                        <span className="text-slate-500">
                          Current:{' '}
                          <strong className="font-mono text-slate-900">{item.stockQty}</strong>
                        </span>
                        <span className="text-slate-500">
                          Min Level:{' '}
                          <strong className="font-mono text-slate-700">{item.reorderLevel}</strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={actionBusyId === item.id}
                          onClick={() => handleRequestReorder(item)}
                          className="flex-1 min-h-[38px] py-1.5 px-3 text-xs font-medium text-teal-700 bg-white border border-teal-700 hover:bg-teal-50 rounded-lg inline-flex items-center justify-center gap-1 transition-colors"
                        >
                          <Send className="w-3 h-3" />
                          <span>Flag Reorder</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickUpdate(item)}
                          className="flex-1 min-h-[38px] py-1.5 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                        >
                          Update Stock
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">SKU</th>
                      <th className="py-3 px-4">Medication &amp; Category</th>
                      <th className="py-3 px-4">Supplier</th>
                      <th className="py-3 px-4 text-right">Current</th>
                      <th className="py-3 px-4 text-right">Min Level</th>
                      <th className="py-3 px-4">Alert Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {lowStockItems.map((item) => {
                      const st = getStockStatus(item.stockQty, item.reorderLevel);
                      return (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                            {item.sku}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-900">{item.name}</div>
                            <div className="text-xs text-slate-500">
                              {item.category} · {item.storageLocation}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">{item.manufacturer}</td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                            {item.stockQty}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                            {item.reorderLevel}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                st.tone === 'critical' ? 'text-red-600' : 'text-amber-700'
                              }`}
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                              {st.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2">
                            <button
                              type="button"
                              disabled={actionBusyId === item.id}
                              onClick={() => handleRequestReorder(item)}
                              className="py-1.5 px-3 text-xs font-medium text-teal-700 bg-white border border-teal-700 hover:bg-teal-50 rounded-lg inline-flex items-center gap-1 transition-colors"
                            >
                              <Send className="w-3 h-3" />
                              <span>Flag Reorder</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onQuickUpdate(item)}
                              className="py-1.5 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                            >
                              Update Stock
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
        </div>
      ) : tab === 'expiring' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {expiringItems.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No expired or 60-day expiring batches detected.
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-200">
                {expiringItems.map((item) => {
                  const exp = getExpiryStatus(item.expiryDate);
                  return (
                    <div key={item.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900">{item.name}</div>
                          <div className="text-xs text-slate-500 font-mono mt-0.5">
                            {item.sku} · {item.batchNumber}
                          </div>
                          <div className="text-xs text-slate-500">{item.storageLocation}</div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${
                            exp.tone === 'critical' ? 'text-red-600' : 'text-amber-700'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          {exp.label}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                        <span className="text-slate-500">
                          Expiry: <strong className="font-mono text-slate-900">{item.expiryDate}</strong>
                        </span>
                        <span className="text-slate-500">
                          Shelf Qty: <strong className="font-mono text-slate-900">{item.stockQty}</strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onQuickUpdate(item)}
                        className="w-full min-h-[38px] py-1.5 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                      >
                        Manage Batch
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">SKU</th>
                      <th className="py-3 px-4">Medication</th>
                      <th className="py-3 px-4">Batch</th>
                      <th className="py-3 px-4">Expiry Date</th>
                      <th className="py-3 px-4">Window</th>
                      <th className="py-3 px-4 text-right">Shelf Qty</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {expiringItems.map((item) => {
                      const exp = getExpiryStatus(item.expiryDate);
                      return (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                            {item.sku}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-900">{item.name}</div>
                            <div className="text-xs text-slate-500">{item.storageLocation}</div>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-xs text-slate-600">
                            {item.batchNumber}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-xs text-slate-900 tabular-nums">
                            {item.expiryDate}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                exp.tone === 'critical' ? 'text-red-600' : 'text-amber-700'
                              }`}
                            >
                              <Clock className="w-3.5 h-3.5" />
                              {exp.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                            {item.stockQty}
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onQuickUpdate(item)}
                              className="py-1.5 px-3 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                            >
                              Manage Batch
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
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {requests.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No reorder requests submitted yet.
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-200">
                {requests.map((req) => (
                  <div key={req.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-xs text-slate-500">
                          PO-{String(req.id).padStart(4, '0')} · {req.sku}
                        </div>
                        <div className="font-semibold text-sm text-slate-900 mt-0.5">
                          {req.medicationName}
                        </div>
                        <div className="text-xs text-slate-500">{req.supplierName}</div>
                      </div>
                      <span
                        className={`text-xs font-medium capitalize shrink-0 ${
                          req.status === 'received'
                            ? 'text-emerald-700'
                            : req.status === 'ordered'
                            ? 'text-teal-700'
                            : req.status === 'dismissed'
                            ? 'text-slate-400'
                            : 'text-amber-700'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                      <span className="text-slate-500">
                        Requested:{' '}
                        <strong className="font-mono text-slate-900">+{req.requestedQty}</strong>
                      </span>
                      <span className="text-slate-500">{formatDateTime(req.createdAt)}</span>
                    </div>
                    {isAdmin && (req.status === 'pending' || req.status === 'ordered') && (
                      <div className="flex items-center gap-2">
                        {req.status === 'pending' && (
                          <button
                            type="button"
                            disabled={actionBusyId === req.id}
                            onClick={() => handleUpdateOrderStatus(req.id, 'ordered')}
                            className="flex-1 min-h-[38px] py-1.5 px-3 text-xs font-medium text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg"
                          >
                            Mark Ordered
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={actionBusyId === req.id}
                          onClick={() => handleUpdateOrderStatus(req.id, 'received')}
                          className="flex-1 min-h-[38px] py-1.5 px-3 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center justify-center gap-1"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          <span>Receive Stock</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">Order</th>
                      <th className="py-3 px-4">Medication</th>
                      <th className="py-3 px-4">Supplier</th>
                      <th className="py-3 px-4 text-right">Requested</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Created</th>
                      {isAdmin && <th className="py-3 px-4 text-right">Admin Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {requests.map((req) => (
                      <tr key={req.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-600">
                          PO-{String(req.id).padStart(4, '0')}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900">{req.medicationName}</div>
                          <div className="text-xs text-slate-500">
                            {req.sku} · Shelf: {req.currentStock} / Min: {req.reorderLevel}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{req.supplierName}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                          +{req.requestedQty}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`text-xs font-medium capitalize ${
                              req.status === 'received'
                                ? 'text-emerald-700'
                                : req.status === 'ordered'
                                ? 'text-teal-700'
                                : req.status === 'dismissed'
                                ? 'text-slate-400'
                                : 'text-amber-700'
                            }`}
                          >
                            {req.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTime(req.createdAt)}
                        </td>
                        {isAdmin && (
                          <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2">
                            {req.status === 'pending' && (
                              <button
                                type="button"
                                disabled={actionBusyId === req.id}
                                onClick={() => handleUpdateOrderStatus(req.id, 'ordered')}
                                className="py-1.5 px-3 text-xs font-medium text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg"
                              >
                                Mark Ordered
                              </button>
                            )}
                            {(req.status === 'pending' || req.status === 'ordered') && (
                              <button
                                type="button"
                                disabled={actionBusyId === req.id}
                                onClick={() => handleUpdateOrderStatus(req.id, 'received')}
                                className="py-1.5 px-3 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1"
                              >
                                <PackageCheck className="w-3.5 h-3.5" />
                                <span>Receive Stock</span>
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
