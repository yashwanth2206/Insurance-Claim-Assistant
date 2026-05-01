import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import './LoginPage.css';

function LoginPage() {
  const navigate = useNavigate();
  const [isSignup, setIsSignup] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const endpoint = isSignup ? '/auth/signup' : '/auth/login';
      const payload = isSignup ? form : { email: form.email, password: form.password };
      const res = await api.post(endpoint, payload);
      const { token, _id, name, email } = res.data.data;

      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify({ _id, name, email }));

      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => {
    setIsSignup(!isSignup);
    setError('');
    setForm({ name: '', email: '', password: '' });
  };

  return (
    <div className="page login-page">
      <div className="login-container animate-in">
        {/* Left — Branding Panel */}
        <div className="login-brand">
          <div className="brand-content">
            <span className="brand-shield">🛡️</span>
            <h1>InsuranceClaim<span>Pro</span></h1>
            <p>AI-powered claim evaluation at your fingertips. Upload policies, chat with our assistant, and get instant eligibility results.</p>
            <div className="brand-features">
              <div className="brand-feature"><span>📄</span> Smart Policy Analysis</div>
              <div className="brand-feature"><span>🤖</span> AI Claim Assistant</div>
              <div className="brand-feature"><span>⚡</span> Instant Eligibility</div>
            </div>
          </div>
        </div>

        {/* Right — Form */}
        <div className="login-form-panel">
          <div className="login-form-inner">
            <h2>{isSignup ? 'Create Account' : 'Welcome Back'}</h2>
            <p className="login-subtitle">
              {isSignup
                ? 'Sign up to start evaluating your insurance claims.'
                : 'Sign in to continue to your dashboard.'}
            </p>

            {error && <div className="login-error">{error}</div>}

            <form onSubmit={handleSubmit}>
              {isSignup && (
                <div className="form-group">
                  <label htmlFor="name">Full Name</label>
                  <input
                    id="name"
                    name="name"
                    type="text"
                    placeholder="John Doe"
                    value={form.name}
                    onChange={handleChange}
                    required
                  />
                </div>
              )}

              <div className="form-group">
                <label htmlFor="email">Email Address</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="password">Password</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={handleChange}
                  required
                  minLength={6}
                />
              </div>

              <button type="submit" className="btn btn-primary login-btn" disabled={loading}>
                {loading ? (
                  <><span className="spinner" /> {isSignup ? 'Creating...' : 'Signing in...'}</>
                ) : (
                  isSignup ? 'Create Account' : 'Sign In'
                )}
              </button>
            </form>

            <p className="login-toggle">
              {isSignup ? 'Already have an account?' : "Don't have an account?"}{' '}
              <button type="button" onClick={toggleMode}>
                {isSignup ? 'Sign In' : 'Sign Up'}
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default LoginPage;
