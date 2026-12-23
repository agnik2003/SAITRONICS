# Bugs Found and Fixed Log

**Audit Date:** 2026-12-17  
**Baseline:** `4a06120` → Hardened in audit fixes + `phase10_audit_regressions.test.ts`

---

## 1. Fixed Bugs (Verified After Final Edit)

| ID | Severity | Area | Bug Description & Root Cause | Files Modified | Regression Coverage |
|---|---|---|---|---|---|
| **BUG-01** | **CRITICAL** | Payment Security | `getActiveWebhookSecret()` fell back to hardcoded `'saitronics_mock_webhook_secret'` and `createRazorpayOrder` fell back to mock mode even when `NODE_ENV === 'production'` | `backend/src/services/payment.service.ts` | `phase10_audit_regressions.test.ts` (Case 1) |
| **BUG-02** | **HIGH** | Payment Race | Distinct `PaymentEvent` keys between client verify (`verify:...`) and webhook (`rzp-evt:...`) allowed concurrent capture calls to call `commitReservedStockSale()` twice | `backend/src/services/payment.service.ts` | `phase10_audit_regressions.test.ts` (Case 2) |
| **BUG-03** | **HIGH** | Session Security | Stateless JWT cookies remained valid after `logout` or `resetPasswordWithToken` until `7d` expiry; `requireAuth` cleared cookies without security flags | `backend/src/models/User.ts`, `auth.service.ts`, `auth.controller.ts`, `middleware/auth.ts` | `phase10_audit_regressions.test.ts` (Case 3) |
| **BUG-04** | **HIGH** | Owner Bootstrap | `seedOwnerFromEnv()` on every server boot reset an existing owner's rotated password back to `.env` `SUPER_ADMIN_PASSWORD` | `backend/src/seed/seedOwner.ts` | `phase10_audit_regressions.test.ts` (Case 4) |
| **BUG-05** | **HIGH** | Inventory & Coupons | `Order.create` failure leaked reserved stock; variant stock check omitted parent `stockCount`; `.save()` after `$inc` caused lost updates; unchecked `Coupon.findOneAndUpdate` could exceed `usageLimit` and never restored `usageCount` on unpaid cancel/release; UTC vs IST coupon date drift; >100% percentage coupons allowed | `backend/src/services/order.service.ts`, `coupon.service.ts`, `validators/shopping.validator.ts` | `phase5.test.ts` + `phase10_audit_regressions.test.ts` (Case 5) |
| **BUG-06** | **HIGH** | Admin Security (CSV) | Client-side CSV exports in `OrdersTab` & `InventoryTab` lacked formula injection sanitization (`=`, `+`, `-`, `@`), used `encodeURI('data:text/csv...')` (truncates on `#`), and rendered for `order_staff` | `frontend/src/lib/csv.ts`, `OrdersTab.tsx`, `InventoryTab.tsx` | Verified in TypeScript build & static check |
| **BUG-07** | **HIGH** | Backend Perf / Scalability | `releaseExpiredReservations()` blocked synchronously on unbounded queries + SMTP calls; `getCustomerDetail()` loaded all users + orders to find 1 customer; missing compound & resetTokenHash indexes | `backend/src/services/order.service.ts`, `adminAnalytics.service.ts`, `models/*.ts` (`Order`, `Product`, `Review`, `StockAdjustment`, `NotificationLog`, `User`) | `phase10` + concurrency benchmark (`50` req, 0 errors, synced indexes) |
| **BUG-08** | **MEDIUM** | Storefront Navigation & Errors | `ProductsPage` ignored `?collection=` query links from `HomePage` Featured Collections and hid API errors behind empty-state message | `frontend/src/pages/ProductsPage.tsx` | TypeScript + ESLint + Vite production build |
| **BUG-09** | **MEDIUM** | Cart & Checkout Math | `CartPage` & `CheckoutPage` matched quote lines by `productId` alone (mispricing multiple variants of same product) and silently hid `quoteCart` errors; switching `Pay at Store` back to `Home Delivery` kept `pay_at_store` active | `frontend/src/store/orderStore.ts`, `CartPage.tsx`, `CheckoutPage.tsx` | TypeScript + Vite production build |
| **BUG-10** | **MEDIUM** | Invoices & CSP | Helmet default CSP blocked inline `onclick="window.print()"` on HTML tax invoices/packing slips; Admin `OrderInvoiceModal` printed the whole admin sidebar via `window.print()` | `backend/src/services/invoice.service.ts`, `controllers/order.controller.ts`, `frontend/.../OrderInvoiceModal.tsx` | `phase10_audit_regressions.test.ts` (Case 5) |
| **BUG-11** | **MEDIUM** | XSS / Input Validation | `mail.service.ts` unescaped HTML in `sendPasswordResetEmail` / `sendRegistrationWelcomeEmail`; image/link schemas accepted `javascript:` URLs; `compareProducts?ids=invalid` lacked ObjectId validation; draft product reviews accessible; missing admin query/param validators; `MulterError` returned 500; Razorpay `fetch` had no timeout; trailing-slash webhook failed CSRF exemption | `mail.service.ts`, `csrf.ts`, `errorHandler.ts`, `payment.service.ts`, `catalog.service.ts`, `review.service.ts`, `validate.ts`, `catalog.validator.ts`, `cms.validator.ts`, `shopping.validator.ts`, `admin.routes.ts` | `phase10_audit_regressions.test.ts` (Cases 1, 5) |
| **BUG-12** | **MEDIUM** | Admin / Storefront UX | `InventoryTab` fired stock/threshold API calls per keystroke and allowed `order_staff` controls; `ProductEditorDrawer` stripped `sale`/`hot` badges and sent empty `description`; `ComparePage` failed silently on unauthenticated add-to-cart; `MyOrdersPage` lacked `try/catch` in Razorpay handler; Mojibake (`â€¢`, `â‚¹`) in `BrandsTab`/`CouponsTab`; 895 kB monolith bundle | `InventoryTab.tsx`, `ProductEditorDrawer.tsx`, `BrandsTab.tsx`, `CouponsTab.tsx`, `SettingsTab.tsx`, `ComparePage.tsx`, `MyOrdersPage.tsx`, `App.tsx`, `vite.config.ts` | `npm --prefix frontend run lint && npm --prefix frontend run build` (`128.83 kB` main bundle) |
| **BUG-13** | **LOW** | Seed Consistency | `cmsSeedData.ts` & `seedReviews.ts` referenced outdated slugs (`oneplus-12-5g`, `macbook-pro-14-m3`, `dell-xps-15`) | `backend/src/seed/cmsSeedData.ts`, `seedReviews.ts` | Verified exact slug match against `catalogSeedData.ts` |
| **BUG-14** | **LOW** | Catalog Integrity | `updateProduct` kept stale `brandId`/`categoryId` when brand/category changed; `duplicateProduct` copied `reservedCount`/`rating`/`reviewCount` | `backend/src/services/catalog.service.ts` | Verified cleanly in backend build + `phase3.test.ts` |

