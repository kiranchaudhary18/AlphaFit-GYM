# AlphaFit Gym API - Postman Testing Guide

The backend exposes **43 HTTP endpoints**:

| Area | Count |
|---|---:|
| Health | 1 |
| Authentication | 11 |
| Membership plans and memberships | 11 |
| Payments and Razorpay webhook | 13 |
| Notifications | 2 |
| Dashboard | 5 |
| **Total** | **43** |

This guide covers every HTTP endpoint. MongoDB-only scripts, background jobs, and email templates are not separate HTTP APIs.

## 1. Prepare Postman

1. Start the API from `Backend` with `npm run dev`. The normal local URL is `http://localhost:5000`.
2. Create a Postman environment with:
   - `base_url`: `http://localhost:5000`
   - `frontend_origin`: `http://localhost:3000`
   - `user_email`: an account email you can use
   - `user_password`: the account password
   - `user_id`: initially blank
   - `plan_id`: initially blank
   - `membership_id`: initially blank
   - `payment_id`: initially blank
   - `order_id`, `razorpay_payment_id`, `razorpay_signature`: initially blank
   - `razorpay_webhook_secret`: set only as a **local/secret** environment value if signing webhook requests from Postman
   - `admin_email`, `admin_password`: credentials for the seeded admin
   - `reset_token`: blank until you receive a real reset email
3. Use `{{base_url}}` in every URL. For state-changing requests, add header `Origin: {{frontend_origin}}`. Reads do not need it. Never put passwords, JWT secrets, MongoDB credentials, Razorpay secrets, or SMTP passwords in a shared Postman collection.
4. Authentication uses an HTTP-only cookie. Postman saves the cookie after login/registration. Do not copy it into a shared collection. User and admin login both set `alphafit_token`; use separate Postman cookie jars/instances or clear the host cookies and sign in as the other account when switching roles.
5. Add `Content-Type: application/json` and select **Body → raw → JSON** for JSON bodies. Do not send a body for requests marked **No body**.

Seed an admin once from the private backend `.env` with `npm run seed:admin`. Do not send the admin seed password to an API. If reset emails are to be tested, configure SMTP privately and retrieve the real token from the email.

## 2. Health - 1 endpoint

### 1. Health check

`GET {{base_url}}/api/health`\
Auth: none. Body: **No body**.\
Expected: `200`.

## 3. Authentication - 11 endpoints

### 2. Register user

`POST {{base_url}}/api/auth/register`\
Auth: none.

```json
{
  "fullName": "Postman Member",
  "email": "{{user_email}}",
  "phone": "15551234567",
  "password": "{{user_password}}"
}
```

Expected: `201`; stores user cookie. Email is normalized lowercase; phone is stored as digits only. Do not include `role`.

### 3. User login

`POST {{base_url}}/api/auth/login`\
Auth: none.

```json
{
  "identifier": "{{user_email}}",
  "password": "{{user_password}}"
}
```

Expected: `200`; saves user cookie. For phone login, use `"identifier": "+1 (555) 123-4567"` with the registered phone and password. For compatibility, `"email"` or `"phone"` can be used instead of `"identifier"`; provide only one identifier. Admin login remains email-only.

### 4. User logout

`POST {{base_url}}/api/auth/logout`\
Auth: user cookie. Body: **No body**.\
Expected: `200`; revokes that account's existing sessions and clears the cookie.

### 5. Get current profile

`GET {{base_url}}/api/auth/me`\
Auth: user or admin cookie. Body: **No body**. Expected: `200`.

### 6. Update current profile

`PATCH {{base_url}}/api/auth/me`\
Auth: user or admin cookie.

For text-only updates, send JSON:

```json
{
  "fullName": "Updated Postman Member",
  "email": "updated-member@example.com",
  "phone": "+1 (555) 765-4321"
}
```

Send only fields to change. Email and phone conflicts return `409`. To upload a profile image, choose **Body → form-data**, add `profileImage` as a **File**, and select a JPEG, PNG, or WebP image up to 5 MB. The API uploads it to Cloudinary and stores its secure URL in the user record. Cloudinary settings must be configured in the backend `.env`. For compatibility, a direct HTTPS `profileImage` URL can still be sent as JSON.

