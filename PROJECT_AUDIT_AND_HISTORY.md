# Saitronics E-Commerce — Complete Project History & Implementation Audit

This document provides an evidence-based development history and technical audit reconstructed directly from Git history (`e6d7f41` through `dfab9ad`), repository source code, database models, routes, frontend pages, and verified automated checks.

---

## 1. Chronological Development History (Git Evidence)

### Stage 1: Initial Next.js Demo Storefront & Portal (`Nov 20, 2026`)
- **`e6d7f41` (`2026-11-20 11:37:39 +0530`)**: *Initial commit - SAITRONICS frontend project* — initialized root `.gitignore` and the `frontend/` workspace.
- **`085fa87` (`2026-11-20 11:40:07 +0530`)**: *feat: complete Saitronics retail storefront and live admin management portal* — built the initial Next.js `14.2.35` (React 18, TypeScript, Tailwind CSS `3.4.1`, Zustand `5.1.0`, Framer Motion `14.14.0`, Swiper `14.4.0`, Lucide Icons, Radix UI Dialog & Tabs) storefront using App Router (`frontend/src/app/`) backed by static data (`src/data/products.ts`, `src/data/seedData.ts`, `src/data/productImages.ts`) and browser `localStorage` persistence via `syncEngine.ts`.

### Stage 2: Visual Re-Theme & Hero Refinement (`Dec 2–3, 2026`)
- **`1a67f85` (`2026-12-02 11:53:43 +0530`)** & **`874a687` (`2026-12-02 12:12:38 +0530`)**: Re-themed the initial dark layout into the minimalist **Cherry Red (`#B5122A`) and White (`#FFFFFF`)** aesthetic, decluttered homepage sections, resized brand marquee logos, and fixed mobile responsive layouts (`320px+`).
- **`c4c01dd` (`2026-12-03 12:41:48 +0530`)**: Refined hero lighting and fixed 3D hero stage callout Z-clipping. At this snapshot (`c4c01dd`), the Next.js codebase contained 21 App Router route/asset entries (`account`, `admin`, `cart`, `category/[category]`, `checkout`, `contact`, `login`, `my-orders`, `order-success`, `product/[slug]`, `products`, `products/[slug]`, `register`, `wishlist`, etc.), 14 Admin components/tabs, and static client stores.

### Stage 3: React + Vite Migration (`Dec 16, 2026`)
- **`fb5d86e` (`2026-12-16 16:32:48 +0530`)**: *chore(frontend): convert storefront to React + Vite and remove unused files* (97 files changed: +3,253 / -5,733 lines) — replaced Next.js App Router with **React `18` + Vite `5.4.11` + `react-router-dom` `6.28.0`** while preserving the Cherry Red & White components, Zustand stores, Tailwind design tokens, and Admin portal UI.

### Stage 4: Modular Backend Implementation & Full-Stack Wiring (`Dec 16, 2026`)
- **Phase 1 (`7779778`)**: Express `4.21.2` + TypeScript `5.7.3` + Mongoose `8.9.5` setup, Helmet/CORS/rate-limiting/NoSQL sanitization (`sanitize.ts`), centralized `AppError` handler, `Zod` request validation, `/api/v1/health`.
- **Phase 2 (`48bd178`, `8d2c2e2`)**: Staff & Customer auth (`bcryptjs`, `jsonwebtoken`, httpOnly cookies, double-submit CSRF cookie), password reset via hashed single-use email tokens, Owner seeding (`seedOwner.ts`), RBAC (`owner`, `manager`, `order_staff`, `customer`), Staff management UI (`StaffTab`), Forgot/Reset Password screens.
- **Phase 3 (`8d351a4`, `ff1b078`)**: Full Product, Category & Brand CRUD, variants (color/storage/SKU/price/stock), discovery filters/sorting/pagination, side-by-side `/products/compare` (up to 4 phones), atomic stock adjustments & adjustment logs, `multer` + magic-byte validation image uploads (Cloudinary + local dev fallback).
- **Phase 4 (`f7508a2`, `d49007e`)**: Dynamic CMS (`SiteContent`, `StoreSettings`) — hero slides CRUD/reordering/toggle, announcement bar, featured collections, section visibility, Uttarpara showroom address/coordinates/hours/GST/delivery radius, wired to `HomePage`, `ContactPage`, `WebContentTab`, and `SettingsTab`.
- **Phase 5 (`64f9df6`, `d76b7b3`)**: Persistent `Cart` & `Wishlist`, server-authoritative pricing & GST (`pricing.service.ts`), `Coupon` validation, `10 km` radius check (`delivery.service.ts`), out-of-radius approval workflow, 15-minute stock reservations, atomic order deduction & release on expiry/cancellation, COD & Pay at Store `.env` toggles.
- **Phase 6 (`05b8f3d`, `241a876`)**: Razorpay Orders API (`UPI`, `card`, `netbanking`, `wallet`), server HMAC-SHA256 signature verification, raw-body webhook signature check (`payment.captured`, `payment.failed`, replay idempotency via `PaymentEvent`), late-payment refund flagging, and test-mode mock simulator (`RazorpayPaymentModal.tsx`).
- **Phase 7 (`0af409e`, `e62e9b2`)**: `NotificationHub` email channel & Nodemailer templates, printable HTML Tax Invoices & Packing Slips (`invoice.service.ts`), Customer Review submission + moderation queue + rating aggregation, Customer Directory analytics, Sales/Stock reports with formula-injection-safe CSV exports.
- **Phase 8 (`9306e3a`, `856b209`)**: **Help Me Choose** device recommendation wizard (`/help-me-choose`), `/api/v1/recommendations` (scoring in-stock published phones via deterministic weighted scoring), optional external `ML_SERVICE_URL` HTTP hook with automatic rule-based fallback, Admin `RecommendationsTab`. **Note:** No trained ML model exists in this repository; recommendations currently run via the rule-based engine unless an external `ML_SERVICE_URL` is provided.
- **Google Maps Enhancement (`d84226d`, `dfab9ad`)**: Live browser GPS (`navigator.geolocation`) and Google Maps Geocoding API forward/reverse geocoding (`delivery.service.ts`) with OpenStreetMap Nominatim + local directory fallback and Google Maps directions links at Checkout.

