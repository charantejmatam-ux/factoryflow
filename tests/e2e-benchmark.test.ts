import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const tempDbPath = path.resolve(process.cwd(), 'data', `test_benchmark_${Date.now()}.sqlite`);
process.env.SQLITE_DB_PATH = tempDbPath;

const { db, initSchema, ensureFactorySettings } = await import('../server/db.ts');
const { apiRouter } = await import('../server/routes.ts');

initSchema();
ensureFactorySettings();

const app = express();
app.use(express.json());
app.use('/api', apiRouter);

const server = http.createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const addr = server.address() as { port: number };
const baseUrl = `http://127.0.0.1:${addr.port}`;

async function api(pathUrl: string, method = 'GET', token?: string, body?: unknown) {
  const res = await fetch(`${baseUrl}${pathUrl}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('Pre-seeded starter accounts, initial masters (4 suppliers + BOM + items), registration, custom creation, RBAC & Section 5 Benchmark (Steps 1-9)', async () => {
  // 1. Fresh DB pre-provisions all 5 role starter accounts (6 total users) + initial Section 5 masters
  const statusRes = await api('/api/auth/status');
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.data.hasUsers, true);
  assert.equal(statusRes.data.userCount, 6);

  // 2. Owner and Admin sign in directly without registering
  const ownerLogin = await api('/api/auth/login', 'POST', undefined, {
    username: 'owner',
    password: process.env.OWNER_INIT_PASSWORD || 'Owner@123',
  });
  assert.equal(ownerLogin.status, 200);
  assert.equal(ownerLogin.data.user.role, 'owner');
  const ownerToken = ownerLogin.data.token as string;

  const adminLogin = await api('/api/auth/login', 'POST', undefined, {
    username: 'admin',
    password: process.env.ADMIN_INIT_PASSWORD || 'Admin@123',
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.data.user.role, 'admin');
  const adminToken = adminLogin.data.token as string;

  // Verify initial masters (6 items, 4 suppliers SUP001-SUP004, 2 customers, 1 BOM) are immediately available
  const initMasters = await api('/api/masters', 'GET', adminToken);
  assert.equal(initMasters.status, 200);
  assert.equal(initMasters.data.items.length, 6);
  assert.equal(initMasters.data.suppliers.length, 4);
  assert.equal(initMasters.data.customers.length, 2);
  assert.equal(initMasters.data.boms.length, 1);

  // 3. Verify unauthenticated privilege escalation to owner/admin is blocked
  const badReg = await api('/api/auth/register', 'POST', undefined, {
    username: 'hacker',
    fullName: 'Hacker',
    password: 'password123',
    role: 'owner',
  });
  assert.equal(badReg.status, 400);

  // 4. Staff can self-register (salesman/production/auditor) or be created by Owner/Admin
  const regSalesA = await api('/api/auth/register', 'POST', undefined, {
    username: 'sales_a@factoryflow.com',
    fullName: 'Salesman A',
    password: 'staffpass123',
    role: 'salesman',
  });
  assert.equal(regSalesA.status, 201);
  const salesAToken = regSalesA.data.token as string;

  const createStaff = async (username: string, fullName: string, role: string) => {
    const r = await api('/api/users', 'POST', ownerToken, {
      username,
      fullName,
      password: 'staffpass123',
      role,
    });
    assert.equal(r.status, 201);
    const loginRes = await api('/api/auth/login', 'POST', undefined, {
      username,
      password: 'staffpass123',
    });
    assert.equal(loginRes.status, 200);
    return loginRes.data.token as string;
  };

  const prodToken = await createStaff('prod_lead', 'Karthik Raja', 'production');
  const salesBToken = await createStaff('sales_b', 'Bala Murugan', 'salesman');
  const auditorToken = await createStaff('ext_auditor', 'S. Venkatraman FCA', 'auditor');

  // Verify role-mismatch login is rejected when role is specified
  const roleMismatch = await api('/api/auth/login', 'POST', undefined, {
    username: 'salesman_a',
    password: 'Sales@123',
    role: 'owner',
  });
  assert.equal(roleMismatch.status, 401);

  // Verify RBAC: Auditor cannot mutate
  const auditMutate = await api('/api/purchases', 'POST', auditorToken, { supplierId: 1, lines: [] });
  assert.equal(auditMutate.status, 403);

  // 5. Owner can add custom items, suppliers, BOMs from scratch
  const customMat = await api('/api/items', 'POST', ownerToken, {
    sku: 'RM-JAGGERY',
    name: 'Organic Jaggery',
    item_type: 'raw',
    unit: 'kg',
    opening_stock: 25,
    opening_rate_rupees: 60,
  });
  assert.equal(customMat.status, 201);

  const customSup = await api('/api/suppliers', 'POST', ownerToken, {
    name: 'Erode Cane Mills',
    state_code: '33',
    state_name: 'Tamil Nadu',
  });
  assert.equal(customSup.status, 201);

  // 6. Load Section 5 benchmark master data (preserving registered users) and execute Steps 1-9
  const resetRes = await api('/api/system/reset-benchmark', 'POST', ownerToken);
  assert.equal(resetRes.status, 200);

  const masters = await api('/api/masters', 'GET', adminToken);
  const items = masters.data.items as Array<{ id: number; sku: string }>;
  const boms = masters.data.boms as Array<{ id: number }>;
  const customers = masters.data.customers as Array<{ id: number; name: string }>;
  const suppliers = masters.data.suppliers as Array<{ id: number }>;

  const bySku = (sku: string) => items.find((i) => i.sku === sku)!.id;
  const retailerA = customers.find((c) => c.name === 'Retailer A')!.id;
  const distB = customers.find((c) => c.name === 'Distributor B')!.id;

  // Step 1: Purchase 60 kg flour at ₹45/kg
  const po = await api('/api/purchases', 'POST', prodToken, {
    supplierId: suppliers[0].id,
    invoiceRef: 'MILL-01',
    lines: [{ itemId: bySku('RM-FLOUR'), quantity: 60, unit: 'kg', rateRupees: 45 }],
  });
  assert.equal(po.status, 201);

  // Step 2 & 3: Production run of Murukku 200 g
  const run = await api('/api/production-runs', 'POST', prodToken, {
    bomId: boms[0].id,
    batchMultiplier: 1,
    actualOutputPackets: 188,
    consumptions: [
      { itemId: bySku('RM-FLOUR'), actualIssued: 40, unit: 'kg', wastage: 0 },
      { itemId: bySku('RM-OIL'), actualIssued: 10.5, unit: 'litre', wastage: 0 },
      { itemId: bySku('RM-SPICE'), actualIssued: 1.2, unit: 'kg', wastage: 0 },
      { itemId: bySku('PK-POUCH-200'), actualIssued: 188, unit: 'piece', wastage: 6 },
      { itemId: bySku('PK-CARTON-20'), actualIssued: 9, unit: 'piece', wastage: 0 },
    ],
  });
  assert.equal(run.status, 201);
  assert.equal(run.data.yieldVariancePct, -6);
  assert.equal(run.data.yieldFlagged, true);

  // Step 4 & 5: Salesman A order -> Admin invoice + dispatch
  const orderA = await api('/api/orders', 'POST', salesAToken, {
    customerId: retailerA,
    lines: [{ productItemId: bySku('FG-MURUKKU-200'), quantity: 150, unit: 'packet' }],
  });
  assert.equal(orderA.status, 201);

  const invA = await api(`/api/invoices/from-order/${orderA.data.id}`, 'POST', adminToken, {
    dispatchNow: true,
  });
  assert.equal(invA.status, 201);

  // Step 6: Distributor B shortage check
  const orderB = await api('/api/orders', 'POST', salesBToken, {
    customerId: distB,
    lines: [{ productItemId: bySku('FG-MURUKKU-200'), quantity: 120, unit: 'packet' }],
  });
  assert.equal(orderB.status, 201);

  const attemptApproveB = await api(`/api/orders/${orderB.data.id}/verify`, 'PATCH', adminToken, {
    action: 'approve',
  });
  assert.equal(attemptApproveB.status, 409);
  assert.equal(attemptApproveB.data.shortages[0].shortage, 32);

  // Step 7: Payment ₹4,000
  const payA = await api('/api/payments', 'POST', adminToken, {
    invoiceId: invA.data.id,
    amountRupees: 4000,
    paymentMode: 'NEFT',
  });
  assert.equal(payA.status, 201);
  assert.equal(payA.data.newOutstandingPaisa, 387500);

  // Step 8: Overheads ₹1,200 + ₹600
  const updRun = await api(`/api/production-runs/${run.data.id}`, 'PATCH', prodToken, {
    labourCostRupees: 1200,
    overheadCostRupees: 600,
  });
  assert.equal(updRun.status, 200);
  assert.equal(updRun.data.costPerPacketPaisa, 3090);

  // Step 9: Auditor report & 10/10 benchmark check
  const report = await api('/api/reports/monthly', 'GET', auditorToken);
  assert.equal(report.status, 200);
  assert.equal(report.data.salesRegister.length, 1);

  const check = await api('/api/system/benchmark-check', 'GET', ownerToken);
  assert.equal(check.status, 200);
  for (const item of check.data.checks as Array<{ label: string; passed: boolean; actual: string }>) {
    assert.equal(item.passed, true, `Benchmark check failed: ${item.label} (got ${item.actual})`);
  }

  // Step 10: Verify 1-click end-to-end sample workflow endpoint also produces 10/10 matched checks
  const demoRes = await api('/api/system/run-benchmark-demo', 'POST', ownerToken);
  assert.equal(demoRes.status, 200);
  assert.equal(demoRes.data.ok, true);

  const demoCheck = await api('/api/system/benchmark-check', 'GET', ownerToken);
  assert.equal(demoCheck.status, 200);
  for (const item of demoCheck.data.checks as Array<{ label: string; passed: boolean; actual: string }>) {
    assert.equal(item.passed, true, `1-click demo check failed: ${item.label} (got ${item.actual})`);
  }
});

test.after(() => {
  server.close();
  try {
    db.close();
  } catch {
    // ignore if already closed
  }
  for (const ext of ['', '-wal', '-shm']) {
    const f = `${tempDbPath}${ext}`;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
});
