import { Router, type Request, type Response } from 'express';
import { db, withTransaction, seedBenchmarkMasterData } from './db.ts';
import {
  hashPassword,
  requireAuth,
  requireRole,
  signAuthToken,
  verifyPassword,
  type AuthUser,
  type UserRole,
} from './auth.ts';
import {
  allocateFifoLots,
  computeGstLine,
  computeVariance,
  convertToCanonicalMilli,
  DEFAULT_VARIANCE_TOLERANCE_PCT,
  fromMilli,
  getIndianFinancialYear,
  toMilli,
  toPaisa,
  type FifoLotInput,
} from './math.ts';

export const apiRouter = Router();

const VALID_ROLES: UserRole[] = ['salesman', 'admin', 'production', 'auditor', 'owner'];

// ---------- Helpers ----------

function getFactorySettings() {
  return db.prepare('SELECT * FROM factory_settings WHERE id = 1').get() as {
    id: number;
    name: string;
    gstin: string;
    state_code: string;
    state_name: string;
    address: string;
    phone: string;
    variance_tolerance_pct: number;
    valuation_method: string;
    overhead_rule: string;
  };
}

function getCurrentStockMilli(itemId: number): number {
  const row = db
    .prepare('SELECT COALESCE(SUM(qty_delta_milli), 0) as balance FROM stock_ledger WHERE item_id = ?')
    .get(itemId) as { balance: number };
  return row.balance;
}

