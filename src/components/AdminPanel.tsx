import React, { useCallback, useEffect, useState } from 'react';
import { Shield, UserPlus, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { CatalogSummary, UserProfile, UserRole } from '../types/pharmacy';
import { formatCurrency, formatDateTime, formatNumber } from '../utils/formatters';

interface AdminPanelProps {
  summary: CatalogSummary | null;
  onAddMedication: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ summary, onAddMedication }) => {
  const { apiFetch, user: currentUser } = useAuth();
  const [staffList, setStaffList] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('seller');
  const [creating, setCreating] = useState(false);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ users: UserProfile[] }>('/api/admin/users');
      setStaffList(data.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load staff accounts.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBanner(null);
    setCreating(true);
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, password, role }),
      });
      setBanner(`Staff account created for ${fullName} (${role}).`);
      setFullName('');
      setEmail('');
      setPassword('');
      setRole('seller');
      await loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create staff account.');
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateUser = async (
    targetId: number,
    updates: { role?: UserRole; isActive?: boolean }
  ) => {
    setError(null);
    setBanner(null);
    try {
      await apiFetch(`/api/admin/users/${targetId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      setBanner('Access permissions updated.');
      await loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update staff permissions.');
    }
  };

  const retailVal = summary?.retailValuationCents ?? 0;
  const costVal = summary?.costValuationCents ?? 0;
  const estMargin = retailVal - costVal;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Administration &amp; Access Control
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage pharmacy staff roles, account status, wholesale valuation, and catalog governance.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddMedication}
          className="py-2 px-4 min-h-[38px] text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          Register New Medication
        </button>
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

      {/* Financial Valuation Strip (Admin-Only Cost Visibility) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Inventory Retail Value</div>
          <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {formatCurrency(retailVal)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Across {formatNumber(summary?.totalUnits ?? 0)} shelf units
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Wholesale Cost Basis</div>
          <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {formatCurrency(costVal)}
          </div>
          <div className="text-xs text-slate-500 mt-1">Admin-restricted valuation</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Projected Gross Margin</div>
          <div className="font-mono text-xl font-semibold text-teal-700 tabular-nums mt-1">
            {formatCurrency(estMargin)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {retailVal > 0 ? `${Math.round((estMargin / retailVal) * 100)}%` : '0%'} average margin
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Missing Catalog Photos</div>
          <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {formatNumber(summary?.missingImagesCount ?? 0)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Of {formatNumber(summary?.totalItems ?? 0)} registered SKUs
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Staff Roster Table / Cards */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-teal-700" />
              <h3 className="font-display text-base font-semibold text-slate-900">
                Staff Role Directory
              </h3>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {staffList.length} accounts
            </span>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              <div className="h-10 bg-slate-100 rounded animate-pulse" />
              <div className="h-10 bg-slate-100 rounded animate-pulse" />
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-200">
                {staffList.map((member) => {
                  const isSelf = member.id === currentUser?.id;
                  return (
                    <div key={member.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900 truncate">
                            {member.fullName} {isSelf && '(You)'}
                          </div>
                          <div className="text-xs text-slate-500 truncate">{member.email}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`text-xs font-medium block ${
                              member.isActive ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {member.isActive ? 'Active' : 'Suspended'}
                          </span>
                          <span
                            className={`text-[11px] ${
                              member.emailVerified ? 'text-slate-500' : 'text-amber-600'
                            }`}
                          >
                            {member.emailVerified ? 'Email Verified' : 'Pending Email'}
                          </span>
                        </div>
                      </div>
                      <div className="text-xs text-slate-500">
                        Last Login: {member.lastLoginAt ? formatDateTime(member.lastLoginAt) : '—'}
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          disabled={isSelf}
                          value={member.role}
                          onChange={(e) =>
                            handleUpdateUser(member.id, {
                              role: e.target.value as UserRole,
                            })
                          }
                          className="flex-1 min-h-[38px] px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                        >
                          <option value="admin">Admin</option>
                          <option value="seller">Seller</option>
                        </select>
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() =>
                            handleUpdateUser(member.id, { isActive: !member.isActive })
                          }
                          className="min-h-[38px] py-1.5 px-3 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-40"
                        >
                          {member.isActive ? 'Suspend' : 'Activate'}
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
                      <th className="py-3 px-4">Staff Member</th>
                      <th className="py-3 px-4">Access Role</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Last Login</th>
                      <th className="py-3 px-4 text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {staffList.map((member) => {
                      const isSelf = member.id === currentUser?.id;
                      return (
                        <tr key={member.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">
                              {member.fullName} {isSelf && '(You)'}
                            </div>
                            <div className="text-xs text-slate-500">{member.email}</div>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              disabled={isSelf}
                              value={member.role}
                              onChange={(e) =>
                                handleUpdateUser(member.id, {
                                  role: e.target.value as UserRole,
                                })
                              }
                              className="px-2.5 py-1 text-xs font-medium border border-slate-300 rounded-md bg-white disabled:bg-slate-100"
                            >
                              <option value="admin">Admin</option>
                              <option value="seller">Seller</option>
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`text-xs font-medium block ${
                                member.isActive ? 'text-emerald-700' : 'text-red-600'
                              }`}
                            >
                              {member.isActive ? 'Active' : 'Suspended'}
                            </span>
                            <span
                              className={`text-[11px] ${
                                member.emailVerified ? 'text-slate-500' : 'text-amber-600'
                              }`}
                            >
                              {member.emailVerified ? 'Email Verified' : 'Pending Email'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                            {member.lastLoginAt ? formatDateTime(member.lastLoginAt) : '—'}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() =>
                                handleUpdateUser(member.id, { isActive: !member.isActive })
                              }
                              className="py-1 px-2.5 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-40"
                            >
                              {member.isActive ? 'Suspend' : 'Activate'}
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

        {/* Create Staff Account Form */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3 mb-4">
            <UserPlus className="w-4 h-4 text-teal-700" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Provision Staff Account
            </h3>
          </div>

          <form onSubmit={handleCreateStaff} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Marcus Reyes"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Work Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seller.desk@pharmacy.org"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Initial Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Assigned Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="seller">Seller (Dispensary Counter &amp; Alerts)</option>
                <option value="admin">Admin (Full Pricing, RBAC &amp; Catalog)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-60"
            >
              {creating ? 'Creating Account...' : 'Create Staff Login'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
