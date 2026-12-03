import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Settings, LogOut } from 'lucide-react';

export const LayoutPage = ({ username = 'User', onSignOut }) => {
  const navigate = useNavigate();

  const navItems = [
    { path: '/', label: 'Overview' },
    { path: '/transactions', label: 'Transactions' },
    { path: '/analytics', label: 'Analytics & Budgets' },
    { path: '/advice', label: 'Advice' },
  ];

  const handleLogout = () => {
    if (onSignOut) {
      onSignOut();
    } else {
      localStorage.removeItem('spendwise_token');
      window.location.reload();
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans flex flex-col">
      {/* Top Navbar */}
      <nav className="bg-white border-b border-slate-200 sticky top-0 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          
          {/* Logo & Main Nav Tabs */}
          <div className="flex items-center gap-10">
            <span 
              onClick={() => navigate('/')} 
              className="text-2xl font-black text-slate-900 tracking-tight cursor-pointer"
            >
              Spend<span className="text-teal-600">Wise</span>
            </span>

            <div className="flex items-center gap-2">
              {navItems.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  className={({ isActive }) =>
                    `px-5 py-2 rounded-full text-sm font-semibold transition-all ${
                      isActive
                        ? 'bg-teal-500/15 text-teal-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          </div>

          {/* User Profile & Right Actions */}
          <div className="flex items-center gap-4">
            <span className="text-sm font-semibold text-slate-700">
              Hi, <span className="font-bold text-slate-900">{username}</span>
            </span>

            <NavLink
              to="/settings"
              className={({ isActive }) =>
                `flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
                  isActive
                    ? 'bg-slate-100 border-slate-300 text-slate-900'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`
              }
            >
              <Settings className="w-3.5 h-3.5 text-slate-500" />
              Settings
            </NavLink>

            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-500" />
              Sign Out
            </button>
          </div>

        </div>
      </nav>

      {/* Main Page Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-8">
        <Outlet />
      </main>
    </div>
  );
};