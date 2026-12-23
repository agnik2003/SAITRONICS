# Complete Project Audit Report — Saitronics E-Commerce

**Audit Date:** 2026-12-17  
**Repository:** `Dummy Code of Klubnika SAITRONICS` (`main` branch, Node.js `v25.1.0` runtime environment)  
**Architecture Preserved:** React 18 + Vite + TypeScript + Tailwind CSS + Zustand (`frontend/`) & Node.js + Express + TypeScript + Mongoose/MongoDB + Zod (`backend/`)

> **Known Exception (Per Audit Instructions):** Email OTP (`backend/src/services/otp.service.ts`, `backend/src/models/OtpVerification.ts`, `backend/src/models/PendingOrderConfirmation.ts`) is marked **KNOWN PENDING / NOT VERIFIED**. Its implementation was **not** modified during this audit, and OTP delivery is additionally blocked at the configured Titan SMTP account (`535 5.7.8 Authentication unsuccessful`).

---

## 1. Executive Architecture Summary

Saitronics is a full-stack consumer electronics e-commerce storefront and multi-role retail Admin portal (`owner`, `manager`, `order_staff`) sharing one MongoDB database across 17 Mongoose models (`users`, `products`, `categories`, `brands`, `carts`, `wishlists`, `coupons`, `orders`, `paymentevents`, `stockadjustments`, `reviews`, `sitecontents`, `storesettings`, `recommendationconfigs`, `notificationlogs`, `otpverifications`, `pendingorderconfirmations`).

### Verified Tech Stack
| Layer | Stack & Tooling | Notes |
|---|---|---|
| **Frontend** | React `^18`, Vite `5.4.21`, React Router DOM `^6.28.0`, Zustand `^5.1.0`, Tailwind CSS `^3.4.1`, Framer Motion `^14.14.0`, Lucide Icons, `react-hot-toast` | Code-split via `React.lazy` + `Suspense` and Vite `manualChunks` (`index-*.js`: **128.83 kB**, `AdminPage`: **254.50 kB**) |
| **Backend** | Node.js + Express `^4.21.2`, TypeScript `^5.7.3`, Mongoose `^8.9.5`, Zod `^3.24.1`, `helmet`, `cors`, `cookie-parser`, `express-rate-limit`, `bcryptjs`, `jsonwebtoken`, `multer`, `cloudinary`, `nodemailer` | Dual-mounted API under `/api/v1` and `/api` with unified `{ success, data, error }` JSON envelope |
| **Database** | MongoDB via Mongoose Wire Protocol driver (`mongodb` transitive) | Local dev tested against local `mongod` (`mongodb://127.0.0.1:27017/saitronics`, 17 collections) and isolated `mongodb-memory-server` (`10.1.3`) |
| **Testing** | Vitest `^2.1.8` + Supertest `^7.0.0` + `mongodb-memory-server` (Backend), ESLint + `tsc --noEmit` + Vite Build (Frontend) | **10 backend test suites / 46 tests executed and passed** after final edits |

---

## 2. Module-by-Module Technical Audit