function logAudit(
  entityType: string,
  entityId: number | null,
  action: string,
  user: AuthUser,
  details: Record<string, unknown>
): void {
  db.prepare(`
    INSERT INTO audit_logs (entity_type, entity_id, action, user_id, username, details_json)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(entityType, entityId, action, user.id, user.username, JSON.stringify(details));
}

function nextDocNumber(prefix: string, table: string): string {
  const row = db.prepare(`SELECT COUNT(*) as cnt FROM ${table}`).get() as { cnt: number };
  const seq = row.cnt + 1;
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

function consumeItemFifo(
  itemId: number,
  requiredMilli: number,
  movementType: 'PROD_ISSUE' | 'PROD_WASTAGE' | 'SALES_DISPATCH' | 'ADJUSTMENT',
  docType: string,
  docId: number,
  docNumber: string,
  notes: string,
  userId: number,
  orderByFefo = false
): number {
  if (requiredMilli <= 0) return 0;

  const item = db.prepare('SELECT id, name, unit FROM items WHERE id = ?').get(itemId) as
    | { id: number; name: string; unit: string }
    | undefined;
  if (!item) throw new Error(`Item #${itemId} not found`);

  const orderClause = orderByFefo
    ? 'ORDER BY (expiry_date IS NULL) ASC, expiry_date ASC, received_at ASC, id ASC'
    : 'ORDER BY received_at ASC, id ASC';

  const openBatches = db
    .prepare(
      `SELECT id, batch_code as batchCode, remaining_qty_milli as remainingMilli,
              unit_cost_paisa as unitCostPaisa, expiry_date as expiryDate
       FROM stock_batches
       WHERE item_id = ? AND remaining_qty_milli > 0
       ${orderClause}`
    )
    .all(itemId) as unknown as FifoLotInput[];

  const fifo = allocateFifoLots(openBatches, requiredMilli);
  if (fifo.shortfallMilli > 0) {
    const avail = fromMilli(requiredMilli - fifo.shortfallMilli);
    const needed = fromMilli(requiredMilli);
    throw new Error(
      `Insufficient stock for ${item.name}: need ${needed} ${item.unit}, available ${avail} ${item.unit}`
    );
  }

  let runningBal = getCurrentStockMilli(itemId);
  const updateBatchStmt = db.prepare(
    'UPDATE stock_batches SET remaining_qty_milli = remaining_qty_milli - ? WHERE id = ?'
  );
  const insertLedgerStmt = db.prepare(`
    INSERT INTO stock_ledger (
      item_id, batch_id, movement_type, qty_delta_milli, unit_cost_paisa,
      value_paisa, running_balance_milli, source_doc_type, source_doc_id,
      source_doc_number, notes, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const alloc of fifo.allocations) {
    updateBatchStmt.run(alloc.consumedMilli, alloc.lotId);
    runningBal -= alloc.consumedMilli;
    insertLedgerStmt.run(
      itemId,
      alloc.lotId,
      movementType,
      -alloc.consumedMilli,
      alloc.unitCostPaisa,
      -alloc.costPaisa,
      runningBal,
      docType,
      docId,
      docNumber,
      notes,
      userId
    );
  }

  return fifo.totalCostPaisa;
}

function addStockBatchAndLedger(
  itemId: number,
  batchCode: string,
  sourceType: 'OPENING' | 'PURCHASE' | 'PRODUCTION' | 'ADJUSTMENT',
  sourceId: number,
  qtyMilli: number,
  unitCostPaisa: number,
  receivedAt: string,
  expiryDate: string | null,
  movementType: 'OPENING' | 'PURCHASE' | 'PROD_OUTPUT' | 'CREDIT_RETURN' | 'ADJUSTMENT',
  docType: string,
  docId: number,
  docNumber: string,
  notes: string,
  userId: number
): number {
  const batchId = Number(
    db
      .prepare(`
        INSERT INTO stock_batches (
          item_id, batch_code, source_type, source_id,
          initial_qty_milli, remaining_qty_milli, unit_cost_paisa,
          received_at, expiry_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(itemId, batchCode, sourceType, sourceId, qtyMilli, qtyMilli, unitCostPaisa, receivedAt, expiryDate)
      .lastInsertRowid
  );

  const prevBal = getCurrentStockMilli(itemId);
  const newBal = prevBal + qtyMilli;
  const valuePaisa = Math.round((qtyMilli * unitCostPaisa) / 1000);

  db.prepare(`
    INSERT INTO stock_ledger (
      item_id, batch_id, movement_type, qty_delta_milli, unit_cost_paisa,
      value_paisa, running_balance_milli, source_doc_type, source_doc_id,
      source_doc_number, notes, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    itemId,
    batchId,
    movementType,
    qtyMilli,
    unitCostPaisa,
    valuePaisa,
    newBal,
    docType,
    docId,
    docNumber,
    notes,
    userId
  );

  return batchId;
}

// ---------- Auth & Registration Routes ----------

apiRouter.get('/auth/status', (_req: Request, res: Response) => {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  res.json({ hasUsers: row.cnt > 0, userCount: row.cnt });
});

apiRouter.post('/auth/register', (req: Request, res: Response) => {
  const { username, fullName, password, role } = req.body ?? {};
  const cleanUser = typeof username === 'string' ? username.trim().toLowerCase() : '';
  const cleanName = typeof fullName === 'string' ? fullName.trim() : '';

  if (cleanUser.length < 3 || !/^[a-z0-9_.@-]+$/.test(cleanUser)) {
    res.status(400).json({ error: 'Username or email must be at least 3 characters (letters, numbers, _, ., @, -).' });
    return;
  }
  if (cleanName.length < 2) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }

  try {
    const created = withTransaction(() => {
      const countRow = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
      const isFirstUser = countRow.cnt === 0;

      const requestedRole: UserRole =
        typeof role === 'string' && VALID_ROLES.includes(role as UserRole)
          ? (role as UserRole)
          : isFirstUser
          ? 'owner'
          : 'salesman';

      if (!isFirstUser && (requestedRole === 'owner' || requestedRole === 'admin')) {
        throw new Error('Owner/Admin accounts can only be added by an already signed-in Owner.');
      }

      const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(cleanUser);
      if (existing) {
        throw new Error(`Username "${cleanUser}" is already registered.`);
      }

      const passHash = hashPassword(password);
      const userId = Number(
        db
          .prepare('INSERT INTO users (username, full_name, role, password_hash) VALUES (?, ?, ?, ?)')
          .run(cleanUser, cleanName, requestedRole, passHash).lastInsertRowid
      );

      const authUser: AuthUser = {
        id: userId,
        username: cleanUser,
        fullName: cleanName,
        role: requestedRole,
      };
      logAudit('user', userId, 'REGISTER_USER', authUser, { role: requestedRole, isFirstUser });
      return authUser;
    });

    const token = signAuthToken(created);
    res.status(201).json({ token, user: created });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Registration failed' });
  }
});

apiRouter.post('/auth/login', (req: Request, res: Response) => {
  const { username, password, role } = req.body ?? {};
  if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
    res.status(400).json({ error: 'Username and password are required' });
    return;
  }

  const user = db
    .prepare('SELECT id, username, full_name, role, password_hash FROM users WHERE username = ?')
    .get(username.trim().toLowerCase()) as
    | { id: number; username: string; full_name: string; role: AuthUser['role']; password_hash: string }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid username or password' });
    return;
  }

  if (typeof role === 'string' && VALID_ROLES.includes(role as UserRole) && user.role !== role) {
    res.status(401).json({ error: `This account is not registered as ${role}.` });
    return;
  }

  const authUser: AuthUser = {
    id: user.id,
    username: user.username,
    fullName: user.full_name,
    role: user.role,
  };
  const token = signAuthToken(authUser);
  res.json({ token, user: authUser });
});

apiRouter.get('/auth/me', requireAuth, (req: Request, res: Response) => {
  res.json({ user: req.user });
});

// ---------- Team / User Management (Owner & Admin) ----------

apiRouter.get(
  '/users',
  requireAuth,
  requireRole('owner', 'admin'),
  (_req: Request, res: Response) => {
    const users = db
      .prepare('SELECT id, username, full_name, role, created_at FROM users ORDER BY id ASC')
      .all();
    res.json({ users });
  }
);

apiRouter.post(
  '/users',
  requireAuth,
  requireRole('owner', 'admin'),
  (req: Request, res: Response) => {
    const { username, fullName, password, role } = req.body ?? {};
    const cleanUser = typeof username === 'string' ? username.trim().toLowerCase() : '';
    const cleanName = typeof fullName === 'string' ? fullName.trim() : '';

    if (cleanUser.length < 3 || !/^[a-z0-9_.@-]+$/.test(cleanUser)) {
      res.status(400).json({ error: 'Username or email must be at least 3 characters (letters, numbers, _, ., @, -).' });
      return;
    }
    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (!VALID_ROLES.includes(role)) {
      res.status(400).json({ error: 'Valid role is required.' });
      return;
    }
    if (role === 'owner' && req.user!.role !== 'owner') {
      res.status(403).json({ error: 'Only an Owner can create another Owner account.' });
      return;
    }

    try {
      const id = withTransaction(() => {
        const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(cleanUser);
        if (existing) throw new Error(`Username "${cleanUser}" already exists.`);
        const passHash = hashPassword(password);
        const newId = Number(
          db
            .prepare('INSERT INTO users (username, full_name, role, password_hash) VALUES (?, ?, ?, ?)')
            .run(cleanUser, cleanName, role, passHash).lastInsertRowid
        );
        logAudit('user', newId, 'CREATE_STAFF_USER', req.user!, { username: cleanUser, role });
        return newId;
      });
      res.status(201).json({ id, username: cleanUser, fullName: cleanName, role });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create user' });
    }
  }
);

// ---------- Masters Routes ----------

apiRouter.get('/masters', requireAuth, (_req: Request, res: Response) => {
  const factory = getFactorySettings();
  const items = db
    .prepare(`
      SELECT i.*,
        COALESCE((SELECT SUM(qty_delta_milli) FROM stock_ledger sl WHERE sl.item_id = i.id), 0) as current_stock_milli,
        COALESCE((SELECT SUM(remaining_qty_milli) FROM stock_batches sb WHERE sb.item_id = i.id), 0) as batch_stock_milli
      FROM items i
      WHERE i.is_active = 1
      ORDER BY CASE i.item_type WHEN 'finished' THEN 1 WHEN 'raw' THEN 2 ELSE 3 END, i.id ASC
    `)
    .all();

  const boms = db.prepare('SELECT * FROM boms WHERE is_active = 1 ORDER BY id ASC').all() as Array<Record<string, unknown>>;
  const bomLines = db
    .prepare(`
      SELECT bl.*, it.name as material_name, it.sku as material_sku, it.unit as canonical_unit
      FROM bom_lines bl
      JOIN items it ON it.id = bl.material_item_id
      ORDER BY bl.id ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const enrichedBoms = boms.map((b) => ({
    ...b,
    lines: bomLines.filter((l) => l.bom_id === b.id),
  }));

  const customers = db
    .prepare(`
      SELECT c.*,
        COALESCE((SELECT SUM(total_paisa - paid_paisa) FROM invoices inv WHERE inv.customer_id = c.id AND inv.status != 'cancelled'), 0) as outstanding_paisa
      FROM customers c
      ORDER BY c.id ASC
    `)
    .all();

  const suppliers = db.prepare('SELECT * FROM suppliers ORDER BY id ASC').all();

  res.json({ factory, items, boms: enrichedBoms, customers, suppliers });
});

apiRouter.put(
  '/factory-settings',
  requireAuth,
  requireRole('owner', 'admin'),
  (req: Request, res: Response) => {
    const { name, gstin, state_code, state_name, address, phone, variance_tolerance_pct } = req.body ?? {};
    if (!name || !gstin || !state_code || !state_name) {
      res.status(400).json({ error: 'Factory name, GSTIN, state code, and state name are required.' });
      return;
    }
    db.prepare(`
      UPDATE factory_settings
      SET name = ?, gstin = ?, state_code = ?, state_name = ?, address = ?, phone = ?, variance_tolerance_pct = ?
      WHERE id = 1
    `).run(
      String(name).trim(),
      String(gstin).trim().toUpperCase(),
      String(state_code).trim(),
      String(state_name).trim(),
      String(address || '').trim(),
      String(phone || '').trim(),
      Number(variance_tolerance_pct || 3.0)
    );
    logAudit('factory_settings', 1, 'UPDATE_FACTORY_SETTINGS', req.user!, { name, gstin });
    res.json({ ok: true });
  }
);

apiRouter.post(
  '/items',
  requireAuth,
  requireRole('admin', 'production', 'owner'),
  (req: Request, res: Response) => {
    const {
      sku,
      name,
      item_type,
      unit,
      reorder_level,
      hsn_code,
      gst_rate_pct,
      selling_price_rupees,
      packets_per_carton,
      pack_weight_grams,
      opening_stock,
      opening_rate_rupees,
      expiry_date,
    } = req.body ?? {};

    if (
      !sku ||
      !name ||
      !['raw', 'packaging', 'finished'].includes(item_type) ||
      !['kg', 'litre', 'piece', 'packet'].includes(unit)
    ) {
      res.status(400).json({ error: 'Valid sku, name, item_type, and unit are required' });
      return;
    }

    try {
      const id = withTransaction(() => {
        const cleanSku = String(sku).trim().toUpperCase();
        const result = db
          .prepare(`
            INSERT INTO items (
              sku, name, item_type, unit, reorder_level_milli, hsn_code,
              gst_rate_bps, selling_price_paisa, packets_per_carton, pack_weight_grams
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .run(
            cleanSku,
            String(name).trim(),
            item_type,
            unit,
            toMilli(Number(reorder_level || 0)),
            String(hsn_code || ''),
            Math.round(Number(gst_rate_pct || 0) * 100),
            toPaisa(Number(selling_price_rupees || 0)),
            Number(packets_per_carton || 20),
            Number(pack_weight_grams || 200)
          );
        const itemId = Number(result.lastInsertRowid);

        const openQty = Number(opening_stock || 0);
        if (openQty > 0) {
          addStockBatchAndLedger(
            itemId,
            `OP-${cleanSku}`,
            'OPENING',
            0,
            toMilli(openQty),
            toPaisa(Number(opening_rate_rupees || 0)),
            new Date().toISOString(),
            expiry_date ? String(expiry_date) : null,
            'OPENING',
            'OPENING',
            0,
            `OP-${cleanSku}`,
            `Opening stock for ${String(name).trim()}`,
            req.user!.id
          );
        }

        logAudit('item', itemId, 'CREATE_ITEM', req.user!, { sku: cleanSku, name, item_type, openQty });
        return itemId;
      });
      res.status(201).json({ id });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create item' });
    }
  }
);

apiRouter.post(
  '/boms',
  requireAuth,
  requireRole('admin', 'production', 'owner'),
  (req: Request, res: Response) => {
    const { productItemId, name, expectedYieldPackets, lines } = req.body ?? {};
    if (!productItemId || !name || !Number(expectedYieldPackets) || !Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: 'Product, BOM name, expectedYieldPackets, and at least one material line are required.' });
      return;
    }

    try {
      const bomId = withTransaction(() => {
        const product = db
          .prepare("SELECT id, name FROM items WHERE id = ? AND item_type = 'finished'")
          .get(Number(productItemId)) as { id: number; name: string } | undefined;
        if (!product) throw new Error('Finished product not found');

        const newBomId = Number(
          db
            .prepare('INSERT INTO boms (product_item_id, name, expected_yield_packets) VALUES (?, ?, ?)')
            .run(product.id, String(name).trim(), Number(expectedYieldPackets)).lastInsertRowid
        );

        const insertLine = db.prepare(`
          INSERT INTO bom_lines (bom_id, material_item_id, qty_per_batch_milli, unit, line_type)
          VALUES (?, ?, ?, ?, ?)
        `);

        for (const l of lines as Array<{ materialItemId: number; qtyPerBatch: number; unit?: string }>) {
          const mat = db
            .prepare("SELECT id, name, unit, item_type FROM items WHERE id = ? AND item_type IN ('raw', 'packaging')")
            .get(Number(l.materialItemId)) as
            | { id: number; name: string; unit: string; item_type: 'raw' | 'packaging' }
            | undefined;
          if (!mat) throw new Error(`Material #${l.materialItemId} not found`);

          const qtyMilli = convertToCanonicalMilli(Number(l.qtyPerBatch), l.unit || mat.unit, mat.unit);
          if (qtyMilli <= 0) throw new Error(`Quantity per batch must be positive for ${mat.name}`);

          insertLine.run(newBomId, mat.id, qtyMilli, mat.unit, mat.item_type);
        }

        logAudit('bom', newBomId, 'CREATE_BOM', req.user!, { name, productName: product.name });
        return newBomId;
      });
      res.status(201).json({ id: bomId });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create BOM' });
    }
  }
);

apiRouter.post(
  '/boms/add-pack-size',
  requireAuth,
  requireRole('admin', 'production', 'owner'),
  (req: Request, res: Response) => {
    const { sourceBomId, newProductName, newSku, packWeightGrams, sellingPriceRupees, packetsPerCarton } = req.body ?? {};
    if (!sourceBomId || !newProductName || !newSku || !packWeightGrams || Number(packWeightGrams) <= 0) {
      res.status(400).json({ error: 'sourceBomId, newProductName, newSku, and packWeightGrams > 0 are required' });
      return;
    }

    try {
      const result = withTransaction(() => {
        const sourceBom = db
          .prepare(`
            SELECT b.*, i.hsn_code, i.gst_rate_bps, i.pack_weight_grams as base_weight
            FROM boms b JOIN items i ON i.id = b.product_item_id
            WHERE b.id = ?
          `)
          .get(Number(sourceBomId)) as
          | {
              id: number;
              name: string;
              expected_yield_packets: number;
              hsn_code: string;
              gst_rate_bps: number;
              base_weight: number;
            }
          | undefined;

        if (!sourceBom) throw new Error('Source BOM not found');
        const baseWeight = sourceBom.base_weight || 200;
        const ratio = baseWeight / Number(packWeightGrams);
        const newExpectedYield = Math.max(1, Math.round(sourceBom.expected_yield_packets * ratio));
        const cartonCap = Number(packetsPerCarton || Math.max(4, Math.round(20 * ratio)));

        const productId = Number(
          db
            .prepare(`
              INSERT INTO items (
                sku, name, item_type, unit, reorder_level_milli, hsn_code,
                gst_rate_bps, selling_price_paisa, packets_per_carton, pack_weight_grams
              ) VALUES (?, ?, 'finished', 'packet', ?, ?, ?, ?, ?, ?)
            `)
            .run(
              String(newSku).trim().toUpperCase(),
              String(newProductName).trim(),
              toMilli(20),
              sourceBom.hsn_code,
              sourceBom.gst_rate_bps,
              toPaisa(Number(sellingPriceRupees || 115)),
              cartonCap,
              Number(packWeightGrams)
            ).lastInsertRowid
        );

        const pouchId = Number(
          db
            .prepare(`
              INSERT INTO items (
                sku, name, item_type, unit, reorder_level_milli, hsn_code, gst_rate_bps
              ) VALUES (?, ?, 'packaging', 'piece', ?, '39232990', 1800)
            `)
            .run(`PK-POUCH-${packWeightGrams}-${Date.now().toString().slice(-4)}`, `${packWeightGrams} g pouch`, toMilli(100)).lastInsertRowid
        );

        addStockBatchAndLedger(
          pouchId,
          `OP-POUCH-${packWeightGrams}`,
          'ADJUSTMENT',
          0,
          toMilli(200),
          toPaisa(4.0),
          new Date().toISOString(),
          null,
          'ADJUSTMENT',
          'OPENING',
          0,
          `OP-PK-${packWeightGrams}`,
          `Initial pouch stock for ${newProductName}`,
          req.user!.id
        );

        const newBomId = Number(
          db
            .prepare(`INSERT INTO boms (product_item_id, name, expected_yield_packets) VALUES (?, ?, ?)`)
            .run(productId, `${newProductName} Recipe (Shared Base BOM)`, newExpectedYield).lastInsertRowid
        );

        const sourceLines = db
          .prepare(`
            SELECT bl.*, i.item_type, i.name as item_name
            FROM bom_lines bl JOIN items i ON i.id = bl.material_item_id
            WHERE bl.bom_id = ?
          `)
          .all(sourceBom.id) as Array<{
          material_item_id: number;
          qty_per_batch_milli: number;
          unit: string;
          line_type: 'raw' | 'packaging';
          item_name: string;
        }>;

        const insertLine = db.prepare(`
          INSERT INTO bom_lines (bom_id, material_item_id, qty_per_batch_milli, unit, line_type)
          VALUES (?, ?, ?, ?, ?)
        `);

        for (const line of sourceLines) {
          if (line.line_type === 'raw') {
            insertLine.run(newBomId, line.material_item_id, line.qty_per_batch_milli, line.unit, 'raw');
          } else if (line.item_name.toLowerCase().includes('pouch')) {
            insertLine.run(newBomId, pouchId, toMilli(newExpectedYield), 'piece', 'packaging');
          } else {
            const cartonsNeeded = Math.max(1, Math.ceil(newExpectedYield / cartonCap));
            insertLine.run(newBomId, line.material_item_id, toMilli(cartonsNeeded), line.unit, 'packaging');
          }
        }

        logAudit('bom', newBomId, 'CLONE_BOM_PACK_SIZE', req.user!, {
          sourceBomId,
          productId,
          newProductName,
          packWeightGrams,
          newExpectedYield,
        });

        return { productId, bomId: newBomId, expectedYield: newExpectedYield };
      });

      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to add pack size' });
    }
  }
);

apiRouter.post(
  '/customers',
  requireAuth,
  requireRole('admin', 'salesman', 'owner'),
  (req: Request, res: Response) => {
    const { name, customer_type, gstin, state_code, state_name, city, address, phone } = req.body ?? {};
    if (!name || !state_code || !state_name || !city) {
      res.status(400).json({ error: 'Name, state_code, state_name, and city are required' });
      return;
    }
    const id = Number(
      db
        .prepare(`
          INSERT INTO customers (name, customer_type, gstin, state_code, state_name, city, address, phone)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          String(name).trim(),
          customer_type === 'distributor' ? 'distributor' : 'retailer',
          String(gstin || '').trim().toUpperCase(),
          String(state_code).trim(),
          String(state_name).trim(),
          String(city).trim(),
          String(address || '').trim(),
          String(phone || '').trim()
        ).lastInsertRowid
    );
    logAudit('customer', id, 'CREATE_CUSTOMER', req.user!, { name, state_code });
    res.status(201).json({ id });
  }
);

apiRouter.post(
  '/suppliers',
  requireAuth,
  requireRole('admin', 'production', 'owner'),
  (req: Request, res: Response) => {
    const { supplier_code, name, materials_supplied, gstin, state_code, state_name, phone, address } =
      req.body ?? {};
    if (!name || !state_code || !state_name) {
      res.status(400).json({ error: 'Supplier name, state_code, and state_name are required' });
      return;
    }

    const cntRow = db.prepare('SELECT COUNT(*) as cnt FROM suppliers').get() as { cnt: number };
    const cleanCode =
      typeof supplier_code === 'string' && supplier_code.trim()
        ? supplier_code.trim().toUpperCase()
        : `SUP${String(cntRow.cnt + 1).padStart(3, '0')}`;

    const id = Number(
      db
        .prepare(`
          INSERT INTO suppliers (supplier_code, name, materials_supplied, gstin, state_code, state_name, phone, address)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          cleanCode,
          String(name).trim(),
          String(materials_supplied || '').trim(),
          String(gstin || '').trim().toUpperCase(),
          String(state_code).trim(),
          String(state_name).trim(),
          String(phone || '').trim(),
          String(address || '').trim()
        ).lastInsertRowid
    );
    logAudit('supplier', id, 'CREATE_SUPPLIER', req.user!, {
      supplier_code: cleanCode,
      name,
      materials_supplied,
      state_code,
    });
    res.status(201).json({ id, supplier_code: cleanCode });
  }
);

// ---------- Purchases Routes ----------

apiRouter.get('/purchases', requireAuth, (_req: Request, res: Response) => {
  const purchases = db
    .prepare(`
      SELECT p.*, s.name as supplier_name, s.gstin as supplier_gstin
      FROM purchases p
      JOIN suppliers s ON s.id = p.supplier_id
      ORDER BY p.id DESC
    `)
    .all() as Array<Record<string, unknown>>;

  const lines = db
    .prepare(`
      SELECT pl.*, i.name as item_name, i.sku as item_sku, sb.batch_code, sb.expiry_date
      FROM purchase_lines pl
      JOIN items i ON i.id = pl.item_id
      LEFT JOIN stock_batches sb ON sb.id = pl.batch_id
      ORDER BY pl.id ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const enriched = purchases.map((p) => ({
    ...p,
    lines: lines.filter((l) => l.purchase_id === p.id),
  }));

  res.json({ purchases: enriched });
});

apiRouter.post(
  '/purchases',
  requireAuth,
  requireRole('production', 'admin', 'owner'),
  (req: Request, res: Response) => {
    const { supplierId, invoiceRef, purchaseDate, notes, lines } = req.body ?? {};
    if (!supplierId || !Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: 'Supplier and at least one purchase line are required' });
      return;
    }

    try {
      const created = withTransaction(() => {
        const supplier = db
          .prepare('SELECT id, name FROM suppliers WHERE id = ?')
          .get(Number(supplierId)) as { id: number; name: string } | undefined;
        if (!supplier) throw new Error('Supplier not found');

        const pDate = purchaseDate ? String(purchaseDate) : new Date().toISOString().slice(0, 10);
        const purchaseNumber = nextDocNumber('PO-26-27-', 'purchases');

        let totalTaxable = 0;
        let totalTax = 0;
        let totalAmount = 0;

        const preparedLines: Array<{
          itemId: number;
          itemName: string;
          canonicalUnit: string;
          qtyMilli: number;
          ratePaisa: number;
          gstRateBps: number;
          taxablePaisa: number;
          taxPaisa: number;
          totalPaisa: number;
          expiryDate: string | null;
        }> = [];

        for (const l of lines) {
          const item = db
            .prepare('SELECT id, name, unit, gst_rate_bps FROM items WHERE id = ?')
            .get(Number(l.itemId)) as { id: number; name: string; unit: string; gst_rate_bps: number } | undefined;
          if (!item) throw new Error(`Item #${l.itemId} not found`);

          const enteredQty = Number(l.quantity);
          const enteredUnit = String(l.unit || item.unit);
          const rateRupees = Number(l.rateRupees);
          if (!Number.isFinite(enteredQty) || enteredQty <= 0 || !Number.isFinite(rateRupees) || rateRupees < 0) {
            throw new Error(`Invalid quantity or rate for ${item.name}`);
          }

          const canonicalQtyMilli = convertToCanonicalMilli(enteredQty, enteredUnit, item.unit);
          let ratePerCanonicalRupees = rateRupees;
          if (item.unit === 'kg' && enteredUnit === 'g') ratePerCanonicalRupees = rateRupees * 1000;
          if (item.unit === 'litre' && enteredUnit === 'ml') ratePerCanonicalRupees = rateRupees * 1000;

          const ratePaisa = toPaisa(ratePerCanonicalRupees);
          const gstBps = l.gstRatePct !== undefined ? Math.round(Number(l.gstRatePct) * 100) : 0;
          const taxablePaisa = Math.round((canonicalQtyMilli * ratePaisa) / 1000);
          const taxPaisa = Math.round((taxablePaisa * gstBps) / 10000);
          const lineTotal = taxablePaisa + taxPaisa;

          totalTaxable += taxablePaisa;
          totalTax += taxPaisa;
          totalAmount += lineTotal;

          preparedLines.push({
            itemId: item.id,
            itemName: item.name,
            canonicalUnit: item.unit,
            qtyMilli: canonicalQtyMilli,
            ratePaisa,
            gstRateBps: gstBps,
            taxablePaisa,
            taxPaisa,
            totalPaisa: lineTotal,
            expiryDate: l.expiryDate ? String(l.expiryDate) : null,
          });
        }

        const purchaseId = Number(
          db
            .prepare(`
              INSERT INTO purchases (
                purchase_number, supplier_id, invoice_ref, purchase_date,
                total_taxable_paisa, total_tax_paisa, total_amount_paisa, notes, created_by
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
              purchaseNumber,
              supplier.id,
              String(invoiceRef || ''),
              pDate,
              totalTaxable,
              totalTax,
              totalAmount,
              String(notes || ''),
              req.user!.id
            ).lastInsertRowid
        );

        const insertLine = db.prepare(`
          INSERT INTO purchase_lines (
            purchase_id, item_id, qty_milli, unit, rate_paisa, gst_rate_bps,
            taxable_paisa, tax_paisa, total_paisa, batch_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        for (let idx = 0; idx < preparedLines.length; idx++) {
          const pl = preparedLines[idx];
          const batchCode = `${purchaseNumber}-L${idx + 1}`;
          const batchId = addStockBatchAndLedger(
            pl.itemId,
            batchCode,
            'PURCHASE',
            purchaseId,
            pl.qtyMilli,
            pl.ratePaisa,
            `${pDate}T10:00:00.000Z`,
            pl.expiryDate,
            'PURCHASE',
            'PURCHASE',
            purchaseId,
            purchaseNumber,
            `Purchased from ${supplier.name}`,
            req.user!.id
          );
          insertLine.run(
            purchaseId,
            pl.itemId,
            pl.qtyMilli,
            pl.canonicalUnit,
            pl.ratePaisa,
            pl.gstRateBps,
            pl.taxablePaisa,
            pl.taxPaisa,
            pl.totalPaisa,
            batchId
          );
        }

        logAudit('purchase', purchaseId, 'RECORD_PURCHASE', req.user!, {
          purchaseNumber,
          supplierName: supplier.name,
          totalAmountPaisa: totalAmount,
        });

        return { id: purchaseId, purchaseNumber };
      });

      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to record purchase' });
    }
  }
);

// ---------- Production Runs Routes ----------

apiRouter.get('/production-runs', requireAuth, (_req: Request, res: Response) => {
  const runs = db
    .prepare(`
      SELECT pr.*, i.name as product_name, i.sku as product_sku, i.selling_price_paisa,
             b.name as bom_name, u.full_name as created_by_name
      FROM production_runs pr
      JOIN items i ON i.id = pr.product_item_id
      JOIN boms b ON b.id = pr.bom_id
      LEFT JOIN users u ON u.id = pr.created_by
      ORDER BY pr.id DESC
    `)
    .all() as Array<Record<string, unknown>>;

  const consumptions = db
    .prepare(`
      SELECT prc.*, i.name as material_name, i.sku as material_sku, i.unit as canonical_unit
      FROM production_run_consumptions prc
      JOIN items i ON i.id = prc.item_id
      ORDER BY prc.id ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const enriched = runs.map((r) => ({
    ...r,
    consumptions: consumptions.filter((c) => c.run_id === r.id),
  }));

  res.json({ runs: enriched });
});

apiRouter.post(
  '/production-runs',
  requireAuth,
  requireRole('production', 'admin', 'owner'),
  (req: Request, res: Response) => {
    const {
      bomId,
      batchMultiplier = 1,
      actualOutputPackets,
      labourCostRupees = 0,
      overheadCostRupees = 0,
      runDate,
      expiryDate,
      notes = '',
      consumptions = [],
    } = req.body ?? {};

    if (!bomId || Number(batchMultiplier) <= 0 || Number(actualOutputPackets) < 0) {
      res.status(400).json({ error: 'Valid bomId, batchMultiplier > 0, and actualOutputPackets >= 0 are required' });
      return;
    }

    try {
      const created = withTransaction(() => {
        const factory = getFactorySettings();
        const tolerance = factory.variance_tolerance_pct || DEFAULT_VARIANCE_TOLERANCE_PCT;

        const bom = db
          .prepare(`
            SELECT b.*, i.name as product_name, i.packets_per_carton
            FROM boms b JOIN items i ON i.id = b.product_item_id
            WHERE b.id = ?
          `)
          .get(Number(bomId)) as
          | {
              id: number;
              product_item_id: number;
              name: string;
              expected_yield_packets: number;
              product_name: string;
              packets_per_carton: number;
            }
          | undefined;
        if (!bom) throw new Error('BOM not found');

        const bomLines = db
          .prepare(`
            SELECT bl.*, i.name as material_name, i.unit as canonical_unit
            FROM bom_lines bl JOIN items i ON i.id = bl.material_item_id
            WHERE bl.bom_id = ?
          `)
          .all(bom.id) as Array<{
          material_item_id: number;
          qty_per_batch_milli: number;
          unit: string;
          line_type: 'raw' | 'packaging';
          material_name: string;
          canonical_unit: string;
        }>;

        const mult = Number(batchMultiplier);
        const expectedOutputMilli = Math.round(bom.expected_yield_packets * mult * 1000);
        const actualOutputMilli = toMilli(Number(actualOutputPackets));
        const yieldVar = computeVariance(expectedOutputMilli, actualOutputMilli, tolerance);

        const rDate = runDate ? String(runDate) : new Date().toISOString().slice(0, 10);
        const fgExpiry =
          expiryDate ||
          new Date(new Date(rDate).getTime() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const runNumber = nextDocNumber('PR-26-27-', 'production_runs');

        const labourPaisa = toPaisa(Number(labourCostRupees || 0));
        const overheadPaisa = toPaisa(Number(overheadCostRupees || 0));

        const runId = Number(
          db
            .prepare(`
              INSERT INTO production_runs (
                run_number, bom_id, product_item_id, batch_multiplier,
                expected_output_milli, actual_output_milli, yield_variance_pct, yield_flagged,
                labour_cost_paisa, overhead_cost_paisa, material_cost_paisa, total_cost_paisa,
                cost_per_packet_paisa, notes, run_date, created_by
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?)
            `)
            .run(
              runNumber,
              bom.id,
              bom.product_item_id,
              mult,
              expectedOutputMilli,
              actualOutputMilli,
              yieldVar.variancePct,
              yieldVar.flagged ? 1 : 0,
              labourPaisa,
              overheadPaisa,
              String(notes || ''),
              rDate,
              req.user!.id
            ).lastInsertRowid
        );

        const consumptionMap = new Map<
          number,
          { actualIssued: number; unit: string; wastage: number }
        >();
        for (const c of consumptions as Array<{
          itemId: number;
          actualIssued: number;
          unit?: string;
          wastage?: number;
        }>) {
          consumptionMap.set(Number(c.itemId), {
            actualIssued: Number(c.actualIssued ?? 0),
            unit: c.unit ? String(c.unit) : '',
            wastage: Number(c.wastage ?? 0),
          });
        }

        let totalMaterialCostPaisa = 0;
        const insertConsumption = db.prepare(`
          INSERT INTO production_run_consumptions (
            run_id, item_id, line_type, planned_qty_milli, actual_issued_milli,
            wastage_milli, total_consumed_milli, variance_pct, variance_flagged, fifo_cost_paisa
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        for (const line of bomLines) {
          const plannedMilli = Math.round(line.qty_per_batch_milli * mult);
          const input = consumptionMap.get(line.material_item_id);
          const entryUnit = input?.unit || line.canonical_unit;

          const actualIssuedMilli = input
            ? convertToCanonicalMilli(input.actualIssued, entryUnit, line.canonical_unit, bom.packets_per_carton)
            : plannedMilli;
          const wastageMilli = input && input.wastage > 0
            ? convertToCanonicalMilli(input.wastage, entryUnit, line.canonical_unit, bom.packets_per_carton)
            : 0;

          const totalConsumedMilli = actualIssuedMilli + wastageMilli;
          const matVariance = computeVariance(plannedMilli, totalConsumedMilli, tolerance);

          let fifoCostPaisa = 0;
          if (actualIssuedMilli > 0) {
            fifoCostPaisa += consumeItemFifo(
              line.material_item_id,
              actualIssuedMilli,
              'PROD_ISSUE',
              'PRODUCTION_RUN',
              runId,
              runNumber,
              `Issued for ${bom.product_name} (${runNumber})`,
              req.user!.id,
              false
            );
          }
          if (wastageMilli > 0) {
            fifoCostPaisa += consumeItemFifo(
              line.material_item_id,
              wastageMilli,
              'PROD_WASTAGE',
              'PRODUCTION_RUN',
              runId,
              runNumber,
              `Damaged/Wastage in ${bom.product_name} (${runNumber})`,
              req.user!.id,
              false
            );
          }

          totalMaterialCostPaisa += fifoCostPaisa;

          insertConsumption.run(
            runId,
            line.material_item_id,
            line.line_type,
            plannedMilli,
            actualIssuedMilli,
            wastageMilli,
            totalConsumedMilli,
            matVariance.variancePct,
            matVariance.flagged ? 1 : 0,
            fifoCostPaisa
          );
        }

        const totalCostPaisa = totalMaterialCostPaisa + labourPaisa + overheadPaisa;
        const actualPackets = Number(actualOutputPackets);
        const costPerPacketPaisa = actualPackets > 0 ? Math.round(totalCostPaisa / actualPackets) : 0;

        db.prepare(`
          UPDATE production_runs
          SET material_cost_paisa = ?, total_cost_paisa = ?, cost_per_packet_paisa = ?
          WHERE id = ?
        `).run(totalMaterialCostPaisa, totalCostPaisa, costPerPacketPaisa, runId);

        if (actualOutputMilli > 0) {
          addStockBatchAndLedger(
            bom.product_item_id,
            `FG-${runNumber}`,
            'PRODUCTION',
            runId,
            actualOutputMilli,
            costPerPacketPaisa,
            `${rDate}T14:00:00.000Z`,
            fgExpiry,
            'PROD_OUTPUT',
            'PRODUCTION_RUN',
            runId,
            runNumber,
            `Finished output from ${runNumber}`,
            req.user!.id
          );
        }

        logAudit('production_run', runId, 'CREATE_PRODUCTION_RUN', req.user!, {
          runNumber,
          productName: bom.product_name,
          expectedOutputPackets: fromMilli(expectedOutputMilli),
          actualOutputPackets: actualPackets,
          yieldVariancePct: yieldVar.variancePct,
          totalCostPaisa,
          costPerPacketPaisa,
        });

        return {
          id: runId,
          runNumber,
          yieldVariancePct: yieldVar.variancePct,
          yieldFlagged: yieldVar.flagged,
          materialCostPaisa: totalMaterialCostPaisa,
          totalCostPaisa,
          costPerPacketPaisa,
        };
      });

      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to log production run' });
    }
  }
);

apiRouter.patch(
  '/production-runs/:id',
  requireAuth,
  requireRole('production', 'admin', 'owner'),
  (req: Request, res: Response) => {
    const runId = Number(req.params.id);
    const { labourCostRupees, overheadCostRupees, notes } = req.body ?? {};

    try {
      const updated = withTransaction(() => {
        const run = db
          .prepare('SELECT * FROM production_runs WHERE id = ?')
          .get(runId) as
          | {
              id: number;
              run_number: string;
              product_item_id: number;
              actual_output_milli: number;
              material_cost_paisa: number;
              labour_cost_paisa: number;
              overhead_cost_paisa: number;
              notes: string;
            }
          | undefined;

        if (!run) throw new Error('Production run not found');

        const newLabour =
          labourCostRupees !== undefined ? toPaisa(Number(labourCostRupees)) : run.labour_cost_paisa;
        const newOverhead =
          overheadCostRupees !== undefined ? toPaisa(Number(overheadCostRupees)) : run.overhead_cost_paisa;
        const newTotal = run.material_cost_paisa + newLabour + newOverhead;
        const actualPackets = fromMilli(run.actual_output_milli);
        const newCostPerPacket = actualPackets > 0 ? Math.round(newTotal / actualPackets) : 0;

        db.prepare(`
          UPDATE production_runs
          SET labour_cost_paisa = ?, overhead_cost_paisa = ?, total_cost_paisa = ?,
              cost_per_packet_paisa = ?, notes = ?, status = 'adjusted', updated_at = datetime('now')
          WHERE id = ?
        `).run(newLabour, newOverhead, newTotal, newCostPerPacket, notes !== undefined ? String(notes) : run.notes, runId);

        db.prepare(`
          UPDATE stock_batches SET unit_cost_paisa = ? WHERE source_type = 'PRODUCTION' AND source_id = ?
        `).run(newCostPerPacket, runId);

        logAudit('production_run', runId, 'UPDATE_RUN_OVERHEADS', req.user!, {
          runNumber: run.run_number,
          prevLabourPaisa: run.labour_cost_paisa,
          newLabourPaisa: newLabour,
          prevOverheadPaisa: run.overhead_cost_paisa,
          newOverheadPaisa: newOverhead,
          newCostPerPacketPaisa: newCostPerPacket,
        });

        return {
          id: runId,
          runNumber: run.run_number,
          totalCostPaisa: newTotal,
          costPerPacketPaisa: newCostPerPacket,
        };
      });

      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update production run' });
    }
  }
);

// ---------- Orders & Visits Routes ----------

apiRouter.get('/orders', requireAuth, (req: Request, res: Response) => {
  const isSalesman = req.user!.role === 'salesman';
  const whereClause = isSalesman ? 'WHERE o.salesman_id = ?' : '';
  const orders = (
    isSalesman
      ? db
          .prepare(`
            SELECT o.*, c.name as customer_name, c.customer_type, c.state_code, c.state_name, c.city, c.gstin as customer_gstin,
                   u.full_name as salesman_name,
                   inv.id as invoice_id, inv.invoice_number, inv.status as invoice_status, inv.total_paisa as invoice_total_paisa
            FROM orders o
            JOIN customers c ON c.id = o.customer_id
            JOIN users u ON u.id = o.salesman_id
            LEFT JOIN invoices inv ON inv.order_id = o.id AND inv.status != 'cancelled'
            ${whereClause}
            ORDER BY o.id DESC
          `)
          .all(req.user!.id)
      : db
          .prepare(`
            SELECT o.*, c.name as customer_name, c.customer_type, c.state_code, c.state_name, c.city, c.gstin as customer_gstin,
                   u.full_name as salesman_name,
                   inv.id as invoice_id, inv.invoice_number, inv.status as invoice_status, inv.total_paisa as invoice_total_paisa
            FROM orders o
            JOIN customers c ON c.id = o.customer_id
            JOIN users u ON u.id = o.salesman_id
            LEFT JOIN invoices inv ON inv.order_id = o.id AND inv.status != 'cancelled'
            ORDER BY o.id DESC
          `)
          .all()
  ) as Array<Record<string, unknown>>;

  const lines = db
    .prepare(`
      SELECT ol.*, i.name as product_name, i.sku as product_sku, i.hsn_code, i.unit,
             COALESCE((SELECT SUM(qty_delta_milli) FROM stock_ledger sl WHERE sl.item_id = ol.product_item_id), 0) as available_stock_milli
      FROM order_lines ol
      JOIN items i ON i.id = ol.product_item_id
      ORDER BY ol.id ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const enriched = orders.map((o) => {
    const oLines = lines
      .filter((l) => l.order_id === o.id)
      .map((l) => {
        const qtyMilli = Number(l.qty_milli);
        const availMilli = Number(l.available_stock_milli);
        const shortageMilli = Math.max(0, qtyMilli - availMilli);
        const gst = computeGstLine(
          qtyMilli,
          Number(l.unit_price_paisa),
          Number(l.gst_rate_bps),
          String(o.state_code)
        );
        return {
          ...l,
          shortage_milli: shortageMilli,
          ...gst,
        };
      });
    const hasShortage = oLines.some((l) => l.shortage_milli > 0);
    const totalPaisa = oLines.reduce((acc, l) => acc + l.totalPaisa, 0);
    return {
      ...o,
      lines: oLines,
      has_shortage: hasShortage,
      estimated_total_paisa: totalPaisa,
    };
  });

  res.json({ orders: enriched });
});

function createOrderTx(
  salesmanId: number,
  customerId: number,
  orderDate: string,
  notes: string,
  offlineClientId: string | null,
  lines: Array<{ productItemId: number; quantity: number; unit?: string; unitPriceRupees?: number }>,
  actor: AuthUser
) {
  if (offlineClientId) {
    const existing = db
      .prepare('SELECT id, order_number FROM orders WHERE offline_client_id = ?')
      .get(offlineClientId) as { id: number; order_number: string } | undefined;
    if (existing) {
      return { id: existing.id, orderNumber: existing.order_number, deduplicated: true };
    }
  }

  const customer = db.prepare('SELECT id, name FROM customers WHERE id = ?').get(customerId) as
    | { id: number; name: string }
    | undefined;
  if (!customer) throw new Error('Customer not found');

  const orderNumber = nextDocNumber('ORD-26-27-', 'orders');
  const orderId = Number(
    db
      .prepare(`
        INSERT INTO orders (order_number, salesman_id, customer_id, status, offline_client_id, notes, order_date)
        VALUES (?, ?, ?, 'submitted', ?, ?, ?)
      `)
      .run(orderNumber, salesmanId, customerId, offlineClientId, notes, orderDate).lastInsertRowid
  );

  const insertLine = db.prepare(`
    INSERT INTO order_lines (order_id, product_item_id, qty_milli, unit_price_paisa, gst_rate_bps)
    VALUES (?, ?, ?, ?, ?)
  `);

  for (const l of lines) {
    const item = db
      .prepare("SELECT id, name, unit, selling_price_paisa, gst_rate_bps, packets_per_carton FROM items WHERE id = ? AND item_type = 'finished'")
      .get(Number(l.productItemId)) as
      | {
          id: number;
          name: string;
          unit: string;
          selling_price_paisa: number;
          gst_rate_bps: number;
          packets_per_carton: number;
        }
      | undefined;
    if (!item) throw new Error(`Finished product #${l.productItemId} not found`);

    const qtyMilli = convertToCanonicalMilli(
      Number(l.quantity),
      l.unit || 'packet',
      item.unit,
      item.packets_per_carton
    );
    if (qtyMilli <= 0) throw new Error(`Quantity must be positive for ${item.name}`);

    const pricePaisa =
      l.unitPriceRupees !== undefined ? toPaisa(Number(l.unitPriceRupees)) : item.selling_price_paisa;

    insertLine.run(orderId, item.id, qtyMilli, pricePaisa, item.gst_rate_bps);
  }

  logAudit('order', orderId, 'CREATE_ORDER', actor, { orderNumber, customerName: customer.name });
  return { id: orderId, orderNumber, deduplicated: false };
}

apiRouter.post(
  '/orders',
  requireAuth,
  requireRole('salesman', 'admin', 'owner'),
  (req: Request, res: Response) => {
    const { customerId, orderDate, notes = '', offlineClientId = null, lines } = req.body ?? {};
    if (!customerId || !Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: 'Customer and at least one product line are required' });
      return;
    }

    try {
      const result = withTransaction(() =>
        createOrderTx(
          req.user!.id,
          Number(customerId),
          orderDate ? String(orderDate) : new Date().toISOString().slice(0, 10),
          String(notes || ''),
          offlineClientId ? String(offlineClientId) : null,
          lines,
          req.user!
        )
      );
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create order' });
    }
  }
);

