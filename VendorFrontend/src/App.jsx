import React, { useState, useEffect } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./ProtectedRoute";
import LoginPage from "./pages/LoginPage";
import DashboardLayout from "./sellerComponent/DashboardLayout";
import DashboardPage from "./pages/DashboardPage";
import SettingsPage from "./pages/SettingsPage";
import ProductsPage from "./pages/ProductsPage";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfService from "./pages/TermsOfService";
import StorePage from "./pages/StorePage";
import ProductPage from "./pages/ProductPage";
import SignupPage from "./pages/SignupPage";
import HomePage from "./pages/HomePage";
import BuyerDashboard from "./buyerComponent/BuyerDashboard";
import SessionRestore from "./pages/SessionRestore";
import RefundRules from "./pages/RefundRules";
import BuyerOrdersPage from "./pages/BuyerOrdersPage";
import BuyerChatPage from "./pages/BuyerChatPage";
import SellerInboxPage from "./pages/SellerInboxPage";
import SellerChatThreadPage from "./pages/SellerChatThreadPage";
import OfflineBanner from "./buyerComponent/OfflineBanner";
import ErrorBoundary from "./sellerComponent/ErrorBoundary";
import AboutUsPage from "./pages/AboutUsPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import AcceptableUsePage from "./pages/AcceptableUsePage";
import BuyerConfirmPage from "./pages/BuyerConfirmPage";
import AdminLoginPage from "./adminComponent/AdminLoginPage";
import AdminProtectedRoute from "./AdminProtectedRoute";
import PrivacyRequestPage from "./pages/PrivacyRequestPage";
import AdminSellersPage from "./adminComponent/AdminSellersPage";
import AdminLayout from "./adminComponent/AdminLayout";
import AdminReportsPage from "./adminComponent/AdminReportsPage";
import AdminRevenuePage from "./adminComponent/AdminRevenuePage";
import AdminInsightsPage from "./adminComponent/AdminInsightsPage";
import AdminExitSurveysPage from "./adminComponent/AdminExitSurveysPage";
 import AdminPrivacyPage from "./adminComponent/AdminPrivacyPage";
import AdminDisputesPage from "./adminComponent/AdminDisputesPage";
import AdminReviewsPage from "./adminComponent/AdminReviewsPage";
import AdminDisputeDetailPage from "./adminComponent/AdminDisputeDetailPage";
import { MaintenanceOverlay } from "./sellerComponent/MaintenanceOverlay";
import { checkSystemStatus } from "./api/api";
import BankChangeConfirmPage from "./pages/BankChangeConfirmPage";
import { saveInstallPrompt } from "./utils/installPrompt";
import AdminPrivacyPage from "./adminComponent/AdminPrivacyPage";

// Sellers and buyers install two different apps. The page tells the browser which one it offers.
// These paths belong to the seller app; every other page belongs to the buyer app
const SELLER_PATHS = [
  "/dashboard", "/login", "/register", "/forgot-password", "/reset-password", "/admin",
  "/aboutus", "/privacypolicy", "/termsofservice", "/acceptableusepolicy", "/privacy-request", "/confirm-bank-change", "/refundrules",
];

const isSellerPath = (path) => path === "/" || SELLER_PATHS.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));