---

## 2. Known Pending / Unresolved Bugs (Not Fixed in This Scope)

1. **OTP Delivery Blocked at Titan SMTP (`535 5.7.8`):** `otp.service.ts` / `OtpVerification.ts` / `PendingOrderConfirmation.ts` untouched (**KNOWN PENDING / NOT VERIFIED**). Live `verify:smtp` failed authentication on `smtp.titan.email:465`.
2. **Razorpay Live Refunds API:** `paymentStatus: 'refunded'` does not invoke Razorpay `/v1/payments/:id/refund` automatically.
3. **`ContactPage.tsx` Form:** Client-only mock submission (no backend inquiry endpoint).
4. **Admin `DashboardTab` KPI Calculation & Remaining `order_staff` Button Visibility:** `DashboardTab` calculates stats from capped store arrays (`limit: 100`) instead of `/admin/reports/summary`; `ProductsTab`, `CategoriesTab`, `BrandsTab`, `CouponsTab`, `WebContentTab` still render mutation buttons for `order_staff` (server blocks with `403`).
5. **Accessibility Debt:** 147 `<label>` tags missing `htmlFor`/`id`; 14 modals/drawers missing `role="dialog"`, `aria-modal="true"`, `Escape` key closing, and focus traps.
6. **`AdminAnalytics` Remaining Full Scans:** `listCustomerDirectory()` and `getSalesAndStockReport()` still aggregate in Node memory instead of MongoDB `$group` pipelines.
7. **Outdated Major Dependencies (`npm audit`):** `mongoose@8.x` (`mongodb` transitive criticals), `zod@3.x` (high), `react-router-dom@6.x` (high/moderate).
8. **Google Maps Live Geolocation:** `GOOGLE_MAPS_API_KEY` not set in `.env` (uses Nominatim + local directory fallback).
