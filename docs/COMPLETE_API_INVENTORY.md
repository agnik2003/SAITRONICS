# Complete Backend API Inventory

**Mount Prefix:** All routes below are mounted at **both** `/api/v1` and `/api` (`backend/src/app.ts:70-71`).  
**Global Middleware:** `helmet`, `cors` (`CORS_ORIGIN`), `express.json` (`1mb`, captures `rawBody`), `cookieParser`, `sanitizeRequest`, `createApiRateLimiter` (`300 req / 15m`), `csrfProtection` (exempting `/api/v1/payments/razorpay/webhook` & `/api/payments/razorpay/webhook` for non-GET/HEAD/OPTIONS requests).  
**Standard Envelope:** Success `{ success: true, data, message? }` | Error `{ success: false, error: { code, message, details? } }`.

---

## 1. System, Security & Health

| Method | Path (`/api/v1/...`) | Auth | Role | Validator | Handler | Purpose |
|---|---|---|---|---|---|---|
| `GET` | `/uploads/*` | Public | Any | Static | `express.static(LOCAL_UPLOADS_DIR)` | Serve local uploaded images |
| `GET` | `/api/v1/csrf-token` | Public | Any | None | `auth.controller.getCsrfToken` | Issue `saitronics_csrf` cookie + token |
| `GET` | `/api/v1/health` | Public | Any | None | `health.controller.getHealth` | Runtime, MongoDB state, integration flags |

---

## 2. Authentication & Customer Addresses (`/api/v1/auth/...`)

> **OTP Notice:** Registration & Login OTP endpoints rely on `otp.service.ts` (**KNOWN PENDING / NOT VERIFIED**).

| Method | Path (`/api/v1/...`) | Auth / Rate Limit | Role | Validator | Handler | Purpose |
|---|---|---|---|---|---|---|
| `GET` | `/auth/csrf-token` | Public | Any | None | `auth.controller.getCsrfToken` | Issue CSRF token |
| `GET` | `/auth/me` | `requireAuth` | Any active user | None | `auth.controller.getMe` | Return authenticated user profile & addresses |
| `POST` | `/auth/register` | `loginLimiter`, `otpLimiter` | Public | `registerSchema` | `auth.controller.register` | Initiate registration & dispatch Email OTP |
| `POST` | `/auth/register/verify-otp` | `otpLimiter` | Public | `verifyRegistrationOtpSchema` | `auth.controller.verifyRegistrationOtp` | Verify OTP, create customer, set `saitronics_token` (`201`) |
| `POST` | `/auth/login` | `loginLimiter`, `otpLimiter` | Public | `loginSchema` | `auth.controller.login` | Validate password & dispatch login Email OTP |
| `POST` | `/auth/login/request-otp` | `loginLimiter`, `otpLimiter` | Public | `requestLoginOtpSchema` | `auth.controller.requestLoginOtp` | Request passwordless customer Email OTP |
| `POST` | `/auth/login/verify-otp` | `otpLimiter` | Public | `verifyLoginOtpSchema` | `auth.controller.verifyLoginOtp` | Verify login OTP & set httpOnly JWT (`200`) |
| `POST` | `/auth/otp/resend` | `otpLimiter` | Public | `resendAuthOtpSchema` | `auth.controller.resendOtp` | Resend auth OTP obeying cooldown |
| `POST` | `/auth/logout` | Public | Any | None | `auth.controller.logout` | Increment `tokenVersion` & clear auth cookie |
| `POST` | `/auth/forgot-password` | `resetLimiter` | Public | `forgotPasswordSchema` | `auth.controller.forgotPassword` | Dispatch single-use password reset email |
| `POST` | `/auth/reset-password` | `resetLimiter` | Public | `resetPasswordSchema` | `auth.controller.resetPassword` | Verify reset token, update password, increment `tokenVersion` |
| `GET` | `/auth/addresses` | `requireAuth` | Active user | None | `auth.controller.getMyAddresses` | List saved customer delivery addresses |
| `POST` | `/auth/addresses` | `requireAuth` | Active user | `userAddressSchema` | `auth.controller.createMyAddress` | Add delivery address (max 20) (`201`) |
| `PATCH` | `/auth/addresses/:addressId` | `requireAuth` | Active user | `addressIdParamsSchema`, `updateUserAddressSchema` | `auth.controller.patchMyAddress` | Update saved address |
| `DELETE` | `/auth/addresses/:addressId` | `requireAuth` | Active user | `addressIdParamsSchema` | `auth.controller.removeMyAddress` | Delete saved address |

