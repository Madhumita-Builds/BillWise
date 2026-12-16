import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import BillWiseLogo from '../components/BillWiseLogo';
import { KeyRound, CheckCircle2, AlertCircle, ArrowLeft, MailCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function VerifyEmail() {
  const { isAuthenticated } = useAuth();
  const [token, setToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, []);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await api.post('/auth/verify-email', { token: token.trim() });
      setMessage(res.data.message);
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid or expired verification token.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await api.post('/auth/resend-verification');
      setMessage(res.data.message);
    } catch (err) {
      setError(err.response?.data?.detail || 'Sign in first to resend your verification email.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F3ED] text-[#202923] flex items-center justify-center p-6">
      <div className="w-full max-w-[440px] space-y-6 hf-fade-in">
        <Link to="/" className="inline-block">
          <BillWiseLogo size={32} variant="light" />
        </Link>

        <div className="hf-card p-7 space-y-5">
          <div>
            <h1 className="font-display text-xl font-semibold text-[#202923]">
              Verify your email
            </h1>
            <p className="text-sm text-[#526157] mt-1">
              Enter your verification token to confirm your email address.
            </p>
          </div>

          {message && (
            <div className="bg-[#E6F2E9] border border-[#BDD9C5] text-[#236443] px-4 py-3 rounded-md text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}

          {error && (
            <div className="bg-[#FBE9E6] border border-[#E5BDBA] text-[#A33C35] px-4 py-3 rounded-md text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleVerify} className="space-y-4">
            <div>
              <label htmlFor="ve-token" className="block text-xs font-semibold text-[#202923] mb-1.5">
                Verification Token
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#68736B] absolute left-3 top-2.5" />
                <input
                  id="ve-token"
                  type="password"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="hf-input w-full pl-9 pr-3 py-2 text-sm font-mono-num"
                  placeholder="Paste verification token"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="hf-btn-primary w-full py-2.5 px-4 text-sm cursor-pointer"
            >
              {loading ? 'Verifying...' : 'Verify Email'}
            </button>
          </form>

          {isAuthenticated && (
            <button
              type="button"
              onClick={handleResend}
              disabled={loading}
              className="hf-btn-secondary w-full py-2 px-4 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <MailCheck className="w-3.5 h-3.5" />
              <span>Resend Verification Email</span>
            </button>
          )}

          <div className="pt-2 border-t border-[#DADFD8] text-xs">
            <Link to="/login" className="inline-flex items-center gap-1 text-[#245B45] font-semibold hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign in</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
