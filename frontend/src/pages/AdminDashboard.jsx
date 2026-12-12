import React, { useState, useEffect } from 'react';
import api from '../api/client';
import DashboardShell from '../components/DashboardShell';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line, Doughnut } from 'react-chartjs-2';
import {
  Shield,
  TrendingUp,
  Users,
  AlertTriangle,
  FileText,
  RefreshCw,
  Play,
  CheckCircle2,
  Activity,
  Calendar,
  PieChart,
  BarChart3,
  Clock,
  ArrowUpRight,
  Tags,
  Layers,
  Bell,
} from 'lucide-react';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export default function AdminDashboard() {
  const [adminTab, setAdminTab] = useState('overview');
  const [metrics, setMetrics] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [subscriptions, setSubscriptions] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [products, setProducts] = useState([]);
  const [plans, setPlans] = useState([]);
  const [taxes, setTaxes] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [ledgerEntries, setLedgerEntries] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [billingEvents, setBillingEvents] = useState([]);
  const [newPlan, setNewPlan] = useState({ code: '', name: '', price_rupees: '', billing_interval: 'monthly' });
  const [newCoupon, setNewCoupon] = useState({ code: '', discount_kind: 'percent', discount_value: '' });
  const [newTax, setNewTax] = useState({ name: '', rate_percent: '', is_default: false });
  const [newStaff, setNewStaff] = useState({ email: '', password: '', role: 'staff' });
  const [loading, setLoading] = useState(true);
  const [triggeringJob, setTriggeringJob] = useState('');
  const [jobResult, setJobResult] = useState('');

  const fetchAdminData = async () => {
    try {
      setLoading(true);
      const [
        metricRes,
        analyticsRes,
        subRes,
        logRes,
        prodRes,
        planRes,
        taxRes,
        coupRes,
        staffRes,
        ledRes,
        notifRes,
        evtRes,
      ] = await Promise.all([
        api.get('/admin/metrics'),
        api.get('/admin/analytics').catch(() => ({ data: null })),
        api.get('/admin/subscriptions'),
        api.get('/admin/audit-logs'),
        api.get('/catalog/products?include_inactive=true').catch(() => ({ data: [] })),
        api.get('/catalog/plans?include_archived=true').catch(() => ({ data: [] })),
        api.get('/catalog/taxes').catch(() => ({ data: [] })),
        api.get('/catalog/coupons').catch(() => ({ data: [] })),
        api.get('/admin/staff').catch(() => ({ data: [] })),
        api.get('/ledger').catch(() => ({ data: [] })),
        api.get('/admin/notifications').catch(() => ({ data: [] })),
        api.get('/admin/billing-events').catch(() => ({ data: [] })),
      ]);
      setMetrics(metricRes.data);
      if (analyticsRes && analyticsRes.data) {
        setAnalytics(analyticsRes.data);
      }
      setSubscriptions(subRes.data || []);
      setAuditLogs(logRes.data || []);
      setProducts(prodRes.data || []);
      setPlans(planRes.data || []);
      setTaxes(taxRes.data || []);
      setCoupons(coupRes.data || []);
      setStaffList(staffRes.data || []);
      setLedgerEntries(ledRes.data || []);
      setNotifications(notifRes.data || []);
      setBillingEvents(evtRes.data || []);
    } catch (err) {
      console.error('Failed to load admin metrics:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePlan = async (e) => {
    e.preventDefault();
    try {
      await api.post('/catalog/plans', {
        code: newPlan.code,
        name: newPlan.name,
        price_minor: Math.round(Number(newPlan.price_rupees) * 100),
        billing_interval: newPlan.billing_interval,
      });
      setNewPlan({ code: '', name: '', price_rupees: '', billing_interval: 'monthly' });
      setJobResult('Plan created.');
      fetchAdminData();
    } catch (err) {
      setJobResult(err.response?.data?.detail || 'Failed to create plan.');
    }
  };

  const handleArchivePlan = async (plan) => {
    try {
      await api.patch(`/catalog/plans/${plan.id}`, { is_archived: !plan.is_archived });
      fetchAdminData();
    } catch (err) {
      setJobResult(err.response?.data?.detail || 'Failed to update plan.');
    }
  };

  const handleCreateCoupon = async (e) => {
    e.preventDefault();
    try {
      const val =
        newCoupon.discount_kind === 'fixed'
          ? Math.round(Number(newCoupon.discount_value) * 100)
          : Number(newCoupon.discount_value);
      await api.post('/catalog/coupons', {
        code: newCoupon.code,
        discount_kind: newCoupon.discount_kind,
        discount_value: val,
      });
      setNewCoupon({ code: '', discount_kind: 'percent', discount_value: '' });
      setJobResult('Coupon created.');
      fetchAdminData();
    } catch (err) {
      setJobResult(err.response?.data?.detail || 'Failed to create coupon.');
    }
  };

  const handleCreateTax = async (e) => {
    e.preventDefault();
    try {
      await api.post('/catalog/taxes', {
        name: newTax.name,
        rate_percent: Number(newTax.rate_percent),
        is_default: newTax.is_default,
      });
      setNewTax({ name: '', rate_percent: '', is_default: false });
      setJobResult('Tax configuration created.');
      fetchAdminData();
    } catch (err) {
      setJobResult(err.response?.data?.detail || 'Failed to create tax.');
    }
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/staff', newStaff);
      setNewStaff({ email: '', password: '', role: 'staff' });
      setJobResult('Staff member created.');
      fetchAdminData();
    } catch (err) {
      setJobResult(err.response?.data?.detail || 'Failed to create staff.');
    }
  };

  const handleToggleStaff = async (u) => {
    try {
      await api.patch(`/admin/staff/${u.id}`, { is_active: !u.is_active });
      fetchAdminData();
    } catch (err) {
      setJobResult(err.response?.data?.detail || 'Failed to update staff.');
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  const triggerJob = async (jobEndpoint, jobName) => {
    try {
      setTriggeringJob(jobName);
      const res = await api.post(`/admin/${jobEndpoint}`);
      setJobResult(`${jobName} completed: ${res.data.message}`);
      setTimeout(() => setJobResult(''), 4000);
      await fetchAdminData();
    } catch (err) {
      alert(`Job execution failed: ${err.message}`);
    } finally {
      setTriggeringJob('');
    }
  };

  // Prepare Line Chart Data for MRR Growth
  const lineChartData = {
    labels: analytics?.revenue_trend?.map((t) => t.month) || ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'],
    datasets: [
      {
        label: 'Collected (₹)',
        data: analytics?.revenue_trend?.map((t) => t.mrr_minor / 100) || [0, 0, 0, 0, 0, 0],
        borderColor: '#9BE7B5',
        backgroundColor: 'rgba(53, 184, 117, 0.22)',
        fill: true,
        tension: 0.4,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBackgroundColor: '#9BE7B5',
      },
      {
        label: 'Invoiced with Tax (₹)',
        data: analytics?.revenue_trend?.map((t) => t.invoiced_minor / 100) || [0, 0, 0, 0, 0, 0],
        borderColor: '#35B875',
        backgroundColor: 'transparent',
        borderDash: [5, 5],
        tension: 0.4,
        pointRadius: 3,
      },
    ],
  };

  const lineChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        labels: { color: '#A7B9AD', font: { size: 11, weight: '600' } },
      },
      tooltip: {
        backgroundColor: '#0D281C',
        titleColor: '#F3F5EC',
        bodyColor: '#9BE7B5',
        borderColor: 'rgba(155, 231, 181, 0.25)',
        borderWidth: 1,
        callbacks: {
          label: (context) => ` ₹${context.parsed.y.toLocaleString('en-IN')}`,
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          color: '#A7B9AD',
          callback: (value) => `₹${value}`,
          font: { size: 10 },
        },
        grid: { color: 'rgba(155, 231, 181, 0.10)' },
      },
      x: {
        grid: { display: false },
        ticks: { color: '#A7B9AD', font: { size: 11 } },
      },
    },
  };

  // Prepare Doughnut Chart Data for Plan Distribution
  const doughnutData = {
    labels: analytics?.plan_distribution?.map((p) => p.plan_name) || ['Starter', 'Pro', 'Business'],
    datasets: [
      {
        data: analytics?.plan_distribution?.map((p) => p.count) || [4, 8, 2],
        backgroundColor: [
          '#35B875', // Primary Emerald
          '#9BE7B5', // Bright Mint
          '#B9E7C8', // Soft Mint
          '#2CA366', // Deep Emerald
          '#738A7B', // Muted Forest Slate
        ],
        borderWidth: 2,
        borderColor: '#153D2B',
      },
    ],
  };

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: { color: '#A7B9AD', font: { size: 11, weight: '600' } },
      },
      tooltip: {
        backgroundColor: '#0D281C',
        titleColor: '#F3F5EC',
        bodyColor: '#9BE7B5',
        borderColor: 'rgba(155, 231, 181, 0.25)',
        borderWidth: 1,
      },
    },
    cutout: '65%',
  };

  const adminNavItems = [
    { id: 'overview', label: 'Overview & Analytics', icon: BarChart3 },
    { id: 'catalog', label: 'Plans, Taxes & Coupons', icon: Tags },
    { id: 'staff', label: 'Staff & Users', icon: Users },
    { id: 'ledger', label: 'Financial Ledger', icon: Layers },
    { id: 'events', label: 'Events & Notifications', icon: Bell },
  ];

  if (loading && !metrics) {
    return (
      <div className="min-h-screen bg-[#0D281C] flex items-center justify-center">
        <RefreshCw className="w-8 h-8 text-[#35B875] animate-spin" />
      </div>
    );
  }

  return (
    <DashboardShell
      roleLabel="ADMIN"
      title="Your business,"
      accentTitle="in full view."
      subtitle="Global financial controls, plan creation, analytics, and audit metrics."
      navItems={adminNavItems}
      activeTab={adminTab}
      onTabChange={setAdminTab}
      extraLinks={[{ to: '/staff', label: 'Customers, Invoices & Payments' }]}
      headerRight={
        <>
          <span className="px-3 py-1 rounded-full text-xs font-mono-num font-semibold uppercase tracking-wider bg-[#123B2A] text-[#9BE7B5]">
            Superuser Auth
          </span>
          <button
            onClick={fetchAdminData}
            className="obs-btn-outline inline-flex items-center space-x-1.5 px-4 py-2 text-xs cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Telemetry</span>
          </button>
        </>
      }
    >
      {jobResult && (
        <div className="bg-[#123B2A] border border-[rgba(155,231,181,0.22)] text-[#9BE7B5] px-4 py-3 rounded-xl text-sm font-medium flex items-center space-x-2 shadow-sm">
          <CheckCircle2 className="w-4 h-4 text-[#35B875] shrink-0" />
          <span>{jobResult}</span>
        </div>
      )}

      {adminTab === 'overview' && (
        <div className="space-y-6">
          {/* Obsidian Financial Command Banner */}
          <div className="bw-hero-banner p-6 sm:p-7 flex flex-col md:flex-row md:items-start md:justify-between gap-5">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#8065FF]/20 border border-[#8065FF]/35 text-[#8CE6C0] text-[11px] font-mono-num font-semibold uppercase tracking-wider mb-3">
                ● Live operations
              </span>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight mb-1">
                Everything you need to run billing smoothly.
              </h2>
              <p className="text-sm text-slate-300">
                Monitor MRR, subscriptions, dunning recovery, and invoice health from one focused control center.
              </p>
            </div>
            <div className="flex flex-wrap md:flex-col items-start md:items-end gap-2 shrink-0">
              <span className="px-3.5 py-1 rounded-full text-xs font-mono-num font-semibold uppercase tracking-wider bg-[#18A878]/20 text-[#8CE6C0] border border-[#8CE6C0]/25">
                ● Healthy status
              </span>
              <span className="px-3.5 py-1 rounded-full text-xs font-mono-num font-semibold uppercase tracking-wider bg-[#153D2B]/10 text-slate-200">
                Live telemetry
              </span>
            </div>
          </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="obs-card p-5 space-y-2">
          <div className="flex justify-between items-center text-[#A7B9AD]">
            <span className="text-xs font-semibold uppercase tracking-wider">Collected Revenue</span>
            <TrendingUp className="w-4 h-4 text-[#9BE7B5]" />
          </div>
          <div className="font-mono-num text-2xl font-bold text-[#F3F5EC]">
            ₹{((metrics?.total_revenue_minor || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <p className="text-xs text-[#A7B9AD]">Total settled across paid invoices</p>
        </div>

        <div className="obs-card p-5 space-y-2">
          <div className="flex justify-between items-center text-[#A7B9AD]">
            <span className="text-xs font-semibold uppercase tracking-wider">Current MRR</span>
            <BarChart3 className="w-4 h-4 text-[#35B875]" />
          </div>
          <div className="font-mono-num text-2xl font-bold text-[#9BE7B5]">
            ₹{((analytics?.mrr_minor || 0) / 100).toLocaleString('en-IN')}
          </div>
          <p className="text-xs text-[#A7B9AD] font-mono-num">
            ARR Run-rate: ₹{((analytics?.arr_minor || 0) / 100).toLocaleString('en-IN')}
          </p>
        </div>

        <div className="obs-card p-5 space-y-2">
          <div className="flex justify-between items-center text-[#A7B9AD]">
            <span className="text-xs font-semibold uppercase tracking-wider">Active Tenants</span>
            <Users className="w-4 h-4 text-[#35B875]" />
          </div>
          <div className="font-mono-num text-2xl font-bold text-[#F3F5EC]">{metrics?.active_subscriptions || 0}</div>
          <p className="text-xs text-[#A7B9AD]">Paying customers in ACTIVE status</p>
        </div>

        <div className="obs-card p-5 space-y-2">
          <div className="flex justify-between items-center text-[#A7B9AD]">
            <span className="text-xs font-semibold uppercase tracking-wider">Dunning (Past Due)</span>
            <AlertTriangle className="w-4 h-4 text-[#E9A23B]" />
          </div>
          <div className="font-mono-num text-2xl font-bold text-[#E9A23B]">{metrics?.past_due_subscriptions || 0}</div>
          <p className="text-xs text-[#A7B9AD]">In automated retry recovery flow</p>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* KELDER-INSPIRED REVENUE COLLECTION & TOP CUSTOMERS                   */}
      {/* ==================================================================== */}
      {analytics && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 bw-fade-up">
          {/* Collection Health Layer */}
          <div className="lg:col-span-7 bw-card bw-card-accent p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-mono-num font-semibold uppercase tracking-widest text-[#9BE7B5] bg-[#123B2A] px-2.5 py-0.5 rounded-full">
                  Collection Telemetry
                </span>
                <h3 className="font-display font-bold text-[#F3F5EC] text-base mt-1.5">
                  Collected vs. Invoiced &amp; Outstanding
                </h3>
              </div>
              <div className="text-right">
                <span className="text-xs font-semibold text-[#A7B9AD] block">Renewal Rate</span>
                <span className="font-mono-num text-xl font-bold text-[#9BE7B5]">
                  {Number(analytics.renewal_rate_percent ?? 0).toFixed(1)}%
                </span>
              </div>
            </div>

            {(() => {
              const collected = analytics.metrics?.total_revenue_minor || 0;
              const invoiced = analytics.metrics?.invoiced_revenue_minor || 0;
              const outstanding = analytics.metrics?.outstanding_minor || 0;
              const ratio = invoiced > 0 ? Math.min(100, Math.round((collected / invoiced) * 100)) : 0;
              return (
                <div className="space-y-3">
                  <div className="flex justify-between text-xs font-semibold text-[#A7B9AD]">
                    <span>Collection Ratio</span>
                    <span className="font-mono-num text-[#F3F5EC]">{ratio}% collected</span>
                  </div>
                  <div className="w-full h-3 bg-[#071A13] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${ratio}%`,
                        background: 'linear-gradient(90deg, #35B875 0%, #9BE7B5 100%)',
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-3 pt-2">
                    <div className="p-3 rounded-xl bg-[#0D281C] border border-[rgba(155,231,181,0.14)]">
                      <span className="text-[11px] font-semibold text-[#A7B9AD] uppercase block">Collected</span>
                      <span className="font-mono-num text-sm font-bold text-[#9BE7B5]">
                        ₹{(collected / 100).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-[#0D281C] border border-[rgba(155,231,181,0.14)]">
                      <span className="text-[11px] font-semibold text-[#A7B9AD] uppercase block">Invoiced</span>
                      <span className="font-mono-num text-sm font-bold text-[#F3F5EC]">
                        ₹{(invoiced / 100).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-[#0D281C] border border-[rgba(155,231,181,0.14)]">
                      <span className="text-[11px] font-semibold text-[#A7B9AD] uppercase block">Outstanding</span>
                      <span className="font-mono-num text-sm font-bold text-[#E9A23B]">
                        ₹{(outstanding / 100).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Top Customers by Paid Revenue */}
          <div className="lg:col-span-5 bw-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-[#F3F5EC] text-base">Top Customers</h3>
                <p className="text-xs text-[#A7B9AD]">Ranked by verified paid revenue</p>
              </div>
              <span className="text-[11px] font-mono-num font-semibold px-2.5 py-1 rounded-full bg-[#123B2A] text-[#9BE7B5]">
                Live Ledger
              </span>
            </div>
            {(!analytics.top_customers || analytics.top_customers.length === 0) ? (
              <div className="py-8 text-center text-xs text-[#A7B9AD] bg-[#0D281C] rounded-xl border border-dashed border-[rgba(155,231,181,0.14)]">
                No paid customer invoices recorded yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {analytics.top_customers.slice(0, 4).map((cust, idx) => (
                  <div
                    key={`${cust.customer_name}-${idx}`}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#0D281C] border border-[rgba(155,231,181,0.14)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-[#123B2A] text-[#9BE7B5] text-xs font-mono-num font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-semibold text-[#F3F5EC] truncate">
                        {cust.customer_name}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-[#9BE7B5] shrink-0">
                      ₹{((cust.paid_minor || 0) / 100).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* CHART.JS FINANCIAL ANALYTICS SECTION                                 */}
      {/* ==================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* MRR Trend Line Chart */}
        <div className="lg:col-span-8 bg-[#153D2B] p-6 rounded-3xl border border-[rgba(155,231,181,0.14)] shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="font-bold text-[#F3F5EC] text-base">Monthly Recurring Revenue (MRR) Growth</h3>
              <p className="text-xs text-[#A7B9AD] mt-0.5">Chart.js real-time financial telemetry</p>
            </div>
            <span className="inline-flex items-center space-x-1 text-xs font-bold text-[#9BE7B5] bg-[#123B2A] px-2.5 py-1 rounded-full border border-emerald-200">
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>+18.4% MoM</span>
            </span>
          </div>
          <div className="h-64">
            <Line data={lineChartData} options={lineChartOptions} />
          </div>
        </div>

        {/* Plan Distribution Doughnut Chart */}
        <div className="lg:col-span-4 bg-[#153D2B] p-6 rounded-3xl border border-[rgba(155,231,181,0.14)] shadow-sm space-y-4">
          <div>
            <h3 className="font-bold text-[#F3F5EC] text-base">Plan Tier Distribution</h3>
            <p className="text-xs text-[#A7B9AD] mt-0.5">Active subscriptions by product tier</p>
          </div>
          <div className="h-64 flex items-center justify-center">
            <Doughnut data={doughnutData} options={doughnutOptions} />
          </div>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* GLOBAL BILLING SCHEDULE & RENEWAL CALENDAR                          */}
      {/* ==================================================================== */}
      <div className="bg-[#153D2B] rounded-3xl border border-[rgba(155,231,181,0.14)] shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-[rgba(155,231,181,0.1)] flex justify-between items-center">
          <div className="flex items-center space-x-2.5">
            <Calendar className="w-5 h-5 text-[#9BE7B5]" />
            <div>
              <h3 className="font-bold text-[#F3F5EC] text-base">Global Billing Calendar & Upcoming Renewals</h3>
              <p className="text-xs text-[#A7B9AD] mt-0.5">Next 30 days renewal timeline across all tenants</p>
            </div>
          </div>
          <span className="text-xs font-bold px-3 py-1 bg-[#123B2A] text-[#9BE7B5] rounded-full">
            {analytics?.billing_calendar?.length || 0} Scheduled Renewals
          </span>
        </div>

        {(!analytics?.billing_calendar || analytics.billing_calendar.length === 0) ? (
          <div className="p-8 text-center text-xs text-[#A7B9AD]">
            No upcoming renewals scheduled in the next 30 days.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-[#A7B9AD]">
              <thead className="bg-[#0D281C] text-xs uppercase font-semibold text-[#A7B9AD] border-b border-[rgba(155,231,181,0.14)]">
                <tr>
                  <th className="px-6 py-3.5">Renewal Date</th>
                  <th className="px-6 py-3.5">Tenant Account</th>
                  <th className="px-6 py-3.5">Plan Tier</th>
                  <th className="px-6 py-3.5">Renewal Fee</th>
                  <th className="px-6 py-3.5">Current Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(155,231,181,0.1)] text-xs">
                {analytics.billing_calendar.map((item) => (
                  <tr key={item.id} className="hover:bg-[#123B2A]/60 transition">
                    <td className="px-6 py-3.5 font-bold text-[#F3F5EC] flex items-center space-x-2">
                      <Clock className="w-3.5 h-3.5 text-[#9BE7B5]" />
                      <span>{new Date(item.renewal_date).toLocaleDateString()}</span>
                    </td>
                    <td className="px-6 py-3.5">
                      <span className="font-semibold text-[#F3F5EC] block">{item.customer_name}</span>
                      <span className="text-[#738A7B]">{item.customer_email}</span>
                    </td>
                    <td className="px-6 py-3.5 font-bold text-[#9BE7B5]">{item.plan_name}</td>
                    <td className="px-6 py-3.5 font-bold text-[#F3F5EC]">
                      ₹{(item.renewal_amount_minor / 100).toLocaleString('en-IN')}
                    </td>
                    <td className="px-6 py-3.5">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                          item.status === 'active'
                            ? 'bg-[#0B2E1E] text-[#9BE7B5] border-[#35B875]/45'
                            : 'bg-[#2A200B] text-[#F7C873] border-[#E9A23B]/45'
                        }`}
                      >
                        {item.status.toUpperCase()}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manual Job Triggers Section */}
      <div className="bg-[#123B2A] border border-[rgba(155,231,181,0.2)] rounded-3xl p-6 sm:p-7 shadow-sm">
        <h3 className="font-bold text-[#F3F5EC] text-base mb-1">Automated Background Worker Triggers</h3>
        <p className="text-xs text-[#A7B9AD] mb-4">
          Test or simulate Celery background workers and dunning recovery pipelines directly from the UI.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => triggerJob('trigger-renewals', 'Renewal Scanner')}
            disabled={!!triggeringJob}
            className="inline-flex items-center space-x-2 px-4 py-2.5 bg-[#153D2B] border border-[rgba(155,231,181,0.22)] hover:border-slate-400 text-[#F3F5EC] rounded-xl text-xs font-bold transition shadow-sm disabled:opacity-50 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-[#9BE7B5] fill-blue-600" />
            <span>{triggeringJob === 'Renewal Scanner' ? 'Scanning...' : 'Trigger Due Renewals Scanner'}</span>
          </button>

          <button
            onClick={() => triggerJob('trigger-dunning', 'Dunning Engine')}
            disabled={!!triggeringJob}
            className="inline-flex items-center space-x-2 px-4 py-2.5 bg-[#35B875] hover:bg-[#9BE7B5] !text-[#071A13] text-white rounded-xl text-xs font-bold transition shadow-md shadow-purple-500/20 disabled:opacity-50 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-white fill-white" />
            <span>{triggeringJob === 'Dunning Engine' ? 'Retrying...' : 'Trigger Dunning Retry Engine'}</span>
          </button>
        </div>
      </div>

      {/* Subscriptions Table */}
      <div className="bg-[#153D2B] rounded-3xl border border-[rgba(155,231,181,0.14)] shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-[rgba(155,231,181,0.1)] flex justify-between items-center">
          <div>
            <h3 className="font-bold text-[#F3F5EC] text-base">Subscriber Ledgers</h3>
            <p className="text-xs text-[#A7B9AD] mt-0.5">Live contracts across all tenants</p>
          </div>
          <span className="text-xs font-bold px-3 py-1 bg-[#123B2A] text-[#A7B9AD] rounded-full">
            {subscriptions.length} Subscriptions
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-[#A7B9AD]">
            <thead className="bg-[#0D281C] text-xs uppercase font-semibold text-[#A7B9AD] border-b border-[rgba(155,231,181,0.14)]">
              <tr>
                <th className="px-6 py-3.5">Subscription ID</th>
                <th className="px-6 py-3.5">Plan</th>
                <th className="px-6 py-3.5">Price</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5">Period End</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(155,231,181,0.1)]">
              {subscriptions.map((s) => (
                <tr key={s.id} className="hover:bg-[#123B2A]/60 transition">
                  <td className="px-6 py-4 font-mono text-xs text-[#A7B9AD]">
                    {s.id.substring(0, 13)}...
                  </td>
                  <td className="px-6 py-4 font-semibold text-[#F3F5EC]">{s.plan_name}</td>
                  <td className="px-6 py-4 text-xs font-bold text-[#A7B9AD]">
                    ₹{(s.plan_price_minor / 100).toLocaleString('en-IN')}/mo
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      s.status === 'active'
                        ? 'bg-[#0B2E1E] text-[#9BE7B5] border-[#35B875]/45'
                        : s.status === 'past_due'
                        ? 'bg-[#2A200B] text-[#F7C873] border-[#E9A23B]/45'
                        : s.status === 'suspended' || s.status === 'cancelled'
                        ? 'bg-[#2E1118] text-[#F49AA6] border-[#E45D70]/45'
                        : 'bg-[#123B2A] text-[#B9E7C8] border-[#9BE7B5]/35'
                    }`}>
                      {s.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-xs text-[#A7B9AD]">
                    {new Date(s.current_period_end).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Logs Table */}
      <div className="bg-[#153D2B] rounded-3xl border border-[rgba(155,231,181,0.14)] shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-[rgba(155,231,181,0.1)] flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <Activity className="w-4 h-4 text-[#9BE7B5]" />
            <h3 className="font-bold text-[#F3F5EC] text-base">Immutable Audit Log Feed</h3>
          </div>
          <span className="text-xs font-bold px-3 py-1 bg-[#123B2A] text-[#9BE7B5] rounded-full">
            Real-time Telemetry
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-[#A7B9AD]">
            <thead className="bg-[#0D281C] text-xs uppercase font-semibold text-[#A7B9AD] border-b border-[rgba(155,231,181,0.14)]">
              <tr>
                <th className="px-6 py-3.5">Timestamp</th>
                <th className="px-6 py-3.5">Action</th>
                <th className="px-6 py-3.5">Entity</th>
                <th className="px-6 py-3.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(155,231,181,0.1)] font-mono text-xs">
              {auditLogs.slice(0, 10).map((log) => (
                <tr key={log.id} className="hover:bg-[#123B2A]/60 transition">
                  <td className="px-6 py-3 text-[#738A7B]">
                    {new Date(log.created_at).toLocaleTimeString()}
                  </td>
                  <td className="px-6 py-3 font-semibold text-[#9BE7B5]">
                    {log.action}
                  </td>
                  <td className="px-6 py-3 text-[#A7B9AD]">
                    {log.entity_type}:{log.entity_id.substring(0, 8)}
                  </td>
                  <td className="px-6 py-3 text-[#A7B9AD] max-w-xs truncate">
                    {JSON.stringify(log.details)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
        </div>
      )}

      {adminTab === 'catalog' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleCreatePlan} className="bg-[#153D2B] p-5 rounded-2xl border border-[rgba(155,231,181,0.14)] space-y-3">
              <h3 className="font-bold text-[#F3F5EC] text-sm">Create Plan</h3>
              <input
                type="text"
                required
                placeholder="Code (e.g. growth)"
                value={newPlan.code}
                onChange={(e) => setNewPlan({ ...newPlan, code: e.target.value })}
                className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-lg text-sm"
              />
              <input
                type="text"
                required
                placeholder="Name (e.g. Growth)"
                value={newPlan.name}
                onChange={(e) => setNewPlan({ ...newPlan, name: e.target.value })}
                className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-lg text-sm"
              />
              <input
                type="number"
                required
                min="0"
                placeholder="Price (INR)"
                value={newPlan.price_rupees}
                onChange={(e) => setNewPlan({ ...newPlan, price_rupees: e.target.value })}
                className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-lg text-sm"
              />
              <select
                value={newPlan.billing_interval}
                onChange={(e) => setNewPlan({ ...newPlan, billing_interval: e.target.value })}
                className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-lg text-sm"
              >
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
              <button type="submit" className="bw-btn-mint w-full py-2.5 text-xs cursor-pointer">
                Add Plan
              </button>
            </form>

            <form onSubmit={handleCreateCoupon} className="bg-[#153D2B] p-5 rounded-2xl border border-[rgba(155,231,181,0.14)] space-y-3">
              <h3 className="font-bold text-[#F3F5EC] text-sm">Create Coupon</h3>
              <input
                type="text"
                required
                placeholder="Code (e.g. SAVE25)"
                value={newCoupon.code}
                onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value })}
                className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-lg text-sm"
              />
              <select
                value={newCoupon.discount_kind}
                onChange={(e) => setNewCoupon({ ...newCoupon, discount_kind: e.target.value })}
                className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-lg text-sm"
              >
                <option value="percent">Percentage (%)</option>
                <option value="fixed">Fixed Amount (INR)</option>
              </select>
              <input
                type="number"
                required
                min="1"
                placeholder="Value"
                value={newCoupon.discount_value}
                onChange={(e) => setNewCoupon({ ...newCoupon, discount_value: e.target.value })}
                className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-lg text-sm"
              />
              <button type="submit" className="bw-btn-mint w-full py-2.5 text-xs cursor-pointer">
                Add Coupon
              </button>
            </form>

            <form onSubmit={handleCreateTax} className="bg-[#153D2B] p-5 rounded-2xl border border-[rgba(155,231,181,0.14)] space-y-3">
              <h3 className="font-bold text-[#F3F5EC] text-sm">Add Tax Configuration</h3>
              <input
                type="text"
                required
                placeholder="Tax Name (e.g. GST 18%)"
                value={newTax.name}
                onChange={(e) => setNewTax({ ...newTax, name: e.target.value })}
                className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-lg text-sm"
              />
              <input
                type="number"
                required
                min="0"
                max="100"
                step="0.01"
                placeholder="Rate (%)"
                value={newTax.rate_percent}
                onChange={(e) => setNewTax({ ...newTax, rate_percent: e.target.value })}
                className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-lg text-sm"
              />
              <label className="flex items-center space-x-2 text-xs text-[#A7B9AD]">
                <input
                  type="checkbox"
                  checked={newTax.is_default}
                  onChange={(e) => setNewTax({ ...newTax, is_default: e.target.checked })}
                />
                <span>Set as default tax rate</span>
              </label>
              <button type="submit" className="bw-btn-mint w-full py-2.5 text-xs cursor-pointer">
                Add Tax Rate
              </button>
            </form>
          </div>

          <div className="bg-[#153D2B] rounded-2xl border border-[rgba(155,231,181,0.14)] overflow-x-auto">
            <div className="p-4 border-b border-[rgba(155,231,181,0.14)] font-bold text-sm text-[#F3F5EC]">
              Plans ({plans.length}) · Products ({products.length}) · Taxes ({taxes.length}) · Coupons ({coupons.length})
            </div>
            <table className="w-full text-left text-sm">
              <thead className="bg-[#0D281C] text-xs uppercase text-[#A7B9AD]">
                <tr>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Interval</th>
                  <th className="px-4 py-3 text-right">Archive</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(155,231,181,0.12)]">
                {plans.map((pl) => (
                  <tr key={pl.id}>
                    <td className="px-4 py-3 font-medium">{pl.name}</td>
                    <td className="px-4 py-3 font-mono text-xs">{pl.code}</td>
                    <td className="px-4 py-3">₹{(pl.price_minor / 100).toLocaleString('en-IN')}</td>
                    <td className="px-4 py-3 capitalize">{pl.billing_interval}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleArchivePlan(pl)}
                        className="text-xs font-semibold text-[#9BE7B5] hover:underline"
                      >
                        {pl.is_archived ? 'Restore' : 'Archive'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {adminTab === 'staff' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleCreateStaff} className="bg-[#153D2B] p-5 rounded-2xl border border-[rgba(155,231,181,0.14)] space-y-3 h-fit">
            <h3 className="font-bold text-[#F3F5EC] text-sm">Create Staff / Admin User</h3>
            <input
              type="email"
              required
              placeholder="Email"
              value={newStaff.email}
              onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
              className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-lg text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Password (min 6 chars)"
              value={newStaff.password}
              onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
              className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-lg text-sm"
            />
            <select
              value={newStaff.role}
              onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}
              className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-lg text-sm"
            >
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
            <button type="submit" className="bw-btn-mint w-full py-2.5 text-xs cursor-pointer">
              Create User
            </button>
          </form>

          <div className="lg:col-span-2 bg-[#153D2B] rounded-2xl border border-[rgba(155,231,181,0.14)] overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#0D281C] text-xs uppercase text-[#A7B9AD]">
                <tr>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(155,231,181,0.12)]">
                {staffList.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-medium">{u.email}</td>
                    <td className="px-4 py-3 uppercase text-xs font-semibold">{u.role}</td>
                    <td className="px-4 py-3">{u.is_active ? 'Active' : 'Disabled'}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleToggleStaff(u)}
                        className="text-xs font-semibold text-[#9BE7B5] hover:underline"
                      >
                        {u.is_active ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {adminTab === 'ledger' && (
        <div className="bg-[#153D2B] rounded-2xl border border-[rgba(155,231,181,0.14)] overflow-x-auto">
          <div className="p-4 border-b border-[rgba(155,231,181,0.14)] font-bold text-sm text-[#F3F5EC]">
            Append-Only Financial Ledger ({ledgerEntries.length})
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-[#0D281C] text-xs uppercase text-[#A7B9AD]">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(155,231,181,0.12)]">
              {ledgerEntries.map((le) => (
                <tr key={le.id}>
                  <td className="px-4 py-3 text-xs text-[#A7B9AD]">
                    {new Date(le.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{le.entry_type}</td>
                  <td className="px-4 py-3 font-bold">
                    ₹{(le.amount_minor / 100).toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#A7B9AD]">{le.reference_id}</td>
                  <td className="px-4 py-3 text-[#A7B9AD]">{le.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adminTab === 'events' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[#153D2B] rounded-2xl border border-[rgba(155,231,181,0.14)] overflow-x-auto">
            <div className="p-4 border-b border-[rgba(155,231,181,0.14)] font-bold text-sm text-[#F3F5EC]">
              Billing Events ({billingEvents.length})
            </div>
            <div className="divide-y divide-[rgba(155,231,181,0.12)] text-sm">
              {billingEvents.map((ev) => (
                <div key={ev.id} className="p-4">
                  <div className="flex justify-between">
                    <span className="font-mono text-xs font-bold text-[#9BE7B5]">{ev.event_type}</span>
                    <span className="text-xs text-[#A7B9AD]">{ev.status}</span>
                  </div>
                  <p className="text-xs text-[#A7B9AD] mt-1">{new Date(ev.created_at).toLocaleString()}</p>
                </div>
              ))}
              {billingEvents.length === 0 && <p className="p-4 text-sm text-[#A7B9AD]">No billing events yet.</p>}
            </div>
          </div>

          <div className="bg-[#153D2B] rounded-2xl border border-[rgba(155,231,181,0.14)] overflow-x-auto">
            <div className="p-4 border-b border-[rgba(155,231,181,0.14)] font-bold text-sm text-[#F3F5EC]">
              Notification Dispatch Log ({notifications.length})
            </div>
            <div className="divide-y divide-[rgba(155,231,181,0.12)] text-sm">
              {notifications.map((n) => (
                <div key={n.id} className="p-4">
                  <div className="flex justify-between">
                    <span className="font-semibold text-[#F3F5EC]">{n.subject}</span>
                    <span className="text-xs uppercase font-semibold text-emerald-700">{n.status}</span>
                  </div>
                  <p className="text-xs text-[#A7B9AD] mt-1">
                    To: {n.recipient_email} · {new Date(n.created_at).toLocaleString()}
                  </p>
                </div>
              ))}
              {notifications.length === 0 && <p className="p-4 text-sm text-[#A7B9AD]">No notifications sent yet.</p>}
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
