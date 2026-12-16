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
    <div className="flex flex-col justify-between h-full py-5 px-3.5 bg-[#142E25] text-[#F4F3ED] border-r border-[#3C5749]/60">
      <div>
        {/* Compact Brand + Role Header */}
        <div className="px-2 mb-6 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <Link to="/" onClick={() => setMobileOpen(false)} className="shrink-0">
              <BillWiseLogo size={30} variant="dark" />
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1.5 rounded-md text-[#C5D5C8] hover:bg-[#1D392D] hover:text-[#F4F3ED] focus-visible:outline-2 focus-visible:outline-[#C5D5C8] shrink-0"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div>
            <span className="inline-block px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase rounded bg-[#1D392D] text-[#C5D5C8] border border-[#3C5749]">
              {roleLabel} Portal
            </span>
          </div>
        </div>

        {/* Navigation Links */}
        <div className="px-2.5 mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#A4B9AC]">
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
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors cursor-pointer text-left border-l-2 focus-visible:outline-2 focus-visible:outline-[#C5D5C8] ${
                      isActive
                        ? 'bg-[#294638] border-[#C5D5C8] text-[#F4F3ED] font-semibold'
                        : 'border-transparent text-[#C5D5C8] font-medium hover:bg-[#1D392D] hover:text-[#F4F3ED]'
                    }`}
                  >
                    {Icon && (
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-[#E3EBE2]' : 'text-[#A4B9AC]'
                        }`}
                      />
                    )}
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {extraLinks.length > 0 && (
          <div className="mt-6 pt-4 border-t border-[#3C5749]/60 space-y-1">
            <div className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#A4B9AC]">
              Operations
            </div>
            {extraLinks.map((lnk) => (
              <Link
                key={lnk.to}
                to={lnk.to}
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between px-3 py-2 rounded-md text-xs font-medium text-[#C5D5C8] hover:bg-[#1D392D] hover:text-[#F4F3ED] transition-colors"
              >
                <span>{lnk.label}</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#A4B9AC]" />
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Bottom User Area: Pricing & Logout */}
      <div className="pt-4 border-t border-[#3C5749]/60 space-y-1">
        {user?.role && (
          <div className="px-3 py-2 rounded-md bg-[#1D392D] border border-[#3C5749]/70 mb-2">
            <span className="text-[10px] uppercase tracking-wider text-[#A4B9AC] block">
              Signed in role
            </span>
            <span className="text-xs font-semibold text-[#F4F3ED] capitalize">{user.role}</span>
          </div>
        )}
        <Link
          to="/pricing"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium text-[#C5D5C8] hover:bg-[#1D392D] hover:text-[#F4F3ED] transition-colors"
        >
          <CreditCard className="w-4 h-4 shrink-0 text-[#A4B9AC]" />
          <span>Plans &amp; Pricing</span>
        </Link>
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium text-[#C5D5C8] hover:bg-[#294638] hover:text-[#F4F3ED] transition-colors cursor-pointer text-left"
        >
          <LogOut className="w-4 h-4 shrink-0 text-[#A4B9AC]" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F3ED] text-[#202923] flex">
      {/* Desktop Fixed Forest Sidebar (240px) */}
      <aside className="hidden lg:block w-[240px] fixed inset-y-0 left-0 z-30">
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
            className="fixed inset-0 bg-[#142E25]/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-[240px] max-w-[85vw] h-full shadow-xl z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Warm-Neutral Operational Workspace */}
      <main className="flex-1 lg:ml-[240px] min-w-0 px-4 sm:px-6 lg:px-7 py-5 lg:py-6">
        <div className="max-w-[1480px] mx-auto space-y-5">
          {/* Clean Operational Header */}
          <header className="bg-white border border-[#DADFD8] rounded-[10px] px-5 sm:px-6 py-4 shadow-[0_1px_2px_rgba(20,46,37,0.04)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden mt-0.5 sm:mt-0 p-2 rounded-md border border-[#C4CEC5] text-[#202923] hover:bg-[#F0F2ED] transition-colors"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#202923] tracking-tight">
                  {title}
                  {accentTitle ? ` ${accentTitle}` : ''}
                </h1>
                {subtitle && (
                  <p className="text-xs sm:text-sm text-[#526157] mt-0.5">{subtitle}</p>
                )}
              </div>
            </div>
            {headerRight && (
              <div className="flex flex-wrap items-center gap-2.5">{headerRight}</div>
            )}
          </header>

          {/* Demo Mode Notice Banner */}
          {user?.isDemo && (
            <div className="bg-[#E3EBE2] border border-[#C4CEC5] rounded-lg px-4 py-2.5 text-xs text-[#202923] flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Shared Demo ({roleLabel} — Read-Only):</strong> Viewing fictional seeded records. Payments and emails are simulated; mutations and password changes are disabled.
              </span>
              <Link
                to="/register"
                className="font-semibold text-[#245B45] hover:underline shrink-0"
              >
                Create interactive customer account →
              </Link>
            </div>
          )}

          {/* Portal Content */}
          <div className="space-y-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
