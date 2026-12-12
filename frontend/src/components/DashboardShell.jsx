import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import BillWiseLogo from './BillWiseLogo';
import { Menu, X, LogOut, CreditCard, ExternalLink } from 'lucide-react';

export default function DashboardShell({
  roleLabel,
  title,
  accentTitle,
  subtitle,
  headerRight,
  navItems,
  activeTab,
  onTabChange,
  extraLinks = [],
  children,
}) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (id) => {
    onTabChange(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full py-6 px-4 bg-[#0D281C] text-[#F3F5EC] border-r border-[rgba(155,231,181,0.12)]">
      <div>
        {/* Brand + Role Pill */}
        <div className="flex items-center justify-between px-2 mb-8">
          <div className="flex items-center gap-2.5">
            <Link to="/" onClick={() => setMobileOpen(false)}>
              <BillWiseLogo size={32} variant="dark" />
            </Link>
            <span className="px-2 py-0.5 text-[10px] font-mono-num font-semibold tracking-wider uppercase rounded-full bg-[#123B2A] text-[#9BE7B5] border border-[rgba(155,231,181,0.22)]">
              {roleLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-[#A7B9AD] hover:bg-[#123B2A] hover:text-[#F3F5EC]"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <div className="px-2 mb-2 text-[10px] font-mono-num uppercase tracking-widest text-[#738A7B]">
          Workspace
        </div>
        <nav aria-label="Dashboard navigation">
          <ul className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-all cursor-pointer text-left ${
                      isActive
                        ? 'bg-[#35B875] text-[#071A13] font-semibold shadow-[0_8px_22px_-6px_rgba(53,184,117,0.55)]'
                        : 'text-[#A7B9AD] font-medium hover:bg-[#123B2A] hover:text-[#F3F5EC]'
                    }`}
                  >
                    {Icon && <Icon className="w-4 h-4 shrink-0" />}
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {extraLinks.length > 0 && (
          <div className="mt-6 pt-5 border-t border-[rgba(155,231,181,0.12)] space-y-1">
            <div className="px-2 mb-1.5 text-[10px] font-mono-num uppercase tracking-widest text-[#738A7B]">
              Operations
            </div>
            {extraLinks.map((lnk) => (
              <Link
                key={lnk.to}
                to={lnk.to}
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-medium text-[#A7B9AD] hover:bg-[#123B2A] hover:text-[#9BE7B5] transition"
              >
                <span>{lnk.label}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Bottom User Area: Pricing & Logout */}
      <div className="pt-4 border-t border-[rgba(155,231,181,0.12)] space-y-1.5">
        {user?.role && (
          <div className="px-3.5 py-2 rounded-xl bg-[#071A13]/70 border border-[rgba(155,231,181,0.1)] mb-2">
            <span className="text-[10px] font-mono-num uppercase tracking-wider text-[#738A7B] block">
              Signed in role
            </span>
            <span className="text-xs font-semibold text-[#9BE7B5] uppercase">{user.role}</span>
          </div>
        )}
        <Link
          to="/pricing"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#A7B9AD] hover:bg-[#123B2A] hover:text-[#F3F5EC] transition"
        >
          <CreditCard className="w-4 h-4 shrink-0" />
          <span>Plans &amp; Pricing</span>
        </Link>
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#A7B9AD] hover:bg-[#E45D70]/15 hover:text-[#F49AA6] transition cursor-pointer text-left"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#071A13] text-[#F3F5EC] relative flex">
      {/* Subtle Top Emerald Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-[260px] right-0 h-72 opacity-35 blur-[120px] z-0"
        style={{ background: 'radial-gradient(ellipse at 50% 0%, #1E6144 0%, transparent 75%)' }}
      />

      {/* Desktop Fixed Forest Sidebar (260px) */}
      <aside className="hidden lg:block w-[260px] fixed inset-y-0 left-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-In Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Sidebar navigation"
        >
          <div
            className="fixed inset-0 bg-[#071A13]/80 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-[260px] max-w-[85vw] h-full shadow-2xl z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Forest Workspace */}
      <main className="relative z-10 flex-1 lg:ml-[260px] min-w-0 px-4 sm:px-6 lg:px-10 py-6 lg:py-8">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Header Surface */}
          <header className="bg-[#123B2A] border border-[rgba(155,231,181,0.18)] rounded-[20px] px-5 sm:px-7 py-5 shadow-[var(--fw-shadow-card)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden mt-0.5 sm:mt-0 p-2 rounded-xl border border-[rgba(155,231,181,0.2)] text-[#F3F5EC] hover:bg-[#153D2B] hover:text-[#9BE7B5] transition"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F5EC] tracking-tight">
                  {title}{' '}
                  {accentTitle && (
                    <span className="font-handwriting text-3xl sm:text-4xl text-[#9BE7B5] font-bold ml-1">
                      {accentTitle}
                    </span>
                  )}
                </h1>
                {subtitle && <p className="text-xs sm:text-sm text-[#A7B9AD] mt-0.5">{subtitle}</p>}
              </div>
            </div>
            {headerRight && <div className="flex flex-wrap items-center gap-2.5">{headerRight}</div>}
          </header>

          {/* Portal Content */}
          <div className="space-y-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