---

## 3. Public Catalog, CMS, Reviews & Recommendations

| Method | Path (`/api/v1/...`) | Auth | Role | Validator | Handler | Purpose |
|---|---|---|---|---|---|---|
| `GET` | `/products` | Public | Any | `listProductsQuerySchema` | `catalog.controller.getProducts` | Paginated search/filter/sort over `published` products |
| `GET` | `/products/compare` | Public | Any | `compareProductsQuerySchema` | `catalog.controller.compareProducts` | Compare 1–4 published products by `slugs` or `ids` |
| `GET` | `/products/:slug` | Public | Any | `productSlugParamsSchema` | `catalog.controller.getProductBySlug` | Published product detail + up to 4 related |
| `GET` | `/categories` | Public | Any | None | `catalog.controller.getPublicCategories` | Visible categories with product counts |
| `GET` | `/brands` | Public | Any | None | `catalog.controller.getPublicBrands` | Active brands with product counts |
| `GET` | `/cms/content` | Public | Any | None | `cms.controller.getPublicSiteContent` | Hero slides, announcement, visibility, curated sections |
| `GET` | `/cms/settings` | Public | Any | None | `cms.controller.getPublicStoreSettings` | Showroom address, coords, GST, delivery radius |
| `GET` | `/recommendations/config` | Public | Any | None | `recommendation.controller.getPublicRecommendationConfig` | Active Help Me Choose wizard steps |
| `GET` | `/recommendations` | Public | Any | `recommendationInputSchema` | `recommendation.controller.getRecommendations` | Ranked in-stock recommendations (ML or rule-based) |
| `POST` | `/recommendations` | Public (CSRF) | Any | `recommendationInputSchema` | `recommendation.controller.getRecommendations` | Same as `GET /recommendations` |
| `GET` | `/products/:slug/reviews` | Public | Any | `productSlugParamsSchema` | `review.controller.getProductReviews` | Approved reviews for published product |
| `POST` | `/products/:slug/reviews` | `requireAuth` | Active user | `productSlugParamsSchema`, `submitReviewSchema` | `review.controller.createProductReview` | Submit pending review (checks verifiedPurchase) (`201`) |

---

## 4. Authenticated Customer Shopping, Orders & Payments

