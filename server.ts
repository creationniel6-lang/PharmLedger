import 'dotenv/config';
import crypto from 'crypto';
import express, { Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  lt,
  lte,
  or,
  sql,
} from 'drizzle-orm';
import { db, warmUpDatabase, withDbRetry } from './src/db/index.ts';
import {
  inventoryMovements,
  medications,
  reorderRequests,
  users,
} from './src/db/schema.ts';
import { ensureCatalogSeeded } from './src/db/seedCatalog.ts';
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
} from './src/lib/auth-tokens.ts';
import {
  AuthRequest,
  requireAdmin,
  requireAuth,
  requireVerified,
} from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const INITIAL_ADMIN_EMAIL = 'creationniel6@gmail.com';
const PORT = Number(process.env.PORT) || 3000;

function isValidImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 1_800_000) return false;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function getTodayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysYmd(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function makeRefCode(prefix: string): string {
  const now = new Date();
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${ym}-${rand}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Health endpoint (non-DB)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // ── Auth Routes ────────────────────────────────────────────────────────────
  app.post('/api/auth/signup', async (req, res: Response) => {
    try {
      const fullName =
        typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
      const email =
        typeof req.body?.email === 'string'
          ? req.body.email.trim().toLowerCase()
          : '';
      const password =
        typeof req.body?.password === 'string' ? req.body.password : '';

      if (!fullName || fullName.length < 2 || fullName.length > 80) {
        res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
        return;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
        return;
      }

      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      if (existing.length > 0) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const passwordHash = await hashPassword(password);
      const [{ totalUsers }] = await db.select({ totalUsers: count() }).from(users);
      const assignedRole =
        totalUsers === 0 || email === INITIAL_ADMIN_EMAIL ? 'admin' : 'seller';
      const uid = `local:${crypto.randomUUID()}`;

      const [created] = await db
        .insert(users)
        .values({
          uid,
          email,
          fullName,
          passwordHash,
          role: assignedRole,
          emailVerified: true,
          isActive: true,
        })
        .returning({
          id: users.id,
          uid: users.uid,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          emailVerified: users.emailVerified,
          isActive: users.isActive,
        });

      const token = signSessionToken(created.uid, created.email);
      res.status(201).json({ token, user: created });
    } catch (error) {
      console.error('Signup failed:', error);
      res.status(500).json({ error: 'Unable to create account right now.' });
    }
  });

  app.post('/api/auth/login', async (req, res: Response) => {
    try {
      const email =
        typeof req.body?.email === 'string'
          ? req.body.email.trim().toLowerCase()
          : '';
      const password =
        typeof req.body?.password === 'string' ? req.body.password : '';

      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const rows = await withDbRetry(() =>
        db
          .select()
          .from(users)
          .where(eq(users.email, email))
          .limit(1)
      );

      const userRow = rows[0];
      if (!userRow || !userRow.passwordHash) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const valid = await verifyPassword(password, userRow.passwordHash);
      if (!valid) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      if (!userRow.isActive) {
        res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
        return;
      }

      await db
        .update(users)
        .set({ lastLoginAt: new Date() })
        .where(eq(users.id, userRow.id));

      const token = signSessionToken(userRow.uid, userRow.email);
      res.json({
        token,
        user: {
          id: userRow.id,
          uid: userRow.uid,
          email: userRow.email,
          fullName: userRow.fullName,
          role: userRow.role === 'admin' ? 'admin' : 'seller',
          emailVerified: userRow.emailVerified,
          isActive: userRow.isActive,
        },
      });
    } catch (error) {
      console.error('Login failed:', error);
      res.status(500).json({ error: 'Unable to sign in right now.' });
    }
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      if (req.authUser?.emailVerified) {
        await ensureCatalogSeeded();
      }
      res.json({ user: req.authUser });
    } catch (error) {
      console.error('Session initialization failed:', error);
      res.status(500).json({ error: 'Failed to initialize pharmacy workspace.' });
    }
  });

  app.post('/api/auth/sync-profile', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const actor = req.authUser!;
      const rawName =
        typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';

      let userOut = actor;
      if (rawName.length >= 2 && rawName.length <= 80 && rawName !== actor.fullName) {
        const [updated] = await db
          .update(users)
          .set({ fullName: rawName })
          .where(eq(users.id, actor.id))
          .returning({
            id: users.id,
            uid: users.uid,
            email: users.email,
            fullName: users.fullName,
            role: users.role,
            emailVerified: users.emailVerified,
            isActive: users.isActive,
          });
        if (updated) {
          userOut = {
            id: updated.id,
            uid: updated.uid,
            email: updated.email,
            fullName: updated.fullName,
            role: updated.role === 'admin' ? 'admin' : 'seller',
            emailVerified: updated.emailVerified,
            isActive: updated.isActive,
          };
        }
      }

      if (userOut.emailVerified) {
        await ensureCatalogSeeded();
      }
      res.json({ user: userOut });
    } catch (error) {
      console.error('Profile sync failed:', error);
      res.status(500).json({ error: 'Failed to record account profile.' });
    }
  });

  app.use(
    ['/api/medications', '/api/reorders', '/api/analytics', '/api/reports', '/api/admin'],
    requireAuth,
    requireVerified
  );

  // ── Medications & Catalog Routes ───────────────────────────────────────────
  app.get('/api/medications', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureCatalogSeeded();

      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
      const category =
        typeof req.query.category === 'string' ? req.query.category.trim() : 'all';
      const classification =
        typeof req.query.classification === 'string'
          ? req.query.classification.trim()
          : 'all';
      const manufacturer =
        typeof req.query.manufacturer === 'string'
          ? req.query.manufacturer.trim()
          : 'all';
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
      const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'sku';
      const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
      const pageSize = Math.min(
        100,
        Math.max(10, Number.parseInt(String(req.query.pageSize || '50'), 10) || 50)
      );

      const today = getTodayYmd();
      const soon30 = addDaysYmd(30);
      const soon365 = addDaysYmd(365);

      const conditions = [];
      if (search) {
        const pattern = `%${search}%`;
        conditions.push(
          or(
            ilike(medications.sku, pattern),
            ilike(medications.name, pattern),
            ilike(medications.genericName, pattern),
            ilike(medications.manufacturer, pattern),
            ilike(medications.batchNumber, pattern),
            ilike(medications.category, pattern)
          )
        );
      }

      if (category && category !== 'all') {
        conditions.push(eq(medications.category, category));
      }

      if (classification === 'rx') {
        conditions.push(eq(medications.requiresPrescription, true));
      } else if (classification === 'otc') {
        conditions.push(eq(medications.requiresPrescription, false));
      }

      if (manufacturer && manufacturer !== 'all') {
        conditions.push(eq(medications.manufacturer, manufacturer));
      }

      if (status === 'low') {
        conditions.push(
          and(
            lte(medications.stockQty, medications.reorderLevel),
            sql`${medications.stockQty} > 0`
          )
        );
      } else if (status === 'out') {
        conditions.push(eq(medications.stockQty, 0));
      } else if (status === 'reorder_all') {
        conditions.push(lte(medications.stockQty, medications.reorderLevel));
      } else if (status === 'expiring') {
        conditions.push(
          and(gte(medications.expiryDate, today), lte(medications.expiryDate, soon30))
        );
      } else if (status === 'expiring_12m') {
        conditions.push(
          and(gte(medications.expiryDate, today), lte(medications.expiryDate, soon365))
        );
      } else if (status === 'expired') {
        conditions.push(lt(medications.expiryDate, today));
      } else if (status === 'healthy') {
        conditions.push(
          and(
            sql`${medications.stockQty} > ${medications.reorderLevel}`,
            gte(medications.expiryDate, today)
          )
        );
      } else if (status === 'no_image') {
        conditions.push(sql`${medications.imageUrl} IS NULL`);
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const orderClause =
        sort === 'stock_asc'
          ? asc(medications.stockQty)
          : sort === 'stock_desc'
          ? desc(medications.stockQty)
          : sort === 'expiry_asc'
          ? asc(medications.expiryDate)
          : sort === 'name'
          ? asc(medications.name)
          : asc(medications.sku);

      const [{ filteredTotal }] = await db
        .select({ filteredTotal: count() })
        .from(medications)
        .where(whereClause);

      const rows = await db
        .select()
        .from(medications)
        .where(whereClause)
        .orderBy(orderClause, asc(medications.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);

      const isAdmin = req.authUser?.role === 'admin';
      const sanitizedRows = rows.map((row) => ({
        ...row,
        costPriceCents: isAdmin ? row.costPriceCents : undefined,
      }));

      // Aggregate KPIs across all catalog items
      const [summary] = await db
        .select({
          totalItems: count(),
          totalUnits: sql<number>`COALESCE(SUM(${medications.stockQty}), 0)::int`,
          lowStockCount: sql<number>`COUNT(*) FILTER (WHERE ${medications.stockQty} > 0 AND ${medications.stockQty} <= ${medications.reorderLevel})::int`,
          outOfStockCount: sql<number>`COUNT(*) FILTER (WHERE ${medications.stockQty} = 0)::int`,
          expiringSoonCount: sql<number>`COUNT(*) FILTER (WHERE ${medications.expiryDate} >= ${today} AND ${medications.expiryDate} <= ${soon30})::int`,
          expiredCount: sql<number>`COUNT(*) FILTER (WHERE ${medications.expiryDate} < ${today})::int`,
          missingImagesCount: sql<number>`COUNT(*) FILTER (WHERE ${medications.imageUrl} IS NULL)::int`,
          retailValuationCents: sql<number>`COALESCE(SUM(${medications.stockQty}::bigint * ${medications.unitPriceCents}::bigint), 0)::bigint`,
          costValuationCents: sql<number>`COALESCE(SUM(${medications.stockQty}::bigint * ${medications.costPriceCents}::bigint), 0)::bigint`,
        })
        .from(medications);

      const categoryRows = await db
        .selectDistinct({ category: medications.category })
        .from(medications)
        .orderBy(asc(medications.category));

      const manufacturerStats = await db
        .select({
          manufacturer: medications.manufacturer,
          skuCount: count(),
          totalUnits: sql<number>`COALESCE(SUM(${medications.stockQty}), 0)::int`,
          lowStockCount: sql<number>`COUNT(*) FILTER (WHERE ${medications.stockQty} <= ${medications.reorderLevel})::int`,
        })
        .from(medications)
        .groupBy(medications.manufacturer)
        .orderBy(asc(medications.manufacturer));

      const [firstAlert] = await db
        .select({
          name: medications.name,
          batchNumber: medications.batchNumber,
          stockQty: medications.stockQty,
          reorderLevel: medications.reorderLevel,
          expiryDate: medications.expiryDate,
        })
        .from(medications)
        .where(
          or(
            lte(medications.stockQty, medications.reorderLevel),
            lte(medications.expiryDate, soon30)
          )
        )
        .orderBy(asc(medications.stockQty), asc(medications.expiryDate))
        .limit(1);

      res.json({
        items: sanitizedRows,
        pagination: {
          page,
          pageSize,
          total: filteredTotal,
          totalPages: Math.max(1, Math.ceil(filteredTotal / pageSize)),
        },
        summary: {
          totalItems: summary.totalItems,
          totalUnits: Number(summary.totalUnits),
          lowStockCount: Number(summary.lowStockCount),
          outOfStockCount: Number(summary.outOfStockCount),
          expiringSoonCount: Number(summary.expiringSoonCount),
          expiredCount: Number(summary.expiredCount),
          missingImagesCount: Number(summary.missingImagesCount),
          retailValuationCents: Number(summary.retailValuationCents),
          costValuationCents: isAdmin ? Number(summary.costValuationCents) : undefined,
        },
        categories: categoryRows.map((c) => c.category),
        manufacturers: manufacturerStats.map((m) => ({
          manufacturer: m.manufacturer,
          skuCount: Number(m.skuCount),
          totalUnits: Number(m.totalUnits),
          lowStockCount: Number(m.lowStockCount),
        })),
        featuredAlert: firstAlert || null,
      });
    } catch (error) {
      console.error('Failed to fetch medications:', error);
      res.status(500).json({ error: 'Failed to load pharmacy inventory.' });
    }
  });

  app.post(
    '/api/medications',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const body = req.body ?? {};
        const sku = typeof body.sku === 'string' ? body.sku.trim().toUpperCase() : '';
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const genericName =
          typeof body.genericName === 'string' ? body.genericName.trim() : '';
        const category = typeof body.category === 'string' ? body.category.trim() : '';
        const dosageForm =
          typeof body.dosageForm === 'string' ? body.dosageForm.trim() : '';
        const strength = typeof body.strength === 'string' ? body.strength.trim() : '';
        const manufacturer =
          typeof body.manufacturer === 'string' ? body.manufacturer.trim() : '';
        const batchNumber =
          typeof body.batchNumber === 'string' ? body.batchNumber.trim() : '';
        const storageLocation =
          typeof body.storageLocation === 'string' ? body.storageLocation.trim() : '';
        const expiryDate =
          typeof body.expiryDate === 'string' ? body.expiryDate.trim() : '';

        const stockQty = Number.parseInt(String(body.stockQty ?? 0), 10);
        const reorderLevel = Number.parseInt(String(body.reorderLevel ?? 25), 10);
        const unitPriceCents = Math.round(Number(body.unitPriceCents ?? 0));
        const costPriceCents = Math.round(Number(body.costPriceCents ?? 0));
        const requiresPrescription = Boolean(body.requiresPrescription);

        let imageUrl: string | null = null;
        if (body.imageUrl !== undefined && body.imageUrl !== null && body.imageUrl !== '') {
          if (!isValidImageUrl(body.imageUrl)) {
            res.status(400).json({ error: 'Invalid image format. Use PNG, JPEG, or WebP.' });
            return;
          }
          imageUrl = body.imageUrl.trim();
        }

        if (
          !sku ||
          !name ||
          !genericName ||
          !category ||
          !dosageForm ||
          !strength ||
          !manufacturer ||
          !batchNumber ||
          !storageLocation ||
          !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)
        ) {
          res.status(400).json({ error: 'All medication fields and YYYY-MM-DD expiry date are required.' });
          return;
        }
        if (
          !Number.isInteger(stockQty) ||
          stockQty < 0 ||
          !Number.isInteger(reorderLevel) ||
          reorderLevel < 0 ||
          !Number.isFinite(unitPriceCents) ||
          unitPriceCents < 0 ||
          !Number.isFinite(costPriceCents) ||
          costPriceCents < 0
        ) {
          res.status(400).json({ error: 'Numeric stock and price fields must be non-negative.' });
          return;
        }

        const existingSku = await db
          .select({ id: medications.id })
          .from(medications)
          .where(eq(medications.sku, sku))
          .limit(1);
        if (existingSku.length > 0) {
          res.status(409).json({ error: `SKU ${sku} is already registered.` });
          return;
        }

        const actor = req.authUser!;
        const created = await db.transaction(async (tx) => {
          const [med] = await tx
            .insert(medications)
            .values({
              sku,
              name,
              genericName,
              category,
              dosageForm,
              strength,
              manufacturer,
              batchNumber,
              stockQty,
              reorderLevel,
              unitPriceCents,
              costPriceCents,
              expiryDate,
              storageLocation,
              requiresPrescription,
              imageUrl,
              updatedByUserId: actor.id,
            })
            .returning();

          if (stockQty > 0) {
            await tx.insert(inventoryMovements).values({
              medicationId: med.id,
              userId: actor.id,
              userEmail: actor.email,
              userName: actor.fullName,
              actionType: 'restock',
              quantityDelta: stockQty,
              previousQty: 0,
              newQty: stockQty,
              unitPriceCents: costPriceCents,
              totalValueCents: stockQty * costPriceCents,
              referenceCode: makeRefCode('INIT'),
              notes: 'Initial catalog registration',
            });
          }

          return med;
        });

        res.status(201).json({ item: created });
      } catch (error) {
        console.error('Create medication failed:', error);
        res.status(500).json({ error: 'Failed to register new medication.' });
      }
    }
  );

  app.patch(
    '/api/medications/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = Number.parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'Invalid medication ID.' });
          return;
        }

        const existingRows = await db
          .select()
          .from(medications)
          .where(eq(medications.id, id))
          .limit(1);

        if (existingRows.length === 0) {
          res.status(404).json({ error: 'Medication not found.' });
          return;
        }

        const prev = existingRows[0];
        const body = req.body ?? {};
        const actor = req.authUser!;

        const nextStockQty =
          body.stockQty !== undefined
            ? Number.parseInt(String(body.stockQty), 10)
            : prev.stockQty;
        const nextReorderLevel =
          body.reorderLevel !== undefined
            ? Number.parseInt(String(body.reorderLevel), 10)
            : prev.reorderLevel;
        const nextUnitPrice =
          body.unitPriceCents !== undefined
            ? Math.round(Number(body.unitPriceCents))
            : prev.unitPriceCents;
        const nextCostPrice =
          body.costPriceCents !== undefined
            ? Math.round(Number(body.costPriceCents))
            : prev.costPriceCents;

        if (
          !Number.isInteger(nextStockQty) ||
          nextStockQty < 0 ||
          !Number.isInteger(nextReorderLevel) ||
          nextReorderLevel < 0 ||
          !Number.isFinite(nextUnitPrice) ||
          nextUnitPrice < 0 ||
          !Number.isFinite(nextCostPrice) ||
          nextCostPrice < 0
        ) {
          res.status(400).json({ error: 'Stock and pricing fields must be non-negative.' });
          return;
        }

        const nextExpiry =
          typeof body.expiryDate === 'string' && body.expiryDate.trim()
            ? body.expiryDate.trim()
            : prev.expiryDate;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(nextExpiry)) {
          res.status(400).json({ error: 'Expiry date must use YYYY-MM-DD format.' });
          return;
        }

        let nextImageUrl = prev.imageUrl;
        if (body.imageUrl === null || body.imageUrl === '') {
          nextImageUrl = null;
        } else if (body.imageUrl !== undefined) {
          if (!isValidImageUrl(body.imageUrl)) {
            res.status(400).json({ error: 'Invalid image format. Use PNG, JPEG, or WebP.' });
            return;
          }
          nextImageUrl = body.imageUrl.trim();
        }

        const updated = await db.transaction(async (tx) => {
          const [med] = await tx
            .update(medications)
            .set({
              name:
                typeof body.name === 'string' && body.name.trim()
                  ? body.name.trim()
                  : prev.name,
              genericName:
                typeof body.genericName === 'string' && body.genericName.trim()
                  ? body.genericName.trim()
                  : prev.genericName,
              category:
                typeof body.category === 'string' && body.category.trim()
                  ? body.category.trim()
                  : prev.category,
              dosageForm:
                typeof body.dosageForm === 'string' && body.dosageForm.trim()
                  ? body.dosageForm.trim()
                  : prev.dosageForm,
              strength:
                typeof body.strength === 'string' && body.strength.trim()
                  ? body.strength.trim()
                  : prev.strength,
              manufacturer:
                typeof body.manufacturer === 'string' && body.manufacturer.trim()
                  ? body.manufacturer.trim()
                  : prev.manufacturer,
              batchNumber:
                typeof body.batchNumber === 'string' && body.batchNumber.trim()
                  ? body.batchNumber.trim()
                  : prev.batchNumber,
              storageLocation:
                typeof body.storageLocation === 'string' && body.storageLocation.trim()
                  ? body.storageLocation.trim()
                  : prev.storageLocation,
              requiresPrescription:
                body.requiresPrescription !== undefined
                  ? Boolean(body.requiresPrescription)
                  : prev.requiresPrescription,
              stockQty: nextStockQty,
              reorderLevel: nextReorderLevel,
              unitPriceCents: nextUnitPrice,
              costPriceCents: nextCostPrice,
              expiryDate: nextExpiry,
              imageUrl: nextImageUrl,
              updatedByUserId: actor.id,
              updatedAt: new Date(),
            })
            .where(eq(medications.id, id))
            .returning();

          const delta = nextStockQty - prev.stockQty;
          if (delta !== 0) {
            await tx.insert(inventoryMovements).values({
              medicationId: id,
              userId: actor.id,
              userEmail: actor.email,
              userName: actor.fullName,
              actionType: 'adjustment',
              quantityDelta: delta,
              previousQty: prev.stockQty,
              newQty: nextStockQty,
              unitPriceCents: nextCostPrice,
              totalValueCents: Math.abs(delta) * nextCostPrice,
              referenceCode: makeRefCode('ADJ'),
              notes:
                typeof body.notes === 'string' && body.notes.trim()
                  ? body.notes.trim()
                  : 'Admin record update',
            });
          }

          return med;
        });

        res.json({ item: updated });
      } catch (error) {
        console.error('Update medication failed:', error);
        res.status(500).json({ error: 'Failed to update medication details.' });
      }
    }
  );

  // Upload or clear product image (available to both Admin & Seller staff)
  app.patch('/api/medications/:id/image', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid medication ID.' });
        return;
      }

      const rawImage = req.body?.imageUrl;
      let nextImageUrl: string | null = null;
      if (rawImage !== null && rawImage !== undefined && rawImage !== '') {
        if (!isValidImageUrl(rawImage)) {
          res.status(400).json({
            error: 'Invalid image. Upload a PNG, JPEG, or WebP file under 1.2 MB.',
          });
          return;
        }
        nextImageUrl = rawImage.trim();
      }

      const updated = await db
        .update(medications)
        .set({
          imageUrl: nextImageUrl,
          updatedByUserId: req.authUser!.id,
          updatedAt: new Date(),
        })
        .where(eq(medications.id, id))
        .returning({ id: medications.id, imageUrl: medications.imageUrl });

      if (updated.length === 0) {
        res.status(404).json({ error: 'Medication not found.' });
        return;
      }

      res.json({ item: updated[0] });
    } catch (error) {
      console.error('Update medication image failed:', error);
      res.status(500).json({ error: 'Failed to save product image.' });
    }
  });

  // Quick stock action (dispense, restock, adjustment, expired_writeoff, return)
  app.post(
    '/api/medications/:id/stock-action',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = Number.parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'Invalid medication ID.' });
          return;
        }

        const actionType =
          typeof req.body?.actionType === 'string' ? req.body.actionType.trim() : '';
        const quantity = Number.parseInt(String(req.body?.quantity ?? 0), 10);
        const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
        const batchNumber =
          typeof req.body?.batchNumber === 'string' ? req.body.batchNumber.trim() : '';
        const expiryDate =
          typeof req.body?.expiryDate === 'string' ? req.body.expiryDate.trim() : '';

        const allowedActions = [
          'dispense',
          'restock',
          'adjustment',
          'expired_writeoff',
          'return',
        ];
        if (!allowedActions.includes(actionType)) {
          res.status(400).json({ error: 'Unsupported inventory action type.' });
          return;
        }

        const actor = req.authUser!;
        // Role enforcement: Sellers can dispense, process returns, or restock shelf receipts;
        // admin-only actions are expired_writeoff and manual adjustment overrides
        if (
          actor.role !== 'admin' &&
          (actionType === 'expired_writeoff' || actionType === 'adjustment')
        ) {
          res.status(403).json({
            error: 'Forbidden: Only administrators can perform stock write-offs or manual overrides.',
          });
          return;
        }

        if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 100000) {
          res.status(400).json({ error: 'Quantity must be a positive whole number.' });
          return;
        }

        if (expiryDate && !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
          res.status(400).json({ error: 'Expiry date must use YYYY-MM-DD format.' });
          return;
        }

        const result = await db.transaction(async (tx) => {
          const rows = await tx
            .select()
            .from(medications)
            .where(eq(medications.id, id))
            .limit(1);

          if (rows.length === 0) {
            return { status: 404 as const, error: 'Medication not found.' };
          }

          const med = rows[0];
          const isOutgoing =
            actionType === 'dispense' || actionType === 'expired_writeoff';
          const delta = isOutgoing ? -quantity : quantity;
          const newQty = med.stockQty + delta;

          if (newQty < 0) {
            return {
              status: 400 as const,
              error: `Insufficient shelf stock. Available: ${med.stockQty} units.`,
            };
          }

          const [updatedMed] = await tx
            .update(medications)
            .set({
              stockQty: newQty,
              batchNumber: batchNumber || med.batchNumber,
              expiryDate: expiryDate || med.expiryDate,
              updatedByUserId: actor.id,
              updatedAt: new Date(),
            })
            .where(eq(medications.id, id))
            .returning();

          const unitPriceCents =
            actionType === 'restock' || actionType === 'expired_writeoff'
              ? med.costPriceCents
              : med.unitPriceCents;

          const prefix =
            actionType === 'restock'
              ? 'PO'
              : actionType === 'dispense'
              ? 'DSP'
              : actionType === 'expired_writeoff'
              ? 'EXP'
              : actionType === 'return'
              ? 'RET'
              : 'ADJ';

          const [movement] = await tx
            .insert(inventoryMovements)
            .values({
              medicationId: med.id,
              userId: actor.id,
              userEmail: actor.email,
              userName: actor.fullName,
              actionType,
              quantityDelta: delta,
              previousQty: med.stockQty,
              newQty,
              unitPriceCents,
              totalValueCents: Math.abs(delta) * unitPriceCents,
              referenceCode: makeRefCode(prefix),
              notes:
                notes ||
                (actionType === 'dispense'
                  ? 'Counter & prescription dispensing'
                  : actionType === 'restock'
                  ? 'Quick shelf stock replenishment'
                  : actionType === 'expired_writeoff'
                  ? 'Expired batch disposal write-off'
                  : actionType === 'return'
                  ? 'Customer unopened return'
                  : 'Admin cycle adjustment'),
            })
            .returning();

          return { status: 200 as const, item: updatedMed, movement };
        });

        if (result.status !== 200) {
          res.status(result.status).json({ error: result.error });
          return;
        }

        const isAdmin = actor.role === 'admin';
        res.json({
          item: {
            ...result.item,
            costPriceCents: isAdmin ? result.item.costPriceCents : undefined,
          },
          movement: result.movement,
        });
      } catch (error) {
        console.error('Stock action failed:', error);
        res.status(500).json({ error: 'Failed to record stock movement.' });
      }
    }
  );

  app.delete(
    '/api/medications/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = Number.parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'Invalid medication ID.' });
          return;
        }

        const deleted = await db
          .delete(medications)
          .where(eq(medications.id, id))
          .returning({ id: medications.id });

        if (deleted.length === 0) {
          res.status(404).json({ error: 'Medication not found.' });
          return;
        }
        res.json({ deletedId: deleted[0].id });
      } catch (error) {
        console.error('Delete medication failed:', error);
        res.status(500).json({ error: 'Failed to remove medication.' });
      }
    }
  );

  // ── Reorder & Expiry Alerts Routes ─────────────────────────────────────────
  app.get('/api/reorders', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureCatalogSeeded();
      const today = getTodayYmd();
      const soon60 = addDaysYmd(60);

      const lowStockItems = await db
        .select()
        .from(medications)
        .where(lte(medications.stockQty, medications.reorderLevel))
        .orderBy(asc(medications.stockQty), asc(medications.name));

      const expiringItems = await db
        .select()
        .from(medications)
        .where(lte(medications.expiryDate, soon60))
        .orderBy(asc(medications.expiryDate), asc(medications.name));

      const requests = await db
        .select({
          id: reorderRequests.id,
          medicationId: reorderRequests.medicationId,
          requestedQty: reorderRequests.requestedQty,
          status: reorderRequests.status,
          supplierName: reorderRequests.supplierName,
          notes: reorderRequests.notes,
          createdAt: reorderRequests.createdAt,
          updatedAt: reorderRequests.updatedAt,
          sku: medications.sku,
          medicationName: medications.name,
          category: medications.category,
          currentStock: medications.stockQty,
          reorderLevel: medications.reorderLevel,
          requestedByName: users.fullName,
        })
        .from(reorderRequests)
        .innerJoin(medications, eq(reorderRequests.medicationId, medications.id))
        .leftJoin(users, eq(reorderRequests.requestedByUserId, users.id))
        .orderBy(desc(reorderRequests.createdAt))
        .limit(100);

      const isAdmin = req.authUser?.role === 'admin';
      res.json({
        today,
        lowStockItems: lowStockItems.map((m) => ({
          ...m,
          costPriceCents: isAdmin ? m.costPriceCents : undefined,
        })),
        expiringItems: expiringItems.map((m) => ({
          ...m,
          costPriceCents: isAdmin ? m.costPriceCents : undefined,
        })),
        requests,
      });
    } catch (error) {
      console.error('Failed to fetch reorder alerts:', error);
      res.status(500).json({ error: 'Failed to load reorder and expiration alerts.' });
    }
  });

  app.post('/api/reorders', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const medicationId = Number.parseInt(String(req.body?.medicationId ?? 0), 10);
      const requestedQty = Number.parseInt(String(req.body?.requestedQty ?? 0), 10);
      const supplierName =
        typeof req.body?.supplierName === 'string' ? req.body.supplierName.trim() : '';
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

      if (!Number.isInteger(medicationId) || medicationId <= 0) {
        res.status(400).json({ error: 'Valid medication ID is required.' });
        return;
      }
      if (!Number.isInteger(requestedQty) || requestedQty <= 0 || requestedQty > 50000) {
        res.status(400).json({ error: 'Requested quantity must be a positive whole number.' });
        return;
      }

      const medRows = await db
        .select()
        .from(medications)
        .where(eq(medications.id, medicationId))
        .limit(1);

      if (medRows.length === 0) {
        res.status(404).json({ error: 'Medication not found.' });
        return;
      }

      const [created] = await db
        .insert(reorderRequests)
        .values({
          medicationId,
          requestedByUserId: req.authUser!.id,
          requestedQty,
          status: 'pending',
          supplierName: supplierName || medRows[0].manufacturer,
          notes: notes || 'Staff low-stock reorder flag',
        })
        .returning();

      res.status(201).json({ request: created });
    } catch (error) {
      console.error('Create reorder request failed:', error);
      res.status(500).json({ error: 'Failed to submit reorder request.' });
    }
  });

  app.patch(
    '/api/reorders/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const id = Number.parseInt(req.params.id, 10);
        const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
        if (!Number.isInteger(id) || id <= 0) {
          res.status(400).json({ error: 'Invalid reorder request ID.' });
          return;
        }
        if (!['pending', 'ordered', 'received', 'dismissed'].includes(status)) {
          res.status(400).json({ error: 'Invalid reorder status.' });
          return;
        }

        const actor = req.authUser!;
        const outcome = await db.transaction(async (tx) => {
          const existingRows = await tx
            .select()
            .from(reorderRequests)
            .where(eq(reorderRequests.id, id))
            .limit(1);

          if (existingRows.length === 0) {
            return { status: 404 as const, error: 'Reorder request not found.' };
          }
          const reqRow = existingRows[0];

          if (reqRow.status === 'received') {
            return {
              status: 400 as const,
              error: 'This purchase order has already been marked received.',
            };
          }

          const [updated] = await tx
            .update(reorderRequests)
            .set({ status, updatedAt: new Date() })
            .where(eq(reorderRequests.id, id))
            .returning();

          if (status === 'received') {
            const medRows = await tx
              .select()
              .from(medications)
              .where(eq(medications.id, reqRow.medicationId))
              .limit(1);

            if (medRows.length > 0) {
              const med = medRows[0];
              const newQty = med.stockQty + reqRow.requestedQty;
              await tx
                .update(medications)
                .set({
                  stockQty: newQty,
                  updatedByUserId: actor.id,
                  updatedAt: new Date(),
                })
                .where(eq(medications.id, med.id));

              await tx.insert(inventoryMovements).values({
                medicationId: med.id,
                userId: actor.id,
                userEmail: actor.email,
                userName: actor.fullName,
                actionType: 'restock',
                quantityDelta: reqRow.requestedQty,
                previousQty: med.stockQty,
                newQty,
                unitPriceCents: med.costPriceCents,
                totalValueCents: reqRow.requestedQty * med.costPriceCents,
                referenceCode: makeRefCode('PO'),
                notes: `Fulfilled reorder #${reqRow.id} (${reqRow.supplierName})`,
              });
            }
          }

          return { status: 200 as const, request: updated };
        });

        if (outcome.status !== 200) {
          res.status(outcome.status).json({ error: outcome.error });
          return;
        }
        res.json({ request: outcome.request });
      } catch (error) {
        console.error('Update reorder status failed:', error);
        res.status(500).json({ error: 'Failed to update purchase order status.' });
      }
    }
  );

  // ── Analytics & Printable Monthly Report Routes ────────────────────────────
  app.get('/api/analytics', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureCatalogSeeded();
      const today = getTodayYmd();
      const soon30 = addDaysYmd(30);
      const soon90 = addDaysYmd(90);
      const isAdmin = req.authUser?.role === 'admin';

      const categoryStats = await db
        .select({
          category: medications.category,
          itemCount: count(),
          totalUnits: sql<number>`COALESCE(SUM(${medications.stockQty}), 0)::int`,
          lowStockCount: sql<number>`COUNT(*) FILTER (WHERE ${medications.stockQty} <= ${medications.reorderLevel})::int`,
          retailValueCents: sql<number>`COALESCE(SUM(${medications.stockQty}::bigint * ${medications.unitPriceCents}::bigint), 0)::bigint`,
          costValueCents: sql<number>`COALESCE(SUM(${medications.stockQty}::bigint * ${medications.costPriceCents}::bigint), 0)::bigint`,
        })
        .from(medications)
        .groupBy(medications.category)
        .orderBy(desc(sql`COALESCE(SUM(${medications.stockQty}::bigint * ${medications.unitPriceCents}::bigint), 0)`));

      const [expiryBuckets] = await db
        .select({
          expired: sql<number>`COUNT(*) FILTER (WHERE ${medications.expiryDate} < ${today})::int`,
          within30: sql<number>`COUNT(*) FILTER (WHERE ${medications.expiryDate} >= ${today} AND ${medications.expiryDate} <= ${soon30})::int`,
          within90: sql<number>`COUNT(*) FILTER (WHERE ${medications.expiryDate} > ${soon30} AND ${medications.expiryDate} <= ${soon90})::int`,
          healthy: sql<number>`COUNT(*) FILTER (WHERE ${medications.expiryDate} > ${soon90})::int`,
        })
        .from(medications);

      const recentMovements = await db
        .select({
          id: inventoryMovements.id,
          medicationId: inventoryMovements.medicationId,
          sku: medications.sku,
          medicationName: medications.name,
          category: medications.category,
          actionType: inventoryMovements.actionType,
          quantityDelta: inventoryMovements.quantityDelta,
          previousQty: inventoryMovements.previousQty,
          newQty: inventoryMovements.newQty,
          totalValueCents: inventoryMovements.totalValueCents,
          userName: inventoryMovements.userName,
          referenceCode: inventoryMovements.referenceCode,
          notes: inventoryMovements.notes,
          occurredAt: inventoryMovements.occurredAt,
        })
        .from(inventoryMovements)
        .innerJoin(medications, eq(inventoryMovements.medicationId, medications.id))
        .orderBy(desc(inventoryMovements.occurredAt), desc(inventoryMovements.id))
        .limit(40);

      const topDispensed = await db
        .select({
          medicationId: inventoryMovements.medicationId,
          sku: medications.sku,
          name: medications.name,
          category: medications.category,
          unitsDispensed: sql<number>`COALESCE(SUM(ABS(${inventoryMovements.quantityDelta})), 0)::int`,
          revenueCents: sql<number>`COALESCE(SUM(${inventoryMovements.totalValueCents}), 0)::bigint`,
        })
        .from(inventoryMovements)
        .innerJoin(medications, eq(inventoryMovements.medicationId, medications.id))
        .where(eq(inventoryMovements.actionType, 'dispense'))
        .groupBy(
          inventoryMovements.medicationId,
          medications.sku,
          medications.name,
          medications.category
        )
        .orderBy(desc(sql`COALESCE(SUM(ABS(${inventoryMovements.quantityDelta})), 0)`))
        .limit(8);

      res.json({
        categoryBreakdown: categoryStats.map((row) => ({
          category: row.category,
          itemCount: Number(row.itemCount),
          totalUnits: Number(row.totalUnits),
          lowStockCount: Number(row.lowStockCount),
          retailValueCents: Number(row.retailValueCents),
          costValueCents: isAdmin ? Number(row.costValueCents) : undefined,
        })),
        expiryBreakdown: {
          expired: Number(expiryBuckets.expired),
          within30: Number(expiryBuckets.within30),
          within90: Number(expiryBuckets.within90),
          healthy: Number(expiryBuckets.healthy),
        },
        recentMovements,
        topDispensed: topDispensed.map((t) => ({
          ...t,
          unitsDispensed: Number(t.unitsDispensed),
          revenueCents: Number(t.revenueCents),
        })),
      });
    } catch (error) {
      console.error('Analytics fetch failed:', error);
      res.status(500).json({ error: 'Failed to load pharmacy analytics.' });
    }
  });

  app.get('/api/reports/monthly', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      await ensureCatalogSeeded();
      const rawMonth =
        typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
          ? req.query.month
          : new Date().toISOString().slice(0, 7);

      const [yearStr, monthStr] = rawMonth.split('-');
      const year = Number.parseInt(yearStr, 10);
      const monthIdx = Number.parseInt(monthStr, 10) - 1;
      const startDate = new Date(Date.UTC(year, monthIdx, 1, 0, 0, 0));
      const endDate = new Date(Date.UTC(year, monthIdx + 1, 1, 0, 0, 0));

      const isAdmin = req.authUser?.role === 'admin';

      const movements = await db
        .select({
          id: inventoryMovements.id,
          medicationId: inventoryMovements.medicationId,
          sku: medications.sku,
          medicationName: medications.name,
          category: medications.category,
          batchNumber: medications.batchNumber,
          expiryDate: medications.expiryDate,
          actionType: inventoryMovements.actionType,
          quantityDelta: inventoryMovements.quantityDelta,
          previousQty: inventoryMovements.previousQty,
          newQty: inventoryMovements.newQty,
          unitPriceCents: inventoryMovements.unitPriceCents,
          totalValueCents: inventoryMovements.totalValueCents,
          userName: inventoryMovements.userName,
          userEmail: inventoryMovements.userEmail,
          referenceCode: inventoryMovements.referenceCode,
          notes: inventoryMovements.notes,
          occurredAt: inventoryMovements.occurredAt,
        })
        .from(inventoryMovements)
        .innerJoin(medications, eq(inventoryMovements.medicationId, medications.id))
        .where(
          and(
            gte(inventoryMovements.occurredAt, startDate),
            lt(inventoryMovements.occurredAt, endDate)
          )
        )
        .orderBy(desc(inventoryMovements.occurredAt), desc(inventoryMovements.id));

      let unitsRestocked = 0;
      let unitsDispensed = 0;
      let unitsAdjusted = 0;
      let unitsWrittenOff = 0;
      let unitsReturned = 0;
      let dispensedRevenueCents = 0;
      let restockCostCents = 0;
      let writeoffLossCents = 0;

      const byCategoryMap = new Map<
        string,
        { category: string; movements: number; restocked: number; dispensed: number; valueCents: number }
      >();

      for (const m of movements) {
        const absQty = Math.abs(m.quantityDelta);
        if (m.actionType === 'restock') {
          unitsRestocked += absQty;
          restockCostCents += m.totalValueCents;
        } else if (m.actionType === 'dispense') {
          unitsDispensed += absQty;
          dispensedRevenueCents += m.totalValueCents;
        } else if (m.actionType === 'adjustment') {
          unitsAdjusted += m.quantityDelta;
        } else if (m.actionType === 'expired_writeoff') {
          unitsWrittenOff += absQty;
          writeoffLossCents += m.totalValueCents;
        } else if (m.actionType === 'return') {
          unitsReturned += absQty;
        }

        const existingCat = byCategoryMap.get(m.category) || {
          category: m.category,
          movements: 0,
          restocked: 0,
          dispensed: 0,
          valueCents: 0,
        };
        existingCat.movements += 1;
        if (m.actionType === 'restock') existingCat.restocked += absQty;
        if (m.actionType === 'dispense') existingCat.dispensed += absQty;
        existingCat.valueCents += m.totalValueCents;
        byCategoryMap.set(m.category, existingCat);
      }

      const monthRows = await db
        .selectDistinct({
          month: sql<string>`TO_CHAR(${inventoryMovements.occurredAt}, 'YYYY-MM')`,
        })
        .from(inventoryMovements)
        .orderBy(desc(sql`TO_CHAR(${inventoryMovements.occurredAt}, 'YYYY-MM')`));

      const availableMonths = Array.from(
        new Set([new Date().toISOString().slice(0, 7), ...monthRows.map((r) => r.month)])
      );

      const monthLabel = startDate.toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });

      res.json({
        month: rawMonth,
        monthLabel,
        generatedAt: new Date().toISOString(),
        generatedBy: req.authUser?.fullName || req.authUser?.email,
        availableMonths,
        totals: {
          totalMovements: movements.length,
          unitsRestocked,
          unitsDispensed,
          unitsAdjusted,
          unitsWrittenOff,
          unitsReturned,
          dispensedRevenueCents,
          restockCostCents: isAdmin ? restockCostCents : undefined,
          writeoffLossCents: isAdmin ? writeoffLossCents : undefined,
        },
        categorySummary: Array.from(byCategoryMap.values()).sort(
          (a, b) => b.movements - a.movements
        ),
        movements: movements.map((m) => ({
          ...m,
          unitPriceCents:
            !isAdmin && m.actionType === 'restock' ? undefined : m.unitPriceCents,
          totalValueCents:
            !isAdmin && m.actionType === 'restock' ? undefined : m.totalValueCents,
        })),
      });
    } catch (error) {
      console.error('Monthly report fetch failed:', error);
      res.status(500).json({ error: 'Failed to generate monthly activity report.' });
    }
  });

  // ── Admin Staff & RBAC Management Routes ───────────────────────────────────
  app.get(
    '/api/admin/users',
    requireAuth,
    requireAdmin,
    async (_req: AuthRequest, res: Response) => {
      try {
        const rows = await db
          .select({
            id: users.id,
            uid: users.uid,
            email: users.email,
            fullName: users.fullName,
            role: users.role,
            emailVerified: users.emailVerified,
            isActive: users.isActive,
            createdAt: users.createdAt,
            lastLoginAt: users.lastLoginAt,
          })
          .from(users)
          .orderBy(asc(users.id));

        res.json({ users: rows });
      } catch (error) {
        console.error('Failed to list users:', error);
        res.status(500).json({ error: 'Failed to load staff accounts.' });
      }
    }
  );

  app.post(
    '/api/admin/users',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const fullName =
          typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
        const email =
          typeof req.body?.email === 'string'
            ? req.body.email.trim().toLowerCase()
            : '';
        const password =
          typeof req.body?.password === 'string' ? req.body.password : '';
        const role = req.body?.role === 'admin' ? 'admin' : 'seller';

        if (!fullName || fullName.length < 2) {
          res.status(400).json({ error: 'Full name is required.' });
          return;
        }
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          res.status(400).json({ error: 'Valid email address is required.' });
          return;
        }
        if (password.length < 8) {
          res.status(400).json({ error: 'Password must be at least 8 characters.' });
          return;
        }

        const existing = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, email))
          .limit(1);

        if (existing.length > 0) {
          res.status(409).json({ error: 'An account with this email already exists.' });
          return;
        }

        const passwordHash = await hashPassword(password);
        const [created] = await db
          .insert(users)
          .values({
            uid: `local:${crypto.randomUUID()}`,
            email,
            fullName,
            passwordHash,
            role,
            emailVerified: true,
            isActive: true,
          })
          .returning({
            id: users.id,
            uid: users.uid,
            email: users.email,
            fullName: users.fullName,
            role: users.role,
            emailVerified: users.emailVerified,
            isActive: users.isActive,
            createdAt: users.createdAt,
            lastLoginAt: users.lastLoginAt,
          });

        res.status(201).json({ user: created });
      } catch (error) {
        console.error('Admin create user failed:', error);
        res.status(500).json({ error: 'Failed to create staff account.' });
      }
    }
  );

  app.patch(
    '/api/admin/users/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const targetId = Number.parseInt(req.params.id, 10);
        if (!Number.isInteger(targetId) || targetId <= 0) {
          res.status(400).json({ error: 'Invalid user ID.' });
          return;
        }

        const actor = req.authUser!;
        if (targetId === actor.id) {
          res.status(400).json({
            error: 'You cannot modify your own active administrator role or status.',
          });
          return;
        }

        const existingRows = await db
          .select()
          .from(users)
          .where(eq(users.id, targetId))
          .limit(1);
        if (existingRows.length === 0) {
          res.status(404).json({ error: 'Staff member not found.' });
          return;
        }

        const prev = existingRows[0];
        const nextRole =
          req.body?.role === 'admin' || req.body?.role === 'seller'
            ? req.body.role
            : prev.role;
        const nextActive =
          req.body?.isActive !== undefined ? Boolean(req.body.isActive) : prev.isActive;

        const [updated] = await db
          .update(users)
          .set({ role: nextRole, isActive: nextActive })
          .where(eq(users.id, targetId))
          .returning({
            id: users.id,
            uid: users.uid,
            email: users.email,
            fullName: users.fullName,
            role: users.role,
            emailVerified: users.emailVerified,
            isActive: users.isActive,
            createdAt: users.createdAt,
            lastLoginAt: users.lastLoginAt,
          });

        res.json({ user: updated });
      } catch (error) {
        console.error('Admin update user failed:', error);
        res.status(500).json({ error: 'Failed to update staff permissions.' });
      }
    }
  );

  // ── Vite / Production Static Assets ────────────────────────────────────────
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PharmLedger server listening on port ${PORT}`);
    void warmUpDatabase();
  });
}

startServer();
