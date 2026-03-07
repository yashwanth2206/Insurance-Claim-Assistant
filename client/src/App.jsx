import { Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import SessionPage from './pages/SessionPage';
import DashboardPage from './pages/DashboardPage';

/* ── Protected Route Wrapper ── */
function ProtectedRoute({ children }) {
  const token = localStorage.getItem('token');
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function App() {
  return (
    <div className="app">
      <Navbar />
      <main>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/session" element={<ProtectedRoute><SessionPage /></ProtectedRoute>} />
          <Route path="/session/:sessionId" element={<ProtectedRoute><SessionPage /></ProtectedRoute>} />
          <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
          {/* Backwards-compat redirects */}
          <Route path="/upload" element={<Navigate to="/session" replace />} />
          <Route path="/chat" element={<Navigate to="/session" replace />} />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}

export default App;