### Stage 5: Security Boundary, Mandatory Phone OTP, Order OTP & Real SMTP/SMS Notifications (`Current Work`)
- Enforced strict login-before-interactive-actions across frontend routes, stores, cards, and backend APIs (eliminating anonymous cart/wishlist/checkout/review submission and anonymous `/orders/track`).
- Added mandatory 6-digit SMS OTP verification for customer Registration (`/register` + `/register/verify-otp`), Login (`/login` / `/login/request-otp` + `/login/verify-otp`), and Order Confirmation (`/orders/request-confirmation-otp` + `/orders/confirm`).
- Replaced permissive fake-success SMTP fallback with dynamic Nodemailer retries, rejected-recipient checks, and explicit failure reporting in non-test environments.
- Built SMS gateway (`sms.service.ts`: Twilio REST API + authenticated HTTP SMS webhook + `NotificationLog` persistence + `idempotencyKey` deduplication + Twilio delivery status webhook `/api/v1/notifications/sms/webhook` + Admin gateway health/logs panel).

---

## 2. Feature Audit & Status Classification

| Module / Feature | Status | Evidence & Verification Notes |
| --- | --- | --- |
| Public Storefront (Home CMS, Catalog, Search, Filters, Sort, Product Details, Public Reviews, Compare, Contact, Help Me Choose browsing) | **Fully implemented and verified** | Public routes tested in `phase3`, `phase4`, `phase8`, `phase9`; frontend compiles & lints cleanly. |
| Customer Phone OTP Auth (Register OTP, Password+OTP Login, Phone-only OTP Login, Resend 60s Cooldown, 5-Min Expiry, 5-Attempt Lockout, Cross-Purpose Isolation, Account Address Book CRUD) | **Fully implemented and verified** | Covered by `phase2.test.ts` and `phase9_security_otp_notifications.test.ts` using SMS test outbox in Vitest; live Twilio delivery requires real `TWILIO_*` keys in `backend/.env`. |
| Auth Boundary (Login required for Cart, Wishlist, Delivery Check, Coupons, Addresses, Checkout, Orders, Payments, Invoices, Account, Review Submission + Pending Action replay) | **Fully implemented and verified** | Frontend `ProtectedRoute` + store intent replay (`authRedirect.ts`) + backend `requireAuth` & user ownership assertions tested in `phase9`. |
| Staff Portal Auth & RBAC (`owner`, `manager`, `order_staff`, Owner-only staff CRUD, instant deactivation) | **Fully implemented and verified** | Covered in `phase2.test.ts` and `SettingsTab` / `StaffTab`. |
| Catalog, Variants, Inventory Audit Logs & Image Uploads | **Fully implemented and verified** | Covered in `phase3.test.ts`; Cloudinary upload uses local `/uploads` test fallback unless `CLOUDINARY_*` credentials are set in `.env`. |
| CMS & Showroom Settings | **Fully implemented and verified** | Covered in `phase4.test.ts`. |
| Cart, Wishlist, Coupons, 10 km Delivery Check & Google Maps Live GPS | **Fully implemented and verified** | Covered in `phase5.test.ts`; Google Maps Geocoding verified with `fetch` mock (uses Nominatim/local fallback when `GOOGLE_MAPS_API_KEY` is blank). |
| Order Confirmation OTP + Atomic Stock Reservation & Order Lifecycle | **Fully implemented and verified** | Covered in `phase5.test.ts` & `phase9_security_otp_notifications.test.ts`. Separate `order_confirmation` purpose; does not mark `paymentStatus = 'paid'`. |
| Razorpay Payments, HMAC Verification, Idempotent Webhooks & Test Simulator | **Fully implemented and verified** | Covered in `phase6.test.ts`. Checkout loads live Razorpay script when keys are set or uses `RazorpayPaymentModal` simulator when unconfigured. |
| Printable Invoices, Packing Slips, Reviews Moderation & CSV Reports | **Fully implemented and verified** | Covered in `phase7.test.ts`. |
| Help Me Choose Engine (Rule-Based + ML Fallback) | **Fully implemented and verified** *(Rule-based; NO trained ML model)* | Covered in `phase8.test.ts`. Trained ML model is **Not implemented** (external `ML_SERVICE_URL` fallback only). |
| SMTP Email Notifications (Welcome, Order Placed, Payment Confirmed, Shipped, Delivered, Cancelled, Password Reset) | **Implemented; verified via Nodemailer spy & failure tests** | Real SMTP server delivery in local `.env` is **Not yet configured** (`SMTP_HOST`/`SMTP_USER`/`SMTP_PASS` are blank locally); real delivery requires valid SMTP credentials in `backend/.env`. |
| Mobile SMS Notifications (OTP, Order Placed, Payment Confirmed, Shipped, Delivered, Cancelled + Twilio Delivery Callback) | **Implemented; verified via Twilio HTTP & HMAC webhook tests** | Real carrier SMS in local `.env` is **Not yet configured** (`TWILIO_*` / `SMS_WEBHOOK_*` are blank locally); fails loudly when unconfigured outside Vitest. |

