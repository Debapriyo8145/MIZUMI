# MIZUMI Admin — Metis v3.6.0

This is an isolated copy of the Metis v3.6.0 source supplied for the MIZUMI Aquatics admin migration. The original admin remains in place until each replacement module is connected to real MIZUMI APIs and verified.

## Development

- Node.js 20.19+, 22.13+, or 24+
- npm 10+
- Run `npm ci`
- Run `npm run dev` (Vite port 5501)
- Run `npm run build`

The Vite build is isolated from the storefront and Express backend. Output is generated under `dist-modern/`.

## Integration rules

- MIZUMI Express APIs and MongoDB models remain the source of truth.
- Do not activate a page while it still displays Metis sample data or demo mutations.
- Admin authentication uses the existing `/auth/login` JWT contract and the `mizumiAdminToken` / `mizumiAdminEmail` session keys.
- Do not change storefront or backend business rules as part of the visual migration.
