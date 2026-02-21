import './Footer.css';

function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner container">
        <div className="footer-brand">
          <span className="brand-icon">🛡️</span>
          <span>InsuranceClaim<span className="brand-accent">Pro</span></span>
        </div>
        <p className="footer-text">
          AI-powered Insurance Claim Assistant — Making claims simpler and smarter.
        </p>
        <div className="footer-bottom">
          <span className="footer-copy">&copy; {new Date().getFullYear()} InsuranceClaimPro. All rights reserved.</span>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
