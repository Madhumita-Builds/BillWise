import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import BillWiseLogo from '../components/BillWiseLogo';
import {
  ArrowRight,
  Check,
  ChevronDown,
  CreditCard,
  FileText,
  Layers,
  Mail,
  Percent,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';

const FALLING_COINS = [
  { left: '4%', size: 32, dur: '14s', delay: '-2s', glyph: '₹' },
  { left: '86%', size: 30, dur: '15s', delay: '-5s', glyph: '₹' },
  { left: '93%', size: 26, dur: '17s', delay: '-10s', glyph: 'B' },
];

const FAQ_ITEMS = [
  {
    q: 'How does BillWise separate Admin, Staff, and Customer access?',
    a: 'Every account signs in through JWT-authenticated role-based access control. Customers only see their own subscriptions, invoices, payments, ledger, and cloud quotas. Staff manage customer onboarding, one-time invoices, and refunds, while Admins control plans, taxes, coupons, staff users, and global analytics.',
  },
  {
    q: 'Are taxes, coupons, and mid-cycle plan changes calculated automatically?',
    a: 'Yes. BillWise uses Decimal-exact monetary math in paise on the backend. Percentage or fixed coupons apply before configurable GST, and mid-cycle upgrades or downgrades compute second-level prorated credits and charges with tax consistency.',
  },
  {
    q: 'How do payments work in BillWise right now?',
    a: 'BillWise includes a Razorpay adapter architecture, with simulated checkout enabled by default for development and testing. Simulated payments record real invoice status transitions, ledger entries, and dunning states in PostgreSQL without charging any real bank account.',
  },
  {
    q: 'Can customers download GST-ready PDF invoices?',
    a: 'Yes. Every subscription or one-time invoice can be downloaded as a formatted PDF directly from the Customer or Staff portal, showing seller details, customer GSTIN/billing address, line items, coupon discounts, tax breakdown, paid amount, and outstanding balance.',
  },
  {
    q: 'How are recurring renewals and failed payments handled?',
    a: 'Celery Beat background scanners detect due subscriptions, generate renewal invoices idempotently without duplicates, and run automated dunning retries if a payment fails—shifting overdue subscriptions cleanly through PAST_DUE and recovery.',
  },
];

export default function LandingPage() {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();

  const [plans, setPlans] = useState([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [interval, setInterval] = useState('all');

  const [faqQuery, setFaqQuery] = useState('');
  const [openFaqIndex, setOpenFaqIndex] = useState(0);

  const homePath =
    user?.role === 'admin' ? '/admin' : user?.role === 'staff' ? '/staff' : '/dashboard';

  useEffect(() => {
    let active = true;
    const params = interval !== 'all' ? { interval } : {};
    api
      .get('/catalog/plans', { params })
      .then((res) => {
        if (active) setPlans(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {
        if (active) setPlans([]);
      })
      .finally(() => {
        if (active) setPlansLoading(false);
      });
    return () => {
      active = false;
    };
  }, [interval]);

  const filteredFaqs = FAQ_ITEMS.filter((item) => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return true;
    return item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q);
  });

  const formatINR = (minor) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format((minor || 0) / 100);

  return (
    <div className="min-h-screen bg-[#F4F3ED] text-[#202923]">
      <Navbar variant="dark" />

      {/* ========================================================= */}
      {/* 1. HERITAGE FOREST HERO + AUTHENTIC PRODUCT PREVIEW       */}
      {/* ========================================================= */}
      <section className="relative overflow-hidden bg-[#142E25] text-[#F4F3ED] border-b border-[#3C5749]">
        {/* Restrained Secondary Coin Accent (Desktop only) */}
        <div
          aria-hidden="true"
          className="hidden lg:block hf-coin-stage pointer-events-none absolute inset-0 overflow-hidden"
        >
          {FALLING_COINS.map((coin, idx) => (
            <div
              key={idx}
              className="hf-coin-fall absolute top-0"
              style={{
                left: coin.left,
                '--dur': coin.dur,
                '--delay': coin.delay,
              }}
            >
              <div
                className="hf-coin-disc flex items-center justify-center font-mono-num font-semibold text-[#142E25]"
                style={{
                  width: `${coin.size}px`,
                  height: `${coin.size}px`,
                  fontSize: `${Math.round(coin.size * 0.42)}px`,
                }}
              >
                <span className="w-[72%] h-[72%] rounded-full border border-[#142E25]/25 flex items-center justify-center">
                  {coin.glyph}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Editorial Copy */}
            <div className="lg:col-span-6 space-y-6 hf-fade-in">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#1D392D] border border-[#3C5749] text-xs font-medium text-[#C5D5C8]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#C5D5C8]" />
                <span>Subscription Management &amp; Automated Billing</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[60px] font-bold tracking-[-0.025em] leading-[1.06] text-[#F4F3ED]">
                Your subscriptions.
                <br />
                <span className="font-handwriting text-5xl sm:text-6xl lg:text-[74px] font-bold text-[#C5D5C8] tracking-normal inline-block mt-1">
                  Under control.
                </span>
              </h1>

              <p className="text-base sm:text-lg text-[#C5D5C8] max-w-xl leading-relaxed">
                Automate subscription cycles, GST-ready PDF invoicing, payment tracking, and financial ledgers across Customer, Staff, and Admin portals.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to={isAuthenticated ? homePath : '/register'}
                  className="hf-btn-dark-primary inline-flex items-center gap-2 px-6 py-3 text-sm sm:text-base"
                >
                  <span>{isAuthenticated ? 'Open Workspace' : 'Get Started'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#features"
                  className="hf-btn-dark-outline inline-flex items-center gap-2 px-6 py-3 text-sm sm:text-base"
                >
                  <span>Explore Capabilities</span>
                </a>
              </div>
            </div>

            {/* Genuine Product Interface Preview */}
            <div className="lg:col-span-6">
              <div className="rounded-xl bg-[#F4F3ED] text-[#202923] border border-[#C5D5C8]/40 ring-1 ring-[#C5D5C8]/20 shadow-2xl overflow-hidden">
                {/* Preview Window Bar */}
                <div className="bg-[#1D392D] text-[#F4F3ED] px-4 py-2.5 flex items-center justify-between border-b border-[#3C5749]">
                  <div className="flex items-center gap-2">
                    <BillWiseLogo size={20} showWordmark={false} variant="dark" />
                    <span className="text-xs font-semibold tracking-tight">
                      BillWise Workspace
                    </span>
                  </div>
                  <span className="text-[10px] font-mono-num uppercase tracking-wider px-2 py-0.5 rounded bg-[#294638] text-[#C5D5C8]">
                    Illustrative Data
                  </span>
                </div>

                {/* Preview Body */}
                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-white border border-[#DADFD8] rounded-lg p-3.5">
                      <span className="text-[11px] font-medium text-[#526157] block">
                        Active Subscription
                      </span>
                      <span className="font-display text-base font-semibold text-[#202923] mt-1 block">
                        Pro Cloud Plan
                      </span>
                      <span className="text-xs text-[#236443] font-medium mt-0.5 block">
                        ₹2,999 / month · Active
                      </span>
                    </div>
                    <div className="bg-white border border-[#DADFD8] rounded-lg p-3.5">
                      <span className="text-[11px] font-medium text-[#526157] block">
                        Outstanding Balance
                      </span>
                      <span className="font-display tabular-nums text-base font-semibold text-[#202923] mt-1 block">
                        ₹1,684.94
                      </span>
                      <span className="text-xs text-[#94601E] font-medium mt-0.5 block">
                        1 partially paid invoice
                      </span>
                    </div>
                  </div>

                  {/* Mini Invoice Table Preview */}
                  <div className="bg-white border border-[#DADFD8] rounded-lg overflow-hidden">
                    <div className="px-3.5 py-2 bg-[#F8F8F4] border-b border-[#DADFD8] flex justify-between items-center text-[11px] font-semibold uppercase tracking-wider text-[#526157]">
                      <span>Recent Invoices</span>
                      <span>Amount</span>
                    </div>
                    <div className="divide-y divide-[#DADFD8] text-xs">
                      <div className="px-3.5 py-2.5 flex items-center justify-between">
                        <div>
                          <span className="font-mono-num font-semibold text-[#202923]">
                            INV-2026-0042
                          </span>
                          <span className="ml-2 hf-badge hf-badge-warning">Partial</span>
                        </div>
                        <span className="tabular-nums font-semibold text-[#202923]">
                          ₹3,184.94
                        </span>
                      </div>
                      <div className="px-3.5 py-2.5 flex items-center justify-between">
                        <div>
                          <span className="font-mono-num font-semibold text-[#202923]">
                            INV-2026-0031
                          </span>
                          <span className="ml-2 hf-badge hf-badge-success">Paid</span>
                        </div>
                        <span className="tabular-nums font-semibold text-[#202923]">
                          ₹3,538.82
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 2. KEY FEATURES (WARM IVORY WORKSPACE)                    */}
      {/* ========================================================= */}
      <section id="features" className="scroll-mt-20 py-16 lg:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="max-w-2xl mb-10">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#245B45] block mb-2">
            Core Capabilities
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#202923]">
            Built for everyday subscription and billing operations
          </h2>
          <p className="mt-3 text-base text-[#526157]">
            Clean separation between Customer self-service, Staff billing operations, and Admin governance.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              icon: RefreshCw,
              title: 'Subscription Lifecycle & Proration',
              desc: 'Create, pause, resume, cancel, and switch plans mid-cycle with Decimal-exact second-level proration.',
            },
            {
              icon: FileText,
              title: 'GST-Ready PDF Invoices',
              desc: 'Downloadable ReportLab PDF invoices with seller details, customer GSTIN, coupon discounts, and tax breakdowns.',
            },
            {
              icon: Percent,
              title: 'Taxes, Coupons & Discounts',
              desc: 'Configure percentage or fixed coupon codes with expiry dates and usage limits alongside GST rates.',
            },
            {
              icon: CreditCard,
              title: 'Payments, Partial Pay & Refunds',
              desc: 'Record partial or full payments, simulate outcomes in test mode, and issue staff-controlled refunds.',
            },
            {
              icon: Mail,
              title: 'Automated Renewals & Emails',
              desc: 'Celery Beat scanners process due renewals idempotently, retry past-due invoices, and log SMTP emails.',
            },
            {
              icon: Layers,
              title: 'Append-Only Ledger & RBAC',
              desc: 'Every invoice, payment, and refund writes an immutable ledger entry with Admin, Staff, and Customer isolation.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <article key={feat.title} className="hf-card p-6 space-y-3">
                <div className="w-9 h-9 rounded-md bg-[#E3EBE2] border border-[#C4CEC5] text-[#245B45] flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="font-display text-base font-semibold text-[#202923]">
                  {feat.title}
                </h3>
                <p className="text-sm text-[#526157] leading-relaxed">{feat.desc}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* ========================================================= */}
      {/* 3. SUBSCRIPTION LIFECYCLE (ALTERNATE WARM SURFACE)        */}
      {/* ========================================================= */}
      <section
        id="subscriptions"
        className="scroll-mt-20 bg-[#F8F8F4] border-y border-[#DADFD8] py-16 lg:py-20 px-4 sm:px-6 lg:px-8"
      >
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#245B45] block">
              Subscription State Machine
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#202923]">
              Validated state transitions, zero silent corruption
            </h2>
            <p className="text-base text-[#526157] leading-relaxed">
              Every subscription tracks its active plan snapshot, billing interval, cycle start and end dates, and transition history—so catalog price updates never alter existing contracts.
            </p>
            <ul className="space-y-2.5 text-sm text-[#202923]">
              {[
                'Monthly & yearly billing intervals with calendar-safe dates',
                'Customer self-service pause, resume, and cancel flows',
                'Plan-gated cloud compute quotas enforced automatically',
              ].map((pt) => (
                <li key={pt} className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#E6F2E9] text-[#236443] flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-6">
            <div className="hf-card p-6 space-y-3">
              <div className="flex items-center justify-between text-xs font-mono-num text-[#68736B] border-b border-[#DADFD8] pb-3">
                <span>SUPPORTED STATES</span>
                <span className="text-[#245B45] font-semibold">ACTIVE → RENEWAL</span>
              </div>
              {[
                {
                  state: 'ACTIVE',
                  desc: 'Recurring billing cycle & cloud compute quotas unlocked',
                  badge: 'hf-badge-success',
                },
                {
                  state: 'PAUSED',
                  desc: 'Billing paused on hold while preserving account history',
                  badge: 'hf-badge-warning',
                },
                {
                  state: 'PAST_DUE',
                  desc: 'Dunning retry window active after payment failure',
                  badge: 'hf-badge-warning',
                },
                {
                  state: 'CANCELLED',
                  desc: 'Terminated cleanly with archived invoice records',
                  badge: 'hf-badge-error',
                },
              ].map((row) => (
                <div
                  key={row.state}
                  className="flex items-center justify-between gap-4 p-3.5 rounded-md bg-[#F8F8F4] border border-[#DADFD8]"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#202923]">{row.state}</p>
                    <p className="text-xs text-[#526157] mt-0.5">{row.desc}</p>
                  </div>
                  <span className={`hf-badge font-mono-num shrink-0 ${row.badge}`}>
                    {row.state}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 4. BILLING & INVOICING SHOWCASE                           */}
      {/* ========================================================= */}
      <section id="billing" className="scroll-mt-20 py-16 lg:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 order-2 lg:order-1">
            <div className="hf-card p-6 sm:p-7 space-y-5">
              <div className="flex items-start justify-between border-b border-[#DADFD8] pb-4">
                <div>
                  <span className="text-[11px] font-mono-num uppercase text-[#68736B]">
                    Sample Tax Invoice
                  </span>
                  <h3 className="font-mono-num text-lg font-bold text-[#202923] mt-0.5">
                    INV-2026-0042
                  </h3>
                </div>
                <span className="hf-badge hf-badge-warning font-mono-num">PARTIALLY PAID</span>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between text-[#526157]">
                  <span>Pro Cloud Plan (Monthly)</span>
                  <span className="tabular-nums font-medium text-[#202923]">₹2,999.00</span>
                </div>
                <div className="flex justify-between text-[#236443]">
                  <span>Coupon Discount (SAVE10)</span>
                  <span className="tabular-nums font-medium">-₹299.90</span>
                </div>
                <div className="flex justify-between text-[#526157]">
                  <span>GST (18%)</span>
                  <span className="tabular-nums font-medium text-[#202923]">₹485.84</span>
                </div>
                <div className="border-t border-[#DADFD8] pt-3 flex justify-between font-semibold text-[#202923]">
                  <span>Total Invoice Amount</span>
                  <span className="tabular-nums">₹3,184.94</span>
                </div>
                <div className="flex justify-between text-xs text-[#526157]">
                  <span>Paid (Simulated Checkout)</span>
                  <span className="tabular-nums font-medium text-[#236443]">₹1,500.00</span>
                </div>
                <div className="flex justify-between text-xs font-semibold text-[#94601E]">
                  <span>Outstanding Balance</span>
                  <span className="tabular-nums">₹1,684.94</span>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 order-1 lg:order-2 space-y-5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#245B45] block">
              Invoicing &amp; Checkout
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#202923]">
              Accurate paise-level invoicing &amp; idempotent payments
            </h2>
            <p className="text-base text-[#526157] leading-relaxed">
              Every invoice preserves its historical line items, coupon discounts, and tax rate. Staff can issue one-time invoices, record partial payments, and process refunds while duplicate submissions are blocked by idempotency keys.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="hf-card-subtle p-4">
                <p className="text-sm font-semibold text-[#202923]">PDF Download</p>
                <p className="text-xs text-[#526157] mt-1">In-memory ReportLab tax statement</p>
              </div>
              <div className="hf-card-subtle p-4">
                <p className="text-sm font-semibold text-[#202923]">Test Mode Simulator</p>
                <p className="text-xs text-[#526157] mt-1">
                  Simulated payment &amp; dunning testing (no real bank charge)
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 5. LIVE PLAN CATALOG                                      */}
      {/* ========================================================= */}
      <section className="bg-[#F8F8F4] border-y border-[#DADFD8] py-16 lg:py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#245B45] block mb-2">
                Live Plan Catalog
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#202923]">
                Transparent plans from your active catalog
              </h2>
            </div>

            <div className="inline-flex bg-[#EDF0EB] p-1 rounded-md border border-[#DADFD8] w-fit">
              {['all', 'monthly', 'yearly'].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setInterval(opt)}
                  className={`px-3.5 py-1.5 rounded text-xs font-semibold capitalize transition-colors cursor-pointer ${
                    interval === opt
                      ? 'bg-[#245B45] text-white'
                      : 'text-[#526157] hover:text-[#202923]'
                  }`}
                >
                  {opt === 'all' ? 'All Plans' : opt}
                </button>
              ))}
            </div>
          </div>

          {plansLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="hf-card p-6 h-72 animate-pulse" />
              ))}
            </div>
          ) : plans.length === 0 ? (
            <div className="hf-card p-10 text-center text-sm text-[#526157]">
              No active plans found for this billing interval.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {plans.map((plan) => (
                <div
                  key={plan.id}
                  className={`hf-card p-6 flex flex-col justify-between ${
                    plan.code === 'pro' ? 'hf-card-featured' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-display text-lg font-semibold text-[#202923]">
                        {plan.name}
                      </h3>
                      {plan.code === 'pro' && (
                        <span className="hf-badge hf-badge-success">Recommended</span>
                      )}
                    </div>
                    <p className="text-sm text-[#526157] min-h-[40px]">
                      {plan.description || 'Complete subscription billing & cloud quota tier.'}
                    </p>
                    <div className="mt-5 pb-5 border-b border-[#DADFD8] flex items-baseline gap-1.5">
                      <span className="font-display tabular-nums text-3xl font-semibold text-[#142E25]">
                        {formatINR(plan.price_minor)}
                      </span>
                      <span className="text-xs text-[#68736B]">/{plan.billing_interval}</span>
                    </div>
                    <ul className="mt-5 space-y-2.5 text-sm text-[#202923]">
                      {(Array.isArray(plan.features)
                        ? plan.features
                        : ['Automated billing', 'PDF tax invoices']
                      )
                        .slice(0, 4)
                        .map((feat, idx) => (
                          <li key={idx} className="flex items-start gap-2.5">
                            <Check className="w-4 h-4 text-[#236443] shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(isAuthenticated ? homePath : '/register')}
                    className="hf-btn-primary mt-6 w-full py-2.5 px-4 text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>{isAuthenticated ? 'Manage Plan' : `Choose ${plan.name}`}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ========================================================= */}
      {/* 6. WHY BILLWISE + FAQ ACCORDION                           */}
      {/* ========================================================= */}
      <section id="faq" className="scroll-mt-20 py-16 lg:py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-10">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#245B45] block mb-2">
              Frequently Asked Questions
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#202923]">
              Built for financial accuracy and clear operations
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-[#526157]">
              Search common questions about roles, billing cycles, taxes, and simulated payments.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
            {[
              { icon: ShieldCheck, title: 'Customer Isolation', sub: 'Strict role & tenant scoping' },
              { icon: TrendingUp, title: 'True Revenue Split', sub: 'Collected vs. invoiced totals' },
              { icon: Users, title: 'Three Dedicated Portals', sub: 'Admin, Staff & Customer' },
            ].map((w) => {
              const Icon = w.icon;
              return (
                <div key={w.title} className="hf-card p-4 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-md bg-[#E3EBE2] text-[#245B45] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#202923]">{w.title}</p>
                    <p className="text-xs text-[#526157]">{w.sub}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Search Bar */}
          <div className="relative mb-5">
            <Search className="w-4 h-4 text-[#68736B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder="Search questions about subscriptions, GST, or payments..."
              aria-label="Search FAQ"
              className="hf-input w-full pl-10 pr-4 py-2.5 text-sm"
            />
          </div>

          {/* Compact Accordion */}
          <div className="space-y-2.5">
            {filteredFaqs.length === 0 ? (
              <div className="hf-card p-6 text-center text-sm text-[#526157]">
                No questions match your search.
              </div>
            ) : (
              filteredFaqs.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={item.q}
                    data-open={isOpen}
                    className="hf-accordion-item hf-card overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-[#F8F8F4] transition-colors"
                    >
                      <span className="text-sm font-semibold text-[#202923]">{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#526157] transition-transform duration-200 shrink-0 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <div className="hf-accordion-body">
                      <div className="hf-accordion-inner">
                        <div className="px-5 pb-4 pt-2 text-sm text-[#526157] leading-relaxed border-t border-[#DADFD8]">
                          {item.a}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 7. DARK FOREST CTA & FOOTER                               */}
      {/* ========================================================= */}
      <section className="bg-[#142E25] text-[#F4F3ED] py-16 px-4 sm:px-6 lg:px-8 border-t border-[#3C5749]">
        <div className="max-w-4xl mx-auto text-center space-y-5">
          <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight">
            Put your recurring billing on solid ground
          </h2>
          <p className="text-base text-[#C5D5C8] max-w-xl mx-auto">
            Create an account to explore Customer, Staff, and Admin workflows backed by live PostgreSQL billing records.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              to={isAuthenticated ? homePath : '/register'}
              className="hf-btn-dark-primary inline-flex items-center gap-2 px-6 py-3 text-sm"
            >
              <span>{isAuthenticated ? 'Open Workspace' : 'Get Started'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/pricing"
              className="hf-btn-dark-outline inline-flex items-center gap-2 px-6 py-3 text-sm"
            >
              <span>View Pricing</span>
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#3C5749] bg-[#142E25] text-[#C5D5C8] py-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
          <BillWiseLogo size={26} variant="dark" />
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium">
            <a href="#features" className="hover:text-[#F4F3ED] transition-colors">
              Features
            </a>
            <a href="#subscriptions" className="hover:text-[#F4F3ED] transition-colors">
              Lifecycle
            </a>
            <a href="#billing" className="hover:text-[#F4F3ED] transition-colors">
              Billing
            </a>
            <Link to="/pricing" className="hover:text-[#F4F3ED] transition-colors">
              Pricing
            </Link>
            <Link to="/login" className="hover:text-[#F4F3ED] transition-colors">
              Sign in
            </Link>
            <Link to="/register" className="hover:text-[#F4F3ED] transition-colors">
              Register
            </Link>
          </div>
          <p className="text-xs text-[#A4B9AC]">
            © {new Date().getFullYear()} BillWise. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
