# Saitronics E-Commerce Platform

Full-stack smartphone & electronics retail storefront + Admin Operations Portal built with **React + Vite + TypeScript + Tailwind CSS** (`frontend/`) and **Node.js + Express + TypeScript + MongoDB/Mongoose** (`backend/`).

---

## Quick Start

### 1. Prerequisites
- Node.js 20+
- MongoDB 6+ (local or Atlas URI)
- Optional live integrations configured via `backend/.env`:
  - **SMTP server** (for mandatory email OTP, password reset, order & status emails)
  - **Razorpay** test/live keys
  - **Google Maps Geocoding API key** (for live GPS address lookup)
  - **Cloudinary** credentials (for cloud product media uploads)

### 2. Backend Setup
```bash
cd backend
cp .env.example .env
# Edit backend/.env with your MONGODB_URI, JWT_SECRET, SUPER_ADMIN_*, SMTP_*, TWILIO_* values
npm install
npm run seed:admin
npm run seed:catalog
npm run seed:cms
npm run seed:coupons
npm run dev
```
The API listens on `http://localhost:5000/api/v1` (or `PORT` from `backend/.env`).

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Vite dev server runs on `http://localhost:3000` and proxies `/api` to the backend.

---

## Environment Variables (`backend/.env`)

See [`backend/.env.example`](backend/.env.example) for the complete template:

| Variable | Purpose | Required |
| --- | --- | --- |
| `NODE_ENV`, `PORT`, `TZ`, `CORS_ORIGIN` | Server runtime, timezone (`Asia/Kolkata`), allowed frontend origin | Yes |
| `MONGODB_URI` | MongoDB connection string | Yes |
| `JWT_SECRET`, `JWT_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS` | Auth signing secret (32+ chars) & password hashing cost (`12`) | Yes |
| `OTP_EXPIRES_MINUTES`, `OTP_RESEND_COOLDOWN_SECONDS`, `OTP_MAX_ATTEMPTS` | Email OTP security policies (defaults: `5`, `60`, `5`) | Recommended |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_AUTH_MODE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_NAME`, `SMTP_FROM_EMAIL`, `SMTP_FROM` | SMTP server, mode (`auto`/`oauth2`/`password`), and sender identity | For live email |
| `SMTP_OAUTH_TENANT_ID`, `SMTP_OAUTH_CLIENT_ID`, `SMTP_OAUTH_CLIENT_SECRET` *(or Certificate `SMTP_OAUTH_CERT_THUMBPRINT` + `SMTP_OAUTH_PRIVATE_KEY` / `SMTP_OAUTH_PRIVATE_KEY_PATH`, or `SMTP_OAUTH_REFRESH_TOKEN`)* | Microsoft Entra ID OAuth2 credentials for Microsoft 365 SMTP AUTH (`XOAUTH2`) | For M365 OAuth2 |
| `ENABLE_COD`, `ENABLE_PAY_AT_STORE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Payment method toggles & Razorpay Checkout + Webhook verification | For live payments |
| `GOOGLE_MAPS_API_KEY` | Live GPS reverse/forward geocoding (falls back to Nominatim + local directory) | Optional |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cloud product image uploads (falls back to local `/uploads` in dev) | Optional |
| `ML_SERVICE_URL`, `ML_SERVICE_API_KEY` | Optional external ML scorer (falls back automatically to rule-based engine) | Optional |
| `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` | Initial `owner` account seeded via `npm run seed:admin` | Yes |

---

## SMTP Setup Instructions (Email OTP & Transactional Mail)

All OTP verification (Registration, Login, Order Confirmation) and transactional order/status notifications are delivered exclusively via **Email** using Nodemailer (`backend/src/services/mail.service.ts`) with STARTTLS/TLS support, 2-attempt transient retries, rejected-recipient checks, and `NotificationLog` audit tracking. In non-test environments (`development` / `production`), missing or rejected SMTP credentials fail loudly (`503 SMTP_NOT_CONFIGURED` / `502 EMAIL_DELIVERY_FAILED`) and log `status: "failed"` rather than faking delivery.

### Microsoft 365 / Exchange Online OAuth2 SMTP AUTH (Recommended — Works with MFA & Security Defaults)

