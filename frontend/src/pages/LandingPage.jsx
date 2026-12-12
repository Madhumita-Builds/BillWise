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
  Server,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';

const FALLING_COINS = [
  { left: '4%', size: 42, dur: '6.8s', delay: '-1.2s', glyph: '₹' },
  { left: '11%', size: 32, dur: '8.2s', delay: '-4.5s', glyph: 'B' },
  { left: '18%', size: 50, dur: '7.1s', delay: '-2.8s', glyph: '₹' },
  { left: '25%', size: 36, dur: '9.0s', delay: '-6.1s', glyph: '₹' },
  { left: '33%', size: 46, dur: '6.4s', delay: '-0.7s', glyph: 'B' },
  { left: '41%', size: 30, dur: '7.9s', delay: '-5.2s', glyph: '₹' },
  { left: '54%', size: 34, dur: '8.4s', delay: '-3.1s', glyph: 'B' },
  { left: '62%', size: 48, dur: '6.6s', delay: '-4.9s', glyph: '₹' },
  { left: '70%', size: 38, dur: '7.4s', delay: '-1.9s', glyph: '₹' },
  { left: '77%', size: 54, dur: '8.8s', delay: '-6.4s', glyph: 'B' },
  { left: '84%', size: 36, dur: '6.2s', delay: '-2.3s', glyph: '₹' },
  { left: '91%', size: 46, dur: '7.7s', delay: '-5.6s', glyph: '₹' },
  { left: '96%', size: 32, dur: '8.1s', delay: '-0.9s', glyph: 'B' },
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

const LIGHT_BARS_LEFT = [
  { h: '420px', w: '68px' },
  { h: '340px', w: '68px' },
  { h: '260px', w: '68px' },
  { h: '185px', w: '68px' },
];

const LIGHT_BARS_RIGHT = [
  { h: '185px', w: '68px' },
  { h: '260px', w: '68px' },
  { h: '340px', w: '68px' },
  { h: '420px', w: '68px' },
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

  // Fetch live active catalog plans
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

  // Scroll reveal
  useEffect(() => {
    const els = document.querySelectorAll('.obs-reveal');
    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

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
    <div className="fw-page">
      <Navbar variant="dark" />

      {/* ========================================================= */}
      {/* 1. FULL-SCREEN CINEMATIC FOREST HERO + 3D METALLIC COINS  */}
      {/* ========================================================= */}
      <section className="relative min-h-[92vh] flex items-center justify-center overflow-hidden bg-[#071A13] border-b border-[rgba(155,231,181,0.12)]">
        {/* Stepped Emerald Light Bars (Zentrade/Fundora-inspired) */}
        <div
          aria-hidden="true"
          className="hidden lg:flex items-start justify-between absolute inset-x-0 top-0 pointer-events-none px-8 opacity-75"
        >
          <div className="flex items-start gap-2.5">
            {LIGHT_BARS_LEFT.map((bar, idx) => (
              <div
                key={`l-${idx}`}
                className="fw-light-bar rounded-b-2xl"
                style={{ width: bar.w, height: bar.h }}
              />
            ))}
          </div>
          <div className="flex items-start gap-2.5">
            {LIGHT_BARS_RIGHT.map((bar, idx) => (
              <div
                key={`r-${idx}`}
                className="fw-light-bar rounded-b-2xl"
                style={{ width: bar.w, height: bar.h }}
              />
            ))}
          </div>
        </div>

        {/* Central Forest Emerald Radial Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[780px] h-[520px] rounded-full opacity-60 blur-[130px]"
          style={{ background: 'radial-gradient(circle, #1D5E41 0%, #071A13 72%)' }}
        />

        {/* Falling 3D Metallic Coins */}
        <div aria-hidden="true" className="fw-coin-stage pointer-events-none absolute inset-0 overflow-hidden">
          {FALLING_COINS.map((coin, idx) => (
            <div
              key={idx}
              className="fw-coin-fall absolute top-0"
              style={{
                left: coin.left,
                '--dur': coin.dur,
                '--delay': coin.delay,
              }}
            >
              <div
                className="fw-coin-disc flex items-center justify-center font-mono-num font-bold text-[#071A13] shadow-2xl"
                style={{
                  width: `${coin.size}px`,
                  height: `${coin.size}px`,
                  fontSize: `${Math.round(coin.size * 0.42)}px`,
                }}
              >
                <span className="w-[74%] h-[74%] rounded-full border border-[#071A13]/30 flex items-center justify-center">
                  {coin.glyph}
                </span>
              </div>
            </div>
          ))}

          {/* Stationary 3D Hero Anchor Coins (Left & Right) */}
          <div className="hidden md:flex fw-coin-hover absolute left-[9%] bottom-[18%] z-0">
            <div className="fw-coin-disc w-20 h-20 flex items-center justify-center font-mono-num text-2xl font-extrabold text-[#071A13]">
              <span className="w-14 h-14 rounded-full border-2 border-[#071A13]/30 flex items-center justify-center">
                ₹
              </span>
            </div>
          </div>
          <div
            className="hidden md:flex fw-coin-hover absolute right-[10%] top-[24%] z-0"
            style={{ animationDelay: '-2.5s' }}
          >
            <div className="fw-coin-disc w-16 h-16 flex items-center justify-center font-mono-num text-xl font-extrabold text-[#071A13]">
              <span className="w-11 h-11 rounded-full border-2 border-[#071A13]/30 flex items-center justify-center">
                B
              </span>
            </div>
          </div>
        </div>

        {/* Hero Copy */}
        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center bw-fade-up">
          <span className="fw-badge mb-6">
            <span className="w-2 h-2 rounded-full bg-[#35B875]" />
            <span>Subscription Management &amp; Billing Platform</span>
          </span>

          <h1 className="font-display text-4xl sm:text-6xl lg:text-[68px] font-bold tracking-[-0.03em] leading-[1.04] text-[#F3F5EC]">
            Your subscriptions.
            <br />
            <span className="font-handwriting text-5xl sm:text-7xl lg:text-[84px] font-bold text-[#9BE7B5] tracking-normal inline-block">
              Under control.
            </span>
          </h1>

          <p className="mt-6 text-base sm:text-xl text-[#A7B9AD] max-w-2xl mx-auto leading-relaxed font-normal">
            Manage recurring billing, track payments and understand your subscription revenue — all in one place.
          </p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <Link
              to={isAuthenticated ? homePath : '/register'}
              className="fw-btn-primary inline-flex items-center gap-2.5 px-7 py-3.5 text-sm sm:text-base"
            >
              <span>{isAuthenticated ? 'Open Workspace' : 'Get Started'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <a
              href="#features"
              className="fw-btn-outline inline-flex items-center gap-2 px-7 py-3.5 text-sm sm:text-base"
            >
              <span>Explore Features</span>
            </a>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 2. FINANCIAL OVERVIEW / PRODUCT PREVIEW                   */}
      {/* ========================================================= */}
      <section className="py-20 lg:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto obs-reveal">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="fw-badge mb-4">Product Overview</span>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F3F5EC]">
            One command surface for recurring revenue
          </h2>
          <p className="mt-3 text-base text-[#A7B9AD]">
            Built around clean separation between Admin governance, Staff billing operations, and Customer self-service.
          </p>
        </div>

        <div className="fw-card-elevated p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[rgba(155,231,181,0.12)]">
            <div className="flex items-center gap-3">
              <BillWiseLogo size={28} showWordmark={false} />
              <div>
                <h3 className="text-base font-semibold text-[#F3F5EC]">
                  BillWise Billing Command Preview
                </h3>
                <p className="text-xs text-[#738A7B]">
                  Illustrative sample metrics — live account data appears after sign-in
                </p>
              </div>
            </div>
            <span className="fw-badge font-mono-num text-[11px]">ILLUSTRATIVE DEMO</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
            {[
              { label: 'Collected Revenue', val: '₹4,82,400', sub: 'Settled across paid invoices' },
              { label: 'Monthly Recurring (MRR)', val: '₹1,45,000', sub: 'Active recurring run-rate' },
              { label: 'Outstanding Balance', val: '₹28,900', sub: 'Tracked for collection' },
              { label: 'Renewal Rate', val: '96.4%', sub: 'Automated cycle retention' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="p-5 rounded-2xl bg-[#0D281C] border border-[rgba(155,231,181,0.12)]"
              >
                <span className="text-xs font-medium text-[#A7B9AD] block">{kpi.label}</span>
                <span className="font-mono-num text-2xl font-bold text-[#9BE7B5] mt-2 block">
                  {kpi.val}
                </span>
                <span className="text-xs text-[#738A7B] mt-1 block">{kpi.sub}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 3. KEY FEATURES                                           */}
      {/* ========================================================= */}
      <section
        id="features"
        className="fw-section-alt py-20 lg:py-24 px-4 sm:px-6 lg:px-8 border-y border-[rgba(155,231,181,0.12)] obs-reveal"
      >
        <div className="max-w-7xl mx-auto">
          <div className="max-w-2xl mb-12">
            <span className="fw-badge mb-4">Core Capabilities</span>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F3F5EC]">
              Everything required to run subscription billing cleanly
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                icon: RefreshCw,
                title: 'Subscription Lifecycle & Proration',
                desc: 'Create, pause, resume, cancel, and upgrade or downgrade plans mid-cycle with Decimal-exact second-level proration.',
              },
              {
                icon: FileText,
                title: 'GST-Ready PDF Invoices',
                desc: 'Generate downloadable PDF invoices containing seller details, customer GSTIN, coupon discounts, and tax breakdowns.',
              },
              {
                icon: Percent,
                title: 'Taxes, Coupons & Discounts',
                desc: 'Configure percentage or fixed coupon codes with expiry dates and usage limits alongside configurable GST rates.',
              },
              {
                icon: CreditCard,
                title: 'Payments, Partial Pay & Refunds',
                desc: 'Record partial or full payments, simulate success or failure in test mode, and issue staff-controlled refunds.',
              },
              {
                icon: Mail,
                title: 'Automated Renewals & Emails',
                desc: 'Celery Beat scanners process due renewals idempotently, retry past-due invoices, and dispatch SMTP notifications.',
              },
              {
                icon: Layers,
                title: 'Append-Only Ledger & RBAC',
                desc: 'Every invoice, payment, and refund writes an immutable ledger entry with strict Admin, Staff, and Customer isolation.',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <article key={feat.title} className="fw-card fw-card-hover p-7 space-y-3.5">
                  <div className="w-11 h-11 rounded-xl bg-[#123B2A] border border-[rgba(155,231,181,0.2)] text-[#9BE7B5] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-semibold text-[#F3F5EC]">{feat.title}</h3>
                  <p className="text-sm text-[#A7B9AD] leading-relaxed">{feat.desc}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 4. SUBSCRIPTION MANAGEMENT SHOWCASE                       */}
      {/* ========================================================= */}
      <section
        id="subscriptions"
        className="py-20 lg:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto obs-reveal"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <span className="fw-badge">Subscription State Machine</span>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F3F5EC]">
              Validated state transitions, zero silent corruption
            </h2>
            <p className="text-base text-[#A7B9AD] leading-relaxed">
              Every subscription tracks its active plan snapshot, billing interval, cycle start and end dates, and transition history—so changing a catalog price never corrupts existing subscribers.
            </p>
            <ul className="space-y-3 text-sm text-[#F3F5EC]">
              {[
                'Monthly & yearly billing intervals with calendar-safe dates',
                'Customer self-service pause, resume, and cancel flows',
                'Plan-gated cloud compute quotas enforced automatically',
              ].map((pt) => (
                <li key={pt} className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#123B2A] text-[#9BE7B5] flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-6">
            <div className="fw-card-elevated p-6 sm:p-7 space-y-4">
              <div className="flex items-center justify-between text-xs font-mono-num text-[#738A7B] border-b border-[rgba(155,231,181,0.12)] pb-3">
                <span>SUBSCRIPTION LIFECYCLE</span>
                <span className="text-[#9BE7B5]">ACTIVE → RENEWAL</span>
              </div>
              {[
                { state: 'ACTIVE', desc: 'Recurring billing cycle & cloud quotas unlocked', pill: 'bg-[#35B875]/20 text-[#9BE7B5]' },
                { state: 'PAUSED', desc: 'Billing paused on hold while preserving account history', pill: 'bg-[#E9A23B]/20 text-[#F7C873]' },
                { state: 'PAST_DUE', desc: 'Dunning retry window active after payment failure', pill: 'bg-[#E9A23B]/20 text-[#F7C873]' },
                { state: 'CANCELLED', desc: 'Terminated cleanly with archived invoice records', pill: 'bg-[#E45D70]/20 text-[#F49AA6]' },
              ].map((row) => (
                <div
                  key={row.state}
                  className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#0D281C] border border-[rgba(155,231,181,0.1)]"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#F3F5EC]">{row.state}</p>
                    <p className="text-xs text-[#A7B9AD] mt-0.5">{row.desc}</p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-mono-num font-semibold shrink-0 ${row.pill}`}>
                    {row.state}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 5. BILLING & PAYMENT MANAGEMENT SHOWCASE                  */}
      {/* ========================================================= */}
      <section
        id="billing"
        className="fw-section-alt py-20 lg:py-24 px-4 sm:px-6 lg:px-8 border-y border-[rgba(155,231,181,0.12)] obs-reveal"
      >
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 order-2 lg:order-1">
            <div className="fw-card-elevated p-6 sm:p-8 space-y-5">
              <div className="flex items-start justify-between border-b border-[rgba(155,231,181,0.12)] pb-4">
                <div>
                  <span className="text-[11px] font-mono-num uppercase text-[#738A7B]">
                    Sample Tax Invoice
                  </span>
                  <h3 className="font-mono-num text-lg font-bold text-[#F3F5EC] mt-0.5">
                    INV-2026-0042
                  </h3>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-mono-num font-semibold bg-[#35B875]/20 text-[#9BE7B5]">
                  PARTIALLY PAID
                </span>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between text-[#A7B9AD]">
                  <span>Pro Cloud Plan (Monthly)</span>
                  <span className="font-mono-num text-[#F3F5EC]">₹2,999.00</span>
                </div>
                <div className="flex justify-between text-[#9BE7B5]">
                  <span>Coupon Discount (SAVE10)</span>
                  <span className="font-mono-num">-₹299.90</span>
                </div>
                <div className="flex justify-between text-[#A7B9AD]">
                  <span>GST (18%)</span>
                  <span className="font-mono-num text-[#F3F5EC]">₹485.84</span>
                </div>
                <div className="border-t border-[rgba(155,231,181,0.12)] pt-3 flex justify-between font-semibold text-[#F3F5EC]">
                  <span>Total Invoice Amount</span>
                  <span className="font-mono-num">₹3,184.94</span>
                </div>
                <div className="flex justify-between text-xs text-[#A7B9AD]">
                  <span>Paid (Simulated Checkout)</span>
                  <span className="font-mono-num text-[#9BE7B5]">₹1,500.00</span>
                </div>
                <div className="flex justify-between text-xs font-semibold text-[#F7C873]">
                  <span>Outstanding Balance</span>
                  <span className="font-mono-num">₹1,684.94</span>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 order-1 lg:order-2 space-y-5">
            <span className="fw-badge">Invoicing &amp; Checkout</span>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F3F5EC]">
              Accurate paise-level invoicing &amp; idempotent payments
            </h2>
            <p className="text-base text-[#A7B9AD] leading-relaxed">
              Every invoice preserves its historical line items, coupon discounts, and tax rate. Staff can issue one-time invoices, record partial payments, and process refunds while duplicate submissions are blocked by idempotency keys.
            </p>
            <div className="grid grid-cols-2 gap-4 pt-1">
              <div className="p-4 rounded-xl bg-[#153D2B] border border-[rgba(155,231,181,0.12)]">
                <p className="text-sm font-semibold text-[#F3F5EC]">PDF Download</p>
                <p className="text-xs text-[#A7B9AD] mt-1">In-memory ReportLab tax statement</p>
              </div>
              <div className="p-4 rounded-xl bg-[#153D2B] border border-[rgba(155,231,181,0.12)]">
                <p className="text-sm font-semibold text-[#F3F5EC]">Test Mode Simulator</p>
                <p className="text-xs text-[#A7B9AD] mt-1">Safe payment &amp; dunning testing</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 6. ANALYTICS & LIVE PLAN CATALOG                          */}
      {/* ========================================================= */}
      <section className="py-20 lg:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto obs-reveal">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div>
            <span className="fw-badge mb-3">Analytics &amp; Live Plans</span>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F3F5EC]">
              Transparent plans powered by your live catalog
            </h2>
          </div>

          <div className="inline-flex bg-[#0D281C] p-1 rounded-full border border-[rgba(155,231,181,0.16)] w-fit">
            {['all', 'monthly', 'yearly'].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setInterval(opt)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold capitalize transition cursor-pointer ${
                  interval === opt
                    ? 'bg-[#35B875] text-[#071A13]'
                    : 'text-[#A7B9AD] hover:text-[#F3F5EC]'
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
              <div key={i} className="fw-card p-8 h-72 animate-pulse" />
            ))}
          </div>
        ) : plans.length === 0 ? (
          <div className="fw-card p-10 text-center text-sm text-[#A7B9AD]">
            No active plans found for this billing interval.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className={`fw-card fw-card-hover p-7 flex flex-col justify-between ${
                  plan.code === 'pro' ? 'border-[#35B875]' : ''
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xl font-semibold text-[#F3F5EC]">{plan.name}</h3>
                    {plan.code === 'pro' && <span className="fw-badge text-[11px]">Popular</span>}
                  </div>
                  <p className="text-sm text-[#A7B9AD] min-h-[40px]">
                    {plan.description || 'Complete subscription billing & cloud quota tier.'}
                  </p>
                  <div className="mt-5 pb-5 border-b border-[rgba(155,231,181,0.12)] flex items-baseline gap-1.5">
                    <span className="font-mono-num text-3xl font-bold text-[#9BE7B5]">
                      {formatINR(plan.price_minor)}
                    </span>
                    <span className="text-xs text-[#738A7B]">/{plan.billing_interval}</span>
                  </div>
                  <ul className="mt-5 space-y-2.5 text-sm text-[#F3F5EC]">
                    {(Array.isArray(plan.features)
                      ? plan.features
                      : ['Automated billing', 'PDF tax invoices']
                    )
                      .slice(0, 4)
                      .map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#35B875] shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => navigate(isAuthenticated ? homePath : '/register')}
                  className="fw-btn-primary mt-7 w-full py-2.5 px-4 text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{isAuthenticated ? 'Manage Plan' : `Choose ${plan.name}`}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ========================================================= */}
      {/* 7. WHY BILLWISE + ZENTRADE-INSPIRED INTERACTIVE FAQ       */}
      {/* ========================================================= */}
      <section
        id="faq"
        className="fw-section-alt py-20 lg:py-24 px-4 sm:px-6 lg:px-8 border-t border-[rgba(155,231,181,0.12)] obs-reveal"
      >
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-10">
            <span className="fw-badge mb-4">Why BillWise &amp; FAQ</span>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F3F5EC]">
              Built for financial accuracy and clear operations
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#A7B9AD]">
              Search common questions about roles, billing cycles, taxes, and simulated payments.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10">
            {[
              { icon: ShieldCheck, title: 'Customer Isolation', sub: 'Strict role & tenant scoping' },
              { icon: TrendingUp, title: 'True Revenue Split', sub: 'Collected vs. invoiced totals' },
              { icon: Users, title: 'Three Dedicated Portals', sub: 'Admin, Staff & Customer' },
            ].map((w) => {
              const Icon = w.icon;
              return (
                <div key={w.title} className="fw-card p-5 flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#123B2A] text-[#9BE7B5] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#F3F5EC]">{w.title}</p>
                    <p className="text-xs text-[#A7B9AD]">{w.sub}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Search Bar */}
          <div className="relative mb-6">
            <Search className="w-4 h-4 text-[#738A7B] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder="Search questions about subscriptions, GST, or payments..."
              className="fw-input w-full pl-11 pr-4 py-3.5 text-sm placeholder-[#738A7B]"
            />
          </div>

          {/* Accordion */}
          <div className="space-y-3">
            {filteredFaqs.length === 0 ? (
              <div className="fw-card p-6 text-center text-sm text-[#A7B9AD]">
                No questions match your search.
              </div>
            ) : (
              filteredFaqs.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={item.q}
                    data-open={isOpen}
                    className="fw-accordion-item fw-card overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 cursor-pointer"
                    >
                      <span className="text-sm sm:text-base font-medium text-[#F3F5EC]">
                        {item.q}
                      </span>
                      <span
                        className={`w-8 h-8 rounded-full border border-[rgba(155,231,181,0.2)] flex items-center justify-center text-[#9BE7B5] transition-transform duration-200 shrink-0 ${
                          isOpen ? 'rotate-180 bg-[#123B2A]' : ''
                        }`}
                      >
                        <ChevronDown className="w-4 h-4" />
                      </span>
                    </button>
                    <div className="fw-accordion-body">
                      <div className="fw-accordion-inner">
                        <div className="px-6 pb-5 pt-1 text-sm text-[#A7B9AD] leading-relaxed border-t border-[rgba(155,231,181,0.1)]">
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
      {/* 8. FINAL CTA                                              */}
      {/* ========================================================= */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto obs-reveal">
        <div className="fw-card-elevated p-10 sm:p-14 text-center">
          <span className="fw-badge mb-4">Ready to Launch</span>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F3F5EC]">
            Put your recurring billing on solid ground
          </h2>
          <p className="mt-3 text-base text-[#A7B9AD] max-w-xl mx-auto">
            Create an account to explore Customer, Staff, and Admin workflows backed by live PostgreSQL billing records.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link
              to={isAuthenticated ? homePath : '/register'}
              className="fw-btn-primary inline-flex items-center gap-2 px-7 py-3.5 text-sm sm:text-base"
            >
              <span>{isAuthenticated ? 'Open Workspace' : 'Get Started'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/pricing"
              className="fw-btn-outline inline-flex items-center gap-2 px-7 py-3.5 text-sm sm:text-base"
            >
              <span>View Pricing</span>
            </Link>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 9. PROFESSIONAL FOOTER                                    */}
      {/* ========================================================= */}
      <footer className="border-t border-[rgba(155,231,181,0.12)] bg-[#071A13] py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
          <BillWiseLogo size={28} variant="dark" />
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-[#A7B9AD]">
            <a href="#features" className="hover:text-[#9BE7B5] transition">
              Features
            </a>
            <a href="#subscriptions" className="hover:text-[#9BE7B5] transition">
              Subscriptions
            </a>
            <a href="#billing" className="hover:text-[#9BE7B5] transition">
              Billing
            </a>
            <Link to="/pricing" className="hover:text-[#9BE7B5] transition">
              Pricing
            </Link>
            <Link to="/login" className="hover:text-[#9BE7B5] transition">
              Login
            </Link>
            <Link to="/register" className="hover:text-[#9BE7B5] transition">
              Register
            </Link>
          </div>
          <p className="text-xs text-[#738A7B]">
            © {new Date().getFullYear()} BillWise. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