const MainRoutes = () => {
  const [isMaintenance, setIsMaintenance] = useState(false);
  const [loading, setLoading] = useState(true);
  const location = useLocation();

  // keeps the right app on offer when the visitor moves between pages without a reload
  useEffect(() => {
    const link = document.querySelector('link[rel="manifest"]');
    if (!link) return;

    if (!link.dataset.sellerHref) link.dataset.sellerHref = link.getAttribute("href");
    link.setAttribute("href", isSellerPath(location.pathname) ? link.dataset.sellerHref : "/buyer.webmanifest");
  }, [location.pathname]);

  // Determine if the current route is allowed during maintenance
  const currentPath = window.location.pathname;
  const isWhitelistedRoute = 
    currentPath === "/login" || 
    currentPath === "/test-store" || 
    currentPath.startsWith("/test-store/");

  useEffect(() => {
    const handleMaintenance = () => {
      setIsMaintenance(true);
    };

    window.addEventListener("maintenance_active", handleMaintenance);

    const verifyStatus = async () => {
      try {
        const res = await checkSystemStatus();
        if (res && res.isMaintenance) {
          setIsMaintenance(true);
        } else {
          setIsMaintenance(false);
        }
      } catch (err) {
        // If checkSystemStatus fails or returns 503, trigger maintenance
        if (err?.status === 503 || err?.isMaintenance) {
          setIsMaintenance(true);
        } else {
          setIsMaintenance(false);
        }
      } finally {
        setLoading(false);
      }
    };

    verifyStatus();

    return () => {
      window.removeEventListener("maintenance_active", handleMaintenance);
    };
  }, []);

  if (loading) {
    return null;
  }

  // Show Maintenance Overlay on all paths EXCEPT allowed paths (/login & /test-store)
  if (isMaintenance && !isWhitelistedRoute) {
    return <MaintenanceOverlay />;
  }

  return (
    <Routes>
      {/* Launch routes */}
      <Route path="/" element={<ErrorBoundary><HomePage /></ErrorBoundary>} />

      {/* Auth */}
      <Route path="/login" element={<ErrorBoundary><LoginPage /></ErrorBoundary>} />
      <Route path="/register" element={<ErrorBoundary><SignupPage /></ErrorBoundary>} />
      <Route path="/forgot-password" element={<ErrorBoundary><ForgotPasswordPage /></ErrorBoundary>} />
      <Route path="/reset-password/:token" element={<ErrorBoundary><ResetPasswordPage /></ErrorBoundary>} />

      {/* Public buyer routes */}  
      <Route path="/privacypolicy" element={<ErrorBoundary><PrivacyPolicy /></ErrorBoundary>} />
      <Route path="/termsofservice" element={<ErrorBoundary><TermsOfService /></ErrorBoundary>} />
      <Route path="/my-orders" element={<ErrorBoundary><BuyerDashboard /></ErrorBoundary>} />
      <Route path="/buyer/confirm/:token" element={<ErrorBoundary><BuyerConfirmPage /></ErrorBoundary>} />
      <Route path="/restore" element={<ErrorBoundary><SessionRestore /></ErrorBoundary>} />
      <Route path="/aboutus" element={<ErrorBoundary><AboutUsPage /></ErrorBoundary>} />
      <Route path="/acceptableusepolicy" element={<ErrorBoundary><AcceptableUsePage /></ErrorBoundary>} />
      <Route path="/refundrules" element={<ErrorBoundary><RefundRules /></ErrorBoundary>} />
      <Route path="/admin/login" element={<ErrorBoundary><AdminLoginPage /></ErrorBoundary>} />
      <Route path="/confirm-bank-change" element={<ErrorBoundary><BankChangeConfirmPage /></ErrorBoundary>} />

      <Route path="/privacy-request" element={<ErrorBoundary><PrivacyRequestPage /></ErrorBoundary>} />



      {/* Protected seller routes */}
      <Route path="/dashboard" element={
        <ProtectedRoute>
          <ErrorBoundary>
            <DashboardLayout>
              <DashboardPage />
            </DashboardLayout>
          </ErrorBoundary>
        </ProtectedRoute>
      } />

      <Route path="/dashboard/products" element={
        <ProtectedRoute>
          <ErrorBoundary>
            <DashboardLayout>
              <ProductsPage />
            </DashboardLayout>
          </ErrorBoundary>
        </ProtectedRoute>
      } />

      <Route path="/dashboard/settings" element={
        <ProtectedRoute>
          <ErrorBoundary>
            <DashboardLayout>
              <SettingsPage />
            </DashboardLayout>
          </ErrorBoundary>
        </ProtectedRoute>
      } />

      <Route path="/dashboard/inbox" element={
        <ProtectedRoute>
          <ErrorBoundary>
            <DashboardLayout>
              <SellerInboxPage />
            </DashboardLayout>
          </ErrorBoundary>
        </ProtectedRoute>
      } />

      <Route path="/dashboard/chat/:conversationId" element={
        <ProtectedRoute>
          <ErrorBoundary>
            <DashboardLayout hideTopbar={true}>
              <SellerChatThreadPage />
            </DashboardLayout>
          </ErrorBoundary>
        </ProtectedRoute>
      } />

      {/* Admin routes */}
      <Route path="/admin/sellers" element={
        <AdminProtectedRoute>
          <AdminLayout>
            <AdminSellersPage />
          </AdminLayout>    
        </AdminProtectedRoute>
      }/>

      <Route path="/admin/reports" element={
        <AdminProtectedRoute>
          <AdminLayout>
            <AdminReportsPage />
          </AdminLayout>
        </AdminProtectedRoute>
      }/>

      <Route path="/admin/revenue" element={
        <AdminProtectedRoute>
          <AdminLayout>
            <AdminRevenuePage />
          </AdminLayout>
        </AdminProtectedRoute>
      }/>

      <Route path="/admin/privacy" element={
  <AdminProtectedRoute>
    <AdminLayout>
      <AdminPrivacyPage />
    </AdminLayout>
  </AdminProtectedRoute>
} />

      <Route path="/admin/insights" element={
        <AdminProtectedRoute>
          <AdminLayout>
            <AdminInsightsPage/>
          </AdminLayout>
        </AdminProtectedRoute>
      }/>

      <Route path="/admin/exitsurveys" element={
        <AdminProtectedRoute>
          <AdminLayout>
            <AdminExitSurveysPage />
          </AdminLayout>
        </AdminProtectedRoute>
      }/>

        <Route path="/admin/disputes" element={
        <AdminProtectedRoute>
          <AdminLayout>
            <AdminDisputesPage />
          </AdminLayout>
        </AdminProtectedRoute>
      }/>

      <Route path="/admin/disputes/:conversationId" element={
        <AdminProtectedRoute>
          <AdminLayout>
            <AdminDisputeDetailPage />
          </AdminLayout>
        </AdminProtectedRoute>
      }/>

      <Route path="/admin/reviews" element={
        <AdminProtectedRoute>
          <AdminLayout>
            <AdminReviewsPage />
          </AdminLayout>
        </AdminProtectedRoute>
      }/>

      {/* Dynamic Buyer routes */}
      <Route path="/:slug/orders" element={<ErrorBoundary><BuyerOrdersPage /></ErrorBoundary>} />
      <Route path="/:slug/chat/:conversationId" element={<ErrorBoundary><BuyerChatPage /></ErrorBoundary>} />
      <Route path="/:slug/:productSlug" element={<ErrorBoundary><ProductPage /></ErrorBoundary>} />
      <Route path="/:slug" element={<ErrorBoundary><StorePage /></ErrorBoundary>} />
      
    </Routes>
  );
};

const App = () => {
  useEffect(() => {
    const handlePromptReady = (event) => {
      event.preventDefault();
      saveInstallPrompt(event);
    };

    window.addEventListener("beforeinstallprompt", handlePromptReady);
    return () => {
      window.removeEventListener("beforeinstallprompt", handlePromptReady);
    };
  }, []);

  return (
    <AuthProvider>
      <OfflineBanner />
      <BrowserRouter>
        <MainRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;