# Bankverto Web

Production Next.js frontend for Bankverto.

## Required environment variables

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `PROCESSING_API_URL`
- `PROCESSING_SHARED_SECRET`
- `NEXT_PUBLIC_APP_URL`

The processing API URL and shared secret are server-side values. Never prefix the secret with `NEXT_PUBLIC_`.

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
