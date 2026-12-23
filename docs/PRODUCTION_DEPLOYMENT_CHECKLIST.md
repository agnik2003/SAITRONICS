# Production Deployment & Hardening Checklist

**Target:** Saitronics E-Commerce Storefront (`frontend/dist`) & REST API (`backend/dist`)  
**Current Recommendation:** **DO NOT DEPLOY TO PUBLIC PRODUCTION YET** until Blocker items (Titan Email SMTP authentication / DNS verification, Razorpay live/test secret keys, and MongoDB `mongoose` major driver upgrade planning) are resolved.

---

## 1. Mandatory Pre-Deployment Blockers

- [ ] **Resolve Titan Email SMTP & Domain DNS/MX (`BLOCKED`):**
  - Confirm active email hosting for `saitronics.in` (`Resolve-DnsName -Name saitronics.in -Type MX` currently returns GoDaddy `smtp.secureserver.net`, not Titan's `mx1.titan.email`).
  - Verify `info@saitronics.in` credentials in Titan Webmail, enable **Third-Party Access / App Password**, rotate the password previously shared in chat, update `backend/.env`, and verify green exit code `0` on:
    ```powershell
    npm --prefix backend run verify:smtp -- --send info@saitronics.in
    ```
- [ ] **Verify OTP End-to-End Flow (`KNOWN PENDING / NOT VERIFIED`):**
  - Once live SMTP passes, test registration OTP, login OTP, resend 60s cooldown, invalid attempt lockout, and order confirmation OTP in staging.
- [ ] **Provision Razorpay Secret & Webhook Secret (`MISSING IN .env`):**
  - Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in production environment variables (the hardened backend now intentionally returns `503` in `NODE_ENV=production` if these are missing).
  - Register `https://<api-domain>/api/v1/payments/razorpay/webhook` in Razorpay Dashboard for `payment.captured`, `order.paid`, and `payment.failed`.

---

## 2. Database & Infrastructure Configuration

- [ ] **Managed MongoDB (Atlas / Dedicated Replica Set):**
  - Create dedicated `saitronics_prod` database and least-privilege `readWrite` database user (do NOT reuse dev credentials; NO MongoDB API key required).
  - Restrict Atlas IP Access List strictly to backend host static outbound IPs.
  - Enable automated daily/continuous snapshots & point-in-time recovery.
  - Plan controlled upgrade from `mongoose@^8.9.5` -> `mongoose@9.x` to clear critical transitive `mongodb` driver advisories (`npm audit`).
- [ ] **Cloud Image Storage (`CLOUDINARY_*`):**
  - Populate `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` so admin uploads survive container restarts/redeploys (local `/uploads` is ephemeral on most PaaS hosts).
- [ ] **Google Maps Geocoding (`GOOGLE_MAPS_API_KEY`) — Optional Recommended:**
  - Set server-restricted `GOOGLE_MAPS_API_KEY` (Geocoding API enabled + billing budget alert) for reliable distance checks instead of public Nominatim rate limits.

---

## 3. Environment & Security Hardening

- [ ] Set `NODE_ENV=production`, `TZ=Asia/Kolkata`, `CORS_ORIGIN=https://<storefront-domain>` (exact HTTPS origin(s), never `*`).
- [ ] Generate a fresh cryptographic `JWT_SECRET` (64+ random hex chars) distinct from dev.
- [ ] Store strong initial `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` and run `npm --prefix backend run seed:admin` once on initial deploy (`seedOwnerFromEnv` will not overwrite rotated owner passwords on restarts).
- [ ] Serve behind HTTPS/TLS terminator (Nginx / Cloudflare / Load Balancer) so `secure: true` cookies (`saitronics_token`, `saitronics_csrf`) transmit safely.
- [ ] Confirm `.env` and `backend/uploads/` remain untracked via `git status`.

---

## 4. Build, Seed & Smoke Verification Commands

```powershell
# 1. Build backend & frontend
npm --prefix backend run lint
npm --prefix backend run typecheck
npm --prefix backend run build
npm --prefix frontend run lint
npm --prefix frontend run build

# 2. Seed initial production data (idempotent)
npm --prefix backend run seed:admin
npm --prefix backend run seed:catalog
npm --prefix backend run seed:cms
npm --prefix backend run seed:coupons

# 3. Verify health & SMTP before opening traffic
npm --prefix backend run verify:smtp
curl https://<api-domain>/api/v1/health
```
