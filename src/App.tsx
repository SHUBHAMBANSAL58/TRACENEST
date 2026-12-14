import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AlertTriangle, X } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RouteMetadataManager } from './components/RouteMetadataManager';
import { GeometricLoader } from './components/StatePrimitives';
import { LandingPage } from './pages/LandingPage';
import { ForgotPasswordPage, LoginPage, RegisterPage } from './pages/AuthPages';
import { NotFoundPage } from './pages/NotFoundPage';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const VaultPage = lazy(() =>
  import('./pages/VaultPage').then((m) => ({ default: m.VaultPage })),
);
const ProductFormPage = lazy(() =>
  import('./pages/ProductFormPage').then((m) => ({ default: m.ProductFormPage })),
);
const ProductDetailsPage = lazy(() =>
  import('./pages/ProductDetailsPage').then((m) => ({ default: m.ProductDetailsPage })),
);
const RecallRadarPage = lazy(() =>
  import('./pages/RecallRadarPage').then((m) => ({ default: m.RecallRadarPage })),
);
const NoticeDetailsPage = lazy(() =>
  import('./pages/NoticeDetailsPage').then((m) => ({ default: m.NoticeDetailsPage })),
);
const IntelligencePage = lazy(() =>
  import('./pages/IntelligencePage').then((m) => ({ default: m.IntelligencePage })),
);
const SafetyInsightsPage = lazy(() =>
  import('./pages/SafetyInsightsPage').then((m) => ({ default: m.SafetyInsightsPage })),
);
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const AdminCommandPage = lazy(() =>
  import('./pages/AdminCommandPage').then((m) => ({ default: m.AdminCommandPage })),
);
const TrustScanPage = lazy(() =>
  import('./pages/TrustScanPage').then((m) => ({ default: m.TrustScanPage })),
);
const WarrantyOsPage = lazy(() =>
  import('./pages/WarrantyOsPage').then((m) => ({ default: m.WarrantyOsPage })),
);
const PublicPassportPage = lazy(() =>
  import('./pages/PublicPassportPage').then((m) => ({ default: m.PublicPassportPage })),
);
const CyberPassportPage = lazy(() =>
  import('./pages/CyberPassportPage').then((m) => ({ default: m.CyberPassportPage })),
);
const RegulatoryCommandPage = lazy(() =>
  import('./pages/RegulatoryCommandPage').then((m) => ({ default: m.RegulatoryCommandPage })),
);
const EngineeringWorkbenchPage = lazy(() =>
  import('./pages/EngineeringWorkbenchPage').then((m) => ({ default: m.EngineeringWorkbenchPage })),
);
const GoogleChatPage = lazy(() =>
  import('./pages/GoogleChatPage').then((m) => ({ default: m.GoogleChatPage })),
);
const HorizonObservatoryPage = lazy(() =>
  import('./pages/HorizonObservatoryPage').then((m) => ({ default: m.HorizonObservatoryPage })),
);
const SupplyChainControlTowerPage = lazy(() =>
  import('./pages/SupplyChainControlTowerPage').then((m) => ({ default: m.SupplyChainControlTowerPage })),
);
const OmniverseCenterPage = lazy(() =>
  import('./pages/OmniverseCenterPage').then((m) => ({ default: m.OmniverseCenterPage })),
);
const TitanSingularityPage = lazy(() =>
  import('./pages/TitanSingularityPage').then((m) => ({ default: m.TitanSingularityPage })),
);
const GeoMapsPage = lazy(() =>
  import('./pages/GeoMapsPage').then((m) => ({ default: m.GeoMapsPage })),
);
const GenieWorldPage = lazy(() =>
  import('./pages/GenieWorldPage').then((m) => ({ default: m.GenieWorldPage })),
);
const SentinelGamePage = lazy(() =>
  import('./pages/SentinelGamePage').then((m) => ({ default: m.SentinelGamePage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 10_000,
    },
  },
});

