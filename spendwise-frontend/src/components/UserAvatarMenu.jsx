import { useEffect, useRef, useState } from 'react';
import { Settings, LogOut, Sun, Moon, Monitor, Check } from 'lucide-react';
import { formatDisplayGreetingName, getUserInitials } from '../utils/formatMoney';

const THEME_OPTIONS = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];

export const UserAvatarMenu = ({
  username = 'User',
  themeMode = 'system',
  resolvedTheme = 'light',
  onSelectThemeMode,
  onToggleTheme,
  onOpenSettings,
  onSignOut,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const itemRefs = useRef([]);

  const displayName = formatDisplayGreetingName(username);
  const initials = getUserInitials(displayName);
  const isDark = resolvedTheme === 'dark';

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const currentIdx = itemRefs.current.indexOf(document.activeElement);
        const nextIdx = (currentIdx + 1) % itemRefs.current.length;
        itemRefs.current[nextIdx]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const currentIdx = itemRefs.current.indexOf(document.activeElement);
        const prevIdx = (currentIdx - 1 + itemRefs.current.length) % itemRefs.current.length;
        itemRefs.current[prevIdx]?.focus();
      }
    };

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleThemePick = (modeId) => {
    if (typeof onSelectThemeMode === 'function') {
      onSelectThemeMode(modeId);
    } else if (typeof onToggleTheme === 'function') {
      onToggleTheme(modeId);
    }
  };

  const handleLogoutClick = () => {
    setOpen(false);
    if (window.confirm('Are you sure you want to sign out?')) {
      onSignOut?.();
    }
  };

  return (
    <div ref={containerRef} className="relative flex items-center gap-2.5 shrink-0">
      <span
        className={`hidden sm:inline text-sm font-semibold whitespace-nowrap ${
          isDark ? 'text-slate-200' : 'text-slate-800'
        }`}
      >
        Hi, <span className="font-bold">{displayName}</span>
      </span>

      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${displayName}`}
        className={`min-h-11 min-w-11 px-2.5 rounded-full font-bold text-xs inline-flex items-center justify-center gap-1.5 border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
          isDark
            ? 'bg-teal-500/20 border-teal-400/40 text-teal-200 hover:bg-teal-500/30'
            : 'bg-teal-50 border-teal-300 text-teal-900 hover:bg-teal-100'
        }`}
      >
        <span>{initials}</span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Account and display options"
          onMouseDown={(e) => e.stopPropagation()}
          className={`absolute right-0 top-12 z-50 w-64 rounded-2xl border p-2 shadow-xl space-y-1.5 ${
            isDark
              ? 'bg-slate-900 border-slate-700 text-slate-100'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          <div className="px-3 py-2 border-b border-slate-200/80 dark:border-slate-800">
            <p className="text-xs font-bold truncate">{displayName}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">SpendWise Account</p>
          </div>

          <div className="px-2 py-1.5 space-y-1">
            <span className="block px-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Theme
            </span>
            <div className="grid grid-cols-3 gap-1">
              {THEME_OPTIONS.map((opt, idx) => {
                const Icon = opt.icon;
                const active = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    onClick={() => handleThemePick(opt.id)}
                    className={`min-h-11 px-2 rounded-xl text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 border transition-colors cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                      active
                        ? 'bg-teal-600 text-white border-teal-600'
                        : isDark
                          ? 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-800'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 pointer-events-none" />
                    <span className="inline-flex items-center gap-0.5 pointer-events-none">
                      {opt.label}
                      {active && <Check className="w-3 h-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            ref={(el) => {
              itemRefs.current[3] = el;
            }}
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onOpenSettings?.();
            }}
            className={`w-full min-h-11 px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
              isDark ? 'hover:bg-slate-800 text-slate-200' : 'hover:bg-slate-100 text-slate-800'
            }`}
          >
            <Settings className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>Settings</span>
          </button>

          <button
            ref={(el) => {
              itemRefs.current[4] = el;
            }}
            type="button"
            role="menuitem"
            onClick={handleLogoutClick}
            className={`w-full min-h-11 px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
              isDark
                ? 'hover:bg-rose-950/50 text-rose-300'
                : 'hover:bg-rose-50 text-rose-700'
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      )}
    </div>
  );
};

export default UserAvatarMenu;