/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Intro3DSplash } from './components/Intro3DSplash';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { LandingPage } from './pages/LandingPage';
import { AuthMode, AuthPage } from './pages/AuthPage';
import { PendingStatusPage } from './pages/PendingStatusPage';
import { PortalShell } from './pages/PortalShell';

function AppRouter() {
  const { firebaseUser, profile, authReady, isApproved } = useAuth();
  const [route, setRoute] = useState<'landing' | 'auth' | 'portal'>('landing');
  const [authMode, setAuthMode] = useState<AuthMode>('login');

  if (!authReady) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-[#FAF8F5] dark:bg-[#09070C] text-[#1A1419] dark:text-[#F8F5F2] flex flex-col items-center justify-center gap-3"
      >
        <div className="w-8 h-8 border-2 border-[#6D1D3A] dark:border-amber-400 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-[#5C5057] dark:text-stone-400">جاري تجهيز منصة أسرة الجامعة...</p>
      </div>
    );
  }

  // Protected portal route enforcement
  if (route === 'portal') {
    if (!firebaseUser) {
      return (
        <AuthPage
          initialMode="login"
          onBackHome={() => setRoute('landing')}
          onSuccessApproved={() => setRoute('portal')}
        />
      );
    }
    if (!profile || !isApproved) {
      return <PendingStatusPage onBackHome={() => setRoute('landing')} />;
    }
    return <PortalShell onViewLanding={() => setRoute('landing')} />;
  }

  if (route === 'auth') {
    if (firebaseUser && profile && isApproved) {
      return <PortalShell onViewLanding={() => setRoute('landing')} />;
    }
    if (firebaseUser && profile && !isApproved) {
      return <PendingStatusPage onBackHome={() => setRoute('landing')} />;
    }
    return (
      <AuthPage
        initialMode={authMode}
        onBackHome={() => setRoute('landing')}
        onSuccessApproved={() => setRoute('portal')}
      />
    );
  }

  return (
    <LandingPage
      isAuthenticated={Boolean(firebaseUser && profile)}
      onEnterPortal={() => setRoute('portal')}
      onNavigateAuth={(mode) => {
        setAuthMode(mode);
        setRoute('auth');
      }}
    />
  );
}

export default function App() {
  const [showIntro, setShowIntro] = useState(true);

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          {showIntro && <Intro3DSplash onComplete={() => setShowIntro(false)} />}
          <AppRouter />
          <OfflineIndicator />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