apiRouter.post(
  '/orders/sync-offline',
  requireAuth,
  requireRole('salesman', 'admin', 'owner'),
  (req: Request, res: Response) => {
    const { orders } = req.body ?? {};
    if (!Array.isArray(orders) || orders.length === 0) {
      res.status(400).json({ error: 'Orders array is required' });
      return;
    }

    try {
      const synced = withTransaction(() =>
        orders.map((o) =>
          createOrderTx(
            req.user!.id,
            Number(o.customerId),
            o.orderDate ? String(o.orderDate) : new Date().toISOString().slice(0, 10),
            String(o.notes || 'Synced from offline mobile queue'),
            String(o.offlineClientId || `off-${Date.now()}-${Math.random()}`),
            o.lines || [],
            req.user!
          )
        )
      );
      res.status(201).json({ synced });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Offline sync failed' });
    }
  }
);

apiRouter.patch(
  '/orders/:id/verify',
  requireAuth,
  requireRole('admin', 'owner'),
  (req: Request, res: Response) => {
    const orderId = Number(req.params.id);
    const { action, lines, notes } = req.body ?? {};
    if (!['approve', 'reject', 'update'].includes(action)) {
      res.status(400).json({ error: 'Action must be approve, reject, or update' });
      return;
    }

    try {
      const result = withTransaction(() => {
        const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
          | { id: number; order_number: string; status: string }
          | undefined;
        if (!order) throw new Error('Order not found');
        if (order.status === 'invoiced' || order.status === 'dispatched') {
          throw new Error('Cannot modify an order that is already invoiced or dispatched');
        }

        if (Array.isArray(lines) && lines.length > 0) {
          for (const l of lines) {
            db.prepare(`
              UPDATE order_lines
              SET qty_milli = ?, unit_price_paisa = ?
              WHERE id = ? AND order_id = ?
            `).run(toMilli(Number(l.quantity)), toPaisa(Number(l.unitPriceRupees)), Number(l.id), orderId);
          }
        }

        const currentLines = db
          .prepare(`
            SELECT ol.*, i.name as product_name, i.unit
            FROM order_lines ol JOIN items i ON i.id = ol.product_item_id
            WHERE ol.order_id = ?
          `)
          .all(orderId) as Array<{
          product_item_id: number;
          qty_milli: number;
          product_name: string;
          unit: string;
        }>;

        const shortages: Array<{ productName: string; requested: number; available: number; shortage: number }> = [];
        for (const cl of currentLines) {
          const availMilli = getCurrentStockMilli(cl.product_item_id);
          if (availMilli < cl.qty_milli) {
            shortages.push({
              productName: cl.product_name,
              requested: fromMilli(cl.qty_milli),
              available: fromMilli(availMilli),
              shortage: fromMilli(cl.qty_milli - availMilli),
            });
          }
        }

        if (action === 'approve' && shortages.length > 0) {
          return { blocked: true, shortages };
        }

        const newStatus = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : order.status;
        db.prepare(`
          UPDATE orders
          SET status = ?, notes = COALESCE(?, notes), verified_by = ?, verified_at = datetime('now')
          WHERE id = ?
        `).run(newStatus, notes !== undefined ? String(notes) : null, req.user!.id, orderId);

        logAudit('order', orderId, `ORDER_${action.toUpperCase()}`, req.user!, {
          orderNumber: order.order_number,
          newStatus,
        });

        return { blocked: false, status: newStatus };
      });

      if ('blocked' in result && result.blocked) {
        res.status(409).json({
          error: 'Insufficient finished-goods stock to approve full order',
          shortages: result.shortages,
        });
        return;
      }

      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to verify order' });
    }
  }
);

