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
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_AUTH_METHOD`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_NAME`, `SMTP_FROM_EMAIL`, `SMTP_FROM` | Titan Email / SMTP server (`smtp.titan.email`), port (`465`), SSL (`true`), auth (`LOGIN`), credentials, and sender identity | For live email |
| `ENABLE_COD`, `ENABLE_PAY_AT_STORE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Payment method toggles & Razorpay Checkout + Webhook verification | For live payments |
| `GOOGLE_MAPS_API_KEY` | Live GPS reverse/forward geocoding (falls back to Nominatim + local directory) | Optional |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cloud product image uploads (falls back to local `/uploads` in dev) | Optional |
| `ML_SERVICE_URL`, `ML_SERVICE_API_KEY` | Optional external ML scorer (falls back automatically to rule-based engine) | Optional |
| `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` | Initial `owner` account seeded via `npm run seed:admin` | Yes |

---

## SMTP Setup Instructions (Email OTP & Transactional Mail)

All OTP verification (Registration, Login, Order Confirmation) and transactional order/status notifications are delivered exclusively via **Email** using Nodemailer (`backend/src/services/mail.service.ts`) with SSL/TLS support, 2-attempt transient retries, rejected-recipient checks, and `NotificationLog` audit tracking. In non-test environments (`development` / `production`), missing or rejected SMTP credentials fail loudly (`503 SMTP_NOT_CONFIGURED` / `502 EMAIL_DELIVERY_FAILED`) and log `status: "failed"` rather than faking delivery.

### Titan Email SMTP Configuration (SSL + LOGIN)

1. **Ensure Third-Party Mail Access / App Password is Enabled in Titan:**
   - Sign in to your Titan Webmail (`app.titan.email`), open **Settings** → **Third-Party Access / Security** (or **Enable Titan on other apps**), and ensure SMTP/IMAP third-party access is enabled.
   - If Two-Factor Authentication (2FA) is enabled on Titan, generate a **Third-Party App Password** and set that as `SMTP_PASS`.
   - Ensure your domain's DNS / MX records are properly verified in your domain registrar / Titan Email dashboard.
2. **Configure `backend/.env`:**
   ```env
   SMTP_HOST=smtp.titan.email
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_AUTH_METHOD=LOGIN
   SMTP_USER=your-full-titan-email@yourdomain.com
   SMTP_PASS=your-titan-password-or-app-password
   SMTP_FROM_NAME="Saitronics"
   SMTP_FROM_EMAIL=your-full-titan-email@yourdomain.com
   ```
3. **Verify Safely (no secrets or passwords printed):**
   ```bash
   npm --prefix backend run verify:smtp
   npm --prefix backend run verify:smtp -- --send your-test-inbox@example.com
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
