import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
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
  const { login, demoLogin } = useAuth();
  const navigate = useNavigate();
  const [showDemoLogin, setShowDemoLogin] = useState(
    import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true'
  );
  const [isLocalQuickLogin, setIsLocalQuickLogin] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get('/auth/demo-status')
      .then((res) => {
        if (!active) return;
        const localQuick = Boolean(res.data?.local_quick_login);
        const demoMode = Boolean(res.data?.demo_mode);
        setIsLocalQuickLogin(localQuick && !demoMode);
        if (demoMode || localQuick) {
          setShowDemoLogin(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleQuickDemo = async (role) => {
    setError('');
    setLoading(true);
    try {
      const claims = await demoLogin(role);
      redirectByRole(claims?.role || role);
    } catch (err) {
      setError(err.response?.data?.detail || 'Quick demo sign-in is currently unavailable.');
    } finally {
      setLoading(false);
    }
  };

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

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F4F3ED] text-[#202923]">
      {/* Left Branded Forest Panel */}
      <aside className="hidden lg:flex lg:col-span-5 bg-[#142E25] text-[#F4F3ED] border-r border-[#3C5749] p-12 flex-col justify-between">
        <Link to="/" className="w-fit">
          <BillWiseLogo size={34} variant="dark" />
        </Link>

        <div className="space-y-6 max-w-md">
          <span className="inline-block px-3 py-1 rounded-md bg-[#1D392D] border border-[#3C5749] text-xs font-medium text-[#C5D5C8]">
            Subscription &amp; Billing Platform
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-[1.12]">
            Your subscriptions.{' '}
            <span className="font-handwriting text-4xl sm:text-5xl text-[#C5D5C8] block mt-1">
              Under control.
            </span>
          </h2>
          <p className="text-sm text-[#C5D5C8] leading-relaxed">
            Sign in to access automated renewals, GST-ready PDF invoices, proration math, and role-isolated financial ledgers.
          </p>

          <ul className="space-y-3 text-sm text-[#F4F3ED] pt-2">
            {[
              'Dedicated portals for Customer, Staff & Admin',
              'Calendar-safe renewals & second-level proration',
              'Append-only ledger & downloadable PDF invoices',
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#1D392D] border border-[#3C5749] text-[#C5D5C8] flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-[#A4B9AC]">BillWise Subscription &amp; Revenue Platform</p>
      </aside>

      {/* Right Form Workspace */}
      <main className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-[440px] hf-fade-in">
          {/* Mobile Brand Header */}
          <div className="lg:hidden flex items-center justify-between mb-8">
            <Link to="/">
              <BillWiseLogo size={30} variant="light" />
            </Link>
            <Link to="/pricing" className="text-xs font-semibold text-[#245B45] hover:underline">
              View pricing
            </Link>
          </div>

          <div className="hf-card p-7 sm:p-8">
            <div className="mb-6">
              <h1 className="font-display text-2xl font-semibold text-[#202923] tracking-tight">
                Sign in to BillWise
              </h1>
              <p className="mt-1 text-sm text-[#526157]">
                Access your billing workspace and account records.
              </p>
            </div>

            {error && (
              <div className="mb-5 bg-[#FBE9E6] border border-[#E5BDBA] text-[#A33C35] px-4 py-3 rounded-md text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form className="space-y-4" onSubmit={handleSubmit}>
              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-[#202923] mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#68736B]">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="hf-input w-full pl-9 pr-3 py-2 text-sm"
                    placeholder="name@company.com"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="block text-xs font-semibold text-[#202923]">
                    Password
                  </label>
                  <Link to="/forgot-password" className="text-xs font-medium text-[#245B45] hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#68736B]">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="hf-input w-full pl-9 pr-3 py-2 text-sm"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="hf-btn-primary w-full flex justify-center items-center gap-2 py-2.5 px-4 text-sm cursor-pointer mt-2"
              >
                <span>{loading ? 'Signing in...' : 'Sign in'}</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            {showDemoLogin && (
              <>
                <div className="flex items-center my-6 text-[#68736B] text-[11px] font-semibold uppercase tracking-wider">
                  <span className="flex-1 border-b border-[#DADFD8]" />
                  <span className="px-3">
                    {isLocalQuickLogin ? 'Local Quick Access' : 'Quick Demo Access'}
                  </span>
                  <span className="flex-1 border-b border-[#DADFD8]" />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleQuickDemo('customer')}
                    className="hf-btn-secondary flex items-center justify-center gap-1.5 py-2 px-2 text-xs cursor-pointer disabled:opacity-60"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-[#245B45]" />
                    <span>Customer</span>
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleQuickDemo('staff')}
                    className="hf-btn-secondary flex items-center justify-center gap-1.5 py-2 px-2 text-xs cursor-pointer disabled:opacity-60"
                  >
                    <Briefcase className="w-3.5 h-3.5 text-[#245B45]" />
                    <span>Staff</span>
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleQuickDemo('admin')}
                    className="hf-btn-secondary flex items-center justify-center gap-1.5 py-2 px-2 text-xs cursor-pointer disabled:opacity-60"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#245B45]" />
                    <span>Admin</span>
                  </button>
                </div>
                {isLocalQuickLogin ? (
                  <p className="mt-2.5 text-[11px] text-[#68736B] text-center leading-relaxed">
                    Local development mode: 1-click sign-in grants full role-based read/write access.
                  </p>
                ) : (
                  <p className="mt-2.5 text-[11px] text-[#68736B] text-center leading-relaxed">
                    Shared demo portals are read-only.{' '}
                    <Link to="/register" className="font-semibold text-[#245B45] hover:underline">
                      Create a free customer account
                    </Link>{' '}
                    for interactive billing &amp; cloud actions.
                  </p>
                )}
              </>
            )}

            <p className="mt-6 text-center text-xs sm:text-sm text-[#526157]">
              Don&apos;t have an account?{' '}
              <Link to="/register" className="font-semibold text-[#245B45] hover:underline">
                Create an account
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
