export type UserRole = 'admin' | 'seller';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  emailVerified: boolean;
  isActive: boolean;
  createdAt?: string;
  lastLoginAt?: string;
}

export interface MedicationItem {
  id: number;
  sku: string;
  name: string;
  genericName: string;
  category: string;
  dosageForm: string;
  strength: string;
  manufacturer: string;
  batchNumber: string;
  stockQty: number;
  reorderLevel: number;
  unitPriceCents: number;
  costPriceCents?: number;
  expiryDate: string;
  storageLocation: string;
  requiresPrescription: boolean;
  imageUrl: string | null;
  updatedAt: string;
}

export interface CatalogSummary {
  totalItems: number;
  totalUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
  expiringSoonCount: number;
  expiredCount: number;
  missingImagesCount: number;
  retailValuationCents: number;
  costValuationCents?: number;
}

export interface PaginationInfo {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface InventoryMovement {
  id: number;
  medicationId: number;
  sku: string;
  medicationName: string;
  category: string;
  batchNumber?: string;
  expiryDate?: string;
  actionType: 'restock' | 'dispense' | 'adjustment' | 'expired_writeoff' | 'return';
  quantityDelta: number;
  previousQty: number;
  newQty: number;
  unitPriceCents?: number;
  totalValueCents?: number;
  userName: string;
  userEmail?: string;
  referenceCode: string;
  notes: string;
  occurredAt: string;
}

export interface ReorderRequestItem {
  id: number;
  medicationId: number;
  requestedQty: number;
  status: 'pending' | 'ordered' | 'received' | 'dismissed';
  supplierName: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  sku: string;
  medicationName: string;
  category: string;
  currentStock: number;
  reorderLevel: number;
  requestedByName: string | null;
}

export interface AnalyticsData {
  categoryBreakdown: Array<{
    category: string;
    itemCount: number;
    totalUnits: number;
    lowStockCount: number;
    retailValueCents: number;
    costValueCents?: number;
  }>;
  expiryBreakdown: {
    expired: number;
    within30: number;
    within90: number;
    healthy: number;
  };
  recentMovements: InventoryMovement[];
  topDispensed: Array<{
    medicationId: number;
    sku: string;
    name: string;
    category: string;
    unitsDispensed: number;
    revenueCents: number;
  }>;
}

export interface MonthlyReportData {
  month: string;
  monthLabel: string;
  generatedAt: string;
  generatedBy: string;
  availableMonths: string[];
  totals: {
    totalMovements: number;
    unitsRestocked: number;
    unitsDispensed: number;
    unitsAdjusted: number;
    unitsWrittenOff: number;
    unitsReturned: number;
    dispensedRevenueCents: number;
    restockCostCents?: number;
    writeoffLossCents?: number;
  };
  categorySummary: Array<{
    category: string;
    movements: number;
    restocked: number;
    dispensed: number;
    valueCents: number;
  }>;
  movements: InventoryMovement[];
}
