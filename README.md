# Saitronics E-Commerce Platform

Full-stack smartphone & electronics retail storefront + Admin Operations Portal built with **React + Vite + TypeScript + Tailwind CSS** (`frontend/`) and **Node.js + Express + TypeScript + MongoDB/Mongoose** (`backend/`).

---

## Quick Start

### 1. Prerequisites
- Node.js 20+
- MongoDB 6+ (local or Atlas URI)
- Optional live integrations configured via `backend/.env`:
  - **SMTP server** (for registration, password reset, order & status emails)
  - **Twilio or SMS Webhook** (for mandatory mobile OTP & transactional SMS)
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
| `OTP_EXPIRES_MINUTES`, `OTP_RESEND_COOLDOWN_SECONDS`, `OTP_MAX_ATTEMPTS` | Security OTP policies (defaults: `5`, `60`, `5`) | Recommended |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Real transactional SMTP configuration | For live email |
| `SMS_PROVIDER`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `SMS_STATUS_CALLBACK_URL` | Twilio SMS dispatch & signed delivery status webhooks | For live SMS |
| `SMS_WEBHOOK_URL`, `SMS_WEBHOOK_AUTH_TOKEN` | Generic HTTP SMS provider webhook fallback (`SMS_PROVIDER=webhook` or `auto`) | Optional |
| `ENABLE_COD`, `ENABLE_PAY_AT_STORE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Payment method toggles & Razorpay Checkout + Webhook verification | For live payments |
| `GOOGLE_MAPS_API_KEY` | Live GPS reverse/forward geocoding (falls back to Nominatim + local directory) | Optional |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cloud product image uploads (falls back to local `/uploads` in dev) | Optional |
| `ML_SERVICE_URL`, `ML_SERVICE_API_KEY` | Optional external ML scorer (falls back automatically to rule-based engine) | Optional |
| `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` | Initial `owner` account seeded via `npm run seed:admin` | Yes |

---

## SMTP Setup Instructions (Real Email Delivery)

The backend uses Nodemailer (`backend/src/services/mail.service.ts`) with TLS/STARTTLS support, 2-attempt transient retries, rejected-recipient checks, and `NotificationLog` persistence. In non-test environments (`development` / `production`), if SMTP credentials are missing or invalid, emails are logged cleanly as `status: "failed"` rather than pretending delivery succeeded.

### Option A: Gmail SMTP (App Password)
1. Enable 2-Step Verification on your Google account and create an **App Password**.
2. Set in `backend/.env`:
   ```env
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=your-store-email@gmail.com
   SMTP_PASS=your-16-char-app-password
   SMTP_FROM=Saitronics <your-store-email@gmail.com>
   ```

### Option B: Transactional SMTP (Brevo / Resend / Mailgun / Postmark)
```env
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-login
SMTP_PASS=your-smtp-key
SMTP_FROM=Saitronics <no-reply@yourdomain.com>
```
3. Verify connectivity from **Admin Portal → Settings → SMTP Email & SMS Gateway Status → Check Gateways** (calls `GET /api/v1/admin/notifications/status`).

---

## SMS Gateway Setup Instructions (Twilio or HTTP Webhook)

OTP verification (Registration, Login, Order Confirmation) and transactional SMS notifications (`order_created`, `payment_confirmed`, `shipped`, `delivered`, `cancelled`) require an active SMS provider (`backend/src/services/sms.service.ts`). In `development` / `production`, unconfigured SMS requests reject with HTTP `503` (`SMS_NOT_CONFIGURED`) and never fabricate OTP success.

### Option A: Twilio Programmable Messaging
1. Create a Twilio account, obtain an SMS-capable `From` number (E.164, e.g. `+15551234567`), Account SID (`AC...`), and Auth Token.
2. Configure `backend/.env`:
   ```env
   SMS_PROVIDER=twilio
   TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   TWILIO_AUTH_TOKEN=your_twilio_auth_token
   TWILIO_FROM_NUMBER=+15551234567
   SMS_STATUS_CALLBACK_URL=https://api.yourdomain.com/api/v1/notifications/sms/webhook
   ```
3. Setting `SMS_STATUS_CALLBACK_URL` allows Twilio to POST signed delivery callbacks (`accepted`/`queued` -> `delivered` / `failed`), verified via `X-Twilio-Signature` HMAC-SHA1 before updating `NotificationLog` & `OtpVerification`.
4. **Trial accounts**: Twilio trial accounts only deliver SMS to verified caller IDs in Twilio Console until upgraded.

### Option B: Custom SMS Provider HTTP Webhook
For local Indian DLT / MSG91 / Fast2SMS / TextLocal middleware proxies:
```env
SMS_PROVIDER=webhook
SMS_WEBHOOK_URL=https://your-sms-relay.example.com/send
SMS_WEBHOOK_AUTH_TOKEN=your_bearer_token
```
The backend sends `{ "to": "+91XXXXXXXXXX", "message": "..." }` via `POST` with `Authorization: Bearer <token>`.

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