function RouteFallback() {
  return (
    <div className="min-h-screen bg-[var(--tn-bg)] flex items-center justify-center">
      <GeometricLoader variant="product" label="Loading TRACENEST Module..." />
    </div>
  );
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[var(--tn-bg)] flex items-center justify-center">
        <GeometricLoader variant="product" label="Loading TRACENEST Command Workspace..." />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function RequirePrivileged({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[var(--tn-bg)] flex items-center justify-center">
        <GeometricLoader variant="product" label="Verifying operator privileges..." />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (user.role !== 'admin' && user.role !== 'reviewer') {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <MotionConfig reducedMotion="user">
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              {gmpQuotaExceeded && (
                <div
                  role="alert"
                  className="sticky top-0 z-50 px-4 py-2.5 bg-amber-500/95 text-slate-950 text-xs font-medium flex items-center justify-between gap-3 border-b border-amber-700/40"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      Google Maps Platform demo quota exceeded — please try again later or attach a billed API key.{' '}
                      <a
                        href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                        target="_blank"
                        rel="noreferrer"
                        className="underline font-semibold"
                      >
                        View Quota Guidance
                      </a>
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Dismiss Google Maps quota warning"
                    onClick={() => setGmpQuotaExceeded(false)}
                    className="p-1 rounded hover:bg-amber-600/30 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
              <BrowserRouter>
                <RouteMetadataManager />
                <Suspense fallback={<RouteFallback />}>
                  <Routes>
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/forgot-password" element={<ForgotPasswordPage />} />

                    <Route path="/radar" element={<RecallRadarPage />} />
                    <Route path="/radar/:id" element={<NoticeDetailsPage />} />
                    <Route path="/trustscan" element={<TrustScanPage />} />
                    <Route path="/passport/:shareId" element={<PublicPassportPage />} />
                    <Route path="/intelligence" element={<IntelligencePage />} />
                    <Route path="/maps" element={<GeoMapsPage />} />
                    <Route path="/worlds" element={<GenieWorldPage />} />
                    <Route path="/game" element={<SentinelGamePage />} />

                    <Route
                      path="/dashboard"
                      element={
                        <RequireAuth>
                          <DashboardPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/vault"
                      element={
                        <RequireAuth>
                          <VaultPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/vault/new"
                      element={
                        <RequireAuth>
                          <ProductFormPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/vault/:id"
                      element={
                        <RequireAuth>
                          <ProductDetailsPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/vault/:id/edit"
                      element={
                        <RequireAuth>
                          <ProductFormPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/warranty"
                      element={
                        <RequireAuth>
                          <WarrantyOsPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/cyber"
                      element={
                        <RequireAuth>
                          <CyberPassportPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/regulatory"
                      element={
                        <RequireAuth>
                          <RegulatoryCommandPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/engineering"
                      element={
                        <RequireAuth>
                          <EngineeringWorkbenchPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/horizon"
                      element={
                        <RequireAuth>
                          <HorizonObservatoryPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/supply-chain"
                      element={
                        <RequireAuth>
                          <SupplyChainControlTowerPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/omniverse"
                      element={
                        <RequireAuth>
                          <OmniverseCenterPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/titan"
                      element={
                        <RequireAuth>
                          <TitanSingularityPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/insights"
                      element={
                        <RequireAuth>
                          <SafetyInsightsPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/notifications"
                      element={
                        <RequireAuth>
                          <NotificationsPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/chat"
                      element={
                        <RequireAuth>
                          <GoogleChatPage />
                        </RequireAuth>
                      }
                    />
                    <Route
                      path="/settings"
                      element={
                        <RequireAuth>
                          <SettingsPage />
                        </RequireAuth>
                      }
                    />

                    <Route
                      path="/admin"
                      element={
                        <RequirePrivileged>
                          <AdminCommandPage />
                        </RequirePrivileged>
                      }
                    />
                    <Route
                      path="/admin/notices"
                      element={
                        <RequirePrivileged>
                          <AdminCommandPage />
                        </RequirePrivileged>
                      }
                    />
                    <Route
                      path="/admin/verification"
                      element={
                        <RequirePrivileged>
                          <AdminCommandPage />
                        </RequirePrivileged>
                      }
                    />
                    <Route
                      path="/admin/users"
                      element={
                        <RequirePrivileged>
                          <AdminCommandPage />
                        </RequirePrivileged>
                      }
                    />
                    <Route
                      path="/admin/audit-logs"
                      element={
                        <RequirePrivileged>
                          <AdminCommandPage />
                        </RequirePrivileged>
                      }
                    />

                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </AuthProvider>
          </QueryClientProvider>
        </MotionConfig>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
