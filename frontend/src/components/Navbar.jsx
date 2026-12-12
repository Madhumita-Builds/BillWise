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

  return (
    <header
      className={`sticky top-0 z-50 backdrop-blur-xl border-b transition-colors ${
        isDark
          ? 'bg-[#071A13]/85 border-[rgba(155,231,181,0.12)] text-[#F3F5EC]'
          : 'bg-white/90 border-[#E2E8E4] text-[#171A2B]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-[72px] gap-4">
          <Link to={user ? homePath : '/'} className="shrink-0">
            <BillWiseLogo size={34} variant={isDark ? 'dark' : 'light'} />
          </Link>

          {/* Frosted-Glass Pill Center Navigation */}
          <nav
            aria-label="Primary navigation"
            className={`hidden md:flex items-center gap-1 px-2 py-1.5 rounded-2xl border backdrop-blur-md ${
              isDark
                ? 'bg-[#0D281C]/75 border-[rgba(155,231,181,0.14)] text-[#A7B9AD]'
                : 'bg-[#F4F9F6] border-[#E2E8E4] text-[#526359]'
            }`}
          >
            {isLanding ? (
              <>
                <a
                  href="#features"
                  className={`px-3.5 py-1.5 rounded-xl text-sm font-medium transition ${
                    isDark ? 'hover:text-[#9BE7B5] hover:bg-white/5' : 'hover:text-[#071A13]'
                  }`}
                >
                  Features
                </a>
                <a
                  href="#subscriptions"
                  className={`px-3.5 py-1.5 rounded-xl text-sm font-medium transition ${
                    isDark ? 'hover:text-[#9BE7B5] hover:bg-white/5' : 'hover:text-[#071A13]'
                  }`}
                >
                  Subscriptions
                </a>
                <a
                  href="#billing"
                  className={`px-3.5 py-1.5 rounded-xl text-sm font-medium transition ${
                    isDark ? 'hover:text-[#9BE7B5] hover:bg-white/5' : 'hover:text-[#071A13]'
                  }`}
                >
                  Billing
                </a>
                <a
                  href="#faq"
                  className={`px-3.5 py-1.5 rounded-xl text-sm font-medium transition ${
                    isDark ? 'hover:text-[#9BE7B5] hover:bg-white/5' : 'hover:text-[#071A13]'
                  }`}
                >
                  FAQ
                </a>
              </>
            ) : (
              user && (
                <Link
                  to={homePath}
                  className={`px-3.5 py-1.5 rounded-xl text-sm font-medium transition ${
                    isDark ? 'hover:text-[#9BE7B5] hover:bg-white/5' : 'hover:text-[#071A13]'
                  }`}
                >
                  Workspace
                </Link>
              )
            )}
            <Link
              to="/pricing"
              className={`px-3.5 py-1.5 rounded-xl text-sm font-medium transition ${
                isDark ? 'hover:text-[#9BE7B5] hover:bg-white/5' : 'hover:text-[#071A13]'
              }`}
            >
              Pricing
            </Link>
          </nav>

          {/* Right Actions */}
          <div className="hidden md:flex items-center gap-3">
            {user ? (
              <>
                <Link
                  to={homePath}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-semibold uppercase tracking-wider transition ${
                    isDark
                      ? 'bg-[#123B2A] border-[rgba(155,231,181,0.22)] text-[#9BE7B5] hover:border-[#9BE7B5]'
                      : 'bg-[#E6F7EE] border-[#35B875]/30 text-[#153D2B]'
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
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                    isDark
                      ? 'text-[#A7B9AD] hover:text-[#F3F5EC] hover:bg-white/5'
                      : 'text-[#526359] hover:text-red-600 hover:bg-red-50'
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
                  className={`px-4 py-2 rounded-full text-sm font-semibold border transition ${
                    isDark
                      ? 'border-[rgba(155,231,181,0.28)] text-[#F3F5EC] hover:border-[#9BE7B5] hover:text-[#9BE7B5]'
                      : 'border-[#E2E8E4] text-[#171A2B] hover:bg-[#E6F7EE]'
                  }`}
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="fw-btn-primary px-5 py-2 text-sm"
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
            className={`md:hidden p-2 rounded-xl border transition ${
              isDark
                ? 'border-[rgba(155,231,181,0.2)] text-[#F3F5EC] hover:bg-[#123B2A]'
                : 'border-[#E2E8E4] text-[#171A2B]'
            }`}
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className={`md:hidden border-t px-4 py-4 space-y-2 ${
            isDark
              ? 'bg-[#0D281C] border-[rgba(155,231,181,0.12)] text-[#F3F5EC]'
              : 'bg-white border-[#E2E8E4] text-[#171A2B]'
          }`}
        >
          {isLanding && (
            <>
              <a
                href="#features"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 rounded-xl text-sm font-medium hover:bg-white/5"
              >
                Features
              </a>
              <a
                href="#subscriptions"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 rounded-xl text-sm font-medium hover:bg-white/5"
              >
                Subscriptions
              </a>
              <a
                href="#billing"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 rounded-xl text-sm font-medium hover:bg-white/5"
              >
                Billing
              </a>
              <a
                href="#faq"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 rounded-xl text-sm font-medium hover:bg-white/5"
              >
                FAQ
              </a>
            </>
          )}
          <Link
            to="/pricing"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2 rounded-xl text-sm font-medium hover:bg-white/5"
          >
            Pricing
          </Link>
          <div className="pt-3 border-t border-[rgba(155,231,181,0.12)] flex flex-col gap-2">
            {user ? (
              <>
                <Link
                  to={homePath}
                  onClick={() => setMobileOpen(false)}
                  className="fw-btn-primary text-center py-2.5 text-sm"
                >
                  Open {user.role} Portal
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    logout();
                  }}
                  className="fw-btn-outline py-2.5 text-sm"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="fw-btn-outline text-center py-2.5 text-sm"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="fw-btn-primary text-center py-2.5 text-sm"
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
