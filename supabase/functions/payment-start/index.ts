import { startPayment } from '../_shared/payments.js';
// @ts-ignore Deno global
Deno.serve((req: Request) => startPayment(req, (globalThis as any).Deno.env.toObject()));
