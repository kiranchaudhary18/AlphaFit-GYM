# Authentication API

Authentication uses an HTTP-only JWT cookie named `alphafit_token`; tokens are not returned in JSON or exposed to browser JavaScript. Postman stores the cookie automatically after registration or login. The cookie uses `SameSite=Lax`, is scoped to `/api` so it reaches all protected API routes, and is marked `Secure` in production. When issuing a session, the server also clears the previous `/api/auth`-scoped cookie. Logout clears both the current and previous cookie scopes. State-changing browser requests must have an `Origin` or `Referer` matching `FRONTEND_URL` or `CORS_ORIGIN`; development additionally allows the explicit local Next.js origins `http://localhost:3000` and `http://localhost:3001` to accommodate the alternate port used when 3000 is occupied. No wildcard origins are used. Deploy the frontend and API on the same site; cross-site deployments need an explicit CSRF strategy before changing the cookie policy.

All endpoints are under `/api/auth`. Protected requests send the saved cookie. Request bodies use JSON with `Content-Type: application/json`.

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/register` | Public | Create a normal user account; `role` is not accepted. |
| POST | `/login` | Public, rate-limited | User login using email or phone number. |
| POST | `/logout` | User/admin | Revoke the current account's existing JWTs and clear the cookie. |
| GET | `/me` | User/admin | Read the current profile. |
| PATCH | `/me` | User/admin | Update profile fields or upload a profile image to Cloudinary. |
| POST | `/forgot-password` | Public, rate-limited | Request a reset email; response does not reveal whether the email exists. |
| POST | `/reset-password` | Public, rate-limited | Consume the emailed, single-use token; it expires in 15 minutes. |
| POST | `/change-password` | User/admin | Change password after confirming the current password. |
| POST | `/admin/login` | Public, rate-limited | Admin-only login. |
| GET | `/admin/profile` | Admin | Read the admin profile. |
| POST | `/admin/logout` | Admin | Revoke admin sessions and clear the cookie. |

Login endpoints allow 10 attempts per IP per 15 minutes. Registration allows 10 attempts per IP per hour. Each password-reset endpoint allows 5 attempts per IP per 15 minutes. The default limiter store is in-memory; use a shared store if running multiple API instances.

## Postman examples

Register a normal user:

```http
POST {{BACKEND_URL}}/api/auth/register
Content-Type: application/json
```

```json
{
  "fullName": "Gym Member",
  "email": "member@example.com",
  "phone": "15551234567",
  "password": "a-strong-password"
}
```

Example response (`201 Created`; Postman also saves the `Set-Cookie` header):

```json
{
  "status": "ok",
  "message": "Registration successful.",
  "user": {
    "id": "665000000000000000000001",
    "fullName": "Gym Member",
    "email": "member@example.com",
    "phone": "+15551234567",
    "role": "user",
    "profileImage": "",
    "isBlocked": false,
    "isEmailVerified": false
  }
}
```

Emails are trimmed and stored lowercase. Phone numbers are normalized to digits before storage, so differences in spaces, parentheses, hyphens, or a leading plus do not create separate accounts. Registration and profile updates return `409 Conflict` with `Email is already registered.` or `Mobile number is already registered.` when either value belongs to another account.

The backend checks existing phone values before creating the unique phone index. If duplicate phone groups already exist, it does not delete or change those accounts and logs that the raw phone unique index was skipped. Resolve those records manually, then restart the backend to create that index. A sparse unique index on the normalized phone key protects new and updated accounts while legacy records are being resolved.

User login:

```http
POST {{BACKEND_URL}}/api/auth/login
Content-Type: application/json
```

```json
{
  "identifier": "member@example.com",
  "password": "a-strong-password"
}
```

For phone login, send the phone in the same `identifier` field, including optional formatting such as a country-code plus sign:

```json
{
  "identifier": "+1 (555) 123-4567",
  "password": "a-strong-password"
}
```

For compatibility, the login endpoint also accepts either `{"email":"...","password":"..."}` or `{"phone":"...","password":"..."}`. Provide exactly one of `identifier`, `email`, or `phone`. Admin login remains email-only.

Use `GET {{BACKEND_URL}}/api/auth/me` to verify the saved cookie. Update text fields with JSON, for example `{"fullName":"Updated Name"}`. To upload an image, use `PATCH {{BACKEND_URL}}/api/auth/me`, choose **Body → form-data**, add `profileImage` as a **File**, and select a JPEG, PNG, or WebP up to 5 MB. The backend uploads it to Cloudinary and stores the returned secure URL in the user's `profileImage` field. Replacing a Cloudinary-managed profile image removes the previous asset after the database update succeeds. A direct HTTPS `profileImage` URL remains accepted for compatibility.

Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in the private `.env`; do not commit or share the secret. These same settings are used for UPI QR and payment screenshot uploads.

Forgot password:

```http
POST {{BACKEND_URL}}/api/auth/forgot-password
Content-Type: application/json
```

```json
{ "email": "member@example.com" }
```

Example response is always the same whether that address is registered:

```json
{
  "status": "ok",
  "message": "If an account exists for that email, password reset instructions will be sent."
}
```

Set the SMTP variables in the private `.env` file for reset email delivery. Copy the 64-character token from the email link, then send:

```http
POST {{BACKEND_URL}}/api/auth/reset-password
Content-Type: application/json
```

```json
{
  "email": "member@example.com",
  "token": "<token-from-reset-email>",
  "password": "a-new-strong-password",
  "confirmPassword": "a-new-strong-password"
}
```

Change a password with `POST {{BACKEND_URL}}/api/auth/change-password` and this JSON:

```json
{
  "currentPassword": "a-strong-password",
  "newPassword": "a-new-strong-password",
  "confirmPassword": "a-new-strong-password"
}
```

## One-time admin setup

Set `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PHONE`, and a 12–72-byte `ADMIN_PASSWORD` in the ignored local `.env`, then run `npm run seed:admin` from `Backend`. The command creates an admin only if that email is unused; it never upgrades or overwrites an existing account. Remove those seed values from `.env` after success. There is deliberately no public admin registration route.

Admin login uses `POST {{BACKEND_URL}}/api/auth/admin/login` with the admin email and password. Postman stores the admin cookie for `GET {{BACKEND_URL}}/api/auth/admin/profile` and `POST {{BACKEND_URL}}/api/auth/admin/logout`. Normal-user cookies receive `403 Forbidden` on admin profile access.

Keep all JWT, MongoDB, SMTP, and admin seed secrets in `.env`, never in requests saved to shared collections or source control. The automated API tests use an in-memory User store and do not modify Atlas data.
