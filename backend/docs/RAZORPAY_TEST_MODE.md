# MIZUMI Aquatics — Razorpay Test Mode

Add these values to the backend `.env`. Never commit real credentials.

```env
RAZORPAY_KEY_ID=rzp_test_replace_me
RAZORPAY_KEY_SECRET=replace_with_test_key_secret
RAZORPAY_WEBHOOK_SECRET=replace_with_a_webhook_secret
RAZORPAY_ENVIRONMENT=test
```

Use API keys generated in Razorpay Dashboard **Test Mode**. The public Key ID is returned to checkout; Key Secret and Webhook Secret remain server-side.

## Checkout and webhook

- Checkout creates the MIZUMI order and reserves stock in the existing MongoDB transaction.
- The backend creates the Razorpay Order API resource and records a `PaymentTransaction`.
- The browser opens Razorpay Standard Checkout using the returned provider order ID.
- The browser posts payment ID, provider order ID and signature to `POST /api/v1/payments/razorpay/verify`.
- The backend verifies the HMAC signature and independently fetches the payment from Razorpay. Only a captured payment with matching order, amount and currency changes `Order.paymentStatus` to `paid`.
- Configure Test Mode webhooks for `payment.captured`, `order.paid` and `payment.failed` at `POST /api/v1/payments/razorpay/webhook`.

## Operational notes

- The existing pending-order expiry job releases reserved stock and cancels unpaid orders after 72 hours.
- A payment captured after an order has already been cancelled does not reopen or fulfil it; it is flagged for manual refund review.
- Enable automatic capture in Razorpay. An authorised-but-not-captured payment is not treated as paid.
- Test successful, failed, interrupted, duplicate-webhook and invalid-signature cases before enabling Live Mode.
- The order controller charges the server-calculated order total. Shipping remains part of the existing post-order shipping workflow; the browser's estimated shipping quote is not trusted as a payment amount.
