import React, { useCallback, useEffect, useState } from 'react';
import {
  Package,
  Tag,
  CalendarClock,
  TrendingUp,
  FileText,
  Users,
  ShoppingBag,
  Boxes,
  Bell,
  Plus,
  Search,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  Settings,
  AlertTriangle,
  Building2,
  Pill,
  ImagePlus,
  Edit3,
  Trash2,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type {
  CatalogSummary,
  MedicationItem,
  PaginationInfo,
  UserRole,
} from '../types/pharmacy';
import {
  formatCurrency,
  formatNumber,
  getExpiryStatus,
  getStockStatus,
  processImageFileToDataUrl,
} from '../utils/formatters';
import { QuickStockModal } from './QuickStockModal';
import { MedicationFormModal } from './MedicationFormModal';
import { AlertsPanel } from './AlertsPanel';
import { SellerPanel } from './SellerPanel';
import { AdminPanel } from './AdminPanel';
import { AnalyticsView } from './AnalyticsView';
import { MonthlyReportView } from './MonthlyReportView';
import { RetailPricingView } from './RetailPricingView';

type ActiveSection =
  | 'inventory'
  | 'pricing'
  | 'alerts'
  | 'analytics'
  | 'reports'
  | 'admin'
  | 'seller'
  | 'replenish';

interface ManufacturerStat {
  manufacturer: string;
  skuCount: number;
  totalUnits: number;
  lowStockCount: number;
}

interface FeaturedAlert {
  name: string;
  batchNumber: string;
  stockQty: number;
  reorderLevel: number;
  expiryDate: string;
}

export const DashboardWorkspace: React.FC = () => {
  const { user, logout, apiFetch } = useAuth();
  const actualRole: UserRole = user?.role === 'admin' ? 'admin' : 'seller';

  const [rolePreview, setRolePreview] = useState<UserRole>(actualRole);
  const effectiveRole: UserRole = actualRole === 'admin' ? rolePreview : 'seller';
  const isAdmin = effectiveRole === 'admin';

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<ActiveSection>(
    actualRole === 'seller' ? 'seller' : 'inventory'
  );

  // Inventory State
  const [items, setItems] = useState<MedicationItem[]>([]);
  const [summary, setSummary] = useState<CatalogSummary | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [manufacturers, setManufacturers] = useState<ManufacturerStat[]>([]);
  const [featuredAlert, setFeaturedAlert] = useState<FeaturedAlert | null>(null);
  const [pagination, setPagination] = useState<PaginationInfo>({
    page: 1,
    pageSize: 25,
    total: 0,
    totalPages: 1,
  });

  const [viewMode, setViewMode] = useState<'batches' | 'manufacturers'>('batches');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [classificationFilter, setClassificationFilter] = useState('all');
  const [manufacturerFilter, setManufacturerFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('sku');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<number | null>(null);

  // Modals
  const [quickModalItem, setQuickModalItem] = useState<MedicationItem | null>(null);
  const [editModalItem, setEditModalItem] = useState<MedicationItem | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const fetchInventory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const effectiveStatus =
        activeSection === 'replenish' && statusFilter === 'all'
          ? 'no_image'
          : statusFilter;

      const params = new URLSearchParams({
        search,
        category: categoryFilter,
        classification: classificationFilter,
        manufacturer: manufacturerFilter,
        status: effectiveStatus,
        sort: sortBy,
        page: String(page),
        pageSize: '25',
      });
      const res = await apiFetch<{
        items: MedicationItem[];
        pagination: PaginationInfo;
        summary: CatalogSummary;
        categories: string[];
        manufacturers: ManufacturerStat[];
        featuredAlert: FeaturedAlert | null;
      }>(`/api/medications?${params.toString()}`);

      setItems(res.items);
      setPagination(res.pagination);
      setSummary(res.summary);
      setCategories(res.categories);
      setManufacturers(res.manufacturers);
      setFeaturedAlert(res.featuredAlert);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inventory.');
    } finally {
      setLoading(false);
    }
  }, [
    apiFetch,
    activeSection,
    search,
    categoryFilter,
    classificationFilter,
    manufacturerFilter,
    statusFilter,
    sortBy,
    page,
  ]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchInventory();
    }, 180);
    return () => clearTimeout(t);
  }, [fetchInventory]);

  const handleInlineQuickStock = async (
    item: MedicationItem,
    actionType: 'dispense' | 'restock',
    qty: number
  ) => {
    setBusyItemId(item.id);
    setError(null);
    setToast(null);
    try {
      await apiFetch(`/api/medications/${item.id}/stock-action`, {
        method: 'POST',
        body: JSON.stringify({
          actionType,
          quantity: qty,
          notes:
            actionType === 'dispense'
              ? 'Quick dashboard dispense'
              : `Quick shelf restock (+${qty})`,
        }),
      });
      setToast(
        `${item.sku} (${item.name}) updated: ${
          actionType === 'dispense' ? `-${qty}` : `+${qty}`
        } units.`
      );
      await fetchInventory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stock update failed.');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleInlineImageUpload = async (
    item: MedicationItem,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyItemId(item.id);
    setError(null);
    setToast(null);
    try {
      const dataUrl = await processImageFileToDataUrl(file);
      await apiFetch(`/api/medications/${item.id}/image`, {
        method: 'PATCH',
        body: JSON.stringify({ imageUrl: dataUrl }),
      });
      setToast(`Product photo saved for ${item.sku} · ${item.name}.`);
      await fetchInventory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload photo.');
    } finally {
      setBusyItemId(null);
      e.target.value = '';
    }
  };

  const handleDeleteMedication = async (item: MedicationItem) => {
    setBusyItemId(item.id);
    setError(null);
    setToast(null);
    try {
      await apiFetch(`/api/medications/${item.id}`, { method: 'DELETE' });
      setToast(`Removed ${item.sku} from catalog.`);
      await fetchInventory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete item.');
    } finally {
      setBusyItemId(null);
    }
  };

  const alertCount =
    (summary?.lowStockCount ?? 0) +
    (summary?.outOfStockCount ?? 0) +
    (summary?.expiringSoonCount ?? 0) +
    (summary?.expiredCount ?? 0);

  const adminNav: Array<{
    id: ActiveSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'inventory', label: 'Inventory & Stock', icon: Package },
    { id: 'pricing', label: 'Retail Pricing', icon: Tag },
    { id: 'alerts', label: 'Expiry Monitor', icon: CalendarClock, badge: alertCount },
    { id: 'analytics', label: 'Profit & Trends', icon: TrendingUp },
    { id: 'reports', label: 'Monthly Reports', icon: FileText },
    { id: 'admin', label: 'Staff & Access', icon: Users },
  ];

  const sellerNav: Array<{
    id: ActiveSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'seller', label: 'POS Checkout', icon: ShoppingBag },
    { id: 'replenish', label: 'Shelf Replenishment', icon: Boxes },
  ];

  const breadcrumbMap: Record<ActiveSection, string> = {
    inventory: isAdmin
      ? 'Admin Panel / Inventory & Batches'
      : 'Seller Panel / Stock Lookup',
    pricing: 'Admin Panel / Retail Pricing',
    alerts: 'Admin Panel / Expiry & Reorder Alerts',
    analytics: 'Admin Panel / Profit & Trends',
    reports: 'Admin Panel / Monthly Activity Reports',
    admin: 'Admin Panel / Staff & Access Control',
    seller: 'Seller Panel / POS Checkout',
    replenish: 'Seller Panel / Shelf Replenishment & Photos',
  };

  const showCatalogGrid = activeSection === 'inventory' || activeSection === 'replenish';

  const navigateToSection = (id: ActiveSection) => {
    setActiveSection(id);
    if (id === 'inventory') setStatusFilter('all');
    if (id === 'replenish') {
      setStatusFilter('no_image');
      setPage(1);
    }
    setMobileDrawerOpen(false);
  };

  const renderSidebarBody = (isMobileDrawer: boolean) => (
    <>
      {/* Sidebar Brand Header */}
      <div className="px-5 pt-5 pb-4 border-b border-slate-800/80 flex items-start justify-between gap-2">
        <div>
          <div className="font-display text-lg font-bold tracking-tight text-white">
            PharmLedger
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            {isAdmin ? 'Admin & Counter Access' : 'Dispensary Counter Access'}
          </div>
        </div>
        <div className="flex items-center gap-1 text-slate-400">
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigateToSection('admin')}
              className="p-1.5 rounded-md hover:bg-slate-800 hover:text-white transition-colors"
              title="Access Control Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              isMobileDrawer ? setMobileDrawerOpen(false) : setSidebarCollapsed(true)
            }
            className="p-1.5 rounded-md hover:bg-slate-800 hover:text-white transition-colors"
            title={isMobileDrawer ? 'Close navigation menu' : 'Collapse sidebar'}
          >
            {isMobileDrawer ? (
              <X className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Scrollable Nav Sections */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {isAdmin ? (
          <div>
            <div className="px-3 mb-2 text-xs font-medium text-slate-500">
              Admin Console
            </div>
            <nav className="space-y-1">
              {adminNav.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateToSection(item.id)}
                    className={`w-full px-3 py-2.5 min-h-[40px] rounded-lg text-sm font-medium flex items-center justify-between gap-2 transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          active ? 'text-white' : 'text-slate-400'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        ) : (
          <div>
            <div className="px-3 mb-2 text-xs font-medium text-slate-500">
              Inventory &amp; Reports
            </div>
            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => navigateToSection('inventory')}
                className={`w-full px-3 py-2.5 min-h-[40px] rounded-lg text-sm font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap ${
                  activeSection === 'inventory'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Package className="w-4 h-4 shrink-0" />
                <span>Inventory &amp; Stock</span>
              </button>
              <button
                type="button"
                onClick={() => navigateToSection('alerts')}
                className={`w-full px-3 py-2.5 min-h-[40px] rounded-lg text-sm font-medium flex items-center justify-between gap-2 transition-colors whitespace-nowrap ${
                  activeSection === 'alerts'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <CalendarClock className="w-4 h-4 shrink-0" />
                  <span>Expiry Monitor</span>
                </span>
                {alertCount > 0 && (
                  <span className="font-mono text-xs tabular-nums">{alertCount}</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => navigateToSection('reports')}
                className={`w-full px-3 py-2.5 min-h-[40px] rounded-lg text-sm font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap ${
                  activeSection === 'reports'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span>Monthly Reports</span>
              </button>
            </nav>
          </div>
        )}

        <div>
          <div className="px-3 mb-2 text-xs font-medium text-slate-500">
            Seller Panel
          </div>
          <nav className="space-y-1">
            {sellerNav.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateToSection(item.id)}
                  className={`w-full px-3 py-2.5 min-h-[40px] rounded-lg text-sm font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Bottom Pinned Profile & Role Switcher */}
      <div className="p-4 border-t border-slate-800/80 space-y-3 bg-[#090E1A]">
        {actualRole === 'admin' && (
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setRolePreview('admin')}
              className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors ${
                rolePreview === 'admin'
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Admin
            </button>
            <button
              type="button"
              onClick={() => {
                setRolePreview('seller');
                if (activeSection === 'admin' || activeSection === 'pricing') {
                  setActiveSection('seller');
                }
                setMobileDrawerOpen(false);
              }}
              className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors ${
                rolePreview === 'seller'
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Staff View
            </button>
          </div>
        )}

        <div>
          <div className="text-sm font-semibold text-white truncate">
            {user?.fullName}
          </div>
          <div className="text-xs text-slate-400 truncate">
            {user?.email} · {effectiveRole === 'admin' ? 'Admin' : 'Seller'}
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="w-full py-2 px-3 min-h-[40px] rounded-lg border border-slate-700 bg-slate-900/60 hover:bg-slate-800 text-xs font-medium text-slate-200 flex items-center justify-center gap-2 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex overflow-x-hidden">
      {/* Desktop Persistent Sidebar (lg and up) */}
      {!sidebarCollapsed && (
        <aside className="hidden lg:flex w-64 bg-[#0B1120] text-slate-300 flex-col shrink-0 print:hidden select-none sticky top-0 h-screen">
          {renderSidebarBody(false)}
        </aside>
      )}

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#0B1120] text-slate-300 flex flex-col h-full select-none">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Bar */}
        <header className="h-14 bg-white border-b border-slate-200 px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4 shrink-0 print:hidden">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="hidden lg:inline-flex py-1.5 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {sidebarCollapsed ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Show Menu</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Maximize</span>
                </>
              )}
            </button>

            <div className="text-xs sm:text-sm font-medium text-slate-700 truncate">
              {breadcrumbMap[activeSection]}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigateToSection('alerts')}
              className="py-1.5 px-2.5 sm:px-3 min-h-[36px] rounded-lg border border-red-200 bg-red-50/40 hover:bg-red-50 text-xs font-medium text-red-600 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Bell className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Expiry &amp; Stock Alerts ({alertCount})</span>
              <span className="sm:hidden font-mono">{alertCount}</span>
            </button>

            {isAdmin ? (
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="py-1.5 px-2.5 sm:px-3.5 min-h-[36px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Add Product</span>
                <span className="sm:hidden">Add</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigateToSection('seller')}
                className="py-1.5 px-2.5 sm:px-3.5 min-h-[36px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">POS Checkout</span>
                <span className="sm:hidden">POS</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Workspace Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1480px] w-full mx-auto space-y-5 print:p-0">

          {showCatalogGrid && (
            <div className="space-y-5">
              {/* Alert Strip Banner */}
              {alertCount > 0 && featuredAlert && (
                <div className="bg-red-50/70 border border-red-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 text-sm text-red-700">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      {alertCount} inventory alert(s): {featuredAlert.name} (
                      {featuredAlert.batchNumber}) is{' '}
                      {featuredAlert.stockQty <= featuredAlert.reorderLevel
                        ? 'below minimum stock'
                        : 'expiring soon'}
                      {alertCount > 1 ? ` and ${alertCount - 1} more batch warning(s).` : '.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSection('alerts')}
                    className="text-xs font-medium text-red-700 underline hover:text-red-900 whitespace-nowrap self-start sm:self-auto"
                  >
                    Review Alerts
                  </button>
                </div>
              )}

              {/* Page Title & Action Toolbar */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                    {activeSection === 'replenish'
                      ? 'Shelf Replenishment & Product Photos'
                      : 'Inventory & Batch Expiration Control'}
                  </h1>
                  <p className="text-sm text-slate-500 mt-0.5">
                    {activeSection === 'replenish'
                      ? 'Put pre-registered items on stock and click any thumbnail slot to attach product photos.'
                      : 'Add products, monitor live stock deductions from Seller POS, and manage expiring batches.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('no_image');
                      setViewMode('batches');
                      setPage(1);
                    }}
                    className="py-2 px-3.5 rounded-lg border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 text-xs font-medium text-emerald-700 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>
                      Missing Photos ({summary ? formatNumber(summary.missingImagesCount) : '0'})
                    </span>
                  </button>

                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => setActiveSection('pricing')}
                        className="py-2 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>Manage Retail Prices</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowAddModal(true)}
                        className="py-2 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Medicine</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* 4-Column KPI Summary Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">Catalog SKUs</div>
                  <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
                    {summary ? formatNumber(summary.totalItems) : '—'}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {summary
                      ? `${formatNumber(summary.totalUnits)} total units on shelf`
                      : 'Loading...'}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    {isAdmin ? 'Inventory Cost Value' : 'Shelf Retail Value'}
                  </div>
                  <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
                    {summary
                      ? formatCurrency(
                          isAdmin
                            ? summary.costValuationCents ?? summary.retailValuationCents
                            : summary.retailValuationCents
                        )
                      : '—'}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {isAdmin
                      ? `Retail value ${formatCurrency(summary?.retailValuationCents)}`
                      : 'Live stock valuation at retail'}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('expiring');
                    setViewMode('batches');
                    setPage(1);
                  }}
                  className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 text-left transition-colors"
                >
                  <div className="text-xs font-medium text-slate-500">Expiry Alerts (≤30d)</div>
                  <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
                    {summary
                      ? formatNumber(summary.expiredCount + summary.expiringSoonCount)
                      : '—'}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {summary
                      ? `${summary.expiredCount} expired · ${summary.expiringSoonCount} expiring soon`
                      : 'Checking batches...'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('reorder_all');
                    setViewMode('batches');
                    setPage(1);
                  }}
                  className="bg-white border border-slate-200 hover:border-amber-300 rounded-xl p-5 text-left transition-colors"
                >
                  <div className="text-xs font-medium text-slate-500">Low / Out of Stock</div>
                  <div className="font-mono text-2xl font-bold text-amber-600 tabular-nums mt-1.5">
                    {summary
                      ? formatNumber(summary.lowStockCount + summary.outOfStockCount)
                      : '—'}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Batches at or below min threshold
                  </div>
                </button>
              </div>

              {toast && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center justify-between">
                  <span>{toast}</span>
                  <button
                    type="button"
                    onClick={() => setToast(null)}
                    className="text-xs font-medium underline ml-4"
                  >
                    Dismiss
                  </button>
                </div>
              )}
              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                  {error}
                </div>
              )}

              {/* Search & Multi-Filter Control Card */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-xl">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setViewMode('batches');
                        setPage(1);
                      }}
                      placeholder="Search medicine, generic, SKU, batch, classification..."
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto">
                    <button
                      type="button"
                      onClick={() => setViewMode('batches')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        viewMode === 'batches'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All Batches
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('manufacturers')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                        viewMode === 'manufacturers'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>By Manufacturer ({manufacturers.length})</span>
                    </button>
                  </div>
                </div>

                {/* Dropdowns + Status Filter Tabs */}
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-2.5">
                    <select
                      value={categoryFilter}
                      onChange={(e) => {
                        setCategoryFilter(e.target.value);
                        setViewMode('batches');
                        setPage(1);
                      }}
                      className="w-full sm:w-auto px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700"
                    >
                      <option value="all">All Categories</option>
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>

                    <select
                      value={classificationFilter}
                      onChange={(e) => {
                        setClassificationFilter(e.target.value);
                        setViewMode('batches');
                        setPage(1);
                      }}
                      className="w-full sm:w-auto px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700"
                    >
                      <option value="all">All Product Classifications</option>
                      <option value="rx">Prescription Required (Rx)</option>
                      <option value="otc">Over-the-Counter (OTC)</option>
                    </select>

                    <select
                      value={manufacturerFilter}
                      onChange={(e) => {
                        setManufacturerFilter(e.target.value);
                        setViewMode('batches');
                        setPage(1);
                      }}
                      className="w-full sm:w-auto px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700"
                    >
                      <option value="all">
                        All Drug Manufacturers ({manufacturers.length})
                      </option>
                      {manufacturers.map((m) => (
                        <option key={m.manufacturer} value={m.manufacturer}>
                          {m.manufacturer} ({m.skuCount})
                        </option>
                      ))}
                    </select>

                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                      className="w-full sm:w-auto px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700"
                    >
                      <option value="sku">Sort: SKU</option>
                      <option value="name">Sort: Name</option>
                      <option value="stock_asc">Sort: Lowest Stock</option>
                      <option value="expiry_asc">Sort: Earliest Expiry</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'expired', label: 'Expired' },
                      { id: 'expiring', label: 'Expiring ≤30d' },
                      { id: 'expiring_12m', label: 'Expiring ≤12M' },
                      { id: 'reorder_all', label: 'Low Stock' },
                      { id: 'healthy', label: 'Healthy' },
                      { id: 'no_image', label: 'No Photo' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setStatusFilter(tab.id);
                          setViewMode('batches');
                          setPage(1);
                        }}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          statusFilter === tab.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Manufacturer Summary View OR Inventory Table */}
              {viewMode === 'manufacturers' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {manufacturers.map((m) => (
                    <button
                      key={m.manufacturer}
                      type="button"
                      onClick={() => {
                        setManufacturerFilter(m.manufacturer);
                        setViewMode('batches');
                        setPage(1);
                      }}
                      className="bg-white border border-slate-200 hover:border-emerald-500 rounded-xl p-5 text-left transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-display font-semibold text-slate-900">
                          {m.manufacturer}
                        </div>
                        <span className="font-mono text-xs text-emerald-700 font-medium">
                          {m.skuCount} SKUs
                        </span>
                      </div>
                      <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                        <span className="font-mono tabular-nums">
                          {formatNumber(m.totalUnits)} shelf units
                        </span>
                        <span
                          className={
                            m.lowStockCount > 0 ? 'text-amber-700 font-medium' : 'text-slate-500'
                          }
                        >
                          {m.lowStockCount} low stock
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  {loading ? (
                    <div className="p-6 space-y-3">
                      {Array.from({ length: 8 }).map((_, i) => (
                        <div key={i} className="h-14 bg-slate-100 rounded animate-pulse" />
                      ))}
                    </div>
                  ) : items.length === 0 ? (
                    <div className="p-12 text-center space-y-3">
                      <p className="text-sm text-slate-500">
                        No medications match your current search or filter criteria.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearch('');
                          setCategoryFilter('all');
                          setClassificationFilter('all');
                          setManufacturerFilter('all');
                          setStatusFilter('all');
                          setPage(1);
                        }}
                        className="py-2 px-4 text-xs font-medium text-emerald-700 border border-emerald-600 rounded-lg hover:bg-emerald-50"
                      >
                        Reset Filters
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Mobile Card List (< md) */}
                      <div className="md:hidden divide-y divide-slate-200">
                        {items.map((item) => {
                          const stockState = getStockStatus(item.stockQty, item.reorderLevel);
                          const expState = getExpiryStatus(item.expiryDate);
                          const isBusy = busyItemId === item.id;
                          const costCents = item.costPriceCents ?? 0;
                          const marginPct =
                            item.unitPriceCents > 0 && isAdmin
                              ? Math.round(
                                  ((item.unitPriceCents - costCents) / item.unitPriceCents) *
                                    100
                                )
                              : 0;

                          return (
                            <div key={item.id} className="p-4 space-y-3">
                              <div className="flex items-start gap-3">
                                <label
                                  className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 overflow-hidden cursor-pointer hover:border-emerald-600"
                                  title={
                                    item.imageUrl
                                      ? 'Tap to replace photo'
                                      : 'Tap to upload photo'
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
                                    <Pill className="w-4 h-4 text-slate-400" />
                                  )}
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    disabled={isBusy}
                                    onChange={(e) => handleInlineImageUpload(item, e)}
                                    className="sr-only"
                                  />
                                </label>
                                <div className="min-w-0 flex-1">
                                  <div className="font-semibold text-sm text-slate-900">
                                    {item.name}
                                  </div>
                                  <div className="text-xs text-slate-500 mt-0.5 truncate">
                                    {item.genericName} · {item.category}
                                  </div>
                                  <div className="font-mono text-xs text-slate-500 mt-0.5">
                                    {item.sku} · {item.batchNumber} · {item.storageLocation}
                                  </div>
                                </div>
                              </div>

                              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                                <div>
                                  <div className="text-slate-500">Stock / Min</div>
                                  <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                                    {item.stockQty} / {item.reorderLevel}
                                  </div>
                                  <div
                                    className={`font-medium ${
                                      stockState.tone === 'critical'
                                        ? 'text-red-600'
                                        : stockState.tone === 'warning'
                                        ? 'text-amber-700'
                                        : 'text-slate-600'
                                    }`}
                                  >
                                    {stockState.label}
                                  </div>
                                </div>

                                <div>
                                  <div className="text-slate-500">
                                    {isAdmin ? 'Cost / Retail' : 'Retail'}
                                  </div>
                                  <div className="font-mono font-semibold text-emerald-700 tabular-nums mt-0.5">
                                    {formatCurrency(item.unitPriceCents)}
                                  </div>
                                  {isAdmin && (
                                    <div className="text-slate-500 font-mono tabular-nums">
                                      {formatCurrency(costCents)} · {marginPct}%
                                    </div>
                                  )}
                                </div>

                                <div>
                                  <div className="text-slate-500">Expiration</div>
                                  <div className="font-mono text-slate-900 tabular-nums mt-0.5">
                                    {item.expiryDate}
                                  </div>
                                  <div
                                    className={`font-medium ${
                                      expState.tone === 'critical'
                                        ? 'text-red-600'
                                        : expState.tone === 'warning'
                                        ? 'text-amber-700'
                                        : 'text-emerald-700'
                                    }`}
                                  >
                                    {expState.daysLeft >= 0
                                      ? `${expState.daysLeft}d left`
                                      : `${Math.abs(expState.daysLeft)}d exp`}
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleInlineQuickStock(item, 'restock', 25)}
                                  className="min-h-[38px] px-3 text-xs font-mono font-medium text-emerald-700 border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 rounded-lg disabled:opacity-40"
                                >
                                  + 25
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQuickModalItem(item)}
                                  className="min-h-[38px] px-3 text-xs font-medium text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex-1"
                                >
                                  Adjust / Photo
                                </button>
                                {isAdmin && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => setEditModalItem(item)}
                                      className="min-h-[38px] px-3 text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                                      title="Edit medication"
                                    >
                                      <Edit3 className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleDeleteMedication(item)}
                                      className="min-h-[38px] px-3 text-slate-500 border border-slate-300 rounded-lg hover:text-red-600 hover:bg-red-50"
                                      title="Delete medication"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Tablet & Desktop High-Density Table (>= md) */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                              <th className="py-3.5 px-4">Medication &amp; Classification</th>
                              <th className="py-3.5 px-4">Manufacturer / Batch / Shelf</th>
                              <th className="py-3.5 px-4 text-right">Stock / Min</th>
                              <th className="py-3.5 px-4 text-right">
                                {isAdmin ? 'Cost / Retail' : 'Retail Price'}
                              </th>
                              <th className="py-3.5 px-4">Expiration</th>
                              <th className="py-3.5 px-4 text-right">
                                {isAdmin ? 'Admin Actions' : 'Quick Actions'}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 text-sm">
                            {items.map((item) => {
                              const stockState = getStockStatus(item.stockQty, item.reorderLevel);
                              const expState = getExpiryStatus(item.expiryDate);
                              const isBusy = busyItemId === item.id;
                              const costCents = item.costPriceCents ?? 0;
                              const marginPct =
                                item.unitPriceCents > 0 && isAdmin
                                  ? Math.round(
                                      ((item.unitPriceCents - costCents) / item.unitPriceCents) *
                                        100
                                    )
                                  : 0;

                              return (
                                <tr key={item.id} className="hover:bg-slate-50/70">
                                  <td className="py-3 px-4">
                                    <div className="flex items-start gap-3.5">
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
                                          <Pill className="w-4 h-4 text-slate-400" />
                                        )}
                                        <input
                                          type="file"
                                          accept="image/png,image/jpeg,image/webp"
                                          disabled={isBusy}
                                          onChange={(e) => handleInlineImageUpload(item, e)}
                                          className="sr-only"
                                        />
                                      </label>
                                      <div className="min-w-0">
                                        <div className="font-semibold text-slate-900">
                                          {item.name}
                                        </div>
                                        <div className="text-xs text-slate-500 mt-0.5">
                                          {item.genericName} · {item.dosageForm} · {item.category}
                                        </div>
                                        <div
                                          className={`text-xs font-medium mt-0.5 ${
                                            item.requiresPrescription
                                              ? 'text-slate-700'
                                              : 'text-emerald-700'
                                          }`}
                                        >
                                          {item.requiresPrescription
                                            ? 'Prescription (Rx)'
                                            : 'Over-the-Counter (OTC)'}
                                        </div>
                                      </div>
                                    </div>
                                  </td>

                                  <td className="py-3 px-4">
                                    <div className="font-medium text-slate-900">
                                      {item.manufacturer}
                                    </div>
                                    <div className="font-mono text-xs text-slate-500 mt-0.5">
                                      {item.sku} · {item.batchNumber}
                                    </div>
                                    <div className="text-xs text-slate-500">
                                      {item.storageLocation}
                                    </div>
                                  </td>

                                  <td className="py-3 px-4 text-right whitespace-nowrap">
                                    <div className="font-mono font-semibold text-slate-900 tabular-nums">
                                      {item.stockQty} / {item.reorderLevel}
                                    </div>
                                    <div
                                      className={`text-xs font-medium mt-0.5 ${
                                        stockState.tone === 'critical'
                                          ? 'text-red-600'
                                          : stockState.tone === 'warning'
                                          ? 'text-amber-700'
                                          : 'text-slate-600'
                                      }`}
                                    >
                                      {stockState.label}
                                    </div>
                                  </td>

                                  <td className="py-3 px-4 text-right whitespace-nowrap">
                                    {isAdmin && item.costPriceCents !== undefined ? (
                                      <>
                                        <div className="font-mono tabular-nums text-slate-900">
                                          <span className="text-slate-500">
                                            {formatCurrency(costCents)}
                                          </span>{' '}
                                          /{' '}
                                          <span className="font-semibold text-emerald-700 underline decoration-dotted underline-offset-4">
                                            {formatCurrency(item.unitPriceCents)}
                                          </span>
                                        </div>
                                        <div className="text-xs font-medium text-emerald-700 mt-0.5 font-mono tabular-nums">
                                          {marginPct}% margin
                                        </div>
                                      </>
                                    ) : (
                                      <div className="font-mono font-semibold text-slate-900 tabular-nums">
                                        {formatCurrency(item.unitPriceCents)}
                                      </div>
                                    )}
                                  </td>

                                  <td className="py-3 px-4 whitespace-nowrap">
                                    <div className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                                      {item.expiryDate}
                                    </div>
                                    <div
                                      className={`text-xs font-medium mt-0.5 ${
                                        expState.tone === 'critical'
                                          ? 'text-red-600'
                                          : expState.tone === 'warning'
                                          ? 'text-amber-700'
                                          : 'text-emerald-700'
                                      }`}
                                    >
                                      {expState.daysLeft >= 0
                                        ? `${expState.daysLeft}d remaining`
                                        : `${Math.abs(expState.daysLeft)}d expired`}
                                    </div>
                                  </td>

                                  <td className="py-3 px-4 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleInlineQuickStock(item, 'restock', 25)}
                                        className="py-1 px-2.5 text-xs font-mono font-medium text-emerald-700 border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 rounded-md disabled:opacity-40"
                                        title="Put +25 units on stock"
                                      >
                                        + 25
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setQuickModalItem(item)}
                                        className="py-1 px-2 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                                      >
                                        Adjust
                                      </button>
                                      {isAdmin && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => setActiveSection('pricing')}
                                            className="p-1.5 text-slate-500 hover:text-emerald-700 rounded-md hover:bg-slate-100"
                                            title="Manage retail price"
                                          >
                                            <Tag className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setEditModalItem(item)}
                                            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100"
                                            title="Edit medication"
                                          >
                                            <Edit3 className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleDeleteMedication(item)}
                                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50"
                                            title="Delete medication"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}

                  {/* Pagination Footer */}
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
              )}
            </div>
          )}

          {activeSection === 'pricing' && isAdmin && (
            <RetailPricingView onDataChanged={fetchInventory} />
          )}

          {activeSection === 'alerts' && (
            <AlertsPanel
              effectiveRole={effectiveRole}
              onQuickUpdate={(item) => setQuickModalItem(item)}
              onDataChanged={fetchInventory}
            />
          )}

          {activeSection === 'seller' && (
            <SellerPanel
              onQuickUpdate={(item) => setQuickModalItem(item)}
              onDataChanged={fetchInventory}
            />
          )}

          {activeSection === 'analytics' && (
            <AnalyticsView effectiveRole={effectiveRole} />
          )}

          {activeSection === 'reports' && (
            <MonthlyReportView effectiveRole={effectiveRole} />
          )}

          {activeSection === 'admin' && isAdmin && (
            <AdminPanel
              summary={summary}
              onAddMedication={() => setShowAddModal(true)}
            />
          )}
        </main>
      </div>

      {/* Quick Stock & Image Upload Modal */}
      {quickModalItem && (
        <QuickStockModal
          item={quickModalItem}
          effectiveRole={effectiveRole}
          onClose={() => setQuickModalItem(null)}
          onUpdated={fetchInventory}
        />
      )}

      {/* Admin Add / Edit Medication Modal */}
      {(showAddModal || editModalItem) && (
        <MedicationFormModal
          existing={editModalItem}
          categories={categories}
          onClose={() => {
            setShowAddModal(false);
            setEditModalItem(null);
          }}
          onSaved={fetchInventory}
        />
      )}
    </div>
  );
};
