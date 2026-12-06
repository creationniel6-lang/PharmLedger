import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('seller'), // 'admin' | 'seller'
  emailVerified: boolean('email_verified').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastLoginAt: timestamp('last_login_at').defaultNow().notNull(),
});

export const medications = pgTable('medications', {
  id: serial('id').primaryKey(),
  sku: text('sku').notNull().unique(),
  name: text('name').notNull(),
  genericName: text('generic_name').notNull(),
  category: text('category').notNull(),
  dosageForm: text('dosage_form').notNull(),
  strength: text('strength').notNull(),
  manufacturer: text('manufacturer').notNull(),
  batchNumber: text('batch_number').notNull(),
  stockQty: integer('stock_qty').notNull().default(0),
  reorderLevel: integer('reorder_level').notNull().default(25),
  unitPriceCents: integer('unit_price_cents').notNull().default(0),
  costPriceCents: integer('cost_price_cents').notNull().default(0),
  expiryDate: text('expiry_date').notNull(), // YYYY-MM-DD
  storageLocation: text('storage_location').notNull(),
  requiresPrescription: boolean('requires_prescription').notNull().default(true),
  imageUrl: text('image_url'), // Null initially for the 500 pre-registered items; staff uploads images
  updatedByUserId: integer('updated_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const inventoryMovements = pgTable('inventory_movements', {
  id: serial('id').primaryKey(),
  medicationId: integer('medication_id')
    .references(() => medications.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id').references(() => users.id),
  userEmail: text('user_email').notNull(),
  userName: text('user_name').notNull(),
  actionType: text('action_type').notNull(), // 'restock' | 'dispense' | 'adjustment' | 'expired_writeoff' | 'return'
  quantityDelta: integer('quantity_delta').notNull(),
  previousQty: integer('previous_qty').notNull(),
  newQty: integer('new_qty').notNull(),
  unitPriceCents: integer('unit_price_cents').notNull().default(0),
  totalValueCents: integer('total_value_cents').notNull().default(0),
  referenceCode: text('reference_code').notNull(),
  notes: text('notes').notNull().default(''),
  occurredAt: timestamp('occurred_at').defaultNow().notNull(),
});

export const reorderRequests = pgTable('reorder_requests', {
  id: serial('id').primaryKey(),
  medicationId: integer('medication_id')
    .references(() => medications.id, { onDelete: 'cascade' })
    .notNull(),
  requestedByUserId: integer('requested_by_user_id').references(() => users.id),
  requestedQty: integer('requested_qty').notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'ordered' | 'received' | 'dismissed'
  supplierName: text('supplier_name').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  movements: many(inventoryMovements),
  reorderRequests: many(reorderRequests),
}));

export const medicationsRelations = relations(medications, ({ many, one }) => ({
  movements: many(inventoryMovements),
  reorderRequests: many(reorderRequests),
  updatedBy: one(users, {
    fields: [medications.updatedByUserId],
    references: [users.id],
  }),
}));

export const inventoryMovementsRelations = relations(
  inventoryMovements,
  ({ one }) => ({
    medication: one(medications, {
      fields: [inventoryMovements.medicationId],
      references: [medications.id],
    }),
    user: one(users, {
      fields: [inventoryMovements.userId],
      references: [users.id],
    }),
  })
);

export const reorderRequestsRelations = relations(reorderRequests, ({ one }) => ({
  medication: one(medications, {
    fields: [reorderRequests.medicationId],
    references: [medications.id],
  }),
  requestedBy: one(users, {
    fields: [reorderRequests.requestedByUserId],
    references: [users.id],
  }),
}));
