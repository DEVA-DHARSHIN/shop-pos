import { supabase } from './supabaseClient';

const check = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};

export const db = {
  getProducts: async (search = '') => {
    let q = supabase.from('products').select('*').order('name');
    const term = search.replace(/[,()%*]/g, ' ').trim();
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
    check(await supabase.from('sales').select('*, sale_items(*)').eq('id', id).single()),
  getSales: async ({ from, to, billNo } = {}) => {
    let q = supabase
      .from('sales')
      .select('*')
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
};