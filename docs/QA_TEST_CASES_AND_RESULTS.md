# QA Test Cases and Execution Results

**Execution Date:** 2026-12-17  
**Notice:** Only checks executed after the final edit are marked `PASS` or `FAIL`. Email OTP is strictly marked `BLOCKED / KNOWN PENDING` for live end-to-end SMTP verification.

---

## 1. Automated Command & Build Results (Executed After Final Edits)

| Suite / Command | Scope | Result | Measured Details |
|---|---|---|---|
| `npm --prefix backend run lint` | ESLint across `backend/src/**/*.ts` | **PASS** | Exit code `0`, 0 errors |
| `npm --prefix backend run typecheck` | `tsc --noEmit` on `backend/src` | **PASS** | Exit code `0` |
| `npm --prefix backend run build` | `tsc` emit to `backend/dist` | **PASS** | Exit code `0` |
| `npm --prefix backend test` | Vitest integration suite (`mongodb-memory-server`) | **PASS** | **10 files / 46 tests passed** (`0` failed, `0` skipped) |
| `npm --prefix frontend run lint` | ESLint across `frontend/src/**/*.ts,.tsx` | **PASS** | Exit code `0` (note: unused-vars/no-explicit-any off in `.eslintrc.json`) |
| `npm --prefix frontend run build` | `tsc --noEmit && vite build` | **PASS** | Exit code `0`, 2650 modules transformed, main JS chunk `128.83 kB` |
| `npm --prefix backend run verify:smtp -- --send info@saitronics.in` | Live Titan SMTP SSL (`465`, `LOGIN`) auth & test email | **FAIL / BLOCKED** | Exit code `1`: `Invalid login: 535 5.7.8 Error: authentication failed: (reason unavailable)` |
| Isolated Load & Smoke Benchmarks (`tsx` scripts) | 50-concurrency GET endpoints + local `API_SMOKE` | **PASS** | `0` failed requests; `200 OK` across health, catalog, detail, CMS, recommendations |

---

## 2. Detailed QA Test Case Matrix