### A. Frontend Storefront & Customer Flows (`frontend/src/`)
- **19 Pages (`frontend/src/App.tsx`):** `HomePage`, `ProductsPage`, `ProductDetailPage`, `CategoryPage`, `ComparePage`, `HelpMeChoosePage`, `CartPage`, `CheckoutPage`, `AccountPage`, `LoginPage`, `RegisterPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `MyOrdersPage`, `OrderSuccessPage`, `WishlistPage`, `ContactPage`, `AdminPage`, `NotFoundPage`.
- **Auth Boundary:** `ProtectedRoute` guards `/cart`, `/checkout`, `/account`, `/my-orders`, `/order-success`, and `/wishlist`, preserving `pendingAction` via `authRedirect.ts` cleanly. Unauthenticated browsing covers catalog, search, filters, product details, comparison, recommendations, and approved reviews.
- **Bugs Found & Fixed in Storefront:**
  - `ProductsPage.tsx` ignored `?collection=` query links from `HomePage` Featured Collections and hid API fetch failures as empty-state messages (`FIXED`).
  - `CartPage.tsx`, `CheckoutPage.tsx`, and `orderStore.ts` matched quote lines by `productId` alone, mispricing multi-variant items in the same cart, and silently swallowed quote errors (`FIXED`).
  - `CheckoutPage.tsx` kept `paymentMethod: 'pay_at_store'` after switching back from Showroom Pickup to Home Delivery and displayed hardcoded `"10 km"` labels (`FIXED`).
  - `ComparePage.tsx` failed silently on unauthenticated `"Add to Cart"` clicks (`FIXED`).
  - `MyOrdersPage.tsx` lacked `try/catch` around the async Razorpay `handler` (`FIXED`).
  - `App.tsx` + `vite.config.ts` eagerly bundled all 19 routes into an 895 kB monolith (`FIXED` to 128.83 kB initial entry via lazy loading).
- **Remaining Frontend Gaps (Low/Medium):**
  - `ContactPage.tsx` inquiry form (`handleSubmit`) is client-only state (no backend `/contact` endpoint implemented).
  - Accessibility debt across legacy modals/forms: 147 of 148 `<label>` elements lack `htmlFor`/`id` bindings; several modals lack `role="dialog"`, `aria-modal="true"`, `Escape` handlers, and focus trapping; `#858585` muted text falls slightly below 4.5:1 AA contrast on `#FFFFFF`.
  - Unused data files remain on disk (`src/data/products.ts`, `src/data/seedData.ts`, and unused exports in `src/data/productImages.ts`) plus 3 unused npm packages (`@radix-ui/react-dialog`, `@radix-ui/react-tabs`, `swiper`) and `store/syncEngine.ts` (dead cross-tab registry). Kept in place per rule against destructive file removal during audit.

### B. Admin Portal (`frontend/src/components/admin/`)
- **16 Admin Components:** `AdminLogin`, `AdminSidebar`, `AdminTopBar`, and 13 tabs/drawers (`DashboardTab`, `ProductsTab`, `ProductEditorDrawer`, `InventoryTab`, `OrdersTab`, `OrderInvoiceModal`, `CategoriesTab`, `BrandsTab`, `CouponsTab`, `CustomersTab`, `ReviewsTab`, `ReportsTab`, `RecommendationsTab`, `WebContentTab`, `StaffTab`, `SettingsTab`).
- **Role Enforcement:** Server routes (`backend/src/routes/admin.routes.ts`) strictly separate `owner`, `manager`, and `order_staff`.
- **Bugs Found & Fixed in Admin Portal:**
  - CSV formula injection + `#` URI truncation + missing role guard in `OrdersTab.tsx` and `InventoryTab.tsx` (`FIXED` via `frontend/src/lib/csv.ts`).
  - Mojibake characters (`â€¢`, `â‚¹`) in `BrandsTab.tsx` and `CouponsTab.tsx` (`FIXED`).
  - Keystroke-triggered API calls on `InventoryTab.tsx` stock & threshold inputs (`FIXED` to commit on blur/`Enter`).
  - `OrderInvoiceModal.tsx` printed full admin UI (`window.print()`) (`FIXED` to open clean server tax invoice `/orders/:id/invoice`).
  - `ProductEditorDrawer.tsx` dropped `'sale'`/`'hot'` badges on edit, sent empty `description` when omitted, and used low-contrast `text-emerald-400` (`FIXED`).
  - `SettingsTab.tsx` still displayed `"demo database backups"` / `"SMS provider"` text (`FIXED`).
- **Remaining Admin UI Gaps (Low/Medium):**
  - Several tabs (`DashboardTab`, `ProductsTab`, `CategoriesTab`, `BrandsTab`, `CouponsTab`, `WebContentTab`) still render create/edit/delete controls for `order_staff` (backend properly blocks with `403`, though hiding them cleanly improves UX; CSV export and Inventory mutation controls were gated in this audit).
  - `DashboardTab` derives KPIs client-side from capped `products` (`limit: 100`) and `orders` arrays rather than `GET /admin/reports/summary`.