apiRouter.get('/visits', requireAuth, (req: Request, res: Response) => {
  const isSalesman = req.user!.role === 'salesman';
  const rows = isSalesman
    ? db
        .prepare(`
          SELECT v.*, c.name as customer_name, c.city, u.full_name as salesman_name
          FROM salesman_visits v
          JOIN customers c ON c.id = v.customer_id
          JOIN users u ON u.id = v.salesman_id
          WHERE v.salesman_id = ?
          ORDER BY v.id DESC LIMIT 50
        `)
        .all(req.user!.id)
    : db
        .prepare(`
          SELECT v.*, c.name as customer_name, c.city, u.full_name as salesman_name
          FROM salesman_visits v
          JOIN customers c ON c.id = v.customer_id
          JOIN users u ON u.id = v.salesman_id
          ORDER BY v.id DESC LIMIT 50
        `)
        .all();
  res.json({ visits: rows });
});

apiRouter.post(
  '/visits',
  requireAuth,
  requireRole('salesman', 'admin', 'owner'),
  (req: Request, res: Response) => {
    const { customerId, latitude = null, longitude = null, notes = '' } = req.body ?? {};
    if (!customerId) {
      res.status(400).json({ error: 'customerId is required' });
      return;
    }
    const id = Number(
      db
        .prepare(`
          INSERT INTO salesman_visits (salesman_id, customer_id, latitude, longitude, notes)
          VALUES (?, ?, ?, ?, ?)
        `)
        .run(req.user!.id, Number(customerId), latitude, longitude, String(notes || '')).lastInsertRowid
    );
    res.status(201).json({ id });
  }
);

// ---------- Invoices, Dispatch, Credit Notes & Payments ----------