### 7. Request password reset

`POST {{base_url}}/api/auth/forgot-password`\
Auth: none.

```json
{
  "email": "{{user_email}}"
}
```

Expected: `200` with the same generic message whether the email exists or not. With working SMTP, retrieve the one-time token from the email.

### 8. Reset password

`POST {{base_url}}/api/auth/reset-password`\
Auth: none.

```json
{
  "email": "{{user_email}}",
  "token": "{{reset_token}}",
  "password": "New-Strong-Password-123",
  "confirmPassword": "New-Strong-Password-123"
}
```

Requires a real, unused token from the reset email. The token expires after 15 minutes.

### 9. Change password

`POST {{base_url}}/api/auth/change-password`\
Auth: user or admin cookie.

```json
{
  "currentPassword": "{{user_password}}",
  "newPassword": "New-Strong-Password-123",
  "confirmPassword": "New-Strong-Password-123"
}
```

Expected: `200`; other sessions are revoked and the current request receives a fresh cookie.

### 10. Admin login

`POST {{base_url}}/api/auth/admin/login`\
Auth: none.

```json
{
  "email": "{{admin_email}}",
  "password": "{{admin_password}}"
}
```

Expected: `200`; saves admin cookie.

### 11. Admin profile

`GET {{base_url}}/api/auth/admin/profile`\
Auth: admin cookie. Body: **No body**. Expected: `200`; normal-user cookie gets `403`.

### 12. Admin logout

`POST {{base_url}}/api/auth/admin/logout`\
Auth: admin cookie. Body: **No body**. Expected: `200`.

## 4. Membership plans and memberships - 11 endpoints

### 13. List active plans

`GET {{base_url}}/api/membership-plans`\
Auth: none. Body: **No body**. Expected: `200`. Copy a plan `_id` into `plan_id`.

### 14. Get one active plan

`GET {{base_url}}/api/membership-plans/{{plan_id}}`\
Auth: none. Body: **No body**. Expected: `200`.

### 15. Admin list all plans

`GET {{base_url}}/api/admin/membership-plans`\
Auth: admin cookie. Body: **No body**. Expected: `200`.

### 16. Admin create plan

`POST {{base_url}}/api/admin/membership-plans`\
Auth: admin cookie.

```json
{
  "name": "Postman Monthly",
  "description": "A test plan created from Postman.",
  "durationInDays": 30,
  "price": 999,
  "benefits": ["Gym access", "Locker access"],
  "isActive": true
}
```

Expected: `201`. Save response `plan._id` as `plan_id`.

### 17. Admin update plan

`PATCH {{base_url}}/api/admin/membership-plans/{{plan_id}}`\
Auth: admin cookie.

```json
{
  "price": 1099,
  "benefits": ["Gym access", "Locker access", "Fitness assessment"],
  "isActive": true
}
```

Partial updates are supported. Deactivation: `{"isActive":false}`.

### 18. Get my current membership

`GET {{base_url}}/api/memberships/me`\
Auth: user cookie. Body: **No body**. Expected: `200`.

### 19. Get my membership history

`GET {{base_url}}/api/memberships/me/history`\
Auth: user cookie. Body: **No body**. Expected: `200`.

### 20. Admin list memberships

`GET {{base_url}}/api/admin/memberships?userId={{user_id}}&status=active`\
Auth: admin cookie. Body: **No body**. Both query filters are optional; valid statuses: `pending`, `scheduled`, `active`, `expired`, `cancelled`.

### 21. Admin create manual membership

`POST {{base_url}}/api/admin/memberships`\
Auth: admin cookie.

```json
{
  "userId": "{{user_id}}",
  "membershipPlanId": "{{plan_id}}"
}
```

Expected: `201`. Duration comes from the database plan, not the request.

### 22. Admin extend membership

`POST {{base_url}}/api/admin/memberships/{{membership_id}}/extend`\
Auth: admin cookie. Body: **No body**. Expected: `201`; creates a new history record.

### 23. Admin cancel membership

`POST {{base_url}}/api/admin/memberships/{{membership_id}}/cancel`\
Auth: admin cookie.

```json
{
  "reason": "Postman lifecycle test"
}
```

