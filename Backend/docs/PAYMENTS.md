# Payment API and Postman guide

Payments use the shared `Payment` collection. Amounts and durations are read from the active MongoDB membership plan on the server. Razorpay credentials and Cloudinary credentials must be set in the ignored local `.env`; do not commit, expose, or send them to a frontend.

## Razorpay setup and flow

Configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` from the Razorpay dashboard. The key ID is public and returned to the frontend for checkout; the secret and webhook secret remain server-only. Configure a webhook URL of `https://<api-host>/api/payments/razorpay/webhook` for `payment.captured`, `payment.failed`, and `order.paid`, using the same webhook secret as `RAZORPAY_WEBHOOK_SECRET`.

1. Authenticate a user and call `POST {{BACKEND_URL}}/api/payments/razorpay/order` with `{"membershipPlanId":"<active-plan-id>"}`.
2. The response includes the public `keyId`, `orderId`, `amount` in paise, `currency`, `receipt`, and internal `paymentId`. Open Razorpay Checkout in the frontend using these server-returned values.
3. After checkout, call `POST {{BACKEND_URL}}/api/payments/razorpay/verify` with the returned `razorpay_order_id`, `razorpay_payment_id`, and `razorpay_signature`. The backend compares the HMAC signature and fetches the payment from Razorpay to confirm it is captured and that amount, order, and currency match.
4. If checkout is abandoned, the authenticated client may call `POST {{BACKEND_URL}}/api/payments/razorpay/cancel` with `{"razorpay_order_id":"<order-id>"}`. The backend checks the provider first. A late capture from the provider can still confirm a cancelled local order.
5. The signed webhook route reads the original raw request body before JSON parsing, validates `X-Razorpay-Signature`, and deduplicates `X-Razorpay-Event-Id`. `payment.captured` and `order.paid` reconcile captured payments; `payment.failed` records failed attempts. Replayed events return success without duplicate membership activation.

Order request:

```http
POST {{BACKEND_URL}}/api/payments/razorpay/order
Content-Type: application/json
Cookie: alphafit_token=<saved-user-cookie>
```

```json
{ "membershipPlanId": "<active-plan-id>" }
```

Example response:

```json
{
  "status": "ok",
  "message": "Razorpay order created.",
  "order": {
    "keyId": "rzp_test_public_key_id",
    "orderId": "order_example",
    "amount": 9900,
    "currency": "INR",
    "receipt": "example-receipt",
    "paymentId": "<payment-record-id>"
  }
}
```

Verification request:

```http
POST {{BACKEND_URL}}/api/payments/razorpay/verify
Content-Type: application/json
Cookie: alphafit_token=<saved-user-cookie>
```

```json
{
  "razorpay_order_id": "order_example",
  "razorpay_payment_id": "pay_example",
  "razorpay_signature": "<checkout-signature>"
}
```

## Static UPI QR flow

Configure Cloudinary using `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. QR images are publicly viewable for payment; payment screenshots are stored as authenticated Cloudinary assets and only signed URLs are returned to the owning user or an admin.

1. An admin calls `PUT {{BACKEND_URL}}/api/admin/payments/upi-config` as `multipart/form-data`: `upiId`, `manualQrEnabled=true`, and optional `qrImage` file. The QR image is required before enabling manual payment.
2. Users call `GET {{BACKEND_URL}}/api/payments/upi/config` to receive the current UPI ID and QR when enabled.
3. The user pays the amount shown by the selected plan, then calls `POST {{BACKEND_URL}}/api/payments/upi-submit` as `multipart/form-data` with `membershipPlanId`, `amount`, `upiApp` (`google_pay`, `phonepe`, `paytm`, `bhim`, or `other`), `transactionId` (UTR), `paymentDate` (ISO-8601), and `screenshot` file.
4. The record remains `pending`; a screenshot or UTR never approves payment automatically. An admin must independently verify the transaction in the bank/UPI account and send `PATCH {{BACKEND_URL}}/api/admin/payments/:paymentId/approve` with `{"confirmedReceived":true}`. This records the verifier and creates/activates membership within the same MongoDB transaction.
5. An admin can reject with `PATCH {{BACKEND_URL}}/api/admin/payments/:paymentId/reject` and `{"reason":"Transaction not found in bank statement."}`.

All payment history:

```http
GET {{BACKEND_URL}}/api/payments/my
Cookie: alphafit_token=<saved-user-cookie>
```

Pending UPI queue:

```http
GET {{BACKEND_URL}}/api/admin/payments
Cookie: alphafit_token=<saved-admin-cookie>
```

Details and moderation:

```http
GET {{BACKEND_URL}}/api/admin/payments/<payment-id>
PATCH {{BACKEND_URL}}/api/admin/payments/<payment-id>/approve
Content-Type: application/json
Cookie: alphafit_token=<saved-admin-cookie>
```

```json
{ "confirmedReceived": true }
```

```http
PATCH {{BACKEND_URL}}/api/admin/payments/<payment-id>/reject
Content-Type: application/json
Cookie: alphafit_token=<saved-admin-cookie>
```

```json
{ "reason": "UTR could not be verified against the bank transaction." }
```

The backend enforces a unique normalized UTR, prevents users from changing submitted records or approving their own submissions, and uses transactions to keep payment verification and membership activation consistent. MongoDB transactions require Atlas or another replica-set/sharded deployment. Configure a shared rate-limit/webhook event store before using multiple API instances.
