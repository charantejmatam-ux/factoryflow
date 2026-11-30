import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { toMilli, toPaisa } from './math.ts';
import { hashPassword } from './auth.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.SQLITE_DB_PATH
  ? path.resolve(process.env.SQLITE_DB_PATH)
  : path.join(DATA_DIR, 'kaveri_crunch.sqlite');

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function withTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('salesman', 'admin', 'production', 'auditor', 'owner')),
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS factory_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      name TEXT NOT NULL,
      gstin TEXT NOT NULL,
      state_code TEXT NOT NULL,
      state_name TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      variance_tolerance_pct REAL NOT NULL DEFAULT 3.0,
      valuation_method TEXT NOT NULL DEFAULT 'FIFO',
      overhead_rule TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      item_type TEXT NOT NULL CHECK(item_type IN ('raw', 'packaging', 'finished')),
      unit TEXT NOT NULL CHECK(unit IN ('kg', 'litre', 'piece', 'packet')),
      reorder_level_milli INTEGER NOT NULL DEFAULT 0,
      hsn_code TEXT NOT NULL DEFAULT '',
      gst_rate_bps INTEGER NOT NULL DEFAULT 500,
      selling_price_paisa INTEGER NOT NULL DEFAULT 0,
      packets_per_carton INTEGER NOT NULL DEFAULT 20,
      pack_weight_grams INTEGER NOT NULL DEFAULT 200,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS boms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_item_id INTEGER NOT NULL REFERENCES items(id),
      name TEXT NOT NULL,
      expected_yield_packets INTEGER NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bom_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bom_id INTEGER NOT NULL REFERENCES boms(id) ON DELETE CASCADE,
      material_item_id INTEGER NOT NULL REFERENCES items(id),
      qty_per_batch_milli INTEGER NOT NULL,
      unit TEXT NOT NULL,
      line_type TEXT NOT NULL CHECK(line_type IN ('raw', 'packaging'))
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      customer_type TEXT NOT NULL CHECK(customer_type IN ('retailer', 'distributor')),
      gstin TEXT NOT NULL DEFAULT '',
      state_code TEXT NOT NULL,
      state_name TEXT NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      credit_limit_paisa INTEGER NOT NULL DEFAULT 5000000
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_code TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL,
      materials_supplied TEXT NOT NULL DEFAULT '',
      gstin TEXT NOT NULL DEFAULT '',
      state_code TEXT NOT NULL,
      state_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS stock_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL REFERENCES items(id),
      batch_code TEXT NOT NULL,
      source_type TEXT NOT NULL CHECK(source_type IN ('OPENING', 'PURCHASE', 'PRODUCTION', 'ADJUSTMENT')),
      source_id INTEGER,
      initial_qty_milli INTEGER NOT NULL,
      remaining_qty_milli INTEGER NOT NULL,
      unit_cost_paisa INTEGER NOT NULL,
      received_at TEXT NOT NULL,
      expiry_date TEXT
    );

    CREATE TABLE IF NOT EXISTS stock_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL REFERENCES items(id),
      batch_id INTEGER REFERENCES stock_batches(id),
      movement_type TEXT NOT NULL CHECK(movement_type IN (
        'OPENING', 'PURCHASE', 'PROD_ISSUE', 'PROD_WASTAGE',
        'PROD_OUTPUT', 'SALES_DISPATCH', 'CREDIT_RETURN', 'ADJUSTMENT'
      )),
      qty_delta_milli INTEGER NOT NULL,
      unit_cost_paisa INTEGER NOT NULL,
      value_paisa INTEGER NOT NULL,
      running_balance_milli INTEGER NOT NULL,
      source_doc_type TEXT NOT NULL,
      source_doc_id INTEGER,
      source_doc_number TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_number TEXT NOT NULL UNIQUE,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
      invoice_ref TEXT NOT NULL DEFAULT '',
      purchase_date TEXT NOT NULL,
      total_taxable_paisa INTEGER NOT NULL,
      total_tax_paisa INTEGER NOT NULL,
      total_amount_paisa INTEGER NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES items(id),
      qty_milli INTEGER NOT NULL,
      unit TEXT NOT NULL,
      rate_paisa INTEGER NOT NULL,
      gst_rate_bps INTEGER NOT NULL DEFAULT 0,
      taxable_paisa INTEGER NOT NULL,
      tax_paisa INTEGER NOT NULL,
      total_paisa INTEGER NOT NULL,
      batch_id INTEGER REFERENCES stock_batches(id)
    );

    CREATE TABLE IF NOT EXISTS production_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_number TEXT NOT NULL UNIQUE,
      bom_id INTEGER NOT NULL REFERENCES boms(id),
      product_item_id INTEGER NOT NULL REFERENCES items(id),
      batch_multiplier REAL NOT NULL DEFAULT 1,
      expected_output_milli INTEGER NOT NULL,
      actual_output_milli INTEGER NOT NULL,
      yield_variance_pct REAL NOT NULL DEFAULT 0,
      yield_flagged INTEGER NOT NULL DEFAULT 0,
      labour_cost_paisa INTEGER NOT NULL DEFAULT 0,
      overhead_cost_paisa INTEGER NOT NULL DEFAULT 0,
      material_cost_paisa INTEGER NOT NULL DEFAULT 0,
      total_cost_paisa INTEGER NOT NULL DEFAULT 0,
      cost_per_packet_paisa INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'completed' CHECK(status IN ('completed', 'adjusted')),
      notes TEXT NOT NULL DEFAULT '',
      run_date TEXT NOT NULL,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS production_run_consumptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id INTEGER NOT NULL REFERENCES production_runs(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES items(id),
      line_type TEXT NOT NULL CHECK(line_type IN ('raw', 'packaging')),
      planned_qty_milli INTEGER NOT NULL,
      actual_issued_milli INTEGER NOT NULL,
      wastage_milli INTEGER NOT NULL DEFAULT 0,
      total_consumed_milli INTEGER NOT NULL,
      variance_pct REAL NOT NULL DEFAULT 0,
      variance_flagged INTEGER NOT NULL DEFAULT 0,
      fifo_cost_paisa INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      salesman_id INTEGER NOT NULL REFERENCES users(id),
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted', 'approved', 'rejected', 'invoiced', 'dispatched')),
      offline_client_id TEXT UNIQUE,
      notes TEXT NOT NULL DEFAULT '',
      order_date TEXT NOT NULL,
      verified_by INTEGER REFERENCES users(id),
      verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_item_id INTEGER NOT NULL REFERENCES items(id),
      qty_milli INTEGER NOT NULL,
      unit_price_paisa INTEGER NOT NULL,
      gst_rate_bps INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT NOT NULL UNIQUE,
      financial_year TEXT NOT NULL,
      order_id INTEGER NOT NULL REFERENCES orders(id),
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      place_of_supply_code TEXT NOT NULL,
      place_of_supply_name TEXT NOT NULL,
      supply_type TEXT NOT NULL CHECK(supply_type IN ('INTRA_STATE', 'INTER_STATE')),
      taxable_paisa INTEGER NOT NULL,
      cgst_paisa INTEGER NOT NULL,
      sgst_paisa INTEGER NOT NULL,
      igst_paisa INTEGER NOT NULL,
      total_paisa INTEGER NOT NULL,
      paid_paisa INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'invoiced' CHECK(status IN ('invoiced', 'dispatched', 'cancelled')),
      credit_note_number TEXT,
      credit_note_reason TEXT,
      invoice_date TEXT NOT NULL,
      dispatched_at TEXT,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS invoice_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      product_item_id INTEGER NOT NULL REFERENCES items(id),
      hsn_code TEXT NOT NULL,
      qty_milli INTEGER NOT NULL,
      unit_price_paisa INTEGER NOT NULL,
      gst_rate_bps INTEGER NOT NULL,
      taxable_paisa INTEGER NOT NULL,
      cgst_paisa INTEGER NOT NULL,
      sgst_paisa INTEGER NOT NULL,
      igst_paisa INTEGER NOT NULL,
      total_paisa INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_number TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      invoice_id INTEGER NOT NULL REFERENCES invoices(id),
      amount_paisa INTEGER NOT NULL,
      payment_mode TEXT NOT NULL,
      reference_no TEXT NOT NULL DEFAULT '',
      payment_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS salesman_visits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      salesman_id INTEGER NOT NULL REFERENCES users(id),
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      latitude REAL,
      longitude REAL,
      notes TEXT NOT NULL DEFAULT '',
      visited_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      action TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id),
      username TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Backward-compatible schema migration for existing SQLite databases
  const supCols = db.prepare('PRAGMA table_info(suppliers)').all() as Array<{ name: string }>;
  const supColNames = new Set(supCols.map((c) => c.name));
  if (!supColNames.has('supplier_code')) {
    db.exec("ALTER TABLE suppliers ADD COLUMN supplier_code TEXT NOT NULL DEFAULT '';");
  }
  if (!supColNames.has('materials_supplied')) {
    db.exec("ALTER TABLE suppliers ADD COLUMN materials_supplied TEXT NOT NULL DEFAULT '';");
  }
}

