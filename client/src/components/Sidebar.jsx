import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';

const navItems = [
  { to: '/dashboard',      icon: '▦',  label: 'Dashboard' },
  { to: '/session',        icon: '＋',  label: 'New Claim' },
  { to: '/fraud-reports',  icon: '⚑',  label: 'Fraud Reports' },
];

export default function Sidebar() {
  const location = useLocation();

  return (
    <aside className="hidden lg:flex flex-col w-56 shrink-0 min-h-[calc(100vh-4rem)] border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-6 px-3">
      {/* Brand */}
      <div className="px-3 mb-6">
        <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
          Navigation
        </span>
      </div>

      <nav className="flex flex-col gap-1 flex-1">
        {navItems.map(({ to, icon, label }) => {
          const isActive = location.pathname === to || location.pathname.startsWith(to + '/');
          return (
            <Link key={to} to={to}>
              <motion.div
                whileHover={{ x: 2 }}
                className={`nav-item ${isActive ? 'active' : ''}`}
              >
                <span className="text-lg leading-none">{icon}</span>
                <span>{label}</span>
                {isActive && (
                  <motion.div
                    layoutId="activePill"
                    className="ml-auto w-1.5 h-1.5 rounded-full bg-brand-500"
                  />
                )}
              </motion.div>
            </Link>
          );
        })}
      </nav>

      {/* Footer info */}
      <div className="px-3 pt-4 border-t border-slate-100 dark:border-slate-800">
        <p className="text-xs text-slate-400 dark:text-slate-600">
          AI Insurance Assistant v2.0
        </p>
      </div>
    </aside>
  );
}
