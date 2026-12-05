# Membership lifecycle

Membership plans are editable catalog records. Deactivating a plan hides it from public plan listings and blocks new admin-manual assignments, but does not delete the plan or alter existing memberships/payments. Each membership is a separate historical record; renewals and extensions create a new record linked through `renewedFromMembershipId`.

The membership expiry policy is:

- A first membership starts immediately and ends `durationInDays` later.
- A purchase or admin assignment made while a membership is active or already scheduled begins at the latest unexpired membership's `endDate`. The current period is not shortened or overwritten.
- A resulting period that starts in the future has `scheduled` status; a period that starts now has `active` status.
- Expired active or scheduled records are marked `expired` when status/history is read or a membership is changed. A scheduled period becomes `active` when its start date arrives. User history retains every record.
- `cancelled` and `pending` memberships are not treated as active periods. This API does not expose a public route to create either status.

## Routes

All routes are under `/api`. Admin routes require the HTTP-only auth cookie and the `admin` role. State-changing browser requests must use an allowed `Origin`/`Referer`.

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/membership-plans` | Public | List active plans. |
| GET | `/membership-plans/:planId` | Public | Read one active plan. |
| GET | `/admin/membership-plans` | Admin | List active and inactive plans. |
| POST | `/admin/membership-plans` | Admin | Create a plan. Body accepts `name`, optional `description`, `durationInDays`, `price`, optional `benefits`, optional `isActive`. |
| PATCH | `/admin/membership-plans/:planId` | Admin | Change plan fields, including price, duration, benefits, and `isActive`. Plans are not deleted. |
| GET | `/memberships/me` | User/admin | Get current, upcoming, and latest membership, including expiry/status. |
| GET | `/memberships/me/history` | User/admin | Get the caller's membership history. |
| GET | `/admin/memberships` | Admin | List up to 200 records; optional `userId` and `status` filters. |
| POST | `/admin/memberships` | Admin | Create a manual membership. Body: `userId`, `membershipPlanId`. The API reads the plan duration and stores `createdBy`. |
| POST | `/admin/memberships/:membershipId/extend` | Admin | Extend using the source membership's plan duration; records a new linked period. |
| POST | `/admin/memberships/:membershipId/cancel` | Admin | Cancel a pending, current, or scheduled membership without deleting its history. Optional body: `{"reason":"..."}`. |

### Payment activation contract

There is deliberately no public endpoint that accepts `status: "success"` or creates a membership from client-supplied price/duration. The payment integration must load the selected plan from MongoDB when creating the pending `Payment`, write its current `durationInDays` to `durationInDaysAtPurchase`, and derive the amount from that plan. It must mark the payment `success` and set `verifiedAt` only after verifying the provider result; a manually verified `upi_qr` payment must also have `verifiedBy`. Then it calls `activateMembershipFromVerifiedPayment(paymentId)` from `src/services/membershipService.js`.

That service checks payment status/verification, uses the stored plan reference and purchase-duration snapshot, and creates the membership plus the payment-to-membership link in one MongoDB transaction. Pending, rejected, failed, or unverified payments cannot activate a membership. Repeated calls for the same payment return the existing linked membership. The user record is transactionally updated to serialize concurrent activations; MongoDB transactions require Atlas or another replica-set/sharded deployment.

The activation service intentionally does not compare a completed payment against today's plan price: prices can change after a purchase. The future payment verifier must verify the provider's paid amount against the server-created Payment amount. `durationInDaysAtPurchase` likewise must only be set from the database plan by trusted server code, never copied from a client request.
