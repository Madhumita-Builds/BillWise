import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import BillWiseLogo from '../components/BillWiseLogo';
import { Lock, Mail, User, AlertCircle, ArrowRight, Check } from 'lucide-react';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await register(name, email, password);
      navigate('/dashboard');
    } catch (err) {
      const detail = err.response?.data?.detail;
      const msg = Array.isArray(detail)
        ? detail.map((d) => d.msg || JSON.stringify(d)).join(', ')
        : detail || 'Registration failed.';
      setError(msg);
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
            Customer Onboarding
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-[1.12]">
            Build a clearer picture of your{' '}
            <span className="font-handwriting text-4xl sm:text-5xl text-[#C5D5C8]">
              revenue.
            </span>
          </h2>
          <p className="text-sm text-[#C5D5C8] leading-relaxed">
            Create your BillWise account and bring your subscription operations together—with transparent plans, coupons, GST invoices, and ledger history.
          </p>

          <ul className="space-y-3 text-sm text-[#F4F3ED] pt-2">
            {[
              'Instant customer portal activation & welcome email',
              'Mid-cycle plan upgrades with automatic proration',
              'Downloadable GST PDF invoices & payment ledger',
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
                Create your account
              </h1>
              <p className="mt-1 text-sm text-[#526157]">
                Start managing your subscriptions and invoices on BillWise.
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
                <label htmlFor="reg-name" className="block text-xs font-semibold text-[#202923] mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#68736B]">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="hf-input w-full pl-9 pr-3 py-2 text-sm"
                    placeholder="Jane Developer"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-xs font-semibold text-[#202923] mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#68736B]">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    id="reg-email"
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
                <label htmlFor="reg-password" className="block text-xs font-semibold text-[#202923] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#68736B]">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="reg-password"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="hf-input w-full pl-9 pr-3 py-2 text-sm"
                    placeholder="••••••••"
                  />
                </div>
                <p className="text-[11px] text-[#68736B] mt-1">Must be at least 8 characters.</p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="hf-btn-primary w-full flex justify-center items-center gap-2 py-2.5 px-4 text-sm cursor-pointer mt-2"
              >
                <span>{loading ? 'Creating account...' : 'Create account'}</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            <p className="mt-4 text-[11px] text-[#68736B] text-center leading-relaxed">
              Portfolio sandbox: Payments and email notifications are simulated (no real charges or external emails).
            </p>

            <p className="mt-4 text-center text-xs sm:text-sm text-[#526157]">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-[#245B45] hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
