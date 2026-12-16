import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import BillWiseLogo from '../components/BillWiseLogo';
import { KeyRound, Lock, CheckCircle2, AlertCircle, ArrowLeft } from 'lucide-react';

export default function ResetPassword() {
  const navigate = useNavigate();
  const [token, setToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, []);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await api.post('/auth/reset-password', {
        token: token.trim(),
        new_password: newPassword,
      });
      setMessage(res.data.message);
      setTimeout(() => navigate('/login'), 1500);
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid or expired reset token.');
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
              Set a new password
            </h1>
            <p className="text-sm text-[#526157] mt-1">
              Paste your one-time reset token and choose a new password.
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

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="rp-token" className="block text-xs font-semibold text-[#202923] mb-1.5">
                Reset Token
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#68736B] absolute left-3 top-2.5" />
                <input
                  id="rp-token"
                  type="password"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="hf-input w-full pl-9 pr-3 py-2 text-sm font-mono-num"
                  placeholder="Paste reset token"
                />
              </div>
            </div>

            <div>
              <label htmlFor="rp-pw" className="block text-xs font-semibold text-[#202923] mb-1.5">
                New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#68736B] absolute left-3 top-2.5" />
                <input
                  id="rp-pw"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="hf-input w-full pl-9 pr-3 py-2 text-sm"
                  placeholder="Minimum 8 characters"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="hf-btn-primary w-full py-2.5 px-4 text-sm cursor-pointer"
            >
              {loading ? 'Updating...' : 'Reset Password'}
            </button>
          </form>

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