Body is optional; `{}` is also valid. Expected: `200`.

## 5. Payments and Razorpay webhook - 13 endpoints

### 24. Create Razorpay order

`POST {{base_url}}/api/payments/razorpay/order`\
Auth: user cookie.

```json
{
  "membershipPlanId": "{{plan_id}}"
}
```

Expected: `201` when Razorpay is configured and the plan price is greater than zero. Save `order.orderId`, `order.paymentId`, and use returned amount/currency in Razorpay Checkout. Never send amount or duration in this request.

### 25. Verify Razorpay payment

`POST {{base_url}}/api/payments/razorpay/verify`\
Auth: user cookie.

```json
{
  "razorpay_order_id": "{{order_id}}",
  "razorpay_payment_id": "{{razorpay_payment_id}}",
  "razorpay_signature": "{{razorpay_signature}}"
}
```

Values must come from a completed Razorpay Checkout. A fabricated signature or payment ID must fail; successful verification also requires Razorpay API credentials and provider confirmation.

### 26. Cancel Razorpay checkout

`POST {{base_url}}/api/payments/razorpay/cancel`\
Auth: user cookie.

```json
{
  "razorpay_order_id": "{{order_id}}"
}
```

Expected: `200` for an eligible checkout. A later provider-confirmed capture can still complete the payment.

### 27. Razorpay webhook

`POST {{base_url}}/api/payments/razorpay/webhook`\
Auth: none; provider signature required. Body: **raw JSON**. Set headers `X-Razorpay-Event-Id` and `X-Razorpay-Signature`. Configure Razorpay webhooks to call this endpoint for `payment.captured`, `payment.failed`, and `order.paid`.

Example payload shape (replace with actual provider event fields):

```json
{
  "event": "payment.failed",
  "payload": {
    "payment": {
      "entity": {
        "id": "pay_example123",
        "order_id": "order_example123",
        "amount": 99900,
        "currency": "INR",
        "status": "failed",
        "error_description": "Payment declined"
      }
    }
  }
}
```

In Postman choose **Body → raw**, select JSON, and keep `Content-Type: application/json`. The signature is HMAC-SHA256 of the **exact raw body bytes**, using the Razorpay webhook secret. To sign this exact body in a Postman pre-request script:

```javascript
const rawBody = pm.request.body.raw;
const secret = pm.environment.get("razorpay_webhook_secret");
const signature = CryptoJS.HmacSHA256(rawBody, secret).toString(CryptoJS.enc.Hex);
pm.request.headers.upsert({ key: "X-Razorpay-Signature", value: signature });
pm.request.headers.upsert({ key: "X-Razorpay-Event-Id", value: pm.variables.replaceIn("{{$guid}}") });
```

Do not test `payment.captured` with fabricated data; use Razorpay test mode and real provider-generated webhook payload/signature. Duplicate event IDs are idempotent.

### 28. Get public UPI config

`GET {{base_url}}/api/payments/upi/config`\
Auth: none. Body: **No body**. Expected: `200`; `enabled` indicates whether QR payments are configured.

### 29. Submit UPI payment

`POST {{base_url}}/api/payments/upi-submit`\
Auth: user cookie. Body: **form-data** (not raw JSON).

| Key | Type | Example |
|---|---|---|
| `membershipPlanId` | Text | `{{plan_id}}` |
| `amount` | Text | `999` (must equal current plan price) |
| `upiApp` | Text | `google_pay` |
| `transactionId` | Text | `POSTMANUTR12345` (unique, 8–32 alphanumeric chars) |
| `paymentDate` | Text | `2026-11-29T10:00:00.000Z` |
| `screenshot` | File | Select an actual payment screenshot |

Valid `upiApp`: `google_pay`, `phonepe`, `paytm`, `bhim`, `other`. Requires UPI QR config and an actual transaction. Submission remains pending until an admin verifies the bank/UPI transaction.

### 30. Get my payment history

`GET {{base_url}}/api/payments/my`\
Auth: user cookie. Body: **No body**. Expected: `200`.

### 31. Admin get UPI config

`GET {{base_url}}/api/admin/payments/upi-config`\
Auth: admin cookie. Body: **No body**. Expected: `200`.

