import { NavLink } from 'react-router-dom';
import './Sidebar.css';

function Sidebar() {
  const menuItems = [
    { path: '/dashboard', label: 'Overview', icon: '📊' },
    { path: '/session', label: 'New Session', icon: '➕' },
  ];

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <h3 className="sidebar-title">Navigation</h3>
      </div>
      <nav className="sidebar-nav">
        {menuItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              isActive ? 'sidebar-link active' : 'sidebar-link'
            }
          >
            <span className="sidebar-icon">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}

export default Sidebar;
