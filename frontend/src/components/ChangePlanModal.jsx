import React, { useEffect, useState } from 'react';
import api from '../api/client';
import { X, Check, ArrowUpRight, AlertCircle, RefreshCw, Tag } from 'lucide-react';

export default function ChangePlanModal({ subscription, isOpen, onClose, onPlanChanged }) {
  const [plans, setPlans] = useState([]);
  const [fetchingPlans, setFetchingPlans] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [skipTrial, setSkipTrial] = useState(false);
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
    setSkipTrial(false);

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
  const selectedPlanObj = plans.find((p) => p.code === selectedPlan) || null;
  const selectedHasTrial = Boolean(selectedPlanObj && selectedPlanObj.trial_days > 0);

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
            skip_trial: skipTrial,
          })
        : await api.post(`/subscriptions/${subscription.id}/change-plan`, {
            new_plan_code: selectedPlan,
          });
      const inv = res.data.invoice;
      const invText = inv
        ? `Generated invoice ${inv.number} for ₹${(inv.total_minor / 100).toFixed(2)}`
        : res.data.subscription.status === 'trialing'
          ? 'Trial in progress. Billing starts when the trial ends.'
          : 'Plan activated successfully.';
      setSuccessMsg(
        isNewSubscription
          ? `Subscribed to ${selectedPlan.toUpperCase()}! ${invText}`
          : `Switched to ${selectedPlan.toUpperCase()}! ${invText}`
      );
      await onPlanChanged();
      setTimeout(() => {
        onClose();
      }, 1200);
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#142E25]/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-plan-title"
    >
      <div className="hf-modal max-w-2xl w-full p-6 sm:p-7 max-h-[90vh] overflow-y-auto relative hf-fade-in">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 bg-[#F0F2ED] hover:bg-[#E3EBE2] text-[#526157] hover:text-[#202923] border border-[#DADFD8] w-8 h-8 rounded-md flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="pb-4 border-b border-[#DADFD8] pr-10">
          <h3
            id="change-plan-title"
            className="font-display text-lg font-semibold text-[#202923] tracking-tight"
          >
            {isNewSubscription ? 'Choose a Subscription Plan' : 'Change Subscription Plan'}
          </h3>
          <p className="text-xs text-[#526157] mt-1">
            {isNewSubscription
              ? 'Select an active plan from the live catalog.'
              : subscription.status === 'trialing'
                ? 'Changing plans keeps your original trial end date.'
                : 'Mid-cycle changes calculate prorated credit or charge with GST.'}
          </p>
        </div>

        {error && (
          <div className="my-4 bg-[#FBE9E6] border border-[#E5BDBA] text-[#A33C35] px-4 py-2.5 rounded-md text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="my-4 bg-[#E6F2E9] border border-[#BDD9C5] text-[#236443] px-4 py-2.5 rounded-md text-sm flex items-center gap-2 font-medium">
            <Check className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {fetchingPlans ? (
          <div className="py-10 flex items-center justify-center gap-2 text-[#526157] text-sm">
            <RefreshCw className="w-4 h-4 animate-spin text-[#245B45]" />
            <span>Loading available plans...</span>
          </div>
        ) : plans.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#526157]">
            No active subscription plans are currently available.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 my-5">
            {plans.map((plan) => {
              const isCurrent = plan.code === currentPlanCode;
              const isSelected = plan.code === selectedPlan;

              return (
                <button
                  key={plan.id || plan.code}
                  type="button"
                  disabled={isCurrent}
                  onClick={() => !isCurrent && setSelectedPlan(plan.code)}
                  className={`p-4 rounded-lg border text-left transition-colors ${
                    isCurrent
                      ? 'border-[#DADFD8] bg-[#F0F2ED] opacity-65 cursor-not-allowed'
                      : isSelected
                      ? 'border-[#245B45] bg-[#E6F2E9]/50 ring-2 ring-[#245B45]/20 cursor-pointer'
                      : 'border-[#DADFD8] hover:border-[#8FA493] bg-white cursor-pointer'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <h4 className="font-display font-semibold text-[#202923] text-sm">
                      {plan.name}
                    </h4>
                    {isCurrent ? (
                      <span className="hf-badge hf-badge-neutral">Current</span>
                    ) : (
                      <span className="hf-badge hf-badge-success capitalize">
                        {plan.billing_interval}
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 font-display tabular-nums text-xl font-semibold text-[#142E25]">
                    {formatPrice(plan.price_minor, plan.billing_interval)}
                  </div>
                  <p className="mt-1 text-xs text-[#526157]">
                    {plan.description || `${plan.billing_interval} billing plan`}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {isNewSubscription && plans.length > 0 && (
          <div className="mb-5 space-y-3">
            {selectedHasTrial && (
              <label className="flex items-start gap-2.5 p-3 rounded-md border border-[#DADFD8] bg-[#F8F8F4] cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipTrial}
                  onChange={(e) => setSkipTrial(e.target.checked)}
                  className="mt-0.5 rounded border-[#8FA493] text-[#245B45] focus:ring-[#245B45]"
                />
                <span className="text-xs text-[#202923] leading-relaxed">
                  <strong className="font-semibold">
                    Skip {selectedPlanObj.trial_days}-day free trial &amp; start paid billing immediately
                  </strong>
                  <span className="block text-[#526157] mt-0.5">
                    Generates a payable GST invoice right away so you can test simulated payment and PDF download immediately.
                  </span>
                </span>
              </label>
            )}
            <div>
              <label
                htmlFor="modal-coupon-code"
                className="block text-xs font-semibold text-[#202923] mb-1.5"
              >
                Coupon Code (Optional)
              </label>
              <div className="relative max-w-xs">
                <Tag className="w-4 h-4 text-[#68736B] absolute left-3 top-2.5" />
                <input
                  id="modal-coupon-code"
                  type="text"
                  placeholder="e.g. WELCOME20"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  className="hf-input w-full pl-9 pr-3 py-2 text-sm uppercase font-mono-num"
                />
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-4 border-t border-[#DADFD8]">
          <button
            type="button"
            onClick={onClose}
            className="hf-btn-secondary px-4 py-2 text-xs sm:text-sm cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleUpgrade}
            disabled={!selectedPlan || selectedPlan === currentPlanCode || loading || fetchingPlans}
            className="hf-btn-primary flex items-center gap-1.5 px-5 py-2 text-xs sm:text-sm cursor-pointer"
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
