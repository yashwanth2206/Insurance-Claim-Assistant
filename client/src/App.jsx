import { Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import LandingPage from './pages/LandingPage';
import SessionPage from './pages/SessionPage';
import DashboardPage from './pages/DashboardPage';

function App() {
  return (
    <div className="app">
      <Navbar />
      <main>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/session" element={<SessionPage />} />
          <Route path="/session/:sessionId" element={<SessionPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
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
