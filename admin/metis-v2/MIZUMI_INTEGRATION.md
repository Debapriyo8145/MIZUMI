# MIZUMI integration notes

The Metis v3.6.0 template is isolated under `admin/metis-v2`. The existing `admin/` pages and backend remain available during migration.

## Foundation commit

- Vendored the supplied Metis v3.6.0 HTML, SCSS, JavaScript, SVG and PNG assets.
- Added a shared authenticated API client at `src-modern/scripts/mizumi/api.js`.
- Replaced Metis demo login with the existing MIZUMI `POST /api/v1/auth/login` JWT contract.
- Added a session guard, MIZUMI branding, navigation and logout handling.
- Configured Vite on port 5501 so it does not collide with the existing storefront on port 5500.

## Remaining before activation

Each dashboard module still needs real API data mapping and mutation wiring. Metis sample data, placeholder actions, and unsupported features must be removed or replaced before any page becomes the production admin.
