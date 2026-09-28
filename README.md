# Bankverto Web

Production Next.js frontend for Bankverto.

## Required environment variables

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `PROCESSING_API_URL`
- `PROCESSING_SHARED_SECRET`
- `NEXT_PUBLIC_APP_URL`
- `RAZORPAY_MONTHLY_TOTAL_COUNT` (required before monthly subscription checkout is enabled)
- `RAZORPAY_YEARLY_TOTAL_COUNT` (required before annual subscription checkout is enabled)

The processing API URL, shared secret, Razorpay secrets, and subscription-cycle settings are server-side values. Never prefix secrets with `NEXT_PUBLIC_`.

Razorpay requires an explicit total billing-cycle count when a subscription is created. Bankverto does not silently invent that commercial duration: configure the monthly and yearly total-count values as part of the final Razorpay activation, together with the provider plan IDs and webhook credentials.

## Production deployment

Deploy this repository as a Next.js project. Configure the Supabase public URL/key and the server-only processing variables in the deployment environment.

The processing repository must be deployed separately as a private FastAPI service. Its `PROCESSING_SHARED_SECRET` must exactly match the web deployment's value.

Do not commit `.env` files or service-role keys.

## Local checks

```bash
npm install
npm run typecheck
npm run build
```
