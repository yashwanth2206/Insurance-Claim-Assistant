import { Link } from 'react-router-dom';
import './LandingPage.css';

function LandingPage() {
  const features = [
    {
      icon: '📄',
      title: 'Policy Upload',
      description: 'Upload and parse insurance policy documents in PDF, DOCX, or TXT format with intelligent extraction.',
    },
    {
      icon: '🤖',
      title: 'AI Chat Agent',
      description: 'Converse with an AI agent that understands your policy details and answers claim-related questions.',
    },
    {
      icon: '✅',
      title: 'Eligibility Check',
      description: 'Automated rule-based evaluation to determine claim eligibility against your policy terms.',
    },
    {
      icon: '📊',
      title: 'Session Dashboard',
      description: 'Track all your claim sessions, chat history, and eligibility results in one unified dashboard.',
    },
  ];

  return (
    <div className="page landing-page">
      {/* Hero Section */}
      <section className="hero">
        <div className="container hero-content">
          <div className="hero-badge animate-in">🚀 AI-Powered Claims Processing</div>
          <h1 className="hero-title animate-in" style={{ animationDelay: '0.1s' }}>
            Insurance Claims,<br />
            <span className="gradient-text">Made Intelligent.</span>
          </h1>
          <p className="hero-subtitle animate-in" style={{ animationDelay: '0.2s' }}>
            Upload your policy, chat with our AI agent, and get instant eligibility assessments — all in one seamless platform.
          </p>
          <div className="hero-actions animate-in" style={{ animationDelay: '0.3s' }}>
            <Link to="/session" className="btn btn-primary">
              Start New Session →
            </Link>
            <Link to="/dashboard" className="btn btn-outline">
              View Dashboard
            </Link>
          </div>
        </div>
        <div className="hero-glow" />
      </section>

      {/* Features Section */}
      <section className="features">
        <div className="container">
          <div className="features-header">
            <h2 className="section-title">Powerful Features</h2>
            <p className="section-subtitle">
              Everything you need to process and evaluate insurance claims efficiently.
            </p>
          </div>
          <div className="features-grid">
            {features.map((feature, index) => (
              <div
                className="feature-card glass-card animate-in"
                key={index}
                style={{ animationDelay: `${0.1 * (index + 1)}s` }}
              >
                <div className="feature-icon">{feature.icon}</div>
                <h3 className="feature-title">{feature.title}</h3>
                <p className="feature-description">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="cta">
        <div className="container">
          <div className="cta-card glass-card">
            <h2 className="cta-title">Ready to Get Started?</h2>
            <p className="cta-text">
              Upload your first policy document and let our AI assistant guide you through the claims process.
            </p>
            <Link to="/session" className="btn btn-primary">
              Start Now →
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export default LandingPage;
