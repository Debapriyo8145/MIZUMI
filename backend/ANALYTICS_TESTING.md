# MIZUMI Analytics Test Database

This workflow uses the existing MongoDB Atlas cluster but connects only to the
`mizumi_analytics_test` database. It does not copy or modify production records.

## Environment variables

Add these to the local `backend/.env` file (never commit this file):

```env
MONGODB_TEST_URI=mongodb+srv://USERNAME:PASSWORD@YOUR-CLUSTER.mongodb.net/mizumi_analytics_test?retryWrites=true&w=majority
ANALYTICS_TEST_ADMIN_EMAIL=analytics-admin@example.com
ANALYTICS_TEST_ADMIN_PASSWORD=use-a-separate-strong-password
```

Keep the existing `MONGODB_URI` unchanged. URL-encode reserved characters in the MongoDB username/password.

The backend refuses analytics test mode unless the test URI explicitly names
`mizumi_analytics_test`.

## First-time setup (PowerShell)

From the backend directory:

```powershell
cd C:\MIZUMI\backend
npm run seed:analytics-test-admin
npm run seed:analytics-test
npm run dev:analytics-test
```

Then open the existing admin login and Analytics pages on the local frontend.
Sign in with the separate analytics test admin credentials from `.env`.

## Repeat testing

`npm run seed:analytics-test` first removes only records carrying the analytics
test marker, then recreates the sample products, orders and refund transactions.
It is safe to rerun in the test database.

## Cleanup

Stop the test server with Ctrl+C, then run:

```powershell
npm run clean:analytics-test
```

Cleanup removes only marked analytics test products, orders and related payment
transactions. It does not remove the test admin or the `test_init` collection.

## Safety rules

- Use `npm run dev:analytics-test` for analytics testing.
- Normal `npm run dev` continues to use the existing `MONGODB_URI`.
- Never put production credentials in the test URI.
- Do not enable live payment credentials or real customer email/SMS settings in
  this test environment.
