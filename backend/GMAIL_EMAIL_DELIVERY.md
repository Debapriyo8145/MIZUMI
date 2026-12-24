# MIZUMI Gmail Verification Email Delivery

## Current behavior

- Registration validates email syntax and checks that the recipient domain has an MX record (or a valid A/AAAA fallback).
- Gmail SMTP is used through Nodemailer with `SMTP_USER` and `SMTP_PASS`.
- The backend inspects Nodemailer's `accepted` and `rejected` recipient arrays before returning registration success.
- Verification tokens are saved before sending so a fast recipient cannot open a link before the token exists. If SMTP submission fails, the token is cleared and the delivery state is saved as failed.
- The customer record stores the submission state, SMTP message ID, accepted timestamp and a bounded error string. These fields are excluded from normal customer queries/serialization.
- An unverified customer can correct the email address using their current email and account password, then request a fresh verification link.
- The browser only shows the verification-pending state after the backend reports SMTP recipient acceptance.

## Gmail configuration

Keep the existing environment variables:
- `SMTP_USER`: the Gmail sender address.
- `SMTP_PASS`: a Google App Password for that account (not the normal Google account password).
- `FRONTEND_URL`: the public frontend base URL used to create verification links.

The Gmail account must have 2-Step Verification enabled if using an App Password. Do not commit credentials to Git.

## Important delivery limitation

**SMTP acceptance is not proof that a recipient mailbox exists or that the message reached the inbox.** Gmail may accept a message and later generate a bounce. The UI therefore says "Gmail accepted the verification email for sending" and does not claim "delivered".

The implementation requests an SMTP failure Delivery Status Notification (DSN), but DSN is optional and only works when the SMTP server advertises the extension. Gmail SMTP support must be confirmed against the actual account/session. A DSN request alone is not a bounce webhook.

To automatically turn a later Gmail bounce into a customer account status change, MIZUMI still needs an authenticated inbound Gmail mailbox monitor (Gmail API OAuth or IMAP with dedicated credentials) that parses Delivery Status Notification messages, correlates them to the stored `emailDeliveryMessageId` / recipient and marks the matching unverified account as bounced. Do not infer a bounce from a timeout or from absence of a delivery confirmation.

## Operational verification

1. Test with a real controlled mailbox.
2. Test with a known invalid recipient on a domain Gmail accepts for SMTP, and inspect whether Gmail produces a bounce in the sender inbox.
3. Verify the bounce format and whether it includes the original Message-ID and final recipient.
4. Only then enable and validate an inbound bounce monitor.
5. Test resend throttling and password-protected email correction.
6. Never mark `emailVerified` true based on SMTP acceptance or a DSN; only the single-use verification token can verify mailbox control.