| Method | Path (`/api/v1/...`) | Auth | Role / Ownership | Validator | Handler | Purpose |
|---|---|---|---|---|---|---|
| `GET` | `/checkout/config` | Public | Any | None | `shopping.controller.getConfig` | Payment toggles, Razorpay public key, GST, showroom |
| `POST` | `/cart/quote` | `requireAuth` | Active user | `cartQuoteSchema` | `shopping.controller.quoteCart` | Authoritative server subtotal, discount, GST, shipping |
| `POST` | `/coupons/validate` | `requireAuth` | Active user | `validateCouponSchema` | `shopping.controller.validateCoupon` | Validate coupon against subtotal & IST dates |
| `POST` | `/delivery/check` | `requireAuth` | Active user | `deliveryCheckSchema` | `shopping.controller.checkDelivery` | Geocode address/GPS & verify showroom radius |
| `GET` | `/cart` | `requireAuth` | Active user | None | `shopping.controller.getCart` | Fetch persisted customer cart |
| `PUT` | `/cart` | `requireAuth` | Active user | `syncCartSchema` | `shopping.controller.syncCart` | Replace persisted cart (`items[]`) |
| `DELETE` | `/cart` | `requireAuth` | Active user | None | `shopping.controller.deleteCart` | Empty persisted cart |
| `GET` | `/wishlist` | `requireAuth` | Active user | None | `shopping.controller.getWishlist` | Fetch customer wishlist |
| `POST` | `/wishlist/toggle` | `requireAuth` | Active user | `wishlistToggleSchema` | `shopping.controller.toggleWishlist` | Toggle product in wishlist |
| `DELETE` | `/wishlist` | `requireAuth` | Active user | None | `shopping.controller.deleteWishlist` | Clear wishlist |
| `POST` | `/orders/request-confirmation-otp` | `requireAuth`, `otpLimiter` | Active user | `requestOrderConfirmationSchema` | `order.controller.requestConfirmationOtp` | Quote & validate stock/radius; send order Email OTP |
| `POST` | `/orders/resend-confirmation-otp` | `requireAuth`, `otpLimiter` | Active user | `resendOrderOtpSchema` | `order.controller.resendConfirmationOtp` | Resend order confirmation OTP |
| `POST` | `/orders/confirm` | `requireAuth`, `otpLimiter` | Active user | `confirmOrderOtpSchema` | `order.controller.confirmOrder` | Verify OTP, reserve stock, create order (`201`) |
| `POST` | `/orders` | `requireAuth`, `otpLimiter` | Active user | `createOrderSchema` | `order.controller.createOrder` | Alias of `/orders/confirm` (`201`) |
| `GET` | `/orders/my` | `requireAuth` | Active user | None | `order.controller.getMyOrders` | List customer's orders |
| `GET` | `/orders/:id` | `requireAuth` | Order owner or Staff | `orderIdParamsSchema` | `order.controller.getOrderById` | Fetch single order |
| `GET` | `/orders/:id/invoice` | `requireAuth` | Order owner or Staff | `orderIdParamsSchema` | `order.controller.getOrderInvoice` | Render CSP-nonced HTML GST Tax Invoice |
| `POST` | `/orders/:id/cancel` | `requireAuth` | Order owner or Staff | `orderIdParamsSchema`, `cancelOrderSchema` | `order.controller.cancelOrder` | Cancel eligible order, restore stock & coupon usage |
| `POST` | `/orders/:id/return` | `requireAuth` | Order owner or Staff | `orderIdParamsSchema`, `returnOrderSchema` | `order.controller.returnOrder` | Submit return request for delivered order |
| `POST` | `/payments/razorpay/create-order` | `requireAuth` | Order owner or Staff | `createRazorpayOrderSchema` | `payment.controller.createRazorpayOrder` | Create/reuse Razorpay order (live or non-prod mock) (`201`) |
| `POST` | `/payments/razorpay/verify` | `requireAuth` | Order owner or Staff | `verifyRazorpayPaymentSchema` | `payment.controller.verifyRazorpayPayment` | Timing-safe HMAC verify & atomic paid claim |
| `POST` | `/payments/razorpay/fail` | `requireAuth` | Order owner or Staff | `failPaymentSchema` | `payment.controller.failPayment` | Record failure & release reserved stock |
| `POST` | `/payments/razorpay/mock-complete` | `requireAuth` | Order owner or Staff | `mockCompletePaymentSchema` | `payment.controller.completeMockPayment` | Complete simulated payment (blocked in prod/live keys) |
| `POST` | `/payments/razorpay/webhook` | Raw-body HMAC (CSRF exempt) | Razorpay | `x-razorpay-signature` + raw body | `payment.controller.razorpayWebhook` | Idempotent `payment.captured`/`order.paid`/`payment.failed` |

---

## 5. Admin & Staff Portal (`/api/v1/admin/...`)

