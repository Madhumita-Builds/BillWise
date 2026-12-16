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
    let active = true;
    const params = interval !== 'all' ? { interval } : {};
    api
      .get('/catalog/plans', { params })
      .then((res) => {
        if (active) {
          setPlans(res.data || []);
          setError('');
        }
      })
      .catch(() => {
        if (active) {
          setPlans([]);
          setError('Unable to load active plans right now. Please try again shortly.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [interval]);

  const handleIntervalChange = (opt) => {
    setLoading(true);
    setError('');
    setInterval(opt);
  };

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
    <div className="min-h-screen bg-[#F4F3ED] text-[#202923]">
      <Navbar variant="dark" />

      {/* Dark Heritage Forest Header */}
      <section className="bg-[#142E25] text-[#F4F3ED] pt-14 pb-12 px-4 sm:px-6 lg:px-8 border-b border-[#3C5749]">
        <div className="max-w-4xl mx-auto text-center hf-fade-in">
          <span className="inline-block px-3 py-1 rounded-md bg-[#1D392D] border border-[#3C5749] text-xs font-medium text-[#C5D5C8] mb-4">
            Live Catalog Pricing
          </span>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#F4F3ED]">
            Simple pricing.{' '}
            <span className="font-handwriting text-5xl sm:text-6xl text-[#C5D5C8]">
              Clear billing.
            </span>
          </h1>
          <p className="mt-3.5 text-base text-[#C5D5C8] max-w-xl mx-auto">
            Choose a plan that fits how your business operates. Every tier includes GST-ready PDF invoices and automated billing cycles.
          </p>

          {/* Interval Toggle */}
          <div className="mt-7 inline-flex bg-[#1D392D] p-1 rounded-md border border-[#3C5749]">
            {['all', 'monthly', 'yearly'].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => handleIntervalChange(opt)}
                className={`px-4 py-1.5 rounded text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  interval === opt
                    ? 'bg-[#E3EBE2] text-[#142E25]'
                    : 'text-[#C5D5C8] hover:text-[#F4F3ED]'
                }`}
              >
                {opt === 'all' ? 'All Plans' : opt}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Warm Ivory Plans Grid */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 pb-24">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((s) => (
              <div key={s} className="hf-card p-7 h-80 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="hf-card p-8 text-center max-w-lg mx-auto">
            <AlertCircle className="w-7 h-7 text-[#A33C35] mx-auto mb-2.5" />
            <p className="text-sm font-medium text-[#202923]">{error}</p>
          </div>
        ) : plans.length === 0 ? (
          <div className="hf-card p-10 text-center max-w-lg mx-auto">
            <p className="font-display text-base font-semibold text-[#202923] mb-1">
              No active plans found
            </p>
            <p className="text-sm text-[#526157]">
              No active plans are available for this billing interval.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {plans.map((plan) => {
              const isHighlighted = plan.code === 'pro';
              return (
                <div
                  key={plan.id}
                  className={`hf-card p-6 flex flex-col justify-between ${
                    isHighlighted ? 'hf-card-featured' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h2 className="font-display text-lg font-semibold text-[#202923]">
                        {plan.name}
                      </h2>
                      {isHighlighted && (
                        <span className="hf-badge hf-badge-success">Recommended</span>
                      )}
                    </div>
                    <p className="text-sm text-[#526157] min-h-[38px]">
                      {plan.description || 'Complete subscription billing and plan-gated quota tier.'}
                    </p>

                    <div className="mt-5 pb-5 border-b border-[#DADFD8] flex items-baseline gap-1.5">
                      <span className="font-display tabular-nums text-3xl font-semibold text-[#142E25] tracking-tight">
                        {formatINR(plan.price_minor)}
                      </span>
                      <span className="text-xs font-medium text-[#68736B]">
                        /{plan.billing_interval}
                      </span>
                    </div>

                    {plan.trial_days > 0 && (
                      <p className="mt-3 text-xs font-semibold text-[#236443]">
                        {plan.trial_days}-day trial if eligible (one per customer)
                      </p>
                    )}

                    <ul className="mt-5 space-y-2.5 text-sm text-[#202923]">
                      {(Array.isArray(plan.features)
                        ? plan.features
                        : ['Automated billing', 'PDF tax invoices']
                      ).map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#236443] shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={handleSelectPlan}
                    className="hf-btn-primary mt-7 w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm cursor-pointer"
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