---

## 3. Architecture & File Inventory

### Backend (`backend/src/`)
- **Models (17):** `Brand.ts`, `Cart.ts`, `Category.ts`, `Coupon.ts`, `NotificationLog.ts`, `Order.ts`, `OtpVerification.ts`, `PaymentEvent.ts`, `PendingOrderConfirmation.ts`, `Product.ts`, `RecommendationConfig.ts`, `Review.ts`, `SiteContent.ts`, `StockAdjustment.ts`, `StoreSettings.ts`, `User.ts`, `Wishlist.ts`
- **Routes (12):** `admin.routes.ts`, `auth.routes.ts`, `catalog.routes.ts`, `cms.routes.ts`, `health.routes.ts`, `index.ts`, `notification.routes.ts`, `order.routes.ts`, `payment.routes.ts`, `recommendation.routes.ts`, `review.routes.ts`, `shopping.routes.ts`
- **Controllers (13):** `analytics.controller.ts`, `auth.controller.ts`, `catalog.controller.ts`, `cms.controller.ts`, `health.controller.ts`, `notification.controller.ts`, `order.controller.ts`, `payment.controller.ts`, `recommendation.controller.ts`, `review.controller.ts`, `shopping.controller.ts`, `staff.controller.ts`, `upload.controller.ts`
- **Services (19):** `adminAnalytics.service.ts`, `auth.service.ts`, `catalog.service.ts`, `cms.service.ts`, `coupon.service.ts`, `delivery.service.ts`, `invoice.service.ts`, `mail.service.ts`, `notification.service.ts`, `order.service.ts`, `otp.service.ts`, `payment.service.ts`, `pricing.service.ts`, `recommendation.service.ts`, `review.service.ts`, `shopping.service.ts`, `sms.service.ts`, `staff.service.ts`, `upload.service.ts`
- **Validators (7):** `auth.validator.ts`, `catalog.validator.ts`, `cms.validator.ts`, `payment.validator.ts`, `recommendation.validator.ts`, `review.validator.ts`, `shopping.validator.ts`

### Frontend (`frontend/src/`)
- **Pages (19):** `AccountPage.tsx`, `AdminPage.tsx`, `CartPage.tsx`, `CategoryPage.tsx`, `CheckoutPage.tsx`, `ComparePage.tsx`, `ContactPage.tsx`, `ForgotPasswordPage.tsx`, `HelpMeChoosePage.tsx`, `HomePage.tsx`, `LoginPage.tsx`, `MyOrdersPage.tsx`, `NotFoundPage.tsx`, `OrderSuccessPage.tsx`, `ProductDetailPage.tsx`, `ProductsPage.tsx`, `RegisterPage.tsx`, `ResetPasswordPage.tsx`, `WishlistPage.tsx`
- **Admin Tabs & Drawers (16):** `BrandsTab.tsx`, `CategoriesTab.tsx`, `CouponsTab.tsx`, `CustomersTab.tsx`, `DashboardTab.tsx`, `InventoryTab.tsx`, `OrderInvoiceModal.tsx`, `OrdersTab.tsx`, `ProductEditorDrawer.tsx`, `ProductsTab.tsx`, `RecommendationsTab.tsx`, `ReportsTab.tsx`, `ReviewsTab.tsx`, `SettingsTab.tsx`, `StaffTab.tsx`, `WebContentTab.tsx`
- **Stores (14):** `adminSessionStore.ts`, `authStore.ts`, `cartStore.ts`, `compareStore.ts`, `couponStore.ts`, `customerStore.ts`, `orderStore.ts`, `productStore.ts`, `reviewStore.ts`, `siteContentStore.ts`, `storeSettingsStore.ts`, `syncEngine.ts`, `taxonomyStore.ts`, `wishlistStore.ts`
