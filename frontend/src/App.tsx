import React from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from './context/ThemeContext'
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
const AssistantPage = React.lazy(() => import('./pages/AssistantPage'))
const StorePage = React.lazy(() => import('./pages/StorePage'))
const ExpensesPage = React.lazy(() => import('./pages/ExpensesPage'))
const ExpenseInsightsPage = React.lazy(() => import('./pages/ExpenseInsightsPage'))
const LoginPage = React.lazy(() => import('./pages/LoginPage'))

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

const ProtectedLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading } = useAuth()
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="glass rounded-3xl px-6 py-4 text-sm font-semibold text-neutral-700 dark:text-neutral-200 animate-pulse">
          Verifying DairyTrack session...
        </div>
      </div>
    )
  }
  if (!user) {
    return <Navigate to="/login" replace />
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
        <AuthProvider>
          <FarmProvider>
            <BrowserRouter>
              <Routes>
                <Route
                  path="/login"
                  element={
                    <PageErrorBoundary>
                      <React.Suspense fallback={<PageFallback />}>
                        <LoginPage />
                      </React.Suspense>
                    </PageErrorBoundary>
                  }
                />
                <Route
                  path="/"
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
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </FarmProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

export default App
