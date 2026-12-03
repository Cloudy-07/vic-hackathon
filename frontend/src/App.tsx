import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { ExplorePage } from './pages/ExplorePage';
import { LandingPage } from './pages/LandingPage';

const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const BecomeMentorPage = lazy(() =>
  import('./pages/BecomeMentorPage').then((m) => ({ default: m.BecomeMentorPage }))
);
const KnowledgeGraphPage = lazy(() =>
  import('./pages/KnowledgeGraphPage').then((m) => ({ default: m.KnowledgeGraphPage }))
);
const MentorDetailPage = lazy(() =>
  import('./pages/MentorDetailPage').then((m) => ({ default: m.MentorDetailPage }))
);
const RoadmapsPage = lazy(() => import('./pages/RoadmapsPage').then((m) => ({ default: m.RoadmapsPage })));
const SessionsPage = lazy(() => import('./pages/SessionsPage').then((m) => ({ default: m.SessionsPage })));
const SosPage = lazy(() => import('./pages/SosPage').then((m) => ({ default: m.SosPage })));

const PageLoader: React.FC = () => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
    <Loader2 className="h-8 w-8 animate-spin text-primary-800" />
    <p className="text-xs font-semibold text-primary-800">Đang tải giao diện...</p>
  </div>
);

const AppRoutes: React.FC = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center gap-3">
        <Loader2 className="h-9 w-9 animate-spin text-primary-800" />
        <p className="text-xs font-semibold text-primary-800">Đang khởi động Unimentor...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/welcome" element={<LandingPage />} />
        <Route path="/login" element={<AuthPage initialMode="login" />} />
        <Route path="/register" element={<AuthPage initialMode="register" />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/welcome" element={<LandingPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route
          path="*"
          element={
            <Layout>
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route
                    path="/"
                    element={user.role === 'ADMIN' ? <Navigate to="/admin" replace /> : <ExplorePage />}
                  />
                  <Route path="/explore" element={<ExplorePage />} />
                  <Route path="/mentors/:id" element={<MentorDetailPage />} />
                  <Route path="/sos" element={<SosPage />} />
                  <Route path="/sessions" element={<SessionsPage />} />
                  <Route path="/roadmaps" element={<RoadmapsPage />} />
                  <Route path="/graph" element={<KnowledgeGraphPage />} />
                  <Route path="/become-mentor" element={<BecomeMentorPage />} />
                  <Route
                    path="*"
                    element={<Navigate to={user.role === 'ADMIN' ? '/admin' : '/'} replace />}
                  />
                </Routes>
              </Suspense>
            </Layout>
          }
        />
      </Routes>
    </Suspense>
  );
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
