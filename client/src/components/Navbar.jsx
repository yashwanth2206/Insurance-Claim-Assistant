import { NavLink } from 'react-router-dom';
import './Navbar.css';

function Navbar() {
  return (
    <nav className="navbar">
      <div className="navbar-inner container">
        <NavLink to="/" className="navbar-brand">
          <span className="brand-icon">🛡️</span>
          <span className="brand-text">InsuranceClaim<span className="brand-accent">Pro</span></span>
        </NavLink>

        <ul className="navbar-links">
          <li>
            <NavLink to="/" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'} end>
              Home
            </NavLink>
          </li>
          <li>
            <NavLink to="/session" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
              New Session
            </NavLink>
          </li>
          <li>
            <NavLink to="/dashboard" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
              Dashboard
            </NavLink>
          </li>
        </ul>

        <div className="navbar-actions">
          <button className="btn btn-primary btn-sm">Get Started</button>
        </div>
      </div>
    </nav>
  );
}

export default Navbar;
