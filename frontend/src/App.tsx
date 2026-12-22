import React from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from './context/ThemeContext'
import { I18nProvider } from './context/I18nContext'
import { AuthProvider, useAuth } from './context/AuthContext'
import { FarmProvider } from './context/FarmContext'

import Layout from './components/Layout'
import PageErrorBoundary from './components/PageErrorBoundary'

// Phase 4.2: each page is its own chunk, so a phone on a slow farm connection
// downloads only the screen it opens instead of the whole app.
const Dashboard = React.lazy(() => import('./pages/Dashboard'))
const CowsPage = React.lazy(() => import('./pages/CowsPage'))
const MilkEntryPage = React.lazy(() => import('./pages/MilkEntryPage'))
const MilkRecordsPage = React.lazy(() => import('./pages/MilkRecordsPage'))
const AnalyticsPage = React.lazy(() => import('./pages/AnalyticsPage'))
const SupplyPage = React.lazy(() => import('./pages/SupplyPage'))
const PaymentsPage = React.lazy(() => import('./pages/PaymentsPage'))
const ReportsPage = React.lazy(() => import('./pages/ReportsPage'))
const SettingsPage = React.lazy(() => import('./pages/SettingsPage'))
const UsersPage = React.lazy(() => import('./pages/UsersPage'))
const ForgotPasswordPage = React.lazy(() => import('./pages/ForgotPasswordPage'))
const ResetPasswordPage = React.lazy(() => import('./pages/ResetPasswordPage'))
const VerifyEmailPage = React.lazy(() => import('./pages/VerifyEmailPage'))
const AssistantPage = React.lazy(() => import('./pages/AssistantPage'))
const StorePage = React.lazy(() => import('./pages/StorePage'))
const ExpensesPage = React.lazy(() => import('./pages/ExpensesPage'))
const ExpenseInsightsPage = React.lazy(() => import('./pages/ExpenseInsightsPage'))
const AuthPage = React.lazy(() => import('./pages/AuthPage'))
const WelcomePage = React.lazy(() => import('./pages/WelcomePage'))
const PortalPage = React.lazy(() => import('./pages/PortalPage'))
const LegalPage = React.lazy(() => import('./pages/LegalPage'))

// Public site: its own chunks, so staff opening the app never download the landing code or fonts.
const PublicLayout = React.lazy(() => import('./layouts/PublicLayout'))
const LandingPage = React.lazy(() => import('./pages/LandingPage'))
// Dev-only component gallery. import.meta.env.DEV is false in production builds,
// so the route and its chunk are removed from the bundle.
const LabPage = import.meta.env.DEV ? React.lazy(() => import('./pages/LabPage')) : null

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

const PageFallback: React.FC = () => (
  <div className="glass rounded-3xl px-6 py-4 text-sm font-semibold text-neutral-700 dark:text-neutral-200 animate-pulse w-fit" role="status">
    Loading...
  </div>
)

const PublicShell: React.FC = () => (
  <PageErrorBoundary>
    <React.Suspense fallback={<PageFallback />}>
      <PublicLayout />
    </React.Suspense>
  </PageErrorBoundary>
)

const ProtectedLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="glass rounded-3xl px-6 py-4 text-sm font-semibold text-neutral-700 dark:text-neutral-200 animate-pulse">
          Verifying Ruvessan session...
        </div>
      </div>
    )
  }
  if (!user) {
    // Remember the page they asked for so login can send them back to it.
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  // Buyer accounts only ever see their own data, in the buyer portal.
  if (user.role === 'BUYER') {
    return <Navigate to="/portal" replace />
  }
  // Public Viewer accounts have no access to the farm app.
  if (user.is_self_registered) {
    return <Navigate to="/welcome" replace />
  }
  return (
    <Layout>
      <PageErrorBoundary>
        <React.Suspense fallback={<PageFallback />}>{children}</React.Suspense>
      </PageErrorBoundary>
    </Layout>
  )
}

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <I18nProvider>
          <AuthProvider>
            <FarmProvider>
              <BrowserRouter>
              <Routes>
                {/* One layout route keeps the card mounted, so switching /login <-> /register flips it */}
                <Route
                  element={
                    <PageErrorBoundary>
                      <React.Suspense fallback={<PageFallback />}>
                        <AuthPage />
                      </React.Suspense>
                    </PageErrorBoundary>
                  }
                >
                  <Route path="/login" element={null} />
                  <Route path="/register" element={null} />
                </Route>
                <Route
                  path="/forgot-password"
                  element={
                    <PageErrorBoundary>
                      <React.Suspense fallback={<PageFallback />}>
                        <ForgotPasswordPage />
                      </React.Suspense>
                    </PageErrorBoundary>
                  }
                />
                <Route
                  path="/reset-password"
                  element={
                    <PageErrorBoundary>
                      <React.Suspense fallback={<PageFallback />}>
                        <ResetPasswordPage />
                      </React.Suspense>
                    </PageErrorBoundary>
                  }
                />
                <Route
                  path="/verify-email"
                  element={
                    <PageErrorBoundary>
                      <React.Suspense fallback={<PageFallback />}>
                        <VerifyEmailPage />
                      </React.Suspense>
                    </PageErrorBoundary>
                  }
                />
                <Route
                  path="/welcome"
                  element={
                    <PageErrorBoundary>
                      <React.Suspense fallback={<PageFallback />}>
                        <WelcomePage />
                      </React.Suspense>
                    </PageErrorBoundary>
                  }
                />
                <Route
                  path="/portal"
                  element={
                    <PageErrorBoundary>
                      <React.Suspense fallback={<PageFallback />}>
                        <PortalPage />
                      </React.Suspense>
                    </PageErrorBoundary>
                  }
                />
                <Route element={<PublicShell />}>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/terms" element={<LegalPage kind="terms" />} />
                  <Route path="/privacy" element={<LegalPage kind="privacy" />} />
                  {LabPage && <Route path="/lab" element={<LabPage />} />}
                </Route>
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedLayout>
                      <Dashboard />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/cows"
                  element={
                    <ProtectedLayout>
                      <CowsPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/milk-entry"
                  element={
                    <ProtectedLayout>
                      <MilkEntryPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/records"
                  element={
                    <ProtectedLayout>
                      <MilkRecordsPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/analytics"
                  element={
                    <ProtectedLayout>
                      <AnalyticsPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/supply"
                  element={
                    <ProtectedLayout>
                      <SupplyPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/payments"
                  element={
                    <ProtectedLayout>
                      <PaymentsPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/reports"
                  element={
                    <ProtectedLayout>
                      <ReportsPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/store"
                  element={
                    <ProtectedLayout>
                      <StorePage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/expenses"
                  element={
                    <ProtectedLayout>
                      <ExpensesPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/expenses/ai"
                  element={
                    <ProtectedLayout>
                      <ExpenseInsightsPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/assistant"
                  element={
                    <ProtectedLayout>
                      <AssistantPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <ProtectedLayout>
                      <SettingsPage />
                    </ProtectedLayout>
                  }
                />
                <Route
                  path="/users"
                  element={
                    <ProtectedLayout>
                      <UsersPage />
                    </ProtectedLayout>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
              </BrowserRouter>
            </FarmProvider>
          </AuthProvider>
        </I18nProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

export default App
