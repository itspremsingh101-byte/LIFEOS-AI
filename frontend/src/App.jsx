import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { AppLayout } from './layouts/AppLayout.jsx';

import LandingPage from './pages/LandingPage.jsx';
import AuthPage from './pages/AuthPage.jsx';
import OnboardingPage from './pages/OnboardingPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import AgentWorkspacePage from './pages/AgentWorkspacePage.jsx';
import MemoryPage from './pages/MemoryPage.jsx';
import GoalsPage from './pages/GoalsPage.jsx';
import PlannerPage from './pages/PlannerPage.jsx';
import ProgressPage from './pages/ProgressPage.jsx';
import AgentActivityPage from './pages/AgentActivityPage.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route
              path="/onboarding"
              element={
                <ProtectedRoute allowUnboarded>
                  <OnboardingPage />
                </ProtectedRoute>
              }
            />
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/agent" element={<AgentWorkspacePage />} />
              <Route path="/goals" element={<GoalsPage />} />
              <Route path="/planner" element={<PlannerPage />} />
              <Route path="/memory" element={<MemoryPage />} />
              <Route path="/progress" element={<ProgressPage />} />
              <Route path="/activity" element={<AgentActivityPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
