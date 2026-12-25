import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigationType, useParams } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import HelpMeChooseChatbot from '@/components/chat/HelpMeChooseChatbot';
import SyncProvider from '@/components/providers/SyncProvider';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { PageLoader } from '@/components/ui/Loading';
import BrandSplashScreen from '@/components/ui/BrandSplashScreen';

import HomePage from '@/pages/HomePage';
import ProductsPage from '@/pages/ProductsPage';
import LoginPage from '@/pages/LoginPage';
import RegisterPage from '@/pages/RegisterPage';
import NotFoundPage from '@/pages/NotFoundPage';

const ProductDetailPage = lazy(() => import('@/pages/ProductDetailPage'));
const CategoryPage = lazy(() => import('@/pages/CategoryPage'));
const ComparePage = lazy(() => import('@/pages/ComparePage'));
const HelpMeChoosePage = lazy(() => import('@/pages/HelpMeChoosePage'));
const CartPage = lazy(() => import('@/pages/CartPage'));
const CheckoutPage = lazy(() => import('@/pages/CheckoutPage'));
const AccountPage = lazy(() => import('@/pages/AccountPage'));
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/pages/ResetPasswordPage'));
const MyOrdersPage = lazy(() => import('@/pages/MyOrdersPage'));
const OrderSuccessPage = lazy(() => import('@/pages/OrderSuccessPage'));
const WishlistPage = lazy(() => import('@/pages/WishlistPage'));
const ContactPage = lazy(() => import('@/pages/ContactPage'));
const AboutPage = lazy(() => import('@/pages/AboutPage'));
const TermsPage = lazy(() => import('@/pages/TermsPage'));
const PrivacyPolicyPage = lazy(() => import('@/pages/PrivacyPolicyPage'));
const RefundPolicyPage = lazy(() => import('@/pages/RefundPolicyPage'));
const ShippingPolicyPage = lazy(() => import('@/pages/ShippingPolicyPage'));
const PricingDetailsPage = lazy(() => import('@/pages/PricingDetailsPage'));
const AdminPage = lazy(() => import('@/pages/AdminPage'));

function ScrollToTop() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();

  useEffect(() => {
    // Only reset scroll position when navigating to a different route path,
    // never when changing query parameters (filters/search/pagination) on the same page.
    if (navigationType !== 'POP') {
      window.scrollTo(0, 0);
    }
  }, [pathname, navigationType]);

  return null;
}

function ProductAliasRedirect() {
  const { slug } = useParams<{ slug: string }>();
  return <Navigate to={`/products/${slug || ''}`} replace />;
}

export default function App() {
  return (
    <>
      <BrandSplashScreen />
      <ScrollToTop />
      <SyncProvider>
        <Header />
        <main className="flex-1 min-w-0 w-full">
          <Suspense
            fallback={<PageLoader label="Loading Saitronics experience..." />}
          >
            <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/products" element={<ProductsPage />} />
            <Route path="/products/:slug" element={<ProductDetailPage />} />
            <Route path="/product/:slug" element={<ProductAliasRedirect />} />
            <Route path="/category/:category" element={<CategoryPage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/help-me-choose" element={<HelpMeChoosePage />} />
            <Route
              path="/cart"
              element={
                <ProtectedRoute>
                  <CartPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/checkout"
              element={
                <ProtectedRoute>
                  <CheckoutPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/account"
              element={
                <ProtectedRoute>
                  <AccountPage />
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route
              path="/my-orders"
              element={
                <ProtectedRoute>
                  <MyOrdersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/order-success"
              element={
                <ProtectedRoute>
                  <OrderSuccessPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/wishlist"
              element={
                <ProtectedRoute>
                  <WishlistPage />
                </ProtectedRoute>
              }
            />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/about-us" element={<Navigate to="/about" replace />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/contact-us" element={<Navigate to="/contact" replace />} />
            <Route path="/pricing" element={<PricingDetailsPage />} />
            <Route path="/pricing-details" element={<Navigate to="/pricing" replace />} />
            <Route path="/pricing-policy" element={<Navigate to="/pricing" replace />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/terms-and-conditions" element={<Navigate to="/terms" replace />} />
            <Route path="/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/privacy-policy" element={<Navigate to="/privacy" replace />} />
            <Route path="/refund-policy" element={<RefundPolicyPage />} />
            <Route path="/cancellation-refund-policy" element={<Navigate to="/refund-policy" replace />} />
            <Route path="/cancellation-and-refund-policy" element={<Navigate to="/refund-policy" replace />} />
            <Route path="/refund-and-cancellation-policy" element={<Navigate to="/refund-policy" replace />} />
            <Route path="/shipping-policy" element={<ShippingPolicyPage />} />
            <Route path="/shipping-and-delivery-policy" element={<Navigate to="/shipping-policy" replace />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
        <HelpMeChooseChatbot />
      </SyncProvider>
      <Toaster
        position="bottom-right"
        toastOptions={{
          duration: 3500,
          style: {
            background: '#FFFFFF',
            color: '#252525',
            border: '1px solid #E9E9E9',
            borderLeft: '4px solid #B5122A',
            borderRadius: '8px',
            padding: '12px 18px',
            fontSize: '13px',
            fontWeight: '600',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.08)',
          },
          success: {
            iconTheme: { primary: '#198754', secondary: '#FFFFFF' },
          },
          error: {
            iconTheme: { primary: '#B5122A', secondary: '#FFFFFF' },
          },
        }}
      />
    </>
  );
}
