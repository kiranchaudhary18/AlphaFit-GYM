# Membership expiry and notification system

## Configuration

Set `GYM_TIMEZONE` to the gym's IANA timezone (for example `Asia/Kolkata`). If unset, the backend uses `Asia/Kolkata`. Configure SMTP with `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`. Email delivery can be disabled through the gym setting `notificationSettings.email`; notification records are still saved as `skipped`.

The job starts only after MongoDB connects. It scans hourly in the configured timezone, expires memberships whose `endDate` has passed, activates scheduled memberships whose start date has arrived, and checks the local calendar dates for 7, 3, 1, and 0 days until expiry and 1 day after expiry. Each membership/event combination has a unique notification key. Renewed memberships are excluded when a successor membership points to them. Email failures remain in notification history and may be retried hourly, up to three attempts.

The notification record is created before email delivery. A unique database index and an atomic delivery claim prevent duplicate records and concurrent workers from claiming the same event. Delivery uses a bounded retry for interrupted or failed attempts. SMTP cannot provide strict exactly-once delivery if the process stops after the mail server accepts a message but before the sent status is saved.

## Admin APIs

All routes require an admin session and the normal CSRF Origin protection for state-changing requests.

### View notification history

`GET /api/admin/notifications?page=1&limit=50&status=failed&channel=email&userId=<user-id>`

Optional filters: `status`, `channel`, and `userId`. `limit` is capped at 100. Results include delivery status, timestamps, retry count, error detail, recipient, and related user/membership.

### Manually run expiry scan

`POST /api/admin/notifications/membership-expiry/run`

No request body is required. This runs the same expiry scan used by cron, for the current local date, including status updates. Existing event keys are idempotent and won't create duplicate notification records. The response includes counts of expired memberships, examined memberships, sent, failed, and skipped notifications.

## Payment email events

- Razorpay payment success: sent only after provider verification and membership creation.
- Manual UPI submission: sends a pending-verification email; it does not activate membership.
- Manual UPI approval/rejection: sends the corresponding status email after the admin action.

Each payment email uses a unique payment event key so webhook retries do not create duplicate history entries. SMTP failures are saved on the notification record and do not roll back a verified payment.

## Templates and future channels

The templates cover expiry reminders, expiry today, expired membership, successful payment, and manual UPI pending/approved/rejected. Email is the only delivery provider implemented. Notification channels include SMS and WhatsApp for future adapters; no paid SMS or WhatsApp provider is configured or called.