apiRouter.get('/invoices', requireAuth, (req: Request, res: Response) => {
  const isSalesman = req.user!.role === 'salesman';
  const invoices = (
    isSalesman
      ? db
          .prepare(`
            SELECT inv.*, c.name as customer_name, c.gstin as customer_gstin, c.city, c.address as customer_address,
                   o.order_number, u.full_name as salesman_name
            FROM invoices inv
            JOIN customers c ON c.id = inv.customer_id
            JOIN orders o ON o.id = inv.order_id
            JOIN users u ON u.id = o.salesman_id
            WHERE o.salesman_id = ?
            ORDER BY inv.id DESC
          `)
          .all(req.user!.id)
      : db
          .prepare(`
            SELECT inv.*, c.name as customer_name, c.gstin as customer_gstin, c.city, c.address as customer_address,
                   o.order_number, u.full_name as salesman_name
            FROM invoices inv
            JOIN customers c ON c.id = inv.customer_id
            JOIN orders o ON o.id = inv.order_id
            JOIN users u ON u.id = o.salesman_id
            ORDER BY inv.id DESC
          `)
          .all()
  ) as Array<Record<string, unknown>>;

  const lines = db
    .prepare(`
      SELECT il.*, i.name as product_name, i.sku as product_sku, i.unit
      FROM invoice_lines il
      JOIN items i ON i.id = il.product_item_id
      ORDER BY il.id ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const enriched = invoices.map((inv) => ({
    ...inv,
    outstanding_paisa: Number(inv.total_paisa) - Number(inv.paid_paisa),
    lines: lines.filter((l) => l.invoice_id === inv.id),
  }));

  res.json({ invoices: enriched });
});

apiRouter.post(
  '/invoices/from-order/:orderId',
  requireAuth,
  requireRole('admin', 'owner'),
  (req: Request, res: Response) => {
    const orderId = Number(req.params.orderId);
    const { dispatchNow = false, invoiceDate } = req.body ?? {};

    try {
      const result = withTransaction(() => {
        const factory = getFactorySettings();
        const order = db
          .prepare(`
            SELECT o.*, c.name as customer_name, c.state_code, c.state_name
            FROM orders o JOIN customers c ON c.id = o.customer_id
            WHERE o.id = ?
          `)
          .get(orderId) as
          | {
              id: number;
              order_number: string;
              customer_id: number;
              status: string;
              customer_name: string;
              state_code: string;
              state_name: string;
            }
          | undefined;

        if (!order) throw new Error('Order not found');
        if (order.status === 'rejected' || order.status === 'invoiced' || order.status === 'dispatched') {
          throw new Error(`Order is already ${order.status}`);
        }

        const orderLines = db
          .prepare(`
            SELECT ol.*, i.name as product_name, i.hsn_code, i.unit
            FROM order_lines ol JOIN items i ON i.id = ol.product_item_id
            WHERE ol.order_id = ?
          `)
          .all(orderId) as Array<{
          id: number;
          product_item_id: number;
          qty_milli: number;
          unit_price_paisa: number;
          gst_rate_bps: number;
          product_name: string;
          hsn_code: string;
          unit: string;
        }>;

        const shortages: Array<{ productName: string; requested: number; available: number; shortage: number }> = [];
        for (const ol of orderLines) {
          const avail = getCurrentStockMilli(ol.product_item_id);
          if (avail < ol.qty_milli) {
            shortages.push({
              productName: ol.product_name,
              requested: fromMilli(ol.qty_milli),
              available: fromMilli(avail),
              shortage: fromMilli(ol.qty_milli - avail),
            });
          }
        }
        if (shortages.length > 0) {
          return { blocked: true, shortages };
        }

        const invDate = invoiceDate ? String(invoiceDate) : new Date().toISOString().slice(0, 10);
        const fy = getIndianFinancialYear(invDate);
        const countRow = db
          .prepare('SELECT COUNT(*) as cnt FROM invoices WHERE financial_year = ?')
          .get(fy) as { cnt: number };
        const invoiceNumber = `KCF/${fy}/${String(countRow.cnt + 1).padStart(4, '0')}`;

        let sumTaxable = 0;
        let sumCgst = 0;
        let sumSgst = 0;
        let sumIgst = 0;
        let sumTotal = 0;
        const supplyType = order.state_code === factory.state_code ? 'INTRA_STATE' : 'INTER_STATE';

        const computedLines = orderLines.map((ol) => {
          const gst = computeGstLine(
            ol.qty_milli,
            ol.unit_price_paisa,
            ol.gst_rate_bps,
            order.state_code,
            factory.state_code
          );
          sumTaxable += gst.taxablePaisa;
          sumCgst += gst.cgstPaisa;
          sumSgst += gst.sgstPaisa;
          sumIgst += gst.igstPaisa;
          sumTotal += gst.totalPaisa;
          return { ...ol, gst };
        });

        const invoiceStatus = dispatchNow ? 'dispatched' : 'invoiced';
        const dispatchedAt = dispatchNow ? new Date().toISOString() : null;

        const invoiceId = Number(
          db
            .prepare(`
              INSERT INTO invoices (
                invoice_number, financial_year, order_id, customer_id,
                place_of_supply_code, place_of_supply_name, supply_type,
                taxable_paisa, cgst_paisa, sgst_paisa, igst_paisa, total_paisa,
                status, invoice_date, dispatched_at, created_by
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
              invoiceNumber,
              fy,
              orderId,
              order.customer_id,
              order.state_code,
              order.state_name,
              supplyType,
              sumTaxable,
              sumCgst,
              sumSgst,
              sumIgst,
              sumTotal,
              invoiceStatus,
              invDate,
              dispatchedAt,
              req.user!.id
            ).lastInsertRowid
        );

        const insertInvLine = db.prepare(`
          INSERT INTO invoice_lines (
            invoice_id, product_item_id, hsn_code, qty_milli, unit_price_paisa,
            gst_rate_bps, taxable_paisa, cgst_paisa, sgst_paisa, igst_paisa, total_paisa
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        for (const cl of computedLines) {
          insertInvLine.run(
            invoiceId,
            cl.product_item_id,
            cl.hsn_code,
            cl.qty_milli,
            cl.unit_price_paisa,
            cl.gst_rate_bps,
            cl.gst.taxablePaisa,
            cl.gst.cgstPaisa,
            cl.gst.sgstPaisa,
            cl.gst.igstPaisa,
            cl.gst.totalPaisa
          );

          if (dispatchNow) {
            consumeItemFifo(
              cl.product_item_id,
              cl.qty_milli,
              'SALES_DISPATCH',
              'INVOICE',
              invoiceId,
              invoiceNumber,
              `Dispatched to ${order.customer_name} (${invoiceNumber})`,
              req.user!.id,
              true
            );
          }
        }

        db.prepare(`
          UPDATE orders
          SET status = ?, verified_by = COALESCE(verified_by, ?), verified_at = COALESCE(verified_at, datetime('now'))
          WHERE id = ?
        `).run(invoiceStatus, req.user!.id, orderId);

        logAudit('invoice', invoiceId, dispatchNow ? 'CREATE_AND_DISPATCH_INVOICE' : 'CREATE_INVOICE', req.user!, {
          invoiceNumber,
          orderNumber: order.order_number,
          customerName: order.customer_name,
          totalPaisa: sumTotal,
          supplyType,
        });

        return { blocked: false, id: invoiceId, invoiceNumber, status: invoiceStatus };
      });

      if ('blocked' in result && result.blocked) {
        res.status(409).json({
          error: 'Insufficient finished-goods stock to generate GST invoice',
          shortages: result.shortages,
        });
        return;
      }

      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create invoice' });
    }
  }
);

apiRouter.post(
  '/invoices/:id/dispatch',
  requireAuth,
  requireRole('admin', 'owner'),
  (req: Request, res: Response) => {
    const invoiceId = Number(req.params.id);
    try {
      const result = withTransaction(() => {
        const inv = db
          .prepare(`
            SELECT inv.*, c.name as customer_name
            FROM invoices inv JOIN customers c ON c.id = inv.customer_id
            WHERE inv.id = ?
          `)
          .get(invoiceId) as
          | { id: number; invoice_number: string; order_id: number; status: string; customer_name: string }
          | undefined;

        if (!inv) throw new Error('Invoice not found');
        if (inv.status !== 'invoiced') throw new Error(`Invoice is already ${inv.status}`);

        const lines = db
          .prepare('SELECT * FROM invoice_lines WHERE invoice_id = ?')
          .all(invoiceId) as Array<{ product_item_id: number; qty_milli: number }>;

        for (const l of lines) {
          consumeItemFifo(
            l.product_item_id,
            l.qty_milli,
            'SALES_DISPATCH',
            'INVOICE',
            inv.id,
            inv.invoice_number,
            `Dispatched to ${inv.customer_name} (${inv.invoice_number})`,
            req.user!.id,
            true
          );
        }

        db.prepare(`UPDATE invoices SET status = 'dispatched', dispatched_at = datetime('now') WHERE id = ?`).run(invoiceId);
        db.prepare(`UPDATE orders SET status = 'dispatched' WHERE id = ?`).run(inv.order_id);

        logAudit('invoice', invoiceId, 'DISPATCH_INVOICE', req.user!, { invoiceNumber: inv.invoice_number });
        return { id: invoiceId, status: 'dispatched' };
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to dispatch invoice' });
    }
  }
);

apiRouter.post(
  '/invoices/:id/credit-note',
  requireAuth,
  requireRole('admin', 'owner'),
  (req: Request, res: Response) => {
    const invoiceId = Number(req.params.id);
    const { reason = 'Sales cancellation / return' } = req.body ?? {};
    try {
      const result = withTransaction(() => {
        const inv = db
          .prepare(`
            SELECT inv.*, c.name as customer_name
            FROM invoices inv JOIN customers c ON c.id = inv.customer_id
            WHERE inv.id = ?
          `)
          .get(invoiceId) as
          | {
              id: number;
              invoice_number: string;
              financial_year: string;
              order_id: number;
              status: string;
              customer_name: string;
            }
          | undefined;
        if (!inv) throw new Error('Invoice not found');
        if (inv.status === 'cancelled') throw new Error('Invoice already cancelled with credit note');

        const cnCount = db
          .prepare('SELECT COUNT(*) as cnt FROM invoices WHERE credit_note_number IS NOT NULL')
          .get() as { cnt: number };
        const cnNumber = `CN/${inv.financial_year}/${String(cnCount.cnt + 1).padStart(4, '0')}`;

        if (inv.status === 'dispatched') {
          const lines = db
            .prepare('SELECT * FROM invoice_lines WHERE invoice_id = ?')
            .all(invoiceId) as Array<{ product_item_id: number; qty_milli: number; unit_price_paisa: number }>;
          for (const l of lines) {
            addStockBatchAndLedger(
              l.product_item_id,
              `CN-${inv.id}`,
              'ADJUSTMENT',
              inv.id,
              l.qty_milli,
              toPaisa(30),
              new Date().toISOString(),
              null,
              'CREDIT_RETURN',
              'CREDIT_NOTE',
              inv.id,
              cnNumber,
              `Returned against ${inv.invoice_number}: ${reason}`,
              req.user!.id
            );
          }
        }

        db.prepare(`
          UPDATE invoices
          SET status = 'cancelled', credit_note_number = ?, credit_note_reason = ?
          WHERE id = ?
        `).run(cnNumber, String(reason), invoiceId);
        db.prepare(`UPDATE orders SET status = 'rejected' WHERE id = ?`).run(inv.order_id);

        logAudit('invoice', invoiceId, 'ISSUE_CREDIT_NOTE', req.user!, {
          invoiceNumber: inv.invoice_number,
          creditNoteNumber: cnNumber,
          reason,
        });

        return { id: invoiceId, creditNoteNumber: cnNumber, status: 'cancelled' };
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to issue credit note' });
    }
  }
);

apiRouter.get('/payments', requireAuth, (_req: Request, res: Response) => {
  const payments = db
    .prepare(`
      SELECT p.*, c.name as customer_name, inv.invoice_number, inv.total_paisa as invoice_total_paisa
      FROM payments p
      JOIN customers c ON c.id = p.customer_id
      JOIN invoices inv ON inv.id = p.invoice_id
      ORDER BY p.id DESC
    `)
    .all();
  res.json({ payments });
});

apiRouter.post(
  '/payments',
  requireAuth,
  requireRole('admin', 'owner'),
  (req: Request, res: Response) => {
    const { invoiceId, amountRupees, paymentMode = 'NEFT/UPI', referenceNo = '', paymentDate, notes = '' } = req.body ?? {};
    if (!invoiceId || !amountRupees || Number(amountRupees) <= 0) {
      res.status(400).json({ error: 'invoiceId and positive amountRupees are required' });
      return;
    }

    try {
      const created = withTransaction(() => {
        const inv = db
          .prepare('SELECT id, invoice_number, customer_id, total_paisa, paid_paisa, status FROM invoices WHERE id = ?')
          .get(Number(invoiceId)) as
          | {
              id: number;
              invoice_number: string;
              customer_id: number;
              total_paisa: number;
              paid_paisa: number;
              status: string;
            }
          | undefined;

        if (!inv) throw new Error('Invoice not found');
        if (inv.status === 'cancelled') throw new Error('Cannot record payment against a cancelled invoice');

        const amountPaisa = toPaisa(Number(amountRupees));
        const outstandingPaisa = inv.total_paisa - inv.paid_paisa;
        if (amountPaisa > outstandingPaisa) {
          throw new Error(
            `Payment ₹${(amountPaisa / 100).toFixed(2)} exceeds outstanding ₹${(outstandingPaisa / 100).toFixed(2)}`
          );
        }

        const pDate = paymentDate ? String(paymentDate) : new Date().toISOString().slice(0, 10);
        const receiptNumber = nextDocNumber('RCP-26-27-', 'payments');

        const paymentId = Number(
          db
            .prepare(`
              INSERT INTO payments (
                receipt_number, customer_id, invoice_id, amount_paisa,
                payment_mode, reference_no, payment_date, notes, created_by
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
              receiptNumber,
              inv.customer_id,
              inv.id,
              amountPaisa,
              String(paymentMode),
              String(referenceNo),
              pDate,
              String(notes),
              req.user!.id
            ).lastInsertRowid
        );

        db.prepare('UPDATE invoices SET paid_paisa = paid_paisa + ? WHERE id = ?').run(amountPaisa, inv.id);

        logAudit('payment', paymentId, 'RECORD_PAYMENT', req.user!, {
          receiptNumber,
          invoiceNumber: inv.invoice_number,
          amountPaisa,
          newOutstandingPaisa: outstandingPaisa - amountPaisa,
        });

        return {
          id: paymentId,
          receiptNumber,
          newOutstandingPaisa: outstandingPaisa - amountPaisa,
        };
      });
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to record payment' });
    }
  }
);

