# External API and Credential Requirements

**Audit Date:** 2026-12-17  
**Evidence Basis:** Verified against `backend/src/config/env.ts`, `backend/src/config/db.ts`, `backend/src/services/*.ts`, and safe runtime introspection (no secrets exposed).

---

## 1. Master External Service Inventory

| Service | Purpose | Classification | Required Variables | Current Workspace Status | Official Credential URL |
|---|---|---|---|---|---|
| **MongoDB Server / Atlas** | Primary database for all 17 collections (`users`, `products`, `orders`, etc.) | **A. Mandatory (Core)** | `MONGODB_URI` *(includes db username/password when auth is enabled)* | Connected locally (`127.0.0.1:27017/saitronics`, no auth in local dev) | [https://cloud.mongodb.com](https://cloud.mongodb.com) |
| **JWT Signing & Seed Admin** | Stateless session cookies & initial Owner account bootstrap | **A. Mandatory (Core)** | `JWT_SECRET`, `JWT_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` | Configured in `backend/.env` | Generated locally (`crypto.randomBytes(32).toString('hex')`) |
| **Titan Email SMTP (`nodemailer`)** | Password reset links, Email OTP codes, order/status emails | **B. Feature-Mandatory** *(OTP & live emails fail without working SMTP)* | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_AUTH_METHOD`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_NAME`, `SMTP_FROM_EMAIL` | Configured for `smtp.titan.email:465`, SSL + `LOGIN`; **BLOCKED** at provider (`535 5.7.8 Authentication failed`) | [https://titan.email](https://titan.email) / [https://app.titan.email](https://app.titan.email) |
| **Razorpay Payments** | Online UPI/Card/NetBanking/Wallet orders, HMAC checkout verify, webhooks | **B. Feature-Mandatory** *(live online payments; mock mode disabled in prod)* | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | **Not configured** in `backend/.env` (`rzp_test` key present without secret -> `razorpayConfigured: false`) | [https://dashboard.razorpay.com](https://dashboard.razorpay.com) |
| **Cloudinary** | Cloud image hosting for Admin product uploads | **C. Optional** *(falls back to local `/uploads` directory)* | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | **Not configured** (uses local `/uploads` fallback cleanly) | [https://console.cloudinary.com](https://console.cloudinary.com) |
| **Google Maps Geocoding API** | High-accuracy address/GPS geocoding for delivery radius check | **C. Optional** *(falls back to OpenStreetMap Nominatim + local directory)* | `GOOGLE_MAPS_API_KEY` | **Not configured** (Nominatim + local fallback active) | [https://console.cloud.google.com/apis/library/geocoding-backend.googleapis.com](https://console.cloud.google.com/apis/library/geocoding-backend.googleapis.com) |
| **OpenStreetMap Nominatim** | Free fallback geocoding & reverse geocoding (`delivery.service.ts`) | **C. Optional (Auto-Fallback)** | None (uses standard HTTP `User-Agent` header) | Active code fallback when `GOOGLE_MAPS_API_KEY` is unset | [https://nominatim.org](https://nominatim.org) |
| **External ML Microservice** | Optional remote ML scoring for Help Me Choose | **C. Optional** *(falls back to built-in rule-based engine)* | `ML_SERVICE_URL`, `ML_SERVICE_API_KEY` | **Not configured** (built-in rule-based scoring active; no trained ML model in repo) | Internal/self-hosted HTTP endpoint |

**Verified NOT Implemented in Codebase (Do Not Require Credentials):**
- **Google OAuth (`passport-google-oauth` / Google Sign-In):** Not implemented anywhere.
- **SMS / Twilio / WhatsApp Gateway:** Explicitly removed in earlier commits (`c84bac3`, `aa77dce`).
- **Shipping Carrier APIs (Shiprocket / Delhivery / BlueDart):** Not integrated; admins enter `courierName` and `trackingNumber` manually in `OrdersTab`.
- **Analytics SDKs (GA4 / Mixpanel / Segment):** Not implemented.

---

## 2. Explicit Answers: MongoDB Credentials & Configuration

1. **Is MongoDB Atlas being used or a local MongoDB server?**  
   In this local workspace (`backend/.env`), a **local MongoDB server** (`mongodb://127.0.0.1:27017/saitronics`, non-SRV, single node, `hasAuth: false`) is active and verified with all 17 collections initialized. In production deployment, **MongoDB Atlas** (`mongodb+srv://...`) or a dedicated secured replica-set MongoDB server is recommended.
2. **Do I need a MongoDB connection URI (`MONGODB_URI`)?**  
   **Yes — mandatory.** `backend/src/config/env.ts:18` requires a non-empty `MONGODB_URI` to boot the server.
3. **Do I need a MongoDB username and password?**  
   **Optional for local unauthenticated dev (`127.0.0.1` no-auth `mongod`); MANDATORY for production / MongoDB Atlas.** In Mongoose, that username and password sit directly inside `MONGODB_URI` (`mongodb+srv://<db_user>:<db_password>@cluster.mongodb.net/saitronics?...`), not as separate env vars.
4. **Do I need a MongoDB API key?**  
   **NO.** The codebase uses **Mongoose (`^8.9.5`)** over the standard **MongoDB Node.js Driver** (TCP Wire Protocol). It does **not** use the deprecated MongoDB Atlas Data API (`DATA_API_KEY`) or Atlas Admin API keys (`PUBLIC_KEY`/`PRIVATE_KEY`).
5. **Difference between MongoDB credential types:**
   - **MongoDB Connection URI (`MONGODB_URI`):** Connection string (`mongodb://` or `mongodb+srv://`) specifying host(s), database name, TLS/replica options, and embedded DB credentials. *Used by this app.*
   - **Database Username / Password:** Scoped SCRAM database user created under Atlas **Database Access** (or local `db.createUser`) with `readWrite` permissions on the `saitronics` database. Embedded inside `MONGODB_URI`. *Required in production.*
   - **MongoDB Atlas Admin API Keys:** Organization/project management keys for Terraform/CLI/automation (`cloud.mongodb.com`). *NOT used by this app.*
   - **MongoDB Atlas Data API Credentials:** HTTPS REST/GraphQL wrapper keys for serverless DB access. *NOT used by this app.*
6. **IP Access List, Roles, Separation, Backup & Exposure:**
   - **IP Access List:** On Atlas, restrict **Network Access** strictly to your backend server's static outbound IP (never leave `0.0.0.0/0` in production).
   - **Roles & Permissions:** Grant the app's DB user **`readWrite` on the `saitronics` database only** (not cluster-wide `atlasAdmin`).
   - **Dev vs Prod Separation:** Keep separate databases/clusters (`saitronics_dev` vs `saitronics_prod`) so tests or seed scripts never touch live customer orders.
   - **Backup & Exposure:** Enable automated continuous cloud backups/snapshots on Atlas M10+ (or scheduled `mongodump` on self-hosted); never expose port `27017` to the public internet.

---

## 3. Explicit Answers: Other Credentials

- **Do I need Titan SMTP credentials?** **Yes for any OTP or email notification feature** (Registration OTP, Login OTP, Order OTP, Forgot Password, Order/Status emails). Currently **BLOCKED** at Titan (`535 5.7.8`); verify `info@saitronics.in` mailbox password / Third-Party App Password in Titan Webmail and verify DNS/MX records (`saitronics.in` MX currently resolves to GoDaddy `secureserver.net`). Can run catalog browsing/tests without live SMTP, but OTP/email routes throw `502`/`503` outside `test`. Free with Titan mailbox hosting.
- **Do I need payment gateway credentials (`RAZORPAY_*`)?** **Yes for production online payments (`UPI`, `Card`, `NetBanking`, `Wallet`)**. Missing keys keep test mock checkout available ONLY in `development`/`test` (hard-blocked in `production`). Only `COD` and `Pay at Store` work without Razorpay. Razorpay charges standard per-transaction fees (test mode is free).
- **Do I need Cloudinary credentials?** **Optional.** Without them, uploaded product images save locally to `backend/uploads/` (note: ephemeral filesystems on PaaS hosts lose local `/uploads` on redeploy, so Cloudinary is strongly recommended for production). Free tier available.
- **Do I need Google Maps (`GOOGLE_MAPS_API_KEY`)?** **Optional.** Improves address/GPS resolution accuracy for delivery radius checks; falls back to free OpenStreetMap Nominatim + local showroom directory. Google Maps requires a billing-enabled GCP project (with monthly free credit).
- **Do I need an external ML API key?** **NO / Optional.** Help Me Choose runs on deterministic in-app rule-based scoring (`recommendation.service.ts`) cleanly without `ML_SERVICE_URL`.
- **Safe `.env.example`:** Verified `backend/.env.example` and `frontend/.env.example` contain variable names and non-secret placeholders only (`backend/.env` is properly gitignored).
