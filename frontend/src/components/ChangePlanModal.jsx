import React, { useEffect, useState } from 'react';
import api from '../api/client';
import { X, Check, ArrowUpRight, AlertCircle, RefreshCw, Tag } from 'lucide-react';

export default function ChangePlanModal({ subscription, isOpen, onClose, onPlanChanged }) {
  const [plans, setPlans] = useState([]);
  const [fetchingPlans, setFetchingPlans] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setFetchingPlans(true);
    setError('');
    setSuccessMsg('');
    setSelectedPlan('');
    setCouponCode('');

    api
      .get('/catalog/plans')
      .then((res) => {
        if (active) {
          setPlans(Array.isArray(res.data) ? res.data : []);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.response?.data?.detail || 'Failed to load available subscription plans.');
          setPlans([]);
        }
      })
      .finally(() => {
        if (active) setFetchingPlans(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const isNewSubscription =
    !subscription || ['cancelled', 'expired'].includes(subscription.status);
  const currentPlanCode = isNewSubscription ? null : subscription.plan?.code || null;

  const formatPrice = (priceMinor, interval) => {
    const rupees = ((priceMinor || 0) / 100).toLocaleString('en-IN');
    if (priceMinor === 0) return '₹0';
    return `₹${rupees}/${interval === 'yearly' ? 'yr' : 'mo'}`;
  };

  const handleUpgrade = async () => {
    if (!selectedPlan || selectedPlan === currentPlanCode) return;
    setLoading(true);
    setError('');
    setSuccessMsg('');

    try {
      const res = isNewSubscription
        ? await api.post('/subscriptions', {
            plan_code: selectedPlan,
            coupon_code: couponCode.trim() ? couponCode.trim().toUpperCase() : null,
          })
        : await api.post(`/subscriptions/${subscription.id}/change-plan`, {
            new_plan_code: selectedPlan,
          });
      const inv = res.data.invoice;
      const invText = inv
        ? `Generated invoice ${inv.number} for ₹${(inv.total_minor / 100).toFixed(2)}`
        : 'Plan activated successfully.';
      setSuccessMsg(
        isNewSubscription
          ? `Subscribed to ${selectedPlan.toUpperCase()}! ${invText}`
          : `Switched to ${selectedPlan.toUpperCase()}! ${invText}`
      );
      setTimeout(() => {
        onPlanChanged();
        onClose();
      }, 1400);
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(
        Array.isArray(detail)
          ? detail.map((d) => d.msg).join(', ')
          : detail || 'Failed to update subscription.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071A13]/85 backdrop-blur-sm p-4">
      <div className="fw-card-elevated max-w-2xl w-full p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto relative bw-fade-up">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 bg-[#0D281C] hover:bg-[#153D2B] text-[#A7B9AD] hover:text-[#F3F5EC] border border-[rgba(155,231,181,0.16)] w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="pb-4 border-b border-[rgba(155,231,181,0.14)] pr-10">
          <h3 className="font-display text-xl font-bold text-[#F3F5EC] tracking-tight">
            {isNewSubscription ? 'Choose a Subscription Plan' : 'Change Subscription Plan'}
          </h3>
          <p className="text-xs text-[#A7B9AD] mt-1">
            {isNewSubscription
              ? 'Select an active plan from the live catalog'
              : 'Mid-cycle changes calculate fair second-level prorated credit/charge with GST'}
          </p>
        </div>

        {error && (
          <div className="my-4 bg-[#E45D70]/15 border border-[#E45D70]/35 text-[#F49AA6] px-4 py-2.5 rounded-xl text-sm flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="my-4 bg-[#35B875]/15 border border-[#9BE7B5]/35 text-[#9BE7B5] px-4 py-2.5 rounded-xl text-sm flex items-center space-x-2 font-medium">
            <Check className="w-4 h-4 text-[#9BE7B5] shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {fetchingPlans ? (
          <div className="py-10 flex items-center justify-center space-x-2 text-[#A7B9AD] text-sm">
            <RefreshCw className="w-4 h-4 animate-spin text-[#9BE7B5]" />
            <span>Loading available plans...</span>
          </div>
        ) : plans.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#A7B9AD]">
            No active subscription plans are currently available.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 my-5">
            {plans.map((plan) => {
              const isCurrent = plan.code === currentPlanCode;
              const isSelected = plan.code === selectedPlan;

              return (
                <div
                  key={plan.id || plan.code}
                  onClick={() => !isCurrent && setSelectedPlan(plan.code)}
                  className={`p-4 rounded-2xl border-2 transition ${
                    isCurrent
                      ? 'border-[rgba(155,231,181,0.12)] bg-[#0D281C] opacity-55 cursor-not-allowed'
                      : isSelected
                      ? 'border-[#35B875] bg-[#153D2B] shadow-[0_0_24px_rgba(53,184,117,0.2)] cursor-pointer'
                      : 'border-[rgba(155,231,181,0.16)] hover:border-[#9BE7B5]/60 bg-[#0D281C] cursor-pointer'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <h4 className="font-display font-bold text-[#F3F5EC] text-base">{plan.name}</h4>
                    {isCurrent ? (
                      <span className="text-[10px] font-mono-num uppercase font-semibold bg-[#123B2A] text-[#A7B9AD] px-2.5 py-0.5 rounded-full">
                        Current
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono-num uppercase font-semibold bg-[#35B875]/20 text-[#9BE7B5] px-2.5 py-0.5 rounded-full">
                        {plan.billing_interval}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 font-mono-num text-xl font-bold text-[#9BE7B5]">
                    {formatPrice(plan.price_minor, plan.billing_interval)}
                  </div>
                  <p className="mt-1 text-xs text-[#A7B9AD]">
                    {plan.description || `${plan.billing_interval} billing plan`}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {isNewSubscription && plans.length > 0 && (
          <div className="mb-4">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#A7B9AD] mb-1.5">
              Coupon Code (Optional)
            </label>
            <div className="relative max-w-xs">
              <Tag className="w-4 h-4 text-[#738A7B] absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="e.g. WELCOME20"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                className="fw-input w-full pl-10 pr-3 py-2.5 text-sm uppercase font-mono-num placeholder-[#738A7B]"
              />
            </div>
          </div>
        )}

        <div className="flex justify-end space-x-3 pt-4 border-t border-[rgba(155,231,181,0.14)]">
          <button
            onClick={onClose}
            className="fw-btn-outline px-5 py-2.5 text-xs sm:text-sm cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleUpgrade}
            disabled={!selectedPlan || selectedPlan === currentPlanCode || loading || fetchingPlans}
            className="fw-btn-primary flex items-center space-x-2 px-6 py-2.5 text-xs sm:text-sm cursor-pointer"
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Processing...</span>
              </>
            ) : (
              <>
                <span>{isNewSubscription ? 'Subscribe Now' : 'Confirm & Switch Tier'}</span>
                <ArrowUpRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
