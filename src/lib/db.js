import { supabase } from './supabaseClient';

const check = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};

const clean = (s) => s.replace(/[,()%*]/g, ' ').trim();

export const db = {
  // ---------- Products ----------
  getProducts: async (search = '') => {
    let q = supabase.from('products').select('*').order('name');
    const term = clean(search);
    if (term) {
      q = q.or(
        `name.ilike.%${term}%,part_no.ilike.%${term}%,brand.ilike.%${term}%,vehicle_model.ilike.%${term}%`
      );
    }
    return check(await q);
  },
  addProduct: async (p) => check(await supabase.from('products').insert(p).select().single()),
  updateProduct: async (id, p) => check(await supabase.from('products').update(p).eq('id', id).select().single()),
  deleteProduct: async (id) => check(await supabase.from('products').delete().eq('id', id)),
  getLowStock: async () => {
    const all = check(await supabase.from('products').select('*'));
    return all.filter((p) => p.stock <= p.low_stock_limit);
  },
  importProducts: async (rows) => {
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500);
      check(await supabase.from('products').upsert(chunk, { onConflict: 'part_no' }));
    }
  },

  // ---------- Sales ----------
  createSale: async ({ customerId = null, discount = 0, paid = 0, mode = 'cash', items }) =>
    check(
      await supabase.rpc('create_sale', {
        p_customer: customerId,
        p_discount: discount,
        p_paid: paid,
        p_mode: mode,
        p_items: items,
      })
    ),
  getSale: async (id) =>
    check(
      await supabase
        .from('sales')
        .select('*, sale_items(*), customers(name, phone)')
        .eq('id', id)
        .single()
    ),
  getSales: async ({ from, to, billNo } = {}) => {
    let q = supabase
      .from('sales')
      .select('*, customers(name)')
      .order('sale_date', { ascending: false })
      .limit(500);
    if (billNo) {
      q = q.eq('bill_no', Number(billNo));
    } else {
      if (from) q = q.gte('sale_date', from);
      if (to) q = q.lte('sale_date', to);
    }
    return check(await q);
  },

  // ---------- Customers ----------
  getCustomers: async (search = '') => {
    let q = supabase.from('customers').select('*').order('name').limit(500);
    const term = clean(search);
    if (term) q = q.or(`name.ilike.%${term}%,phone.ilike.%${term}%`);
    return check(await q);
  },
  getCustomer: async (id) =>
    check(await supabase.from('customers').select('*').eq('id', id).single()),
  addCustomer: async (c) => check(await supabase.from('customers').insert(c).select().single()),
  updateCustomer: async (id, c) =>
    check(await supabase.from('customers').update(c).eq('id', id).select().single()),
  deleteCustomer: async (id) => check(await supabase.from('customers').delete().eq('id', id)),
  getCustomerSales: async (id) =>
    check(
      await supabase
        .from('sales')
        .select('*')
        .eq('customer_id', id)
        .order('sale_date', { ascending: false })
        .limit(200)
    ),
  getCustomerPayments: async (id) =>
    check(
      await supabase
        .from('payments')
        .select('*')
        .eq('customer_id', id)
        .order('paid_at', { ascending: false })
        .limit(200)
    ),
  recordPayment: async ({ customerId, amount, note = '' }) =>
    check(
      await supabase.rpc('record_payment', {
        p_customer: customerId,
        p_amount: amount,
        p_note: note,
      })
    ),

  // ---------- Purchases ----------
  createPurchase: async ({ supplier, invoiceNo = '', items, updateBuy = true }) =>
    check(
      await supabase.rpc('create_purchase', {
        p_supplier: supplier,
        p_invoice_no: invoiceNo,
        p_items: items,
        p_update_buy: updateBuy,
      })
    ),
  getPurchases: async ({ from, to } = {}) => {
    let q = supabase
      .from('purchases')
      .select('*')
      .order('purchase_date', { ascending: false })
      .limit(500);
    if (from) q = q.gte('purchase_date', from);
    if (to) q = q.lte('purchase_date', to);
    return check(await q);
  },
  getPurchase: async (id) =>
    check(
      await supabase
        .from('purchases')
        .select('*, purchase_items(*, products(name, part_no))')
        .eq('id', id)
        .single()
    ),
  getSuppliers: async () => {
    const rows = check(await supabase.from('purchases').select('supplier'));
    return [...new Set(rows.map((r) => r.supplier).filter(Boolean))].sort();
  },
    // ---------- Cancel, returns, stock adjustment ----------
  cancelSale: async ({ saleId, reason }) =>
    check(await supabase.rpc('cancel_sale', { p_sale: saleId, p_reason: reason })),
  createReturn: async ({ saleId, items, mode = 'cash', restock = true, note = '' }) =>
    check(
      await supabase.rpc('create_return', {
        p_sale: saleId,
        p_items: items,
        p_mode: mode,
        p_restock: restock,
        p_note: note,
      })
    ),
  getSaleReturns: async (saleId) =>
    check(
      await supabase
        .from('sale_returns')
        .select('*, sale_return_items(*)')
        .eq('sale_id', saleId)
        .order('return_date', { ascending: false })
    ),
  getProduct: async (id) =>
    check(await supabase.from('products').select('*').eq('id', id).single()),
  adjustStock: async ({ productId, change, reason, note = '' }) =>
    check(
      await supabase.rpc('adjust_stock', {
        p_product: productId,
        p_change: change,
        p_reason: reason,
        p_note: note,
      })
    ),
  getAdjustments: async () =>
    check(
      await supabase
        .from('stock_adjustments')
        .select('*, products(name, part_no)')
        .order('adj_date', { ascending: false })
        .limit(200)
    ),
};