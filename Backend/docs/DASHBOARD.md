# Admin dashboard APIs

All routes are under `/api/dashboard` and require an authenticated admin. Normal users receive `403`.

## Date filters and pagination

Dashboard endpoints accept optional inclusive UTC calendar dates `from=YYYY-MM-DD` and `to=YYYY-MM-DD`. If omitted, stats, member, payment, and membership overview data use the last 30 days; revenue defaults to the last 365 days. Ranges cannot exceed five years. Revenue endpoints accept `currency` as a three-letter code, defaulting to `INR`. Paginated list endpoints accept `page` (default `1`) and `limit` (default `20`, maximum `100`).

## Endpoints

- `GET /api/dashboard/stats` — all-time registered users plus registrations in the selected period; current active and expired membership counts; upcoming expiries (next 30 days by default); current pending manual UPI submissions; verified successful and failed payment counts; total revenue and monthly revenue for the selected period.
- `GET /api/dashboard/revenue` — total verified revenue and monthly payment/revenue buckets.
- `GET /api/dashboard/recent-members` — recently registered members in the selected period, paginated.
- `GET /api/dashboard/recent-payments` — verified successful payments by default. Use `type=submissions` for payment submissions (optionally filter by `status`); paginated.
- `GET /api/dashboard/membership-overview` — plan popularity for memberships created in the selected period, upcoming expiry list, and all-time counts by membership status.

Revenue includes only `success` payments with a verification timestamp and a linked membership, filtered to the requested currency. Aggregations group Razorpay records by provider payment ID (or payment document ID for non-Razorpay methods) to avoid counting the same provider payment twice. Pending and rejected UPI submissions are never included in revenue.