| Method | Path (`/api/v1/admin/...`) | Auth | Allowed Roles | Validator | Handler | Purpose |
|---|---|---|---|---|---|---|
| `POST` | `/auth/login` | `loginLimiter` | `owner`, `manager`, `order_staff` | `loginSchema` | `auth.controller.adminLogin` | Staff password login |
| `POST` | `/auth/logout` | Public | Any | None | `auth.controller.logout` | Revoke JWT `tokenVersion` & clear cookie |
| `GET` | `/staff` | `requireAuth` | `owner` | None | `staff.controller.getStaff` | List all staff accounts |
| `POST` | `/staff` | `requireAuth` | `owner` | `createStaffSchema` | `staff.controller.createStaff` | Create `manager` / `order_staff` (`201`) |
| `PATCH` | `/staff/:id` | `requireAuth` | `owner` | `staffIdParamsSchema`, `updateStaffSchema` | `staff.controller.updateStaff` | Update role / active flag / profile |
| `GET` | `/products` | `requireAuth` | `owner`, `manager`, `order_staff` | `listProductsQuerySchema` | `catalog.controller.getAdminProducts` | List all products (`published`/`draft`/`archived`) |
| `POST` | `/products` | `requireAuth` | `owner`, `manager` | `createProductSchema` | `catalog.controller.createAdminProduct` | Create product (`201`) |
| `PATCH` | `/products/bulk-status` | `requireAuth` | `owner`, `manager` | `bulkProductStatusSchema` | `catalog.controller.bulkProductStatus` | Bulk publish/draft/archive |
| `POST` | `/products/bulk-delete` | `requireAuth` | `owner`, `manager` | `bulkDeleteProductsSchema` | `catalog.controller.bulkDeleteProducts` | Bulk delete products |
| `PATCH` | `/products/:id` | `requireAuth` | `owner`, `manager` | `productIdParamsSchema`, `updateProductSchema` | `catalog.controller.updateAdminProduct` | Update product |
| `DELETE` | `/products/:id` | `requireAuth` | `owner`, `manager` | `productIdParamsSchema` | `catalog.controller.deleteAdminProduct` | Delete product |
| `POST` | `/products/:id/duplicate` | `requireAuth` | `owner`, `manager` | `productIdParamsSchema` | `catalog.controller.duplicateAdminProduct` | Clone product as draft (`201`) |
| `POST` | `/products/:id/adjust-stock` | `requireAuth` | `owner`, `manager` | `productIdParamsSchema`, `adjustStockSchema` | `catalog.controller.adjustAdminStock` | Atomic stock adjustment + audit log |
| `GET` | `/inventory/alerts` | `requireAuth` | `owner`, `manager`, `order_staff` | None | `catalog.controller.getLowStockAlerts` | Published items <= lowStockThreshold |
| `GET` | `/inventory/adjustments` | `requireAuth` | `owner`, `manager`, `order_staff` | `stockAdjustmentsQuerySchema` | `catalog.controller.getStockAdjustments` | Recent stock adjustment audit logs |
| `GET` | `/categories` | `requireAuth` | `owner`, `manager`, `order_staff` | None | `catalog.controller.getAdminCategories` | List all categories |
| `POST` | `/categories` | `requireAuth` | `owner`, `manager` | `createCategorySchema` | `catalog.controller.createAdminCategory` | Create category (`201`) |
| `PATCH` | `/categories/:id` | `requireAuth` | `owner`, `manager` | `productIdParamsSchema`, `updateCategorySchema` | `catalog.controller.updateAdminCategory` | Update category |
| `DELETE` | `/categories/:id` | `requireAuth` | `owner`, `manager` | `productIdParamsSchema` | `catalog.controller.deleteAdminCategory` | Delete unused category |
| `GET` | `/brands` | `requireAuth` | `owner`, `manager`, `order_staff` | None | `catalog.controller.getAdminBrands` | List all brands |
| `POST` | `/brands` | `requireAuth` | `owner`, `manager` | `createBrandSchema` | `catalog.controller.createAdminBrand` | Create brand (`201`) |
| `PATCH` | `/brands/:id` | `requireAuth` | `owner`, `manager` | `productIdParamsSchema`, `updateBrandSchema` | `catalog.controller.updateAdminBrand` | Update brand |
| `DELETE` | `/brands/:id` | `requireAuth` | `owner`, `manager` | `productIdParamsSchema` | `catalog.controller.deleteAdminBrand` | Delete unused brand |
| `POST` | `/uploads/image` | `requireAuth` | `owner`, `manager` | `imageUploadMiddleware.single('image')` | `upload.controller.uploadImage` | Upload JPEG/PNG/WebP image (`201`) |
| `GET` | `/cms/content` | `requireAuth` | `owner`, `manager`, `order_staff` | None | `cms.controller.getPublicSiteContent` | Read CMS content |
| `PATCH` | `/cms/content` | `requireAuth` | `owner`, `manager` | `updateSiteContentSchema` | `cms.controller.updateSiteContent` | Update CMS sections |
| `PATCH` | `/cms/announcement` | `requireAuth` | `owner`, `manager` | `announcementBarSchema` | `cms.controller.updateAnnouncementBar` | Update announcement bar |
| `PATCH` | `/cms/visibility` | `requireAuth` | `owner`, `manager` | `sectionsVisibilitySchema` | `cms.controller.updateSectionsVisibility` | Toggle section visibility |
| `POST` | `/cms/hero-slides` | `requireAuth` | `owner`, `manager` | `heroSlideSchema` | `cms.controller.createHeroSlide` | Add hero slide (`201`) |
| `PATCH` | `/cms/hero-slides/reorder` | `requireAuth` | `owner`, `manager` | `reorderHeroSlidesSchema` | `cms.controller.reorderHeroSlides` | Reorder hero slides |
| `PATCH` | `/cms/hero-slides/:id` | `requireAuth` | `owner`, `manager` | `heroSlideIdParamsSchema`, `updateHeroSlideSchema` | `cms.controller.updateHeroSlide` | Update hero slide |
| `DELETE` | `/cms/hero-slides/:id` | `requireAuth` | `owner`, `manager` | `heroSlideIdParamsSchema` | `cms.controller.deleteHeroSlide` | Delete hero slide (min 1 retained) |
| `PATCH` | `/cms/collections/:id` | `requireAuth` | `owner`, `manager` | `heroSlideIdParamsSchema`, `featuredCollectionSchema` | `cms.controller.updateFeaturedCollection` | Update featured collection |
| `POST` | `/cms/reset` | `requireAuth` | `owner`, `manager` | `resetCmsSectionSchema` | `cms.controller.resetCmsContent` | Reset CMS content to defaults |
| `GET` | `/settings` | `requireAuth` | `owner`, `manager`, `order_staff` | None | `cms.controller.getPublicStoreSettings` | Read showroom & GST settings |
| `PATCH` | `/settings` | `requireAuth` | `owner`, `manager` | `updateStoreSettingsSchema` | `cms.controller.updateStoreSettings` | Update showroom & GST settings |
| `GET` | `/orders` | `requireAuth` | `owner`, `manager`, `order_staff` | `adminOrdersQuerySchema` | `order.controller.getAdminOrders` | List up to 200 orders |
| `PATCH` | `/orders/:id/status` | `requireAuth` | `owner`, `manager`, `order_staff` *(refunds: `owner`/`manager` only)* | `orderIdParamsSchema`, `adminUpdateOrderStatusSchema` | `order.controller.updateAdminOrderStatus` | Progress status & restore stock on cancel/return/refund |
| `PATCH` | `/orders/:id` | `requireAuth` | `owner`, `manager`, `order_staff` | `orderIdParamsSchema`, `adminUpdateOrderMetaSchema` | `order.controller.updateAdminOrderMeta` | Update courier/tracking/notes/markRead |
| `GET` | `/orders/:id/invoice` | `requireAuth` | `owner`, `manager`, `order_staff` | `orderIdParamsSchema` | `order.controller.getOrderInvoice` | CSP-nonced HTML Tax Invoice |
| `GET` | `/orders/:id/packing-slip` | `requireAuth` | `owner`, `manager`, `order_staff` | `orderIdParamsSchema` | `order.controller.getAdminOrderPackingSlip` | CSP-nonced HTML Packing Slip |
| `PATCH` | `/delivery-requests/:id` | `requireAuth` | `owner`, `manager` | `orderIdParamsSchema`, `deliveryApprovalBodySchema` | `staff.controller.decideDeliveryApproval` | Approve/reject out-of-radius delivery |
| `GET` | `/reviews` | `requireAuth` | `owner`, `manager`, `order_staff` | `adminReviewsQuerySchema` | `review.controller.getAdminReviews` | List reviews + stats |
| `POST` | `/reviews` | `requireAuth` | `owner`, `manager` | `adminCreateReviewSchema` | `review.controller.postAdminReview` | Create admin review (`201`) |
| `PATCH` | `/reviews/:id/status` | `requireAuth` | `owner`, `manager` | `reviewIdParamsSchema`, `moderateReviewSchema` | `review.controller.patchReviewStatus` | Approve/hide review & recalculate product rating |
| `DELETE` | `/reviews/:id` | `requireAuth` | `owner`, `manager` | `reviewIdParamsSchema` | `review.controller.removeReview` | Delete review & recalculate rating |
| `GET` | `/coupons` | `requireAuth` | `owner`, `manager`, `order_staff` | None | `shopping.controller.getAdminCoupons` | List coupons |
| `POST` | `/coupons` | `requireAuth` | `owner`, `manager` | `createCouponSchema` | `shopping.controller.createAdminCoupon` | Create coupon (`201`) |
| `PATCH` | `/coupons/:id` | `requireAuth` | `owner`, `manager` | `orderIdParamsSchema`, `updateCouponSchema` | `shopping.controller.updateAdminCoupon` | Update coupon |
| `DELETE` | `/coupons/:id` | `requireAuth` | `owner`, `manager` | `orderIdParamsSchema` | `shopping.controller.deleteAdminCoupon` | Delete coupon |
| `GET` | `/customers` | `requireAuth` | `owner`, `manager`, `order_staff` | `adminCustomersQuerySchema` | `analytics.controller.getAdminCustomers` | Customer directory |
| `GET` | `/customers/export` | `requireAuth` | `owner`, `manager` | None | `staff.controller.exportCustomersCsv` | Formula-safe Customer CSV export |
| `GET` | `/customers/:id` | `requireAuth` | `owner`, `manager`, `order_staff` | `adminCustomerIdParamsSchema` | `analytics.controller.getAdminCustomerDetail` | Customer profile & order history |
| `GET` | `/reports/summary` | `requireAuth` | `owner`, `manager`, `order_staff` | None | `analytics.controller.getAdminReportsSummary` | Sales & stock analytics report |
| `GET` | `/reports/sales/export` | `requireAuth` | `owner`, `manager` | None | `analytics.controller.exportSalesReportCsv` | Formula-safe Sales CSV export |
| `GET` | `/reports/stock/export` | `requireAuth` | `owner`, `manager` | None | `analytics.controller.exportStockReportCsv` | Formula-safe Stock CSV export |
| `GET` | `/recommendations/config` | `requireAuth` | `owner`, `manager`, `order_staff` | None | `recommendation.controller.getAdminRecommendationConfig` | Read Help Me Choose config |
| `PATCH` | `/recommendations/config` | `requireAuth` | `owner`, `manager` | `updateRecommendationConfigSchema` | `recommendation.controller.updateAdminRecommendationConfig` | Update weights, questions & ML timeout |
| `POST` | `/recommendations/reset` | `requireAuth` | `owner`, `manager` | None | `recommendation.controller.resetAdminRecommendationConfig` | Reset recommendation config |
| `GET` | `/notifications/status` | `requireAuth` | `owner`, `manager` | None | `notification.controller.getAdminNotificationStatus` | Live SMTP verify + last 50 notification logs |
