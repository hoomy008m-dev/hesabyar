// Payment flow for Edge Functions (Deno) and Node tests: plain JS, no imports, fetch injected.
// Secrets come only from `env` (ZARINPAL_MERCHANT_ID, SUPABASE_SERVICE_ROLE_KEY, ...) and are never logged or returned.
const GATEWAY = 'https://payment.zarinpal.com';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLAN = /^[a-z][a-z0-9_]{1,40}$/;
const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const cors = env => ({ 'access-control-allow-origin': env.ALLOWED_ORIGIN || '', 'access-control-allow-headers': 'authorization, content-type, apikey', 'access-control-allow-methods': 'POST, OPTIONS', 'vary': 'origin' });

async function rpc(env, f, name, args) {
  const r = await f(env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY, 'content-type': 'application/json' }, body: JSON.stringify(args) });
  const body = await r.json().catch(() => null);
  if (!r.ok) { const e = new Error((body && body.message) || 'rpc failed'); e.code = body && body.code; throw e; }
  return body;
}
async function userId(env, f, req) {
  const auth = req.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+/.test(auth)) return null;
  const r = await f(env.SUPABASE_URL.replace(/\/$/, '') + '/auth/v1/user', { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: auth } });
  if (!r.ok) return null;
  const u = await r.json().catch(() => null);
  return u && UUID.test(u.id || '') ? u.id : null;
}
const gateway = async (f, path, body) => { const r = await f(GATEWAY + '/pg/v4/payment/' + path, { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify(body) }); return r.json().catch(() => ({})); };
const httpsUrl = v => { try { return new URL(v).protocol === 'https:' } catch { return false } };

export async function startPayment(req, env, f = fetch) {
  const h = cors(env);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' }, h);
  if (!env.ZARINPAL_MERCHANT_ID || !httpsUrl(env.PAYMENT_CALLBACK_URL)) return json(503, { error: 'payments_not_configured' }, h);
  const uid = await userId(env, f, req);
  if (!uid) return json(401, { error: 'unauthorized' }, h);
  const body = await req.json().catch(() => null);
  if (!body || !UUID.test(body.workspaceId || '') || !PLAN.test(body.planCode || '')) return json(400, { error: 'invalid_request' }, h);
  let intent;
  try { const rows = await rpc(env, f, 'start_payment_intent', { p_workspace: body.workspaceId, p_user: uid, p_plan: body.planCode }); intent = Array.isArray(rows) ? rows[0] : rows; }
  catch (e) { return json(e.code === '42501' ? 403 : 400, { error: 'not_allowed' }, h); }
  let res;
  try { res = await gateway(f, 'request.json', { merchant_id: env.ZARINPAL_MERCHANT_ID, amount: Number(intent.amount_toman), currency: 'IRT', callback_url: env.PAYMENT_CALLBACK_URL, description: 'اشتراک حساب‌یار' }); }
  catch { await rpc(env, f, 'fail_payment_intent', { p_intent: intent.intent_id, p_authority: '' }).catch(() => {}); return json(502, { error: 'gateway_unavailable' }, h); }
  const authority = res && res.data && res.data.code === 100 ? String(res.data.authority || '') : '';
  if (!authority) { await rpc(env, f, 'fail_payment_intent', { p_intent: intent.intent_id, p_authority: '' }).catch(() => {}); return json(502, { error: 'gateway_rejected' }, h); }
  try {
    const attached = await rpc(env, f, 'attach_payment_authority', { p_intent: intent.intent_id, p_authority: authority });
    if (attached !== true) throw new Error('payment authority was not attached');
  } catch {
    await rpc(env, f, 'fail_payment_intent', { p_intent: intent.intent_id, p_authority: '' }).catch(() => {});
    return json(502, { error: 'payment_setup_failed' }, h);
  }
  return json(200, { url: GATEWAY + '/pg/StartPay/' + encodeURIComponent(authority) }, h);
}

// Gateway redirects the browser here. Success is decided ONLY by the server-to-server verify call.
export async function verifyPayment(req, env, f = fetch) {
  const back = status => new Response(null, { status: 303, headers: { location: (env.PAYMENT_RETURN_URL || '/') + (String(env.PAYMENT_RETURN_URL || '').includes('?') ? '&' : '?') + 'payment=' + status } });
  if (!env.ZARINPAL_MERCHANT_ID) return json(503, { error: 'payments_not_configured' });
  const q = new URL(req.url).searchParams, authority = q.get('Authority') || '';
  if (!/^[A-Za-z0-9]{10,60}$/.test(authority)) return back('failed');
  let row;
  try { const rows = await rpc(env, f, 'payment_intent_by_authority', { p_authority: authority }); row = Array.isArray(rows) ? rows[0] : rows; } catch { return back('failed'); }
  if (!row) return back('failed');
  if (row.status === 'paid') return back('success');
  if (row.status !== 'pending') return back('failed');
  // Status is a browser query parameter and can be forged. Never fail an intent from it;
  // ask ZarinPal to verify the stored authority and amount even when the redirect says NOK.
  let res;
  try { res = await gateway(f, 'verify.json', { merchant_id: env.ZARINPAL_MERCHANT_ID, amount: Number(row.amount_toman), authority }); }
  catch { return back('pending_review'); }
  const code = res && res.data && res.data.code, ref = res && res.data && res.data.ref_id;
  if ((code === 100 || code === 101) && ref) {
    try { await rpc(env, f, 'activate_paid_subscription', { p_authority: authority, p_ref_id: String(ref) }); return back('success'); } catch { return back('pending_review'); }
  }
  if (code === undefined && !(res && res.errors && res.errors.code !== undefined)) return back('pending_review'); // gateway unreachable: keep pending, the buyer can retry the callback
  await rpc(env, f, 'fail_payment_intent', { p_intent: row.intent_id, p_authority: authority }).catch(() => {});
  return back('failed');
}
