import React, { useCallback, useEffect, useState } from 'react';
import { Printer, Download, Calendar } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { MonthlyReportData, UserRole } from '../types/pharmacy';
import { formatCurrency, formatDateTime, formatNumber } from '../utils/formatters';

interface MonthlyReportViewProps {
  effectiveRole: UserRole;
}

export const MonthlyReportView: React.FC<MonthlyReportViewProps> = ({ effectiveRole }) => {
  const { apiFetch } = useAuth();
  const isAdmin = effectiveRole === 'admin';

  const [selectedMonth, setSelectedMonth] = useState<string>(
    new Date().toISOString().slice(0, 7)
  );
  const [report, setReport] = useState<MonthlyReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<MonthlyReportData>(
        `/api/reports/monthly?month=${encodeURIComponent(selectedMonth)}`
      );
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load monthly report.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, selectedMonth]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadCsv = () => {
    if (!report) return;
    const headers = [
      'Reference',
      'Timestamp',
      'SKU',
      'Medication',
      'Category',
      'Action',
      'Qty Delta',
      'Prev Qty',
      'New Qty',
      'Value (PHP)',
      'Operator',
      'Notes',
    ];
    const escapeCell = (v: unknown) => {
      const str = String(v ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = report.movements.map((m) => [
      m.referenceCode,
      m.occurredAt,
      m.sku,
      m.medicationName,
      m.category,
      m.actionType,
      m.quantityDelta,
      m.previousQty,
      m.newQty,
      m.totalValueCents !== undefined ? (m.totalValueCents / 100).toFixed(2) : '',
      m.userName,
      m.notes,
    ]);

    const csv = [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PharmLedger-Monthly-Report-${report.month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Screen Toolbar (hidden when printing) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Monthly Inventory Activity Report
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Consolidated dispensing, replenishment, adjustment, and expiry write-off ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2 bg-white border border-slate-300 rounded-lg px-3 py-1.5 min-h-[38px]">
            <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="text-sm font-mono text-slate-800 focus:outline-none bg-transparent"
            />
          </div>

          <button
            type="button"
            disabled={!report}
            onClick={handleDownloadCsv}
            className="py-2 px-3.5 min-h-[38px] text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            disabled={!report}
            onClick={handlePrint}
            className="py-2 px-4 min-h-[38px] text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading || !report ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
          <div className="h-6 bg-slate-100 rounded w-1/3 animate-pulse" />
          <div className="h-24 bg-slate-100 rounded animate-pulse" />
          <div className="h-48 bg-slate-100 rounded animate-pulse" />
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 lg:p-8 space-y-6 sm:space-y-8 print:border-none print:p-0 print:rounded-none">
          {/* Printable Report Header */}
          <div className="border-b border-slate-300 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-teal-700 uppercase tracking-wider">
                PharmLedger · Official Inventory Audit Statement
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                Monthly Activity Report — {report.monthLabel}
              </h1>
            </div>
            <div className="text-xs text-slate-600 sm:text-right space-y-0.5">
              <div>
                Prepared by: <span className="font-medium text-slate-900">{report.generatedBy}</span>
              </div>
              <div className="font-mono">
                Generated: {formatDateTime(report.generatedAt)}
              </div>
            </div>
          </div>

          {/* Summary KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 print:grid-cols-5 gap-3 sm:gap-4">
            <div className="border border-slate-200 rounded-lg p-3.5">
              <div className="text-xs text-slate-500">Total Logged Events</div>
              <div className="font-mono text-lg sm:text-xl font-semibold text-slate-900 tabular-nums mt-1">
                {formatNumber(report.totals.totalMovements)}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3.5">
              <div className="text-xs text-slate-500">Units Restocked</div>
              <div className="font-mono text-lg sm:text-xl font-semibold text-emerald-700 tabular-nums mt-1">
                +{formatNumber(report.totals.unitsRestocked)}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3.5">
              <div className="text-xs text-slate-500">Units Dispensed</div>
              <div className="font-mono text-lg sm:text-xl font-semibold text-slate-900 tabular-nums mt-1">
                -{formatNumber(report.totals.unitsDispensed)}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-3.5">
              <div className="text-xs text-slate-500">Dispensed Revenue</div>
              <div className="font-mono text-lg sm:text-xl font-semibold text-teal-700 tabular-nums mt-1">
                {formatCurrency(report.totals.dispensedRevenueCents)}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1 border border-slate-200 rounded-lg p-3.5">
              <div className="text-xs text-slate-500">
                {isAdmin ? 'Restock Cost' : 'Expired Write-offs'}
              </div>
              <div className="font-mono text-lg sm:text-xl font-semibold text-slate-900 tabular-nums mt-1">
                {isAdmin
                  ? formatCurrency(report.totals.restockCostCents)
                  : `${formatNumber(report.totals.unitsWrittenOff)}u`}
              </div>
            </div>
          </div>

          {/* Category Summary Table */}
          {report.categorySummary.length > 0 && (
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
                Category Movement Summary
              </h3>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2.5 px-3 font-medium">Category</th>
                      <th className="py-2.5 px-3 font-medium text-right">Transactions</th>
                      <th className="py-2.5 px-3 font-medium text-right">Units In</th>
                      <th className="py-2.5 px-3 font-medium text-right">Units Out</th>
                      <th className="py-2.5 px-3 font-medium text-right">Activity Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.categorySummary.map((c) => (
                      <tr key={c.category}>
                        <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap">
                          {c.category}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {c.movements}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                          +{c.restocked}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                          -{c.dispensed}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap">
                          {formatCurrency(c.valueCents)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Full Itemized Monthly Ledger */}
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
              Itemized Monthly Activity Ledger ({report.movements.length} entries)
            </h3>

            {report.movements.length === 0 ? (
              <div className="p-8 border border-slate-200 rounded-lg text-center text-sm text-slate-500">
                No inventory movements were recorded during {report.monthLabel}.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2.5 px-3 font-medium">Ref Code</th>
                      <th className="py-2.5 px-3 font-medium">Date</th>
                      <th className="py-2.5 px-3 font-medium">SKU / Medication</th>
                      <th className="py-2.5 px-3 font-medium">Type</th>
                      <th className="py-2.5 px-3 font-medium text-right">Prev</th>
                      <th className="py-2.5 px-3 font-medium text-right">Delta</th>
                      <th className="py-2.5 px-3 font-medium text-right">Balance</th>
                      <th className="py-2.5 px-3 font-medium text-right">Value</th>
                      <th className="py-2.5 px-3 font-medium">Staff</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.movements.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {m.referenceCode}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {m.occurredAt.slice(0, 10)}
                        </td>
                        <td className="py-2 px-3">
                          <div className="font-medium text-slate-900">{m.medicationName}</div>
                          <div className="text-slate-500 font-mono">
                            {m.sku} · {m.batchNumber}
                          </div>
                        </td>
                        <td className="py-2 px-3 capitalize text-slate-700 whitespace-nowrap">
                          {m.actionType.replace('_', ' ')}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">
                          {m.previousQty}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono font-semibold tabular-nums ${
                            m.quantityDelta > 0 ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                          {m.newQty}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {m.totalValueCents !== undefined
                            ? formatCurrency(m.totalValueCents)
                            : 'Restricted'}
                        </td>
                        <td className="py-2 px-3 text-slate-600 whitespace-nowrap">{m.userName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Print Sign-Off Block */}
          <div className="pt-8 mt-8 border-t border-slate-300 grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-8 sm:gap-10">
            <div>
              <div className="h-10 border-b border-slate-400" />
              <div className="mt-1.5 text-xs text-slate-600">
                Pharmacist-in-Charge Signature &amp; License No.
              </div>
            </div>
            <div>
              <div className="h-10 border-b border-slate-400" />
              <div className="mt-1.5 text-xs text-slate-600">
                Inventory Auditor / Admin Verification Date
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
