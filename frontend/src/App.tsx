import React from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from './context/ThemeContext'
import { AuthProvider, useAuth } from './context/AuthContext'
import { FarmProvider } from './context/FarmContext'

import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import CowsPage from './pages/CowsPage'
import MilkEntryPage from './pages/MilkEntryPage'
import MilkRecordsPage from './pages/MilkRecordsPage'
import AnalyticsPage from './pages/AnalyticsPage'
import SupplyPage from './pages/SupplyPage'
import PaymentsPage from './pages/PaymentsPage'
import ReportsPage from './pages/ReportsPage'
import SettingsPage from './pages/SettingsPage'
import AssistantPage from './pages/AssistantPage'
import StorePage from './pages/StorePage'
import ExpensesPage from './pages/ExpensesPage'
import ExpenseInsightsPage from './pages/ExpenseInsightsPage'
import LoginPage from './pages/LoginPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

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
  return <Layout>{children}</Layout>
}

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <FarmProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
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
