import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import { Check, ArrowRight, AlertCircle } from 'lucide-react';

export default function PricingPage() {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const [plans, setPlans] = useState([]);
  const [interval, setInterval] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    const params = interval !== 'all' ? { interval } : {};
    api
      .get('/catalog/plans', { params })
      .then((res) => setPlans(res.data || []))
      .catch(() => {
        setPlans([]);
        setError('Unable to load active plans right now. Please try again shortly.');
      })
      .finally(() => setLoading(false));
  }, [interval]);

  const formatINR = (minor) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format((minor || 0) / 100);

  const handleSelectPlan = () => {
    if (!isAuthenticated) {
      navigate('/register');
    } else if (user?.role === 'admin') {
      navigate('/admin');
    } else if (user?.role === 'staff') {
      navigate('/staff');
    } else {
      navigate('/dashboard');
    }
  };

  return (
    <div className="fw-page">
      <Navbar variant="dark" />

      {/* Header */}
      <section className="relative overflow-hidden pt-16 pb-14 px-4 sm:px-6 lg:px-8 border-b border-[rgba(155,231,181,0.12)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[680px] h-[360px] opacity-45 blur-[120px]"
          style={{ background: 'radial-gradient(circle, #1D5E41 0%, #071A13 72%)' }}
        />

        <div className="max-w-4xl mx-auto text-center relative z-10 bw-fade-up">
          <span className="fw-badge mb-5">Live Catalog Pricing</span>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#F3F5EC]">
            Simple pricing.{' '}
            <span className="font-handwriting text-5xl sm:text-6xl text-[#9BE7B5]">
              Clear billing.
            </span>
          </h1>
          <p className="mt-4 text-base sm:text-lg text-[#A7B9AD] max-w-xl mx-auto">
            Choose a plan that fits the way your business operates. Every plan includes GST-ready PDF invoices and automated billing cycles.
          </p>

          {/* Interval Toggle */}
          <div className="mt-8 inline-flex bg-[#0D281C] p-1.5 rounded-full border border-[rgba(155,231,181,0.18)]">
            {['all', 'monthly', 'yearly'].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setInterval(opt)}
                className={`px-5 py-2 rounded-full text-xs font-semibold capitalize transition cursor-pointer ${
                  interval === opt
                    ? 'bg-[#35B875] text-[#071A13] shadow-[0_6px_18px_-4px_rgba(53,184,117,0.5)]'
                    : 'text-[#A7B9AD] hover:text-[#F3F5EC]'
                }`}
              >
                {opt === 'all' ? 'All Plans' : opt}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Plans Grid */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 pb-24">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((s) => (
              <div key={s} className="fw-card p-8 h-96 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="fw-card p-10 text-center max-w-lg mx-auto">
            <AlertCircle className="w-8 h-8 text-[#F49AA6] mx-auto mb-3" />
            <p className="text-sm font-medium text-[#F3F5EC]">{error}</p>
          </div>
        ) : plans.length === 0 ? (
          <div className="fw-card p-12 text-center max-w-lg mx-auto">
            <p className="font-handwriting text-3xl text-[#9BE7B5] mb-1">Nothing here yet</p>
            <p className="text-sm font-medium text-[#A7B9AD]">
              No active plans found for this billing interval.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {plans.map((plan) => {
              const isHighlighted = plan.code === 'pro';
              return (
                <div
                  key={plan.id}
                  className={`fw-card fw-card-hover p-8 flex flex-col justify-between ${
                    isHighlighted
                      ? 'border-[#35B875] bg-[#123B2A]'
                      : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h2 className="font-display text-xl font-bold text-[#F3F5EC]">
                        {plan.name}
                      </h2>
                      {isHighlighted && (
                        <span className="fw-badge text-[11px]">Recommended</span>
                      )}
                    </div>
                    <p className="text-sm text-[#A7B9AD] min-h-[40px]">
                      {plan.description || 'Complete subscription billing & cloud quota tier.'}
                    </p>

                    <div className="mt-6 pb-6 border-b border-[rgba(155,231,181,0.14)] flex items-baseline gap-1.5">
                      <span className="font-mono-num text-4xl font-bold text-[#9BE7B5] tracking-tight">
                        {formatINR(plan.price_minor)}
                      </span>
                      <span className="text-sm font-medium text-[#738A7B]">
                        /{plan.billing_interval}
                      </span>
                    </div>

                    {plan.trial_days > 0 && (
                      <p className="mt-3 text-xs font-semibold text-[#9BE7B5]">
                        Includes {plan.trial_days}-day free trial
                      </p>
                    )}

                    <ul className="mt-6 space-y-3 text-sm text-[#F3F5EC]">
                      {(Array.isArray(plan.features)
                        ? plan.features
                        : ['Automated billing', 'PDF tax invoices']
                      ).map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="w-5 h-5 rounded-full bg-[#0D281C] border border-[rgba(155,231,181,0.2)] text-[#9BE7B5] flex items-center justify-center shrink-0 mt-0.5">
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                          </span>
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={handleSelectPlan}
                    className="fw-btn-primary mt-8 w-full flex items-center justify-center gap-2 py-3 px-5 text-sm cursor-pointer"
                  >
                    <span>{isAuthenticated ? 'Manage in Portal' : `Choose ${plan.name}`}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
