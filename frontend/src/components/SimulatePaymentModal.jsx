import React, { useState } from 'react';
import api from '../api/client';
import { CreditCard, CheckCircle2, AlertTriangle, X, ShieldAlert } from 'lucide-react';

export default function SimulatePaymentModal({ invoice, isOpen, onClose, onPaymentSimulated }) {
  const [loading, setLoading] = useState(false);
  const [resultMsg, setResultMsg] = useState(null);

  if (!isOpen || !invoice) return null;

  const handleSimulate = async (outcome) => {
    try {
      setLoading(true);
      setResultMsg(null);
      const res = await api.post(`/invoices/${invoice.id}/simulate-payment`, {
        outcome: outcome,
      });
      setResultMsg({
        type: outcome === 'succeeded' ? 'success' : 'error',
        text: res.data.message,
      });
      setTimeout(() => {
        onPaymentSimulated();
        onClose();
        setResultMsg(null);
      }, 1500);
    } catch (err) {
      setResultMsg({
        type: 'error',
        text: err.response?.data?.detail || 'Simulation error',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#142E25]/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sim-payment-title"
    >
      <div className="hf-modal max-w-md w-full p-6 relative space-y-5 hf-fade-in">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 bg-[#F0F2ED] hover:bg-[#E3EBE2] text-[#526157] hover:text-[#202923] border border-[#DADFD8] w-8 h-8 rounded-md flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 pr-8">
          <div className="w-10 h-10 rounded-lg bg-[#E3EBE2] border border-[#C4CEC5] text-[#245B45] flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h3
              id="sim-payment-title"
              className="font-display text-base font-semibold text-[#202923]"
            >
              Simulated Payment Checkout
            </h3>
            <p className="text-xs text-[#526157]">
              Development simulator — no real bank charge occurs
            </p>
          </div>
        </div>

        <div className="p-4 rounded-lg bg-[#F8F8F4] border border-[#DADFD8] space-y-2">
          <div className="flex justify-between text-xs text-[#526157]">
            <span>Invoice Number</span>
            <span className="font-mono-num font-semibold text-[#202923]">{invoice.number}</span>
          </div>
          <div className="flex justify-between items-baseline pt-2 border-t border-[#DADFD8]">
            <span className="text-xs font-semibold text-[#526157]">Total Due</span>
            <span className="font-display tabular-nums text-2xl font-semibold text-[#142E25]">
              ₹{((invoice.outstanding_minor ?? invoice.total_minor) / 100).toLocaleString('en-IN', {
                minimumFractionDigits: 2,
              })}
            </span>
          </div>
        </div>

        {resultMsg && (
          <div
            className={`p-3 rounded-md text-xs font-medium flex items-center gap-2 border ${
              resultMsg.type === 'success'
                ? 'bg-[#E6F2E9] text-[#236443] border-[#BDD9C5]'
                : 'bg-[#FBF0DB] text-[#94601E] border-[#E8CFA1]'
            }`}
          >
            {resultMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{resultMsg.text}</span>
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={() => handleSimulate('succeeded')}
            disabled={loading}
            className="hf-btn-primary w-full py-2.5 px-4 text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{loading ? 'Processing...' : 'Simulate Payment Success (Test Mode)'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSimulate('failed')}
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-md text-xs font-semibold text-[#94601E] bg-[#FBF0DB] hover:bg-[#f6e4c1] border border-[#E8CFA1] flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>{loading ? 'Processing...' : 'Simulate Payment Failure (Trigger Dunning)'}</span>
          </button>
        </div>

        <p className="text-[11px] text-center text-[#68736B]">
          Success records a simulated payment and marks invoice{' '}
          <span className="font-semibold text-[#236443]">PAID</span>. Failure shifts subscription to{' '}
          <span className="font-semibold text-[#94601E]">PAST_DUE</span>.
        </p>
      </div>
    </div>
  );
}
