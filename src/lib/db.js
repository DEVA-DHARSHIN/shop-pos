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
};