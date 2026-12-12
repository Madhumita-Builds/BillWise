import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import BillWiseLogo from '../components/BillWiseLogo';
import {
  Lock,
  Mail,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  UserCheck,
  Briefcase,
  Check,
} from 'lucide-react';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const redirectByRole = (role) => {
    if (role === 'admin') navigate('/admin');
    else if (role === 'staff') navigate('/staff');
    else navigate('/dashboard');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const claims = await login(email, password);
      redirectByRole(claims?.role);
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(
        Array.isArray(detail)
          ? detail.map((d) => d.msg).join(', ')
          : detail || 'Invalid email or password.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (quickEmail, quickPassword) => {
    setEmail(quickEmail);
    setPassword(quickPassword);
    setError('');
    setLoading(true);
    try {
      const claims = await login(quickEmail, quickPassword);
      redirectByRole(claims?.role);
    } catch (err) {
      setError(err.response?.data?.detail || 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#071A13] text-[#F3F5EC]">
      {/* Left Branded Forest Panel */}
      <aside className="hidden lg:flex lg:col-span-5 bg-[#0D281C] border-r border-[rgba(155,231,181,0.12)] p-12 flex-col justify-between relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full opacity-40 blur-[120px]"
          style={{ background: 'radial-gradient(circle, #35B875 0%, transparent 70%)' }}
        />

        <Link to="/" className="relative z-10 w-fit">
          <BillWiseLogo size={36} variant="dark" />
        </Link>

        <div className="space-y-6 relative z-10 max-w-md">
          <span className="fw-badge">
            <span className="w-1.5 h-1.5 rounded-full bg-[#35B875]" />
            <span>Subscription &amp; Billing Command</span>
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-[1.12] text-[#F3F5EC]">
            Your subscriptions.{' '}
            <span className="font-handwriting text-4xl sm:text-5xl text-[#9BE7B5] block mt-1">
              Under control.
            </span>
          </h2>
          <p className="text-sm text-[#A7B9AD] leading-relaxed">
            Sign in to access automated renewals, GST-ready PDF invoices, proration math, and role-isolated financial ledgers.
          </p>

          <ul className="space-y-3 text-sm text-[#F3F5EC] pt-2">
            {[
              'Dedicated portals for Customer, Staff & Admin',
              'Calendar-safe renewals & second-level proration',
              'Append-only ledger & downloadable PDF invoices',
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#123B2A] text-[#9BE7B5] flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-[#738A7B] relative z-10">
          BillWise Subscription &amp; Revenue Platform
        </p>
      </aside>

      {/* Right Form Workspace */}
      <main className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10 relative">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[520px] h-[280px] opacity-30 blur-[120px]"
          style={{ background: 'radial-gradient(circle, #35B875 0%, transparent 72%)' }}
        />

        <div className="w-full max-w-[440px] relative z-10 bw-fade-up">
          {/* Mobile Brand Header */}
          <div className="lg:hidden flex items-center justify-between mb-8">
            <Link to="/">
              <BillWiseLogo size={32} variant="dark" />
            </Link>
            <Link to="/pricing" className="text-xs font-semibold text-[#9BE7B5] hover:underline">
              View pricing
            </Link>
          </div>

          <div className="fw-card-elevated p-7 sm:p-9">
            <div className="mb-7">
              <h1 className="font-display text-3xl font-bold text-[#F3F5EC] tracking-tight">
                Welcome{' '}
                <span className="font-handwriting text-4xl text-[#9BE7B5]">back.</span>
              </h1>
              <p className="mt-1.5 text-sm text-[#A7B9AD]">
                Your billing workspace is ready when you are.
              </p>
            </div>

            {error && (
              <div className="mb-5 bg-[#E45D70]/15 border border-[#E45D70]/35 text-[#F49AA6] px-4 py-3 rounded-xl text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form className="space-y-4" onSubmit={handleSubmit}>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#A7B9AD] mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#738A7B]">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="fw-input w-full pl-10 pr-4 py-2.5 text-sm placeholder-[#738A7B]"
                    placeholder="name@company.com"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#A7B9AD] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#738A7B]">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="fw-input w-full pl-10 pr-4 py-2.5 text-sm placeholder-[#738A7B]"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="fw-btn-primary w-full flex justify-center items-center gap-2 py-3 px-5 text-sm cursor-pointer mt-2"
              >
                <span>{loading ? 'Signing in...' : 'Sign in'}</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            <div className="flex items-center my-6 text-[#738A7B] text-[11px] font-mono-num uppercase tracking-wider">
              <span className="flex-1 border-b border-[rgba(155,231,181,0.14)]" />
              <span className="px-3">Quick Demo Access</span>
              <span className="flex-1 border-b border-[rgba(155,231,181,0.14)]" />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleQuickLogin('customer@billwise.com', 'customer123')}
                className="fw-btn-outline flex items-center justify-center gap-1.5 py-2 px-2 text-xs cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5 text-[#9BE7B5]" />
                <span>Customer</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickLogin('staff@billwise.com', 'staff123')}
                className="fw-btn-outline flex items-center justify-center gap-1.5 py-2 px-2 text-xs cursor-pointer"
              >
                <Briefcase className="w-3.5 h-3.5 text-[#9BE7B5]" />
                <span>Staff</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickLogin('admin@billwise.com', 'admin123')}
                className="fw-btn-outline flex items-center justify-center gap-1.5 py-2 px-2 text-xs cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#9BE7B5]" />
                <span>Admin</span>
              </button>
            </div>

            <p className="mt-6 text-center text-xs sm:text-sm text-[#A7B9AD]">
              Don&apos;t have an account?{' '}
              <Link to="/register" className="font-semibold text-[#9BE7B5] hover:underline">
                Create an account
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
