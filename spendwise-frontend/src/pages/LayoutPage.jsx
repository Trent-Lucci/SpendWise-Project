import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutGrid, ArrowLeftRight, PieChart, Lightbulb } from 'lucide-react';
import { PageContainer } from '../components/PageContainer';
import { UserAvatarMenu } from '../components/UserAvatarMenu';

const NAV_ITEMS = [
  { path: '/', label: 'Overview', icon: LayoutGrid },
  { path: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { path: '/analytics', label: 'Analytics & Budgets', icon: PieChart },
  { path: '/advice', label: 'Advice', icon: Lightbulb },
];

export const LayoutPage = ({
  username = 'User',
  onOpenSettings,
  onSignOut,
  theme = 'light',
  themeMode = 'system',
  onSelectThemeMode,
}) => {
  const navigate = useNavigate();
  const isDark = theme === 'dark';

  return (
    <div
      className={`min-h-screen flex flex-col pb-20 md:pb-0 transition-colors duration-200 ${
        isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      {/* Top Navbar */}
      <nav
        aria-label="Primary navigation"
        className={`border-b sticky top-0 z-40 shadow-2xs transition-colors duration-200 ${
          isDark
            ? 'bg-slate-900/95 border-slate-800 text-slate-100'
            : 'bg-white/95 border-slate-200 text-slate-900'
        }`}
      >
        <PageContainer className="h-16 sm:h-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 lg:gap-10 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              className={`min-h-11 px-1 text-xl sm:text-2xl font-black tracking-tight cursor-pointer inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-lg ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            >
              Spend<span className="text-teal-600 dark:text-teal-400">Wise</span>
            </button>

            <div className="hidden md:flex items-center gap-1.5">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  className={({ isActive }) =>
                    `min-h-11 px-4 py-2 rounded-full text-sm font-semibold inline-flex items-center transition-colors ${
                      isActive
                        ? isDark
                          ? 'bg-teal-500/20 text-teal-300'
                          : 'bg-teal-50 text-teal-800 ring-1 ring-teal-200'
                        : isDark
                          ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                          : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          </div>

          <UserAvatarMenu
            username={username}
            themeMode={themeMode}
            resolvedTheme={theme}
            onSelectThemeMode={onSelectThemeMode}
            onOpenSettings={onOpenSettings}
            onSignOut={onSignOut}
          />
        </PageContainer>
      </nav>

      {/* Main Page Content */}
      <main className="flex-1 w-full py-6 sm:py-8">
        <PageContainer>
          <Outlet />
        </PageContainer>
      </main>

      {/* Mobile Bottom Tab Bar (< md) */}
      <nav
        aria-label="Mobile navigation"
        className={`md:hidden fixed bottom-0 inset-x-0 z-40 border-t transition-colors ${
          isDark
            ? 'bg-slate-900/95 border-slate-800 text-slate-200'
            : 'bg-white/95 border-slate-200 text-slate-800'
        }`}
      >
        <div className="grid grid-cols-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) =>
                  `min-h-12 px-1 py-1.5 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                    isActive
                      ? isDark
                        ? 'text-teal-300 bg-teal-500/10'
                        : 'text-teal-800 bg-teal-50'
                      : isDark
                        ? 'text-slate-400 hover:text-white'
                        : 'text-slate-600 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-full">
                  {item.path === '/analytics' ? 'Analytics' : item.label}
                </span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export default LayoutPage;