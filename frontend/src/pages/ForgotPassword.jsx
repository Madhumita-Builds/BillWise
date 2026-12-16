import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import BillWiseLogo from '../components/BillWiseLogo';
import { Mail, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setMessage(res.data.message);
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to process request right now.');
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
              Reset your password
            </h1>
            <p className="text-sm text-[#526157] mt-1">
              Enter your account email to receive a password reset token.
            </p>
          </div>

          {message && (
            <div className="bg-[#E6F2E9] border border-[#BDD9C5] text-[#236443] px-4 py-3 rounded-md text-sm flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p>{message}</p>
                <Link to="/reset-password" className="font-semibold underline mt-1 inline-block">
                  Have a token? Enter it here →
                </Link>
              </div>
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
              <label htmlFor="fp-email" className="block text-xs font-semibold text-[#202923] mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#68736B] absolute left-3 top-2.5" />
                <input
                  id="fp-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="hf-input w-full pl-9 pr-3 py-2 text-sm"
                  placeholder="name@company.com"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="hf-btn-primary w-full py-2.5 px-4 text-sm cursor-pointer"
            >
              {loading ? 'Sending...' : 'Request Reset Token'}
            </button>
          </form>

          <div className="pt-2 border-t border-[#DADFD8] flex items-center justify-between text-xs">
            <Link to="/login" className="inline-flex items-center gap-1 text-[#245B45] font-semibold hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign in</span>
            </Link>
            <Link to="/reset-password" className="text-[#526157] hover:text-[#202923] font-medium">
              Enter Reset Token
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