/**
 * Ensures factory settings row and default Admin & Owner accounts exist,
 * while keeping general staff users and operational masters empty.
 */
export function ensureFactorySettings(): void {
  const existing = db.prepare('SELECT id FROM factory_settings WHERE id = 1').get();
  if (!existing) {
    db.prepare(`
      INSERT INTO factory_settings (
        id, name, gstin, state_code, state_name, address, phone,
        variance_tolerance_pct, valuation_method, overhead_rule
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Kaveri Crunch Snacks Pvt. Ltd.',
      '33AABCK1234F1Z5',
      '33',
      'Tamil Nadu',
      'Plot 14, SIDCO Industrial Estate, Thuvakudi, Tiruchirappalli - 620015, Tamil Nadu',
      '+91 431 250 4412',
      3.0,
      'FIFO',
      'Direct run assignment: Labour + Gas/Power overheads entered per production run are divided by actual good packets produced in that run.'
    );
  }

  const upsertStarterAccount = (
    username: string,
    fullName: string,
    role: 'admin' | 'owner' | 'production' | 'salesman' | 'auditor',
    plainPassword: string
  ) => {
    const found = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (!found) {
      db.prepare('INSERT INTO users (username, full_name, role, password_hash) VALUES (?, ?, ?, ?)').run(
        username,
        fullName,
        role,
        hashPassword(plainPassword)
      );
    }
  };

  upsertStarterAccount('admin', 'Factory Admin', 'admin', process.env.ADMIN_INIT_PASSWORD || 'Admin@123');
  upsertStarterAccount('owner', 'Factory Owner', 'owner', process.env.OWNER_INIT_PASSWORD || 'Owner@123');
  upsertStarterAccount('production', 'Karthik Raja (Floor Lead)', 'production', 'Prod@123');
  upsertStarterAccount('salesman_a', 'Arun Kumar (Salesman A)', 'salesman', 'Sales@123');
  upsertStarterAccount('salesman_b', 'Bala Murugan (Salesman B)', 'salesman', 'Sales@123');
  upsertStarterAccount('auditor', 'S. Venkatraman FCA', 'auditor', 'Audit@123');

  // Auto-load initial master data if operational masters are completely empty
  const itemCount = (db.prepare('SELECT COUNT(*) as cnt FROM items').get() as { cnt: number }).cnt;
  const supCount = (db.prepare('SELECT COUNT(*) as cnt FROM suppliers').get() as { cnt: number }).cnt;
  const custCount = (db.prepare('SELECT COUNT(*) as cnt FROM customers').get() as { cnt: number }).cnt;
  if (itemCount === 0 && supCount === 0 && custCount === 0) {
    seedBenchmarkMasterData(null, 'system');
  }
}

/**
 * Loads Section 5 master data and opening balances without touching registered users.
 */
export function seedBenchmarkMasterData(actorUserId: number | null = null, actorUsername = 'system'): void {
  withTransaction(() => {
    db.exec(`
      DELETE FROM audit_logs;
      DELETE FROM salesman_visits;
      DELETE FROM payments;
      DELETE FROM invoice_lines;
      DELETE FROM invoices;
      DELETE FROM order_lines;
      DELETE FROM orders;
      DELETE FROM production_run_consumptions;
      DELETE FROM production_runs;
      DELETE FROM purchase_lines;
      DELETE FROM purchases;
      DELETE FROM stock_ledger;
      DELETE FROM stock_batches;
      DELETE FROM bom_lines;
      DELETE FROM boms;
      DELETE FROM suppliers;
      DELETE FROM customers;
      DELETE FROM items;
    `);

    const existingFactory = db.prepare('SELECT id FROM factory_settings WHERE id = 1').get();
    if (!existingFactory) {
      db.prepare(`
        INSERT INTO factory_settings (
          id, name, gstin, state_code, state_name, address, phone,
          variance_tolerance_pct, valuation_method, overhead_rule
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        'Kaveri Crunch Snacks Pvt. Ltd.',
        '33AABCK1234F1Z5',
        '33',
        'Tamil Nadu',
        'Plot 14, SIDCO Industrial Estate, Thuvakudi, Tiruchirappalli - 620015, Tamil Nadu',
        '+91 431 250 4412',
        3.0,
        'FIFO',
        'Direct run assignment: Labour + Gas/Power overheads entered per production run are divided by actual good packets produced in that run.'
      );
    }

    const insertItem = db.prepare(`
      INSERT INTO items (
        sku, name, item_type, unit, reorder_level_milli, hsn_code,
        gst_rate_bps, selling_price_paisa, packets_per_carton, pack_weight_grams
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const flourId = Number(
      insertItem.run('RM-FLOUR', 'Flour (Rice & Besan Blend)', 'raw', 'kg', toMilli(50), '11029090', 0, 0, 20, 0).lastInsertRowid
    );
    const oilId = Number(
      insertItem.run('RM-OIL', 'Cooking oil', 'raw', 'litre', toMilli(15), '15119020', 500, 0, 20, 0).lastInsertRowid
    );
    const spiceId = Number(
      insertItem.run('RM-SPICE', 'Salt and spice mix', 'raw', 'kg', toMilli(2), '09109100', 500, 0, 20, 0).lastInsertRowid
    );
    const pouchId = Number(
      insertItem.run('PK-POUCH-200', '200 g pouch', 'packaging', 'piece', toMilli(150), '39232990', 1800, 0, 20, 0).lastInsertRowid
    );
    const cartonId = Number(
      insertItem.run('PK-CARTON-20', 'Carton (holds 20 packets)', 'packaging', 'piece', toMilli(10), '48191010', 1200, 0, 20, 0).lastInsertRowid
    );
    const murukkuId = Number(
      insertItem.run('FG-MURUKKU-200', 'Murukku 200 g', 'finished', 'packet', toMilli(40), '21069099', 500, toPaisa(50), 20, 200).lastInsertRowid
    );

    const bomId = Number(
      db.prepare(`
        INSERT INTO boms (product_item_id, name, expected_yield_packets)
        VALUES (?, ?, ?)
      `).run(murukkuId, 'Standard Murukku 200 g Recipe (1 Batch)', 200).lastInsertRowid
    );

    const insertBomLine = db.prepare(`
      INSERT INTO bom_lines (bom_id, material_item_id, qty_per_batch_milli, unit, line_type)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertBomLine.run(bomId, flourId, toMilli(40), 'kg', 'raw');
    insertBomLine.run(bomId, oilId, toMilli(10), 'litre', 'raw');
    insertBomLine.run(bomId, spiceId, toMilli(1.2), 'kg', 'raw');
    insertBomLine.run(bomId, pouchId, toMilli(200), 'piece', 'packaging');
    insertBomLine.run(bomId, cartonId, toMilli(10), 'piece', 'packaging');

    const insertCustomer = db.prepare(`
      INSERT INTO customers (name, customer_type, gstin, state_code, state_name, city, address, phone)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertCustomer.run(
      'Retailer A',
      'retailer',
      '33AAACR5055K1Z7',
      '33',
      'Tamil Nadu',
      'Tiruchirappalli',
      '28 Big Bazaar Street, Teppakulam, Tiruchirappalli, TN 620002',
      '+91 98421 11001'
    );
    insertCustomer.run(
      'Distributor B',
      'distributor',
      '29AABCD8821M1Z2',
      '29',
      'Karnataka',
      'Bengaluru',
      '19 APMC Yard, Yeshwanthpur, Bengaluru, KA 560022',
      '+91 99001 22002'
    );

    const insertSupplier = db.prepare(`
      INSERT INTO suppliers (supplier_code, name, materials_supplied, gstin, state_code, state_name, phone, address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertSupplier.run(
      'SUP001',
      'Tamil Flour Traders',
      'Flour',
      '33AABCT9912A1Z1',
      '33',
      'Tamil Nadu',
      '+91 94431 55001',
      '42 Thanjavur Main Road, Tiruchirappalli, TN 620008'
    );
    insertSupplier.run(
      'SUP002',
      'Lakshmi Oil Suppliers',
      'Cooking oil',
      '33AABCL4418B1Z4',
      '33',
      'Tamil Nadu',
      '+91 94431 55002',
      '18 Gandhi Market Yard, Tiruchirappalli, TN 620008'
    );
    insertSupplier.run(
      'SUP003',
      'Spice World Traders',
      'Salt & spice mix',
      '33AABCS7721C1Z9',
      '33',
      'Tamil Nadu',
      '+91 94431 55003',
      '75 Anna Nagar Industrial Belt, Madurai, TN 625020'
    );
    insertSupplier.run(
      'SUP004',
      'PackWell Industries',
      'Pouches and cartons',
      '33AABCP3109D1Z2',
      '33',
      'Tamil Nadu',
      '+91 94431 55004',
      'Plot 9, SIDCO Packaging Complex, Erode, TN 638002'
    );

    const openingDate = '2026-11-01T08:00:00.000Z';
    const openingExpiryRaw = '2027-05-01';
    const openingExpiryFG = '2027-02-01';

    const seedOpening = (
      itemId: number,
      batchCode: string,
      qtyMilli: number,
      unitCostPaisa: number,
      expiryDate: string | null
    ) => {
      const batchId = Number(
        db.prepare(`
          INSERT INTO stock_batches (
            item_id, batch_code, source_type, source_id,
            initial_qty_milli, remaining_qty_milli, unit_cost_paisa,
            received_at, expiry_date
          ) VALUES (?, ?, 'OPENING', 0, ?, ?, ?, ?, ?)
        `).run(itemId, batchCode, qtyMilli, qtyMilli, unitCostPaisa, openingDate, expiryDate).lastInsertRowid
      );

      const valuePaisa = Math.round((qtyMilli * unitCostPaisa) / 1000);
      db.prepare(`
        INSERT INTO stock_ledger (
          item_id, batch_id, movement_type, qty_delta_milli, unit_cost_paisa,
          value_paisa, running_balance_milli, source_doc_type, source_doc_id,
          source_doc_number, notes, created_by, created_at
        ) VALUES (?, ?, 'OPENING', ?, ?, ?, ?, 'OPENING', 0, 'OP-2026-11', 'Opening balance per Section 5 master data', ?, ?)
      `).run(itemId, batchId, qtyMilli, unitCostPaisa, valuePaisa, qtyMilli, actorUserId, openingDate);
    };

    seedOpening(flourId, 'OP-FLOUR-01', toMilli(100), toPaisa(42), openingExpiryRaw);
    seedOpening(oilId, 'OP-OIL-01', toMilli(30), toPaisa(140), openingExpiryRaw);
    seedOpening(spiceId, 'OP-SPICE-01', toMilli(5), toPaisa(200), openingExpiryRaw);
    seedOpening(pouchId, 'OP-POUCH-01', toMilli(500), toPaisa(2.5), null);
    seedOpening(cartonId, 'OP-CARTON-01', toMilli(30), toPaisa(15), null);
    seedOpening(murukkuId, 'OP-FG-MRK-01', toMilli(50), toPaisa(30), openingExpiryFG);

    db.prepare(`
      INSERT INTO audit_logs (entity_type, entity_id, action, user_id, username, details_json)
      VALUES ('system', 1, 'LOAD_BENCHMARK_MASTER_DATA', ?, ?, ?)
    `).run(actorUserId, actorUsername, JSON.stringify({ message: 'Loaded Section 5 opening balances and master data' }));
  });
}
