import { Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import SessionPage from './pages/SessionPage';
import DashboardPage from './pages/DashboardPage';
import FraudReportPage from './pages/FraudReportPage';

function ProtectedRoute({ children }) {
  const token = localStorage.getItem('token');
  if (!token) return <Navigate to="/login" replace />;
  return children;
}

function App() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors duration-200">
      <Navbar />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/session" element={<ProtectedRoute><SessionPage /></ProtectedRoute>} />
        <Route path="/session/:sessionId" element={<ProtectedRoute><SessionPage /></ProtectedRoute>} />
        <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
        <Route path="/fraud-reports" element={<ProtectedRoute><FraudReportPage /></ProtectedRoute>} />
        <Route path="/upload" element={<Navigate to="/session" replace />} />
        <Route path="/chat" element={<Navigate to="/session" replace />} />
      </Routes>
    </div>
  );
}

export default App;