### C. Backend, MongoDB & External Integrations (`backend/src/`)
- **MongoDB Audit (17 Models):**
  - Connected via standard Mongoose Wire Protocol (`mongodb://` / `mongodb+srv://`), `strictQuery: true`, and `strict: true` schema validation. **No MongoDB API key or Atlas Data API is used or needed** (details in `EXTERNAL_API_AND_CREDENTIAL_REQUIREMENTS.md`).
  - **Transactions & Concurrency:** Multi-document order creation uses atomic single-document `$inc` conditional queries + compensating rollbacks instead of replica-set multi-document ACID sessions (allows local standalone `mongod` compatibility without replica set).
  - **Fixes Applied:** Added missing compound & sparse indexes across `Order`, `Product`, `Review`, `StockAdjustment`, `NotificationLog`, and `User` (`resetTokenHash`); fixed `Order.create` stock-leak rollback, coupon limit checking/rollback, `.save()` clobbering `$inc` stock updates, and `getCustomerDetail()` full-collection scan in `adminAnalytics.service.ts`.
  - **Remaining DB Performance Note:** `listCustomerDirectory()` and `getSalesAndStockReport()` still load `User` and non-cancelled `Order` sets into memory; recommended to migrate to paginated MongoDB aggregation pipelines as volume exceeds ~5,000 orders.
- **OTP & Live SMTP Status:**
  - `otp.service.ts`, `OtpVerification.ts`, `PendingOrderConfirmation.ts`: untouched (**KNOWN PENDING / NOT VERIFIED**).
  - Live `npm --prefix backend run verify:smtp -- --send info@saitronics.in` (`smtp.titan.email:465`, SSL + `LOGIN`) failed authentication at Titan (`Invalid login: 535 5.7.8 Error: authentication failed: (reason unavailable)`) — additionally, `saitronics.in` DNS MX records resolve to GoDaddy (`smtp.secureserver.net`, preference 0), indicating Titan mailbox Third-Party Access / App Password / DNS verification is unresolved externally.

---

## 3. Observed Performance & Bundle Benchmarks (Isolated Test DB)

Measured using `backend/src/tests/phase10` isolation environment + `mongodb-memory-server` (seeded catalog, synced indexes, `apiMax: 5000`):

| Endpoint | Concurrency | Total Time | Avg | p50 | p95 | Max | Status |
|---|---:|---:|---:|---:|---:|---:|---|
| `GET /api/v1/health` | 50 | 246 ms | 173.0 ms | 174.1 ms | 186.0 ms | 191.3 ms | `200` |
| `GET /api/v1/products?limit=12&page=1` | 50 | 1014 ms | 853.9 ms | 908.7 ms | 988.3 ms | 1005.3 ms | `200` |
| `GET /api/v1/products/iphone-15-pro-max` | 50 | 705 ms | 619.1 ms | 615.9 ms | 633.1 ms | 699.0 ms | `200` |
| `GET /api/v1/cms/content` | 50 | 620 ms | 542.6 ms | 545.1 ms | 568.5 ms | 575.8 ms | `200` |
| `GET /api/v1/recommendations?budgetPreset=50k-90k&useCase=photography` | 30 | 1333 ms | 1234.4 ms | 1231.3 ms | 1271.9 ms | 1326.4 ms | `200` |

**Verified Collection Index Counts:** `products`: 18 indexes, `orders`: 11 indexes, `users`: 5 indexes.

**Frontend Production Bundle (`npm --prefix frontend run build`):**
- Initial entry `dist/assets/index-*.js`: **128.83 kB** (`33.99 kB` gzip) — down from **894.88 kB** (`225.37 kB` gzip).
- `AdminPage-*.js` (lazy route): **254.50 kB** (`45.57 kB` gzip).
- Shared vendors: `vendor-react` **163.29 kB**, `vendor-motion` **151.84 kB**, `vendor-icons` **46.82 kB**, CSS **61.97 kB**.