Microsoft 365 blocks legacy password logins (`535 5.7.3 Authentication unsuccessful`) on tenants with Security Defaults, MFA, or disabled Basic Auth. Do **not** disable MFA or Security Defaults; configure **Microsoft Entra ID OAuth2 (`XOAUTH2`)**:

1. **Register an Application in Microsoft Entra ID:**
   - Go to **Microsoft Entra Admin Center** → **Identity** → **Applications** → **App registrations** → **New registration** (e.g., `Saitronics-Backend-Mailer`, Single Tenant).
   - Copy the **Application (client) ID** (`SMTP_OAUTH_CLIENT_ID`) and **Directory (tenant) ID** (`SMTP_OAUTH_TENANT_ID`).
2. **Add Credentials (Secret or Certificate):**
   - **Option A (Client Secret):** **Certificates & secrets** → **New client secret** → copy the secret value into `SMTP_OAUTH_CLIENT_SECRET`.
   - **Option B (X.509 Certificate):** Upload your `.cer` public certificate → copy the SHA-1 thumbprint (`SMTP_OAUTH_CERT_THUMBPRINT`) and provide the PEM private key via `SMTP_OAUTH_PRIVATE_KEY_PATH` (or `SMTP_OAUTH_PRIVATE_KEY`).
3. **Grant Exchange Online SMTP Application Permission:**
   - Open **API permissions** → **Add a permission** → **APIs my organization uses** → search **Office 365 Exchange Online** → **Application permissions** → check **`SMTP.SendAsApp`** → click **Grant admin consent**.
4. **Authorize the App on the Sender Mailbox (Exchange Online PowerShell):**
   An Exchange Administrator connects (`Connect-ExchangeOnline`) and links the Entra Service Principal + grants `FullAccess` on the sender mailbox (`info@saitronics.in`):
   ```powershell
   # Ensure SMTP AUTH is enabled on the mailbox (does not weaken MFA/Security Defaults when using OAuth2)
   Set-CASMailbox -Identity "info@saitronics.in" -SmtpClientAuthenticationDisabled $false

   # Register Entra Enterprise App (Object ID of the Enterprise Application) in Exchange Online
   New-ServicePrincipal -AppId "<SMTP_OAUTH_CLIENT_ID>" -ObjectId "<ENTERPRISE_APP_OBJECT_ID>"

   # Grant permission to send SMTP mail as this mailbox
   Add-MailboxPermission -Identity "info@saitronics.in" -User "<ENTERPRISE_APP_OBJECT_ID>" -AccessRights FullAccess
   ```
5. **Configure `backend/.env`:**
   ```env
   SMTP_HOST=smtp.office365.com
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_AUTH_MODE=oauth2
   SMTP_USER=info@saitronics.in
   SMTP_FROM_NAME="Saitronics"
   SMTP_FROM_EMAIL=info@saitronics.in
   SMTP_OAUTH_TENANT_ID=your-tenant-id
   SMTP_OAUTH_CLIENT_ID=your-client-id
   SMTP_OAUTH_CLIENT_SECRET=your-client-secret
   SMTP_OAUTH_SCOPE=https://outlook.office365.com/.default
   ```
6. **Verify Safely (no secrets or tokens printed):**
   ```bash
   npm --prefix backend run verify:smtp
   npm --prefix backend run verify:smtp -- --send your-test-inbox@example.com
   ```

### Alternative: Gmail App Password or Transactional SMTP (Brevo / Resend / Mailgun)
```env
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-login
SMTP_PASS=your-smtp-key
SMTP_FROM_NAME="Saitronics"
SMTP_FROM_EMAIL=no-reply@yourdomain.com
```
Verify connectivity anytime from **Admin Portal → Settings → SMTP Email & Notification Delivery Status → Verify SMTP Connection** (`GET /api/v1/admin/notifications/status`).

---

## Verification Commands

### Backend
```bash
npm --prefix backend run lint
npm --prefix backend run typecheck
npm --prefix backend run build
npm --prefix backend test
```

### Frontend
```bash
npm --prefix frontend run lint
npm --prefix frontend run build
```

For full commit history, file inventory, and feature classification, see [`PROJECT_AUDIT_AND_HISTORY.md`](PROJECT_AUDIT_AND_HISTORY.md).
