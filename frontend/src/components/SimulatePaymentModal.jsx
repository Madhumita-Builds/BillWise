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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071A13]/85 backdrop-blur-sm">
      <div className="fw-card-elevated max-w-md w-full p-6 sm:p-8 shadow-2xl relative space-y-5 bw-fade-up">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 bg-[#0D281C] hover:bg-[#153D2B] text-[#A7B9AD] hover:text-[#F3F5EC] border border-[rgba(155,231,181,0.16)] w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center space-x-3 pr-8">
          <div className="w-11 h-11 rounded-xl bg-[#0D281C] border border-[rgba(155,231,181,0.2)] text-[#9BE7B5] flex items-center justify-center">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-[#F3F5EC]">
              Simulated Payment Checkout
            </h3>
            <p className="text-xs text-[#A7B9AD]">
              Development simulator — no real bank charge occurs
            </p>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0D281C] border border-[rgba(155,231,181,0.14)] space-y-2">
          <div className="flex justify-between text-xs text-[#A7B9AD]">
            <span>Invoice Number</span>
            <span className="font-mono-num font-semibold text-[#F3F5EC]">{invoice.number}</span>
          </div>
          <div className="flex justify-between items-baseline pt-2 border-t border-[rgba(155,231,181,0.12)]">
            <span className="text-xs font-semibold text-[#A7B9AD]">Total Due</span>
            <span className="font-mono-num text-2xl font-bold text-[#9BE7B5]">
              ₹{((invoice.outstanding_minor ?? invoice.total_minor) / 100).toLocaleString('en-IN', {
                minimumFractionDigits: 2,
              })}
            </span>
          </div>
        </div>

        {resultMsg && (
          <div
            className={`p-3.5 rounded-xl text-xs font-semibold flex items-center space-x-2 ${
              resultMsg.type === 'success'
                ? 'bg-[#35B875]/15 text-[#9BE7B5] border border-[#9BE7B5]/35'
                : 'bg-[#E9A23B]/15 text-[#F7C873] border border-[#E9A23B]/35'
            }`}
          >
            {resultMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#9BE7B5] shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-[#F7C873] shrink-0" />
            )}
            <span>{resultMsg.text}</span>
          </div>
        )}

        <div className="space-y-3 pt-1">
          <button
            onClick={() => handleSimulate('succeeded')}
            disabled={loading}
            className="fw-btn-primary w-full py-3 px-5 text-xs sm:text-sm flex items-center justify-center space-x-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{loading ? 'Processing...' : 'Simulate Payment Success (Test Mode)'}</span>
          </button>

          <button
            onClick={() => handleSimulate('failed')}
            disabled={loading}
            className="w-full py-3 px-5 rounded-full text-xs font-semibold text-[#F7C873] bg-[#E9A23B]/15 hover:bg-[#E9A23B]/25 border border-[#E9A23B]/30 flex items-center justify-center space-x-2 transition disabled:opacity-50 cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4 text-[#F7C873]" />
            <span>{loading ? 'Processing...' : 'Simulate Payment Failure (Trigger Dunning)'}</span>
          </button>
        </div>

        <p className="text-[11px] text-center text-[#738A7B]">
          Success records a simulated payment and marks invoice{' '}
          <span className="font-semibold text-[#9BE7B5]">PAID</span>. Failure shifts subscription to{' '}
          <span className="font-semibold text-[#F7C873]">PAST_DUE</span>.
        </p>
      </div>
    </div>
  );
}
