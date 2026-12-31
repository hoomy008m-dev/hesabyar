import { verifyPayment } from '../_shared/payments.js';
// The gateway redirects browsers here, so this function must be deployed with --no-verify-jwt.
// @ts-ignore Deno global
Deno.serve((req: Request) => verifyPayment(req, (globalThis as any).Deno.env.toObject()));
