import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import BillWiseLogo from './BillWiseLogo';
import { Shield, User, Briefcase, LogOut, Menu, X } from 'lucide-react';

export default function Navbar({ variant = 'dark' }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isDark = variant === 'dark';
  const isLanding = location.pathname === '/';

  const homePath =
    user?.role === 'admin' ? '/admin' : user?.role === 'staff' ? '/staff' : '/dashboard';

  const navLinkCls = isDark
    ? 'px-3 py-1.5 rounded-md text-sm font-medium text-[#C5D5C8] hover:text-[#F4F3ED] hover:bg-[#1D392D] transition-colors'
    : 'px-3 py-1.5 rounded-md text-sm font-medium text-[#526157] hover:text-[#202923] hover:bg-[#F0F2ED] transition-colors';

  return (
    <header
      className={`sticky top-0 z-50 border-b transition-colors ${
        isDark
          ? 'bg-[#142E25]/95 backdrop-blur-md border-[#3C5749]/70 text-[#F4F3ED]'
          : 'bg-[#F4F3ED]/95 backdrop-blur-md border-[#DADFD8] text-[#202923]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          <Link to={user ? homePath : '/'} className="shrink-0">
            <BillWiseLogo size={32} variant={isDark ? 'dark' : 'light'} />
          </Link>

          {/* Clean Navigation Links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
            {isLanding ? (
              <>
                <a href="#features" className={navLinkCls}>
                  Features
                </a>
                <a href="#subscriptions" className={navLinkCls}>
                  Lifecycle
                </a>
                <a href="#billing" className={navLinkCls}>
                  Billing
                </a>
                <a href="#faq" className={navLinkCls}>
                  FAQ
                </a>
              </>
            ) : (
              user && (
                <Link to={homePath} className={navLinkCls}>
                  Workspace
                </Link>
              )
            )}
            <Link to="/pricing" className={navLinkCls}>
              Pricing
            </Link>
          </nav>

          {/* Right Actions */}
          <div className="hidden md:flex items-center gap-2.5">
            {user ? (
              <>
                <Link
                  to={homePath}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold uppercase tracking-wider transition-colors ${
                    isDark
                      ? 'bg-[#1D392D] border-[#3C5749] text-[#E3EBE2] hover:bg-[#294638]'
                      : 'bg-[#E6F2E9] border-[#BDD9C5] text-[#236443] hover:bg-[#d8ebdd]'
                  }`}
                >
                  {user.role === 'admin' ? (
                    <Shield className="w-3.5 h-3.5" />
                  ) : user.role === 'staff' ? (
                    <Briefcase className="w-3.5 h-3.5" />
                  ) : (
                    <User className="w-3.5 h-3.5" />
                  )}
                  <span>{user.role} Portal</span>
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                    isDark
                      ? 'text-[#C5D5C8] hover:text-[#F4F3ED] hover:bg-[#1D392D]'
                      : 'text-[#526157] hover:text-[#A33C35] hover:bg-[#FBE9E6]'
                  }`}
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className={`px-3.5 py-2 rounded-md text-sm font-medium transition-colors ${
                    isDark
                      ? 'text-[#F4F3ED] hover:bg-[#1D392D]'
                      : 'text-[#202923] hover:bg-[#E3EBE2]/60'
                  }`}
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className={
                    isDark
                      ? 'hf-btn-dark-primary px-4 py-2 text-sm'
                      : 'hf-btn-primary px-4 py-2 text-sm'
                  }
                >
                  Get Started
                </Link>
              </>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className={`md:hidden p-2 rounded-md border transition-colors ${
              isDark
                ? 'border-[#3C5749] text-[#F4F3ED] hover:bg-[#1D392D]'
                : 'border-[#C4CEC5] text-[#202923] hover:bg-[#F0F2ED]'
            }`}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className={`md:hidden border-t px-4 py-4 space-y-1.5 ${
            isDark
              ? 'bg-[#1D392D] border-[#3C5749] text-[#F4F3ED]'
              : 'bg-white border-[#DADFD8] text-[#202923]'
          }`}
        >
          {isLanding && (
            <>
              <a
                href="#features"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 rounded-md text-sm font-medium hover:bg-black/10"
              >
                Features
              </a>
              <a
                href="#subscriptions"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 rounded-md text-sm font-medium hover:bg-black/10"
              >
                Lifecycle
              </a>
              <a
                href="#billing"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 rounded-md text-sm font-medium hover:bg-black/10"
              >
                Billing
              </a>
              <a
                href="#faq"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 rounded-md text-sm font-medium hover:bg-black/10"
              >
                FAQ
              </a>
            </>
          )}
          <Link
            to="/pricing"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2 rounded-md text-sm font-medium hover:bg-black/10"
          >
            Pricing
          </Link>

          <div className="pt-3 mt-2 border-t border-current/10 flex flex-col gap-2">
            {user ? (
              <>
                <Link
                  to={homePath}
                  onClick={() => setMobileOpen(false)}
                  className={
                    isDark
                      ? 'hf-btn-dark-primary text-center py-2 text-sm'
                      : 'hf-btn-primary text-center py-2 text-sm'
                  }
                >
                  Open {user.role} Portal
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    logout();
                  }}
                  className={
                    isDark
                      ? 'hf-btn-dark-outline py-2 text-sm'
                      : 'hf-btn-secondary py-2 text-sm'
                  }
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className={
                    isDark
                      ? 'hf-btn-dark-outline text-center py-2 text-sm'
                      : 'hf-btn-secondary text-center py-2 text-sm'
                  }
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className={
                    isDark
                      ? 'hf-btn-dark-primary text-center py-2 text-sm'
                      : 'hf-btn-primary text-center py-2 text-sm'
                  }
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
