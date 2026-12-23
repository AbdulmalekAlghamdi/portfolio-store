// عميل Supabase بمفتاح الخدمة (داخل الدوال فقط) + استدعاء record_payment
import { createClient } from 'npm:@supabase/supabase-js@2';

export const admin = () =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

export type Order = {
  id: string; ref: string; name: string; phone: string; email: string | null; package: string; world: string | null;
  amount: number; currency: string; cv_service: boolean; status: string; payment_status: string; payment_method: string | null;
  created_at: string;
};

export async function getOrder(ref: string): Promise<Order | null> {
  const { data, error } = await admin().from('orders').select('*').eq('ref', ref).maybeSingle();
  if (error) throw error;
  return data as Order | null;
}

export async function packageName(id: string): Promise<string> {
  const { data } = await admin().from('packages').select('name').eq('id', id).maybeSingle();
  return data?.name ?? id;
}

export async function lastPayment(orderId: string, provider: string) {
  const { data, error } = await admin().from('payments').select('*').eq('order_id', orderId).eq('provider', provider)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return data as { provider_ref: string; status: string; raw: Record<string, unknown>; created_at: string } | null;
}

export type PayStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export async function recordPayment(args: { ref: string; provider: 'stream' | 'moyasar' | 'tamara' | 'tabby'; providerRef: string; status: PayStatus; amount: number; currency?: string; raw?: Record<string, unknown> }) {
  const { data, error } = await admin().rpc('record_payment', {
    p_ref: args.ref, p_provider: args.provider, p_provider_ref: args.providerRef, p_status: args.status,
    p_amount: args.amount, p_currency: args.currency ?? 'SAR', p_raw: args.raw ?? {},
  });
  if (error) throw error;
  return data as { ok: boolean; reason?: string; payment_status: string };
}