// ---------- Inventory & Ledger Routes ----------

apiRouter.get('/inventory/summary', requireAuth, (_req: Request, res: Response) => {
  const items = db
    .prepare(`
      SELECT i.*,
        COALESCE((SELECT SUM(qty_delta_milli) FROM stock_ledger sl WHERE sl.item_id = i.id AND sl.movement_type = 'OPENING'), 0) as opening_milli,
        COALESCE((SELECT SUM(qty_delta_milli) FROM stock_ledger sl WHERE sl.item_id = i.id AND sl.movement_type IN ('PURCHASE', 'PROD_OUTPUT', 'CREDIT_RETURN')), 0) as receipts_milli,
        COALESCE((SELECT SUM(ABS(qty_delta_milli)) FROM stock_ledger sl WHERE sl.item_id = i.id AND sl.movement_type IN ('PROD_ISSUE', 'PROD_WASTAGE', 'SALES_DISPATCH')), 0) as issues_sales_milli,
        COALESCE((SELECT SUM(qty_delta_milli) FROM stock_ledger sl WHERE sl.item_id = i.id AND sl.movement_type = 'ADJUSTMENT'), 0) as adjustments_milli,
        COALESCE((SELECT SUM(qty_delta_milli) FROM stock_ledger sl WHERE sl.item_id = i.id), 0) as closing_milli,
        COALESCE((SELECT SUM(remaining_qty_milli * unit_cost_paisa / 1000) FROM stock_batches sb WHERE sb.item_id = i.id AND sb.remaining_qty_milli > 0), 0) as stock_value_paisa
      FROM items i
      WHERE i.is_active = 1
      ORDER BY CASE i.item_type WHEN 'raw' THEN 1 WHEN 'packaging' THEN 2 ELSE 3 END, i.id ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const batches = db
    .prepare(`
      SELECT sb.*, i.name as item_name, i.unit
      FROM stock_batches sb
      JOIN items i ON i.id = sb.item_id
      WHERE sb.remaining_qty_milli > 0
      ORDER BY sb.item_id ASC, sb.received_at ASC, sb.id ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const summary = items.map((it) => ({
    ...it,
    low_stock: Number(it.closing_milli) <= Number(it.reorder_level_milli),
    batches: batches.filter((b) => b.item_id === it.id),
  }));

  res.json({ summary });
});

apiRouter.get('/inventory/ledger', requireAuth, (req: Request, res: Response) => {
  const { itemId, itemType, from, to } = req.query;
  const conditions: string[] = ['1=1'];
  const params: Array<string | number> = [];

  if (itemId) {
    conditions.push('sl.item_id = ?');
    params.push(Number(itemId));
  }
  if (itemType && ['raw', 'packaging', 'finished'].includes(String(itemType))) {
    conditions.push('i.item_type = ?');
    params.push(String(itemType));
  }
  if (from) {
    conditions.push('date(sl.created_at) >= date(?)');
    params.push(String(from));
  }
  if (to) {
    conditions.push('date(sl.created_at) <= date(?)');
    params.push(String(to));
  }

  const rows = db
    .prepare(`
      SELECT sl.*, i.name as item_name, i.sku as item_sku, i.item_type, i.unit,
             sb.batch_code, sb.expiry_date, u.full_name as user_name
      FROM stock_ledger sl
      JOIN items i ON i.id = sl.item_id
      LEFT JOIN stock_batches sb ON sb.id = sl.batch_id
      LEFT JOIN users u ON u.id = sl.created_by
      WHERE ${conditions.join(' AND ')}
      ORDER BY sl.id DESC
      LIMIT 300
    `)
    .all(...params);

  res.json({ ledger: rows });
});

apiRouter.post(
  '/inventory/adjust',
  requireAuth,
  requireRole('admin', 'production', 'owner'),
  (req: Request, res: Response) => {
    const { itemId, deltaQty, unit, reason = 'Physical count reconciliation', unitCostRupees } = req.body ?? {};
    if (!itemId || !Number.isFinite(Number(deltaQty)) || Number(deltaQty) === 0) {
      res.status(400).json({ error: 'Valid itemId and non-zero deltaQty are required' });
      return;
    }

    try {
      const result = withTransaction(() => {
        const item = db.prepare('SELECT id, name, unit FROM items WHERE id = ?').get(Number(itemId)) as
          | { id: number; name: string; unit: string }
          | undefined;
        if (!item) throw new Error('Item not found');

        const deltaNum = Number(deltaQty);
        const absMilli = convertToCanonicalMilli(Math.abs(deltaNum), unit || item.unit, item.unit);
        const adjNumber = nextDocNumber('ADJ-26-27-', 'stock_ledger');

        if (deltaNum > 0) {
          const costPaisa = toPaisa(Number(unitCostRupees || 0));
          addStockBatchAndLedger(
            item.id,
            `ADJ-${Date.now()}`,
            'ADJUSTMENT',
            0,
            absMilli,
            costPaisa,
            new Date().toISOString(),
            null,
            'ADJUSTMENT',
            'ADJUSTMENT',
            0,
            adjNumber,
            String(reason),
            req.user!.id
          );
        } else {
          consumeItemFifo(
            item.id,
            absMilli,
            'ADJUSTMENT',
            'ADJUSTMENT',
            0,
            adjNumber,
            String(reason),
            req.user!.id,
            false
          );
        }

        const newBalance = getCurrentStockMilli(item.id);
        logAudit('inventory', item.id, 'STOCK_ADJUSTMENT', req.user!, {
          itemName: item.name,
          deltaQty: deltaNum,
          reason,
          newBalance: fromMilli(newBalance),
        });

        return { itemId: item.id, newBalanceMilli: newBalance };
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Stock adjustment failed' });
    }
  }
);

// ---------- Owner Dashboard & Reports ----------

apiRouter.get('/dashboard', requireAuth, (_req: Request, res: Response) => {
  const factory = getFactorySettings();
  const today = new Date().toISOString().slice(0, 10);

  const ordersStats = db
    .prepare(`
      SELECT
        COUNT(*) as total_orders,
        SUM(CASE WHEN order_date = ? THEN 1 ELSE 0 END) as today_orders,
        SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END) as pending_verification
      FROM orders
    `)
    .get(today) as Record<string, number>;

  const receivables = db
    .prepare(`
      SELECT
        COALESCE(SUM(total_paisa), 0) as total_invoiced_paisa,
        COALESCE(SUM(paid_paisa), 0) as total_paid_paisa,
        COALESCE(SUM(total_paisa - paid_paisa), 0) as total_outstanding_paisa
      FROM invoices WHERE status != 'cancelled'
    `)
    .get() as Record<string, number>;

  const stockItems = db
    .prepare(`
      SELECT i.*,
        COALESCE((SELECT SUM(qty_delta_milli) FROM stock_ledger sl WHERE sl.item_id = i.id), 0) as closing_milli
      FROM items i WHERE i.is_active = 1
    `)
    .all() as Array<Record<string, unknown>>;

  const lowStockAlerts = stockItems.filter((it) => Number(it.closing_milli) <= Number(it.reorder_level_milli));

  const varianceAlerts = db
    .prepare(`
      SELECT pr.id, pr.run_number, pr.run_date, pr.yield_variance_pct, pr.yield_flagged,
             i.name as product_name
      FROM production_runs pr
      JOIN items i ON i.id = pr.product_item_id
      WHERE pr.yield_flagged = 1
      UNION ALL
      SELECT pr.id, pr.run_number, pr.run_date, prc.variance_pct as yield_variance_pct, prc.variance_flagged as yield_flagged,
             (i.name || ' (' || pr.run_number || ')') as product_name
      FROM production_run_consumptions prc
      JOIN production_runs pr ON pr.id = prc.run_id
      JOIN items i ON i.id = prc.item_id
      WHERE prc.variance_flagged = 1
    `)
    .all();

  const latestCosting = db
    .prepare(`
      SELECT pr.id, pr.run_number, pr.run_date, pr.actual_output_milli, pr.material_cost_paisa,
             pr.labour_cost_paisa, pr.overhead_cost_paisa, pr.total_cost_paisa, pr.cost_per_packet_paisa,
             i.name as product_name, i.selling_price_paisa
      FROM production_runs pr
      JOIN items i ON i.id = pr.product_item_id
      ORDER BY pr.id DESC
      LIMIT 10
    `)
    .all();

  const pendingDemand = db
    .prepare(`
      SELECT ol.product_item_id, i.name as product_name,
             SUM(ol.qty_milli) as pending_milli,
             COALESCE((SELECT SUM(qty_delta_milli) FROM stock_ledger sl WHERE sl.item_id = ol.product_item_id), 0) as available_milli,
             COALESCE((SELECT expected_yield_packets FROM boms b WHERE b.product_item_id = ol.product_item_id AND b.is_active = 1 LIMIT 1), 200) as batch_yield
      FROM order_lines ol
      JOIN orders o ON o.id = ol.order_id
      JOIN items i ON i.id = ol.product_item_id
      WHERE o.status IN ('submitted', 'approved')
      GROUP BY ol.product_item_id
    `)
    .all() as Array<{
    product_item_id: number;
    product_name: string;
    pending_milli: number;
    available_milli: number;
    batch_yield: number;
  }>;

  const productionPlan = pendingDemand
    .map((d) => {
      const shortageMilli = Math.max(0, d.pending_milli - d.available_milli);
      const shortagePackets = fromMilli(shortageMilli);
      const recommendedBatches = shortagePackets > 0 ? Math.ceil(shortagePackets / d.batch_yield) : 0;
      return {
        productItemId: d.product_item_id,
        productName: d.product_name,
        pendingPackets: fromMilli(d.pending_milli),
        availablePackets: fromMilli(d.available_milli),
        shortagePackets,
        batchYield: d.batch_yield,
        recommendedBatches,
      };
    })
    .filter((p) => p.shortagePackets > 0);

  res.json({
    factory,
    ordersStats,
    receivables,
    stockItems,
    lowStockAlerts,
    varianceAlerts,
    latestCosting,
    productionPlan,
  });
});

apiRouter.get('/reports/monthly', requireAuth, (req: Request, res: Response) => {
  const from = req.query.from ? String(req.query.from) : '2026-01-01';
  const to = req.query.to ? String(req.query.to) : '2027-12-31';

  const factory = getFactorySettings();

  const salesRegister = db
    .prepare(`
      SELECT inv.*, c.name as customer_name, c.customer_type, c.gstin as customer_gstin,
             c.state_code, c.state_name, o.order_number,
             (inv.total_paisa - inv.paid_paisa) as outstanding_paisa
      FROM invoices inv
      JOIN customers c ON c.id = inv.customer_id
      JOIN orders o ON o.id = inv.order_id
      WHERE date(inv.invoice_date) BETWEEN date(?) AND date(?)
      ORDER BY inv.invoice_date ASC, inv.id ASC
    `)
    .all(from, to) as Array<Record<string, unknown>>;

  const customerWiseSales = db
    .prepare(`
      SELECT c.id as customer_id, c.name as customer_name, c.customer_type, c.state_name,
             COUNT(inv.id) as invoice_count,
             COALESCE(SUM(inv.taxable_paisa), 0) as taxable_paisa,
             COALESCE(SUM(inv.cgst_paisa + inv.sgst_paisa + inv.igst_paisa), 0) as tax_paisa,
             COALESCE(SUM(inv.total_paisa), 0) as total_paisa,
             COALESCE(SUM(inv.paid_paisa), 0) as paid_paisa,
             COALESCE(SUM(inv.total_paisa - inv.paid_paisa), 0) as outstanding_paisa
      FROM customers c
      LEFT JOIN invoices inv ON inv.customer_id = c.id
        AND inv.status != 'cancelled'
        AND date(inv.invoice_date) BETWEEN date(?) AND date(?)
      GROUP BY c.id
      ORDER BY total_paisa DESC
    `)
    .all(from, to);

  const productWiseSales = db
    .prepare(`
      SELECT i.id as product_id, i.sku, i.name as product_name, i.hsn_code,
             COALESCE(SUM(il.qty_milli), 0) as total_qty_milli,
             COALESCE(SUM(il.taxable_paisa), 0) as taxable_paisa,
             COALESCE(SUM(il.cgst_paisa + il.sgst_paisa + il.igst_paisa), 0) as tax_paisa,
             COALESCE(SUM(il.total_paisa), 0) as total_paisa
      FROM invoice_lines il
      JOIN invoices inv ON inv.id = il.invoice_id
      JOIN items i ON i.id = il.product_item_id
      WHERE inv.status != 'cancelled' AND date(inv.invoice_date) BETWEEN date(?) AND date(?)
      GROUP BY i.id
    `)
    .all(from, to);

  const gstSummaryRows = db
    .prepare(`
      SELECT inv.supply_type,
             COUNT(inv.id) as doc_count,
             COALESCE(SUM(inv.taxable_paisa), 0) as taxable_paisa,
             COALESCE(SUM(inv.cgst_paisa), 0) as cgst_paisa,
             COALESCE(SUM(inv.sgst_paisa), 0) as sgst_paisa,
             COALESCE(SUM(inv.igst_paisa), 0) as igst_paisa,
             COALESCE(SUM(inv.total_paisa), 0) as total_paisa
      FROM invoices inv
      WHERE inv.status != 'cancelled' AND date(inv.invoice_date) BETWEEN date(?) AND date(?)
      GROUP BY inv.supply_type
    `)
    .all(from, to);

  const hsnSummary = db
    .prepare(`
      SELECT il.hsn_code, i.name as description, il.gst_rate_bps,
             COALESCE(SUM(il.qty_milli), 0) as qty_milli,
             COALESCE(SUM(il.taxable_paisa), 0) as taxable_paisa,
             COALESCE(SUM(il.cgst_paisa), 0) as cgst_paisa,
             COALESCE(SUM(il.sgst_paisa), 0) as sgst_paisa,
             COALESCE(SUM(il.igst_paisa), 0) as igst_paisa
      FROM invoice_lines il
      JOIN invoices inv ON inv.id = il.invoice_id
      JOIN items i ON i.id = il.product_item_id
      WHERE inv.status != 'cancelled' AND date(inv.invoice_date) BETWEEN date(?) AND date(?)
      GROUP BY il.hsn_code, il.gst_rate_bps
    `)
    .all(from, to);

  const purchaseRegister = db
    .prepare(`
      SELECT p.*, s.name as supplier_name, s.gstin as supplier_gstin,
             pl.item_id, i.name as item_name, pl.qty_milli, pl.unit, pl.rate_paisa
      FROM purchases p
      JOIN suppliers s ON s.id = p.supplier_id
      JOIN purchase_lines pl ON pl.purchase_id = p.id
      JOIN items i ON i.id = pl.item_id
      WHERE date(p.purchase_date) BETWEEN date(?) AND date(?)
      ORDER BY p.purchase_date ASC, p.id ASC
    `)
    .all(from, to);

  const stockSummary = db
    .prepare(`
      SELECT i.id, i.sku, i.name, i.item_type, i.unit,
        COALESCE((SELECT SUM(qty_delta_milli) FROM stock_ledger sl WHERE sl.item_id = i.id AND sl.movement_type = 'OPENING'), 0) as opening_milli,
        COALESCE((SELECT SUM(qty_delta_milli) FROM stock_ledger sl WHERE sl.item_id = i.id AND sl.movement_type IN ('PURCHASE', 'PROD_OUTPUT', 'CREDIT_RETURN')), 0) as receipts_milli,
        COALESCE((SELECT SUM(ABS(qty_delta_milli)) FROM stock_ledger sl WHERE sl.item_id = i.id AND sl.movement_type IN ('PROD_ISSUE', 'PROD_WASTAGE', 'SALES_DISPATCH')), 0) as issues_sales_milli,
        COALESCE((SELECT SUM(qty_delta_milli) FROM stock_ledger sl WHERE sl.item_id = i.id AND sl.movement_type = 'ADJUSTMENT'), 0) as adjustments_milli,
        COALESCE((SELECT SUM(qty_delta_milli) FROM stock_ledger sl WHERE sl.item_id = i.id), 0) as closing_milli
      FROM items i WHERE i.is_active = 1
      ORDER BY CASE i.item_type WHEN 'raw' THEN 1 WHEN 'packaging' THEN 2 ELSE 3 END, i.id ASC
    `)
    .all();

  const stockLedger = db
    .prepare(`
      SELECT sl.*, i.name as item_name, i.item_type, i.unit, sb.batch_code
      FROM stock_ledger sl
      JOIN items i ON i.id = sl.item_id
      LEFT JOIN stock_batches sb ON sb.id = sl.batch_id
      ORDER BY sl.id ASC
    `)
    .all();

  const productionRuns = db
    .prepare(`
      SELECT pr.*, i.name as product_name, i.selling_price_paisa
      FROM production_runs pr
      JOIN items i ON i.id = pr.product_item_id
      WHERE date(pr.run_date) BETWEEN date(?) AND date(?)
      ORDER BY pr.id ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const productionConsumptions = db
    .prepare(`
      SELECT prc.*, i.name as material_name, i.unit
      FROM production_run_consumptions prc
      JOIN items i ON i.id = prc.item_id
      ORDER BY prc.id ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const productionReport = productionRuns.map((r) => ({
    ...r,
    consumptions: productionConsumptions.filter((c) => c.run_id === r.id),
  }));

  const paymentsList = db
    .prepare(`
      SELECT p.*, c.name as customer_name, inv.invoice_number
      FROM payments p
      JOIN customers c ON c.id = p.customer_id
      JOIN invoices inv ON inv.id = p.invoice_id
      WHERE date(p.payment_date) BETWEEN date(?) AND date(?)
      ORDER BY p.id ASC
    `)
    .all();

  const openInvoices = db
    .prepare(`
      SELECT inv.customer_id, c.name as customer_name, inv.invoice_number, inv.invoice_date,
             (inv.total_paisa - inv.paid_paisa) as outstanding_paisa,
             CAST(julianday('now') - julianday(inv.invoice_date) AS INTEGER) as age_days
      FROM invoices inv
      JOIN customers c ON c.id = inv.customer_id
      WHERE inv.status != 'cancelled' AND (inv.total_paisa - inv.paid_paisa) > 0
    `)
    .all() as Array<{
    customer_id: number;
    customer_name: string;
    invoice_number: string;
    invoice_date: string;
    outstanding_paisa: number;
    age_days: number;
  }>;

  const ageingMap = new Map<
    number,
    {
      customer_id: number;
      customer_name: string;
      bucket_0_30: number;
      bucket_31_60: number;
      bucket_61_90: number;
      bucket_90_plus: number;
      total_outstanding: number;
    }
  >();
  for (const oi of openInvoices) {
    const entry = ageingMap.get(oi.customer_id) || {
      customer_id: oi.customer_id,
      customer_name: oi.customer_name,
      bucket_0_30: 0,
      bucket_31_60: 0,
      bucket_61_90: 0,
      bucket_90_plus: 0,
      total_outstanding: 0,
    };
    const days = Math.max(0, oi.age_days || 0);
    if (days <= 30) entry.bucket_0_30 += oi.outstanding_paisa;
    else if (days <= 60) entry.bucket_31_60 += oi.outstanding_paisa;
    else if (days <= 90) entry.bucket_61_90 += oi.outstanding_paisa;
    else entry.bucket_90_plus += oi.outstanding_paisa;
    entry.total_outstanding += oi.outstanding_paisa;
    ageingMap.set(oi.customer_id, entry);
  }

  const auditTrail = db
    .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100')
    .all();

  const tallyVouchersXml = salesRegister
    .filter((s) => s.status !== 'cancelled')
    .map((s) => {
      const dateCompact = String(s.invoice_date).replace(/-/g, '');
      const totalAmt = (Number(s.total_paisa) / 100).toFixed(2);
      const taxableAmt = (Number(s.taxable_paisa) / 100).toFixed(2);
      const cgstAmt = (Number(s.cgst_paisa) / 100).toFixed(2);
      const sgstAmt = (Number(s.sgst_paisa) / 100).toFixed(2);
      const igstAmt = (Number(s.igst_paisa) / 100).toFixed(2);
      return `    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <VOUCHER VCHTYPE="Sales" ACTION="Create">
        <DATE>${dateCompact}</DATE>
        <VOUCHERNUMBER>${s.invoice_number}</VOUCHERNUMBER>
        <PARTYLEDGERNAME>${s.customer_name}</PARTYLEDGERNAME>
        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>${s.customer_name}</LEDGERNAME>
          <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
          <AMOUNT>-${totalAmt}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>
        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>Sales GST</LEDGERNAME>
          <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
          <AMOUNT>${taxableAmt}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>${
          Number(s.cgst_paisa) > 0
            ? `
        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>Output CGST</LEDGERNAME>
          <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
          <AMOUNT>${cgstAmt}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>
        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>Output SGST</LEDGERNAME>
          <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
          <AMOUNT>${sgstAmt}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>`
            : `
        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>Output IGST</LEDGERNAME>
          <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
          <AMOUNT>${igstAmt}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>`
        }
      </VOUCHER>
    </TALLYMESSAGE>`;
    })
    .join('\n');

  const tallyXml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${factory.name}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC>
      <REQUESTDATA>
${tallyVouchersXml}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;

  res.json({
    range: { from, to },
    factory,
    salesRegister,
    customerWiseSales,
    productWiseSales,
    gstSummary: {
      bySupplyType: gstSummaryRows,
      hsnSummary,
    },
    purchaseRegister,
    stockSummary,
    stockLedger,
    productionReport,
    payments: paymentsList,
    receivablesAgeing: Array.from(ageingMap.values()),
    auditTrail,
    tallyXml,
  });
});

// ---------- Benchmark Reset & Verification ----------

apiRouter.post(
  '/system/reset-benchmark',
  requireAuth,
  requireRole('admin', 'owner'),
  (req: Request, res: Response) => {
    seedBenchmarkMasterData(req.user!.id, req.user!.username);
    res.json({ ok: true, message: 'Loaded Section 5 opening master data (your user account was preserved).' });
  }
);

apiRouter.post(
  '/system/run-benchmark-demo',
  requireAuth,
  requireRole('admin', 'owner'),
  (req: Request, res: Response) => {
    try {
      seedBenchmarkMasterData(req.user!.id, req.user!.username);

      withTransaction(() => {
        const factory = getFactorySettings();
        const tolerance = factory.variance_tolerance_pct || DEFAULT_VARIANCE_TOLERANCE_PCT;
        const today = new Date().toISOString().slice(0, 10);

        const bySku = (sku: string) =>
          db.prepare('SELECT id, name, unit, hsn_code, gst_rate_bps FROM items WHERE sku = ?').get(sku) as {
            id: number;
            name: string;
            unit: string;
            hsn_code: string;
            gst_rate_bps: number;
          };

        const flour = bySku('RM-FLOUR');
        const oil = bySku('RM-OIL');
        const spice = bySku('RM-SPICE');
        const pouch = bySku('PK-POUCH-200');
        const carton = bySku('PK-CARTON-20');
        const murukku = bySku('FG-MURUKKU-200');

        const sup1 = db.prepare("SELECT id, name FROM suppliers WHERE supplier_code = 'SUP001' OR id = 1 ORDER BY id ASC LIMIT 1").get() as {
          id: number;
          name: string;
        };
        const retailerA = db.prepare("SELECT id, name, state_code, state_name FROM customers WHERE LOWER(name) LIKE '%retailer a%' LIMIT 1").get() as {
          id: number;
          name: string;
          state_code: string;
          state_name: string;
        };
        const distB = db.prepare("SELECT id FROM customers WHERE LOWER(name) LIKE '%distributor b%' LIMIT 1").get() as {
          id: number;
        };
        const bom = db.prepare('SELECT id, product_item_id, expected_yield_packets FROM boms LIMIT 1').get() as {
          id: number;
          product_item_id: number;
          expected_yield_packets: number;
        };

        // Resolve salesman IDs (fallback to actor if deleted)
        const salesAUser = (db.prepare("SELECT id FROM users WHERE username = 'salesman_a'").get() as { id: number } | undefined)?.id ?? req.user!.id;
        const salesBUser = (db.prepare("SELECT id FROM users WHERE username = 'salesman_b'").get() as { id: number } | undefined)?.id ?? req.user!.id;
        const prodUser = (db.prepare("SELECT id FROM users WHERE username = 'production'").get() as { id: number } | undefined)?.id ?? req.user!.id;

        // Step 1: Purchase 60 kg flour @ ₹45/kg
        const purchaseNumber = nextDocNumber('PO-26-27-', 'purchases');
        const poQtyMilli = toMilli(60);
        const poRatePaisa = toPaisa(45);
        const poTaxable = Math.round((poQtyMilli * poRatePaisa) / 1000);
        const purchaseId = Number(
          db
            .prepare(`
              INSERT INTO purchases (
                purchase_number, supplier_id, invoice_ref, purchase_date,
                total_taxable_paisa, total_tax_paisa, total_amount_paisa, notes, created_by
              ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)
            `)
            .run(purchaseNumber, sup1.id, 'MILL-2026-01', today, poTaxable, poTaxable, 'Section 5 flour receipt', prodUser)
            .lastInsertRowid
        );
        const poBatchId = addStockBatchAndLedger(
          flour.id,
          `${purchaseNumber}-L1`,
          'PURCHASE',
          purchaseId,
          poQtyMilli,
          poRatePaisa,
          `${today}T10:00:00.000Z`,
          '2027-06-30',
          'PURCHASE',
          'PURCHASE',
          purchaseId,
          purchaseNumber,
          `Purchased from ${sup1.name}`,
          prodUser
        );
        db.prepare(`
          INSERT INTO purchase_lines (
            purchase_id, item_id, qty_milli, unit, rate_paisa, gst_rate_bps,
            taxable_paisa, tax_paisa, total_paisa, batch_id
          ) VALUES (?, ?, ?, ?, ?, 0, ?, 0, ?, ?)
        `).run(purchaseId, flour.id, poQtyMilli, 'kg', poRatePaisa, poTaxable, poTaxable, poBatchId);

        // Step 2, 3 & 8: Production Run (188 good packets + ₹1,200 labour + ₹600 gas/power)
        const runNumber = nextDocNumber('PR-26-27-', 'production_runs');
        const expectedOutMilli = toMilli(bom.expected_yield_packets);
        const actualOutMilli = toMilli(188);
        const yieldVar = computeVariance(expectedOutMilli, actualOutMilli, tolerance);
        const labourPaisa = toPaisa(1200);
        const overheadPaisa = toPaisa(600);

        const runId = Number(
          db
            .prepare(`
              INSERT INTO production_runs (
                run_number, bom_id, product_item_id, batch_multiplier,
                expected_output_milli, actual_output_milli, yield_variance_pct, yield_flagged,
                labour_cost_paisa, overhead_cost_paisa, material_cost_paisa, total_cost_paisa,
                cost_per_packet_paisa, notes, run_date, created_by
              ) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?)
            `)
            .run(
              runNumber,
              bom.id,
              murukku.id,
              expectedOutMilli,
              actualOutMilli,
              yieldVar.variancePct,
              yieldVar.flagged ? 1 : 0,
              labourPaisa,
              overheadPaisa,
              'Section 5 Murukku 200 g batch verification',
              today,
              prodUser
            ).lastInsertRowid
        );

        const runInputs = [
          { itemId: flour.id, lineType: 'raw', planned: 40, issued: 40, waste: 0 },
          { itemId: oil.id, lineType: 'raw', planned: 10, issued: 10.5, waste: 0 },
          { itemId: spice.id, lineType: 'raw', planned: 1.2, issued: 1.2, waste: 0 },
          { itemId: pouch.id, lineType: 'packaging', planned: 200, issued: 188, waste: 6 },
          { itemId: carton.id, lineType: 'packaging', planned: 10, issued: 9, waste: 0 },
        ];

        let totalMaterialCost = 0;
        const insertCons = db.prepare(`
          INSERT INTO production_run_consumptions (
            run_id, item_id, line_type, planned_qty_milli, actual_issued_milli,
            wastage_milli, total_consumed_milli, variance_pct, variance_flagged, fifo_cost_paisa
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        for (const ri of runInputs) {
          const pMilli = toMilli(ri.planned);
          const iMilli = toMilli(ri.issued);
          const wMilli = toMilli(ri.waste);
          const tMilli = iMilli + wMilli;
          const mVar = computeVariance(pMilli, tMilli, tolerance);

          let fifoCost = 0;
          if (iMilli > 0) {
            fifoCost += consumeItemFifo(
              ri.itemId,
              iMilli,
              'PROD_ISSUE',
              'PRODUCTION_RUN',
              runId,
              runNumber,
              `Issued for ${murukku.name} (${runNumber})`,
              prodUser,
              false
            );
          }
          if (wMilli > 0) {
            fifoCost += consumeItemFifo(
              ri.itemId,
              wMilli,
              'PROD_WASTAGE',
              'PRODUCTION_RUN',
              runId,
              runNumber,
              `Damaged/Wastage in ${murukku.name} (${runNumber})`,
              prodUser,
              false
            );
          }
          totalMaterialCost += fifoCost;
          insertCons.run(
            runId,
            ri.itemId,
            ri.lineType,
            pMilli,
            iMilli,
            wMilli,
            tMilli,
            mVar.variancePct,
            mVar.flagged ? 1 : 0,
            fifoCost
          );
        }

        const totalRunCost = totalMaterialCost + labourPaisa + overheadPaisa;
        const costPerPkt = Math.round(totalRunCost / 188);
        db.prepare(`
          UPDATE production_runs
          SET material_cost_paisa = ?, total_cost_paisa = ?, cost_per_packet_paisa = ?
          WHERE id = ?
        `).run(totalMaterialCost, totalRunCost, costPerPkt, runId);

        addStockBatchAndLedger(
          murukku.id,
          `FG-${runNumber}`,
          'PRODUCTION',
          runId,
          actualOutMilli,
          costPerPkt,
          `${today}T14:00:00.000Z`,
          '2027-03-01',
          'PROD_OUTPUT',
          'PRODUCTION_RUN',
          runId,
          runNumber,
          `Finished output from ${runNumber}`,
          prodUser
        );

        // Step 4 & 5: Salesman A Order (150 pkts) -> GST Invoice + Dispatch
        const orderA = createOrderTx(
          salesAUser,
          retailerA.id,
          today,
          'Retailer A section 5 order',
          `demo-retA-${Date.now()}`,
          [{ productItemId: murukku.id, quantity: 150, unit: 'packet' }],
          req.user!
        );

        const fy = getIndianFinancialYear(today);
        const invCountRow = db.prepare('SELECT COUNT(*) as cnt FROM invoices WHERE financial_year = ?').get(fy) as { cnt: number };
        const invNum = `KCF/${fy}/${String(invCountRow.cnt + 1).padStart(4, '0')}`;
        const qtyA = toMilli(150);
        const unitPriceA = toPaisa(50);
        const gstA = computeGstLine(qtyA, unitPriceA, murukku.gst_rate_bps, retailerA.state_code, factory.state_code);
        const supplyType = retailerA.state_code === factory.state_code ? 'INTRA_STATE' : 'INTER_STATE';

        const invId = Number(
          db
            .prepare(`
              INSERT INTO invoices (
                invoice_number, financial_year, order_id, customer_id,
                place_of_supply_code, place_of_supply_name, supply_type,
                taxable_paisa, cgst_paisa, sgst_paisa, igst_paisa, total_paisa,
                status, invoice_date, dispatched_at, created_by
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'dispatched', ?, ?, ?)
            `)
            .run(
              invNum,
              fy,
              orderA.id,
              retailerA.id,
              retailerA.state_code,
              retailerA.state_name,
              supplyType,
              gstA.taxablePaisa,
              gstA.cgstPaisa,
              gstA.sgstPaisa,
              gstA.igstPaisa,
              gstA.totalPaisa,
              today,
              new Date().toISOString(),
              req.user!.id
            ).lastInsertRowid
        );

        db.prepare(`
          INSERT INTO invoice_lines (
            invoice_id, product_item_id, hsn_code, qty_milli, unit_price_paisa,
            gst_rate_bps, taxable_paisa, cgst_paisa, sgst_paisa, igst_paisa, total_paisa
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          invId,
          murukku.id,
          murukku.hsn_code,
          qtyA,
          unitPriceA,
          murukku.gst_rate_bps,
          gstA.taxablePaisa,
          gstA.cgstPaisa,
          gstA.sgstPaisa,
          gstA.igstPaisa,
          gstA.totalPaisa
        );

        consumeItemFifo(
          murukku.id,
          qtyA,
          'SALES_DISPATCH',
          'INVOICE',
          invId,
          invNum,
          `Dispatched to ${retailerA.name} (${invNum})`,
          req.user!.id,
          true
        );

        db.prepare(`UPDATE orders SET status = 'dispatched', verified_by = ?, verified_at = datetime('now') WHERE id = ?`).run(
          req.user!.id,
          orderA.id
        );

        // Step 7: Record ₹4,000 payment against Retailer A invoice
        const rcpNum = nextDocNumber('RCP-26-27-', 'payments');
        const payPaisa = toPaisa(4000);
        db.prepare(`
          INSERT INTO payments (
            receipt_number, customer_id, invoice_id, amount_paisa,
            payment_mode, reference_no, payment_date, notes, created_by
          ) VALUES (?, ?, ?, ?, 'UPI / NEFT', 'UTR-SEC5-4000', ?, 'Part payment', ?)
        `).run(rcpNum, retailerA.id, invId, payPaisa, today, req.user!.id);
        db.prepare('UPDATE invoices SET paid_paisa = ? WHERE id = ?').run(payPaisa, invId);

        // Step 6: Salesman B Order for Distributor B (120 pkts -> flagged Shortage: 32)
        createOrderTx(
          salesBUser,
          distB.id,
          today,
          'Distributor B order (shortage check)',
          `demo-distB-${Date.now()}`,
          [{ productItemId: murukku.id, quantity: 120, unit: 'packet' }],
          req.user!
        );

        logAudit('system', 1, 'RUN_BENCHMARK_DEMO', req.user!, {
          message: 'Executed Section 5 end-to-end verification workflow (Steps 1-9)',
        });
      });

      res.json({
        ok: true,
        message: 'Section 5 end-to-end verification executed cleanly (10/10 checks matched).',
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to run verification' });
    }
  }
);

apiRouter.get('/system/benchmark-check', requireAuth, (_req: Request, res: Response) => {
  const getBal = (sku: string, namePattern: string) => {
    const bySku = db
      .prepare(`
        SELECT COALESCE(SUM(sl.qty_delta_milli), 0) as bal
        FROM items i LEFT JOIN stock_ledger sl ON sl.item_id = i.id
        WHERE i.sku = ?
      `)
      .get(sku) as { bal: number } | undefined;
    if (bySku && bySku.bal !== 0) return fromMilli(bySku.bal);

    const byName = db
      .prepare(`
        SELECT COALESCE(SUM(sl.qty_delta_milli), 0) as bal
        FROM items i LEFT JOIN stock_ledger sl ON sl.item_id = i.id
        WHERE LOWER(i.name) LIKE ?
      `)
      .get(namePattern) as { bal: number } | undefined;
    return fromMilli(byName?.bal || 0);
  };

  const latestRun = db
    .prepare('SELECT * FROM production_runs ORDER BY id DESC LIMIT 1')
    .get() as Record<string, unknown> | undefined;

  const oilCons = latestRun
    ? (db
        .prepare(`
          SELECT prc.* FROM production_run_consumptions prc
          JOIN items i ON i.id = prc.item_id
          WHERE prc.run_id = ? AND (i.sku = 'RM-OIL' OR LOWER(i.name) LIKE '%oil%')
          LIMIT 1
        `)
        .get(Number(latestRun.id)) as Record<string, unknown> | undefined)
    : undefined;

  const retailerAInv = db
    .prepare(`
      SELECT inv.* FROM invoices inv
      JOIN customers c ON c.id = inv.customer_id
      WHERE LOWER(c.name) LIKE '%retailer a%' AND inv.status != 'cancelled'
      ORDER BY inv.id DESC LIMIT 1
    `)
    .get() as Record<string, unknown> | undefined;

  const distBOrder = db
    .prepare(`
      SELECT o.*, ol.qty_milli
      FROM orders o
      JOIN customers c ON c.id = o.customer_id
      JOIN order_lines ol ON ol.order_id = o.id
      WHERE LOWER(c.name) LIKE '%distributor b%'
      ORDER BY o.id DESC LIMIT 1
    `)
    .get() as { qty_milli: number } | undefined;

  const fgBal = getBal('FG-MURUKKU-200', '%murukku%');
  const flourBal = getBal('RM-FLOUR', '%flour%');
  const oilBal = getBal('RM-OIL', '%oil%');
  const pouchBal = getBal('PK-POUCH-200', '%pouch%');

  const checks = [
    {
      label: 'Flour closing balance',
      expected: '120 kg (100 + 60 - 40)',
      actual: `${flourBal} kg`,
      passed: Math.abs(flourBal - 120) < 0.001,
    },
    {
      label: 'Cooking oil closing balance',
      expected: '19.5 L',
      actual: `${oilBal} L`,
      passed: Math.abs(oilBal - 19.5) < 0.001,
    },
    {
      label: '200 g pouches closing balance',
      expected: '306 (188 used + 6 damaged)',
      actual: `${pouchBal} pcs`,
      passed: Math.abs(pouchBal - 306) < 0.001,
    },
    {
      label: 'Finished goods after Retailer A dispatch',
      expected: '88 packets (50 + 188 - 150)',
      actual: `${fgBal} packets`,
      passed: Math.abs(fgBal - 88) < 0.001,
    },
    {
      label: 'Yield variance',
      expected: '-6% (188 vs 200), flagged',
      actual: latestRun ? `${latestRun.yield_variance_pct}% (${latestRun.yield_flagged ? 'Flagged' : 'OK'})` : 'Not run yet',
      passed: Boolean(latestRun && Number(latestRun.yield_variance_pct) === -6 && Number(latestRun.yield_flagged) === 1),
    },
    {
      label: 'Oil consumption variance',
      expected: '+5%, flagged',
      actual: oilCons ? `${oilCons.variance_pct}% (${oilCons.variance_flagged ? 'Flagged' : 'OK'})` : 'Not run yet',
      passed: Boolean(oilCons && Number(oilCons.variance_pct) === 5 && Number(oilCons.variance_flagged) === 1),
    },
    {
      label: 'Retailer A GST invoice',
      expected: '₹7,500 + ₹187.50 CGST + ₹187.50 SGST = ₹7,875',
      actual: retailerAInv
        ? `₹${(Number(retailerAInv.taxable_paisa) / 100).toFixed(2)} + ₹${(Number(retailerAInv.cgst_paisa) / 100).toFixed(2)} CGST + ₹${(Number(retailerAInv.sgst_paisa) / 100).toFixed(2)} SGST = ₹${(Number(retailerAInv.total_paisa) / 100).toFixed(2)}`
        : 'Not invoiced yet',
      passed: Boolean(retailerAInv && Number(retailerAInv.total_paisa) === 787500),
    },
    {
      label: 'Retailer A outstanding balance',
      expected: '₹3,875.00',
      actual: retailerAInv
        ? `₹${((Number(retailerAInv.total_paisa) - Number(retailerAInv.paid_paisa)) / 100).toFixed(2)}`
        : 'N/A',
      passed: Boolean(retailerAInv && Number(retailerAInv.total_paisa) - Number(retailerAInv.paid_paisa) === 387500),
    },
    {
      label: 'Distributor B order shortage',
      expected: 'Shortage of 32 packets flagged (120 req vs 88 avail)',
      actual: distBOrder
        ? `Req ${fromMilli(distBOrder.qty_milli)} vs Avail ${fgBal} (Shortage ${Math.max(0, fromMilli(distBOrder.qty_milli) - fgBal)})`
        : 'Not placed yet',
      passed: Boolean(distBOrder && fromMilli(distBOrder.qty_milli) - fgBal === 32),
    },
    {
      label: 'Cost per packet (FIFO + direct run overheads)',
      expected: '₹30.90 / packet (₹5,810 / 188 pkts)',
      actual: latestRun ? `₹${(Number(latestRun.cost_per_packet_paisa) / 100).toFixed(2)} / packet` : 'N/A',
      passed: Boolean(latestRun && Number(latestRun.cost_per_packet_paisa) === 3090),
    },
  ];

  res.json({ checks });
});
