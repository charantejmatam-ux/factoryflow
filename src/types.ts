export type UserRole = 'salesman' | 'admin' | 'production' | 'auditor' | 'owner';

export interface AuthUser {
  id: number;
  username: string;
  fullName: string;
  role: UserRole;
}

export interface DemoUserSummary {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
}

export interface FactorySettings {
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
}

export interface ItemMaster {
  id: number;
  sku: string;
  name: string;
  item_type: 'raw' | 'packaging' | 'finished';
  unit: 'kg' | 'litre' | 'piece' | 'packet';
  reorder_level_milli: number;
  hsn_code: string;
  gst_rate_bps: number;
  selling_price_paisa: number;
  packets_per_carton: number;
  pack_weight_grams: number;
  current_stock_milli: number;
  batch_stock_milli: number;
}

export interface BomLine {
  id: number;
  bom_id: number;
  material_item_id: number;
  material_name: string;
  material_sku: string;
  canonical_unit: string;
  qty_per_batch_milli: number;
  unit: string;
  line_type: 'raw' | 'packaging';
}

export interface BomMaster {
  id: number;
  product_item_id: number;
  name: string;
  expected_yield_packets: number;
  lines: BomLine[];
}

export interface Customer {
  id: number;
  name: string;
  customer_type: 'retailer' | 'distributor';
  gstin: string;
  state_code: string;
  state_name: string;
  city: string;
  address: string;
  phone: string;
  credit_limit_paisa: number;
  outstanding_paisa: number;
}

export interface Supplier {
  id: number;
  supplier_code: string;
  name: string;
  materials_supplied: string;
  gstin: string;
  state_code: string;
  state_name: string;
  phone: string;
  address: string;
}

export interface OrderLine {
  id: number;
  order_id: number;
  product_item_id: number;
  product_name: string;
  product_sku: string;
  hsn_code: string;
  unit: string;
  qty_milli: number;
  unit_price_paisa: number;
  gst_rate_bps: number;
  available_stock_milli: number;
  shortage_milli: number;
  taxablePaisa: number;
  cgstPaisa: number;
  sgstPaisa: number;
  igstPaisa: number;
  totalPaisa: number;
  supplyType: 'INTRA_STATE' | 'INTER_STATE';
}

export interface OrderRecord {
  id: number;
  order_number: string;
  salesman_id: number;
  salesman_name: string;
  customer_id: number;
  customer_name: string;
  customer_type: string;
  state_code: string;
  state_name: string;
  city: string;
  customer_gstin: string;
  status: 'submitted' | 'approved' | 'rejected' | 'invoiced' | 'dispatched';
  notes: string;
  order_date: string;
  invoice_id: number | null;
  invoice_number: string | null;
  invoice_status: string | null;
  invoice_total_paisa: number | null;
  has_shortage: boolean;
  estimated_total_paisa: number;
  lines: OrderLine[];
}

export interface InvoiceLine {
  id: number;
  invoice_id: number;
  product_item_id: number;
  product_name: string;
  product_sku: string;
  hsn_code: string;
  unit: string;
  qty_milli: number;
  unit_price_paisa: number;
  gst_rate_bps: number;
  taxable_paisa: number;
  cgst_paisa: number;
  sgst_paisa: number;
  igst_paisa: number;
  total_paisa: number;
}

export interface InvoiceRecord {
  id: number;
  invoice_number: string;
  financial_year: string;
  order_id: number;
  order_number: string;
  customer_id: number;
  customer_name: string;
  customer_gstin: string;
  customer_address: string;
  city: string;
  place_of_supply_code: string;
  place_of_supply_name: string;
  supply_type: 'INTRA_STATE' | 'INTER_STATE';
  taxable_paisa: number;
  cgst_paisa: number;
  sgst_paisa: number;
  igst_paisa: number;
  total_paisa: number;
  paid_paisa: number;
  outstanding_paisa: number;
  status: 'invoiced' | 'dispatched' | 'cancelled';
  credit_note_number: string | null;
  credit_note_reason: string | null;
  invoice_date: string;
  dispatched_at: string | null;
  salesman_name: string;
  lines: InvoiceLine[];
}

export interface ProductionConsumption {
  id: number;
  run_id: number;
  item_id: number;
  material_name: string;
  material_sku: string;
  canonical_unit: string;
  line_type: 'raw' | 'packaging';
  planned_qty_milli: number;
  actual_issued_milli: number;
  wastage_milli: number;
  total_consumed_milli: number;
  variance_pct: number;
  variance_flagged: number;
  fifo_cost_paisa: number;
}

export interface ProductionRun {
  id: number;
  run_number: string;
  bom_id: number;
  bom_name: string;
  product_item_id: number;
  product_name: string;
  product_sku: string;
  selling_price_paisa: number;
  batch_multiplier: number;
  expected_output_milli: number;
  actual_output_milli: number;
  yield_variance_pct: number;
  yield_flagged: number;
  labour_cost_paisa: number;
  overhead_cost_paisa: number;
  material_cost_paisa: number;
  total_cost_paisa: number;
  cost_per_packet_paisa: number;
  status: string;
  notes: string;
  run_date: string;
  created_by_name: string;
  consumptions: ProductionConsumption[];
}

export interface StockBatch {
  id: number;
  item_id: number;
  item_name: string;
  unit: string;
  batch_code: string;
  source_type: string;
  initial_qty_milli: number;
  remaining_qty_milli: number;
  unit_cost_paisa: number;
  received_at: string;
  expiry_date: string | null;
}

export interface StockSummaryItem extends ItemMaster {
  opening_milli: number;
  receipts_milli: number;
  issues_sales_milli: number;
  adjustments_milli: number;
  closing_milli: number;
  stock_value_paisa: number;
  low_stock: boolean;
  batches: StockBatch[];
}

export interface StockLedgerRow {
  id: number;
  item_id: number;
  item_name: string;
  item_sku: string;
  item_type: string;
  unit: string;
  batch_code: string | null;
  expiry_date: string | null;
  movement_type: string;
  qty_delta_milli: number;
  unit_cost_paisa: number;
  value_paisa: number;
  running_balance_milli: number;
  source_doc_type: string;
  source_doc_id: number | null;
  source_doc_number: string;
  notes: string;
  user_name: string | null;
  created_at: string;
}

export interface OfflineQueuedOrder {
  offlineClientId: string;
  customerId: number;
  customerName: string;
  orderDate: string;
  notes: string;
  lines: Array<{
    productItemId: number;
    productName: string;
    quantity: number;
    unit: string;
    unitPriceRupees: number;
  }>;
  queuedAt: string;
}