| Test ID | Feature | Preconditions | Test Steps | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|---|---|
| **TC-01** | Request Validation & NoSQL Sanitization | Isolated test DB | Send malformed JSON, Zod-invalid fields, `$gt`/`__proto__` operators to `/api/v1/*` | Operator keys stripped; malformed requests return structured `400 VALIDATION_ERROR` | Passed 6/6 validation/error/health cases | **PASS** | `phase1.test.ts` |
| **TC-02** | CSRF Double-Submit & Webhook Exemption | Express app initialized | POST without `X-CSRF-Token` -> expect `403`; POST `/payments/razorpay/webhook` & trailing slash `/webhook/` -> exempt from CSRF | Missing token blocked (`403`); valid webhooks accepted | CSRF blocked cleanly; trailing-slash webhook returned `200` | **PASS** | `phase2.test.ts`, `phase10_audit_regressions.test.ts` |
| **TC-03** | JWT Logout & Password Reset Revocation | Authenticated customer cookie captured | Capture cookie, call `POST /auth/logout` or `POST /auth/reset-password`, replay old cookie on `GET /auth/me` | Replay rejected immediately with `401` via `tokenVersion` check | Replay returned `401 Unauthorized` in both cases | **PASS** | `phase10_audit_regressions.test.ts` |
| **TC-04** | Password Reset Token Security | Customer registered | Request reset twice, inspect response (no enumeration), consume once, replay token, test expired token | Uniform `200`; token hashed (`sha256`), single-use, rejects expired | All reset guarantees verified | **PASS** | `phase2.test.ts` |
| **TC-05** | Staff RBAC (`owner`, `manager`, `order_staff`, `customer`) | Seeded roles | Attempt staff creation (`owner` only), out-of-radius delivery & CSV export & refunds (`owner`/`manager` only), disabled account access | Unauthorized roles receive `403`; disabled user receives `403 ACCOUNT_DISABLED` immediately | Passed role & account-disable assertions | **PASS** | `phase2.test.ts`, `phase7.test.ts`, `phase10_audit_regressions.test.ts` |
| **TC-06** | Owner Seed Preservation | Existing owner with rotated password | Run `seedOwnerFromEnv()` on startup without `forceReset` | Existing owner password is NOT overwritten by `.env` password | Rotated password preserved; `.env` password rejected | **PASS** | `phase10_audit_regressions.test.ts` |
| **TC-07** | Catalog Discovery, Filtering & Compare | Published + draft + archived SKUs seeded | Query search, brand, category, price, stock, pagination, `/products/compare?ids=invalid` | Draft/archived hidden publicly; invalid ObjectId returns `400 INVALID_ID` | Passed all catalog, RBAC, and compare validation checks | **PASS** | `phase3.test.ts`, `phase10_audit_regressions.test.ts` |
| **TC-08** | Stock Adjustments & File Upload Security | Staff logged in (`manager`) | Adjust stock atomically (`-delta` beyond 0 rejected), upload valid PNG vs fake text disguised as `.jpg` | Negative stock blocked; fake magic-byte file rejected; valid upload saved | Passed 5/5 tests in `phase3.test.ts` | **PASS** | `phase3.test.ts` |
| **TC-09** | CMS & Showroom Settings + XSS URL Guard | `manager` & `order_staff` | CRUD hero slides, keep min 1 slide, submit `javascript:alert(1)` link, test `order_staff` | `javascript:` link rejected (`400`), last slide protected, `order_staff` blocked (`403`) | Verified cleanly | **PASS** | `phase4.test.ts`, `phase10_audit_regressions.test.ts` |
| **TC-10** | Server Cart Quote, Coupons & Concurrency | Product with stock=1; coupon SAVE10 | Send two parallel checkouts for last 1 unit; test >100% coupon creation; cancel order with coupon | Exactly 1 order succeeds, stock stays `0` (never `-1`); 150% coupon returns `400`; cancel restores `usageCount` | Zero overselling; coupon quota restored cleanly | **PASS** | `phase5.test.ts`, `phase10_audit_regressions.test.ts` |
| **TC-11** | Delivery Radius Check & Approval Flow | Showroom coords seeded | Test inside/outside 10 km, Google Maps API mock, owner/manager approve/reject | Out-of-radius blocked unless requested; rejected order restores reserved stock | Verified cleanly across 6/6 tests | **PASS** | `phase5.test.ts` |
| **TC-12** | Razorpay Payments, Production Fail-Closed & Webhook Race | Online order (`pending_payment`) | 1) Concurrent client `verify` + `webhook` capture; 2) Unset `RAZORPAY_WEBHOOK_SECRET` in `NODE_ENV=production` | `reservedCount` decremented once (never negative); prod without webhook secret returns `503` | Concurrent verify+webhook left `reservedCount: 0`; prod returned `503` | **PASS** | `phase6.test.ts`, `phase10_audit_regressions.test.ts` |
| **TC-13** | Nonce CSP Invoices, Packing Slips, Reviews & Analytics | Delivered order + pending reviews | Fetch HTML invoice (`orders/:id/invoice`), moderate reviews, request draft review, export CSVs | Invoice returns `nonce-...` CSP with no inline `onclick`; draft review returns `404`; ratings recalculate | Passed `phase7` + `phase10` assertions | **PASS** | `phase7.test.ts`, `phase10_audit_regressions.test.ts` |
| **TC-14** | Help Me Choose Recommendations & ML Fallback | Published in-stock & OOS SKUs | Query `/api/recommendations`, test `ML_SERVICE_URL` timeout/fallback, admin weight update | OOS filtered out; ML error/timeout automatically falls back to rule-based scoring | Passed 3/3 tests in `phase8.test.ts` | **PASS** | `phase8.test.ts` |
| **TC-15** | Auth Boundary & Mocked Email Channel (No SMS) | Storefront routes + test mail outbox | Hit protected routes unauthenticated (`401`), dispatch mocked SMTP emails with failure check | Protected endpoints return `401`; SMTP failure logs `status: 'failed'`; zero SMS active | Verified with Nodemailer mock spy | **PASS** *(Mocked SMTP)* | `phase9_security_otp_notifications.test.ts` |
| **TC-16** | **Live OTP End-to-End & Titan Email Delivery** | `backend/.env` Titan credentials | Run `npm --prefix backend run verify:smtp -- --send info@saitronics.in` | TLS connect + `LOGIN` auth + email delivered | Titan returned `535 5.7.8 Error: authentication failed` | **BLOCKED / KNOWN PENDING** | Task `verify:smtp` log + MX points to `secureserver.net` |
| **TC-17** | **Live Browser UI Walkthrough (Playwright / Headless Browser)** | Running Express + Vite servers | Interactive DOM click-through across all 19 pages & 16 admin components at 320px–1440px | Visual layout & console check in real Chromium | Not executed as automated browser run (verified via code inspection, `tsc`, `eslint`, and `vite build`) | **NOT TESTED** *(Browser E2E)* | Documented honestly per rule 15 |
| **TC-18** | **Live Razorpay Checkout / Webhook & Google Maps Live API** | Real merchant keys & `GOOGLE_MAPS_API_KEY` | Live Razorpay checkout modal & real Google Maps API call | Live gateway order creation & geocoding | Keys (`RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `GOOGLE_MAPS_API_KEY`) unset in `.env` | **BLOCKED** *(Missing Credentials)* | `backend/.env` runtime summary (`razorpayConfigured: false`, `googleMapsConfigured: false`) |