### 32. Admin update UPI config

`PUT {{base_url}}/api/admin/payments/upi-config`\
Auth: admin cookie. Body: **form-data**.

| Key | Type | Example |
|---|---|---|
| `upiId` | Text | `alphafit@upi` |
| `manualQrEnabled` | Text | `true` |
| `qrImage` | File | Select an actual QR image |

To disable: send `manualQrEnabled=false`. An image must already be configured before enabling.

### 33. Admin list payments

`GET {{base_url}}/api/admin/payments?status=pending`\
Auth: admin cookie. Body: **No body**. Without `status`, returns pending UPI payments. Optional statuses: `pending`, `success`, `failed`, `cancelled`, `rejected`.

### 34. Admin get payment details

`GET {{base_url}}/api/admin/payments/{{payment_id}}`\
Auth: admin cookie. Body: **No body**. Expected: `200`.

### 35. Admin approve UPI payment

`PATCH {{base_url}}/api/admin/payments/{{payment_id}}/approve`\
Auth: admin cookie.

```json
{
  "confirmedReceived": true
}
```

Only send after independently confirming the transaction in bank/UPI records. Screenshot/UTR alone is not proof.

### 36. Admin reject UPI payment

`PATCH {{base_url}}/api/admin/payments/{{payment_id}}/reject`\
Auth: admin cookie.

```json
{
  "reason": "Transaction could not be found in bank records."
}
```

## 6. Notifications - 2 endpoints

### 37. Admin notification history

`GET {{base_url}}/api/admin/notifications?page=1&limit=50&status=failed&channel=email&userId={{user_id}}`\
Auth: admin cookie. Body: **No body**. All query filters are optional. `limit` maximum is 100; statuses include `pending`, `sending`, `sent`, `failed`, `skipped`, `read`.

### 38. Manually run membership expiry scan

`POST {{base_url}}/api/admin/notifications/membership-expiry/run`\
Auth: admin cookie. Body: **No body**. Header: `Origin: {{frontend_origin}}`. Expected: `200`; event keys prevent duplicate notification records.

## 7. Dashboard - 5 endpoints

All dashboard endpoints require admin cookie. Date filters use `YYYY-MM-DD`; `to` is inclusive. `page` defaults to 1, `limit` to 20 (max 100). Currency defaults to `INR`.

### 39. Dashboard stats

`GET {{base_url}}/api/dashboard/stats?from=2026-01-01&to=2026-12-31&currency=INR`\
Body: **No body**.

### 40. Revenue summary

`GET {{base_url}}/api/dashboard/revenue?from=2026-01-01&to=2026-12-31&currency=INR`\
Body: **No body**.

### 41. Recent registered members

`GET {{base_url}}/api/dashboard/recent-members?from=2026-01-01&to=2026-12-31&page=1&limit=20`\
Body: **No body**.

### 42. Recent successful payments or submissions

Successful payments (default):

`GET {{base_url}}/api/dashboard/recent-payments?from=2026-01-01&to=2026-12-31&page=1&limit=20`

Payment submissions:

`GET {{base_url}}/api/dashboard/recent-payments?type=submissions&status=pending&page=1&limit=20`

Body: **No body**.

### 43. Membership overview

`GET {{base_url}}/api/dashboard/membership-overview?from=2026-01-01&to=2026-12-31&page=1&limit=20`\
Body: **No body**.

## Suggested testing order

1. Health check; register user; log in; check profile.
2. Log in as admin in a separate cookie jar; create a plan and configure a UPI QR image.
3. As the user, list plans and try Razorpay test mode or submit a real UPI payment with an actual screenshot.
4. As admin, review the payment queue, inspect details, and approve/reject only after checking the actual transaction.
5. Check user payment history, membership current/history, admin membership list, notifications, and dashboard summaries.
6. Test duplicate registration with the same email, then same normalized phone with a different email; both should return `409`.
7. Test authorization: call an admin endpoint with a user cookie; expect `403`.

Razorpay payment verification, Cloudinary uploads, and SMTP delivery depend on valid provider configuration. Never use a fabricated Razorpay signature to attempt to simulate a successful payment. The automated test suite uses mocks and does not create live payments.
