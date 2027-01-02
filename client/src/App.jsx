import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary, Skeleton } from './components/CommonUI';
import Navbar from './components/Navbar';

const LandingPage = lazy(() => import('./pages/public/LandingPage'));
const LoginPage = lazy(() => import('./pages/public/LoginPage'));
const SignupPage = lazy(() => import('./pages/public/SignupPage'));
const MentorSignupPage = lazy(() => import('./pages/public/MentorSignupPage'));
const NotFoundPage = lazy(() => import('./pages/public/NotFoundPage'));

const FounderApplicationPage = lazy(() => import('./pages/founder/FounderApplicationPage'));
const FounderStartupPage = lazy(() => import('./pages/founder/FounderStartupPage'));
const MentorDashboardPage = lazy(() => import('./pages/mentor/MentorDashboardPage'));

const AdminCohortsPage = lazy(() => import('./pages/admin/AdminCohortsPage'));
const AdminApplicationsPage = lazy(() => import('./pages/admin/AdminApplicationsPage'));
const AdminStartupDetailPage = lazy(() => import('./pages/admin/AdminStartupDetailPage'));
const AdminAnalyticsPage = lazy(() => import('./pages/admin/AdminAnalyticsPage'));
const AdminImportPage = lazy(() => import('./pages/admin/AdminImportPage'));
const AdminAllocationPage = lazy(() => import('./pages/admin/AdminAllocationPage'));
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage'));
const AdminAuditPage = lazy(() => import('./pages/admin/AdminAuditPage'));
const AccountSettingsPage = lazy(() => import('./pages/settings/AccountSettingsPage'));
const FinancialCalculatorPage = lazy(() => import('./pages/tools/FinancialCalculatorPage'));
const OpportunitiesPage = lazy(() => import('./pages/opportunities/OpportunitiesPage'));

export function RoleGuard({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <main className="container">
        <Skeleton rows={4} />
      </main>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

export function AppRoutes() {
  return (
    <>
      <Navbar />
      <Suspense
        fallback={
          <main className="container">
            <Skeleton rows={5} />
          </main>
        }
      >
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/signup-mentor" element={<MentorSignupPage />} />

          <Route
            path="/founder/apply"
            element={
              <RoleGuard roles={['founder']}>
                <FounderApplicationPage />
              </RoleGuard>
            }
          />
          <Route
            path="/founder/startup"
            element={
              <RoleGuard roles={['founder']}>
                <FounderStartupPage />
              </RoleGuard>
            }
          />

          <Route
            path="/mentor"
            element={
              <RoleGuard roles={['mentor']}>
                <MentorDashboardPage />
              </RoleGuard>
            }
          />

          <Route
            path="/admin/cohorts"
            element={
              <RoleGuard roles={['admin']}>
                <AdminCohortsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/applications"
            element={
              <RoleGuard roles={['admin']}>
                <AdminApplicationsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/startups/:id"
            element={
              <RoleGuard roles={['admin']}>
                <AdminStartupDetailPage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/analytics"
            element={
              <RoleGuard roles={['admin']}>
                <AdminAnalyticsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/import"
            element={
              <RoleGuard roles={['admin']}>
                <AdminImportPage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/allocation"
            element={
              <RoleGuard roles={['admin']}>
                <AdminAllocationPage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/reports"
            element={
              <RoleGuard roles={['admin']}>
                <AdminReportsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/audit"
            element={
              <RoleGuard roles={['admin']}>
                <AdminAuditPage />
              </RoleGuard>
            }
          />

          <Route
            path="/settings"
            element={
              <RoleGuard roles={['founder', 'mentor', 'admin']}>
                <AccountSettingsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/calculator"
            element={
              <RoleGuard roles={['founder', 'mentor', 'admin']}>
                <FinancialCalculatorPage />
              </RoleGuard>
            }
          />
          <Route
            path="/opportunities"
            element={
              <RoleGuard roles={['founder', 'mentor', 'admin']}>
                <OpportunitiesPage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/opportunities"
            element={
              <RoleGuard roles={['admin']}>
                <OpportunitiesPage />
              </RoleGuard>
            }
          />

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
