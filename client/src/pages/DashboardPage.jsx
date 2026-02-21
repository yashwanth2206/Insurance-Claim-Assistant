import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import api from '../services/api';
import './DashboardPage.css';

const STATUS_COLORS = {
  Eligible: 'eligible',
  'Not Eligible': 'ineligible',
  'Needs Review': 'review',
  'Insufficient Data': 'pending',
};

function DashboardPage() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchSessions = async () => {
      try {
        // Using a placeholder userId until auth is added
        const res = await api.get('/session/user/000000000000000000000000');
        setSessions(res.data.data || []);
      } catch (err) {
        // Fallback: if endpoint returns nothing, just show empty state
        setError('');
        setSessions([]);
      } finally {
        setLoading(false);
      }
    };
    fetchSessions();
  }, []);

  // Derive stats from sessions
  const totalSessions = sessions.length;
  const evaluated = sessions.filter((s) => s.ruleEvaluation?.status).length;
  const eligible = sessions.filter((s) => s.ruleEvaluation?.status === 'Eligible').length;
  const pending = sessions.filter(
    (s) => !s.ruleEvaluation?.status || s.ruleEvaluation?.status === 'Insufficient Data'
  ).length;

  const stats = [
    { label: 'Total Sessions', value: String(totalSessions), icon: '💬', color: '#6366f1' },
    { label: 'Claims Evaluated', value: String(evaluated), icon: '✅', color: '#10b981' },
    { label: 'Eligible Claims', value: String(eligible), icon: '🏆', color: '#06b6d4' },
    { label: 'Pending Review', value: String(pending), icon: '⏳', color: '#f59e0b' },
  ];

  return (
    <div className="dashboard-layout">
      <Sidebar />
      <div className="page dashboard-page">
        <div className="container">
          <div className="dashboard-header animate-in">
            <h1 className="section-title">Dashboard</h1>
            <p className="section-subtitle">Overview of your insurance claim activity.</p>
          </div>

          {/* Stats Grid */}
          <div className="stats-grid">
            {stats.map((stat, index) => (
              <div
                className="stat-card glass-card animate-in"
                key={index}
                style={{ animationDelay: `${0.1 * (index + 1)}s` }}
              >
                <div className="stat-icon" style={{ background: `${stat.color}20`, color: stat.color }}>
                  {stat.icon}
                </div>
                <div className="stat-info">
                  <p className="stat-value">{stat.value}</p>
                  <p className="stat-label">{stat.label}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Sessions Table */}
          <div className="sessions-section animate-in" style={{ animationDelay: '0.5s' }}>
            <div className="sessions-title-row">
              <h2 className="sessions-title">Recent Sessions</h2>
              <button className="btn btn-outline" onClick={() => navigate('/chat')}>
                + New Claim
              </button>
            </div>

            <div className="sessions-table glass-card">
              {loading ? (
                <div className="table-loading">
                  <span className="spinner" /> Loading sessions...
                </div>
              ) : sessions.length === 0 ? (
                <div className="table-empty">
                  <p>No sessions yet. <button className="link-btn" onClick={() => navigate('/upload')}>Upload a policy</button> to get started.</p>
                </div>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Session ID</th>
                      <th>Insurance Type</th>
                      <th>Eligibility</th>
                      <th>Confidence</th>
                      <th>Started</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((session) => {
                      const evalStatus = session.ruleEvaluation?.status;
                      const confidence = session.ruleEvaluation?.confidenceScore;
                      return (
                        <tr key={session._id} onClick={() => navigate(`/session/${session._id}`)} style={{ cursor: 'pointer' }}>
                          <td className="session-id-cell">
                            {String(session._id).slice(-8)}
                          </td>
                          <td>
                            {session.policy?.structuredMetadata?.insuranceType || '—'}
                          </td>
                          <td>
                            {evalStatus ? (
                              <span className={`eligibility-badge ${STATUS_COLORS[evalStatus] || 'pending'}`}>
                                {evalStatus}
                              </span>
                            ) : (
                              <span className="eligibility-badge pending">Pending</span>
                            )}
                          </td>
                          <td>
                            {confidence != null ? (
                              <div className="mini-bar-wrap">
                                <div className="mini-bar">
                                  <div className="mini-bar-fill" style={{ width: `${confidence * 100}%` }} />
                                </div>
                                <span>{(confidence * 100).toFixed(0)}%</span>
                              </div>
                            ) : '—'}
                          </td>
                          <td className="session-date">
                            {new Date(session.createdAt).toLocaleDateString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Charts placeholder */}
          <div className="charts-placeholder animate-in" style={{ animationDelay: '0.6s' }}>
            <div className="chart-card glass-card">
              <h3>Claims Analytics</h3>
              <div className="chart-empty">
                <span className="chart-icon">📈</span>
                <p>Analytics charts coming soon</p>
              </div>
            </div>
            <div className="chart-card glass-card">
              <h3>Eligibility Overview</h3>
              <div className="chart-empty">
                <span className="chart-icon">🎯</span>
                <p>Eligibility breakdown coming soon</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default DashboardPage;
