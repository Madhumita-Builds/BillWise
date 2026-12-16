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
  TrendingUp,
  Users,
  AlertTriangle,
  RefreshCw,
  Play,
  CheckCircle2,
  Activity,
  Calendar,
  BarChart3,
  Clock,
  Tags,
  Layers,
  Bell,
  X,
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
  const [newPlan, setNewPlan] = useState({
    code: '',
    name: '',
    description: '',
    is_active: true,
    price_rupees: '',
    billing_interval: 'monthly',
    trial_days: '0',
    max_servers: '3',
    max_vcpus: '6',
    max_ram_gb: '12',
    load_balancer_allowed: false,
    highlights_text: '',
  });
  const [newCoupon, setNewCoupon] = useState({
    code: '',
    discount_kind: 'percent',
    discount_value: '',
  });
  const [newTax, setNewTax] = useState({ name: '', rate_percent: '', is_default: false });
  const [newStaff, setNewStaff] = useState({ email: '', password: '', role: 'staff' });
  const [loading, setLoading] = useState(true);
  const [triggeringJob, setTriggeringJob] = useState('');
  const [jobResult, setJobResult] = useState('');
  const [editingPlan, setEditingPlan] = useState(null);
  const [savingPlan, setSavingPlan] = useState(false);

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

  useEffect(() => {
    fetchAdminData();
  }, []);

  const handleCreatePlan = async (e) => {
    e.preventDefault();
    try {
      const highlightsList = newPlan.highlights_text
        ? newPlan.highlights_text
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
      await api.post('/catalog/plans', {
        code: newPlan.code,
        name: newPlan.name,
        description: newPlan.description.trim() || null,
        is_active: newPlan.is_active,
        price_minor: Math.round(Number(newPlan.price_rupees) * 100),
        billing_interval: newPlan.billing_interval,
        trial_days: Math.max(0, parseInt(newPlan.trial_days || '0', 10)),
        entitlements: {
          max_servers: Math.max(0, parseInt(newPlan.max_servers || '0', 10)),
          max_vcpus: Math.max(0, parseInt(newPlan.max_vcpus || '0', 10)),
          max_ram_gb: Math.max(0, parseInt(newPlan.max_ram_gb || '0', 10)),
          load_balancer_allowed: Boolean(newPlan.load_balancer_allowed),
        },
        highlights: highlightsList,
      });
      setNewPlan({
        code: '',
        name: '',
        description: '',
        is_active: true,
        price_rupees: '',
        billing_interval: 'monthly',
        trial_days: '0',
        max_servers: '3',
        max_vcpus: '6',
        max_ram_gb: '12',
        load_balancer_allowed: false,
        highlights_text: '',
      });
      setJobResult('Plan created.');
      fetchAdminData();
    } catch (err) {
      setJobResult(err.response?.data?.detail || 'Failed to create plan.');
    }
  };

  const handleExportLedgerCsv = async () => {
    try {
      const res = await api.get('/ledger/export.csv', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'billwise-ledger.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setJobResult('Failed to export ledger CSV.');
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

  const openEditPlan = (plan) => {
    const ent = plan.entitlements || {};
    const highlightsText = Array.isArray(plan.highlights)
      ? plan.highlights.join(', ')
      : '';
    setEditingPlan({
      id: plan.id,
      code: plan.code,
      name: plan.name || '',
      description: plan.description || '',
      price_rupees: String((plan.price_minor ?? 0) / 100),
      billing_interval: plan.billing_interval || 'monthly',
      trial_days: String(plan.trial_days ?? 0),
      max_servers: String(ent.max_servers ?? 1),
      max_vcpus: String(ent.max_vcpus ?? 1),
      max_ram_gb: String(ent.max_ram_gb ?? 2),
      load_balancer_allowed: Boolean(ent.load_balancer_allowed),
      highlights_text: highlightsText,
      is_active: plan.is_active !== false,
    });
  };

  const handleUpdatePlan = async (e) => {
    e.preventDefault();
    if (!editingPlan) return;
    setSavingPlan(true);
    try {
      const highlightsList = editingPlan.highlights_text
        ? editingPlan.highlights_text
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
      await api.patch(`/catalog/plans/${editingPlan.id}`, {
        name: editingPlan.name.trim(),
        description: editingPlan.description.trim() || null,
        price_minor: Math.round(Number(editingPlan.price_rupees) * 100),
        trial_days: Math.max(0, parseInt(editingPlan.trial_days || '0', 10)),
        entitlements: {
          max_servers: Math.max(0, parseInt(editingPlan.max_servers || '0', 10)),
          max_vcpus: Math.max(0, parseInt(editingPlan.max_vcpus || '0', 10)),
          max_ram_gb: Math.max(0, parseInt(editingPlan.max_ram_gb || '0', 10)),
          load_balancer_allowed: Boolean(editingPlan.load_balancer_allowed),
        },
        highlights: highlightsList,
        is_active: editingPlan.is_active,
      });
      setJobResult(`Plan "${editingPlan.name.trim()}" updated.`);
      setEditingPlan(null);
      fetchAdminData();
    } catch (err) {
      setJobResult(err.response?.data?.detail || 'Failed to update plan.');
    } finally {
      setSavingPlan(false);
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

  const formatINR = (minor, decimals = 2) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format((minor || 0) / 100);

  const formatEventLabel = (eventType) => {
    switch ((eventType || '').toLowerCase()) {
      case 'subscription.renewed':
        return 'Subscription Renewed';
      case 'subscription.created':
        return 'Subscription Created';
      case 'subscription.cancelled':
        return 'Subscription Cancelled';
      case 'payment.succeeded':
        return 'Payment Succeeded';
      case 'payment.failed':
        return 'Payment Failed';
      case 'invoice.created':
        return 'Invoice Created';
      default:
        return (eventType || '').replaceAll('.', ' ').replaceAll('_', ' ');
    }
  };

  const formatLedgerLabel = (entryType) => {
    switch ((entryType || '').toLowerCase()) {
      case 'invoice_created':
        return 'Invoice Created';
      case 'payment_success':
        return 'Payment Settled';
      case 'payment_failure':
        return 'Payment Failed';
      case 'refund':
        return 'Refund Issued';
      case 'proration_credit':
        return 'Proration Credit';
      case 'proration_charge':
        return 'Proration Charge';
      default:
        return (entryType || '').replaceAll('_', ' ');
    }
  };

  const revenueTrend = analytics?.revenue_trend || [];
  const lineChartData = {
    labels: revenueTrend.map((t) => t.month),
    datasets: [
      {
        label: 'Collected (₹)',
        data: revenueTrend.map((t) => t.collected_minor / 100),
        borderColor: '#245B45',
        backgroundColor: 'rgba(36, 91, 69, 0.08)',
        fill: true,
        tension: 0.3,
        borderWidth: 2,
        pointRadius: 3.5,
        pointHoverRadius: 5,
        pointBackgroundColor: '#245B45',
      },
      {
        label: 'Invoiced with Tax (₹)',
        data: revenueTrend.map((t) => t.invoiced_minor / 100),
        borderColor: '#8FA493',
        backgroundColor: 'transparent',
        borderDash: [5, 5],
        tension: 0.3,
        borderWidth: 2,
        pointRadius: 3,
        pointBackgroundColor: '#8FA493',
      },
    ],
  };

  const lineChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        align: 'end',
        labels: {
          color: '#526157',
          boxWidth: 12,
          usePointStyle: true,
          font: { size: 11, weight: '600', family: 'Plus Jakarta Sans' },
        },
      },
      tooltip: {
        backgroundColor: '#142E25',
        titleColor: '#F4F3ED',
        bodyColor: '#E3EBE2',
        borderColor: '#3C5749',
        borderWidth: 1,
        padding: 10,
        callbacks: {
          label: (context) => ` ₹${context.parsed.y.toLocaleString('en-IN')}`,
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          color: '#68736B',
          callback: (value) => `₹${value}`,
          font: { size: 11 },
        },
        grid: { color: '#EAEDE8' },
        border: { display: false },
      },
      x: {
        grid: { display: false },
        ticks: { color: '#526157', font: { size: 11 } },
        border: { color: '#DADFD8' },
      },
    },
  };

  const planDistribution = (analytics?.plan_distribution || []).filter((p) => p.count > 0);
  const doughnutData = {
    labels: planDistribution.map((p) => p.plan_name),
    datasets: [
      {
        data: planDistribution.map((p) => p.count),
        backgroundColor: [
          '#142E25',
          '#245B45',
          '#4E7D63',
          '#8FA493',
          '#C5D5C8',
          '#94601E',
          '#365F85',
        ],
        borderWidth: 2,
        borderColor: '#FFFFFF',
      },
    ],
  };

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          color: '#526157',
          boxWidth: 12,
          padding: 14,
          font: { size: 11, weight: '600', family: 'Plus Jakarta Sans' },
        },
      },
      tooltip: {
        backgroundColor: '#142E25',
        titleColor: '#F4F3ED',
        bodyColor: '#E3EBE2',
        borderColor: '#3C5749',
        borderWidth: 1,
        padding: 10,
      },
    },
    cutout: '66%',
  };

  const adminNavItems = [
    { id: 'overview', label: 'Overview & Analytics', icon: BarChart3 },
    { id: 'catalog', label: 'Plans, Taxes & Coupons', icon: Tags },
    { id: 'staff', label: 'Staff & Users', icon: Users },
    { id: 'ledger', label: 'Financial Ledger', icon: Layers },
    { id: 'events', label: 'Events & Notifications', icon: Bell },
  ];

  const getSubBadgeClass = (status) => {
    switch (status) {
      case 'active':
        return 'hf-badge hf-badge-success';
      case 'past_due':
      case 'paused':
        return 'hf-badge hf-badge-warning';
      case 'suspended':
      case 'cancelled':
        return 'hf-badge hf-badge-error';
      default:
        return 'hf-badge hf-badge-neutral';
    }
  };

  if (loading && !metrics) {
    return (
      <div className="min-h-screen bg-[#F4F3ED] flex items-center justify-center">
        <RefreshCw className="w-7 h-7 text-[#245B45] animate-spin" />
      </div>
    );
  }

  return (
    <DashboardShell
      roleLabel="Admin"
      title="Revenue Operations"
      subtitle="Global financial telemetry, plan catalog controls, renewals, and immutable audit records."
      navItems={adminNavItems}
      activeTab={adminTab}
      onTabChange={setAdminTab}
      extraLinks={[{ to: '/staff', label: 'Customers, Invoices & Payments' }]}
      headerRight={
        <>
          <span className="hf-badge hf-badge-success">Admin Access</span>
          <button
            type="button"
            onClick={fetchAdminData}
            className="hf-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </>
      }
    >
      {jobResult && (
        <div className="bg-[#E6F2E9] border border-[#BDD9C5] text-[#236443] px-4 py-3 rounded-lg text-sm font-medium flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{jobResult}</span>
          </div>
          <button
            type="button"
            onClick={() => setJobResult('')}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {adminTab === 'overview' && (
        <div className="space-y-6 hf-fade-in">
          {/* Primary Financial KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="hf-card p-5 space-y-1.5">
              <div className="flex justify-between items-center text-[#526157]">
                <span className="text-xs font-medium">Net Collected Revenue</span>
                <TrendingUp className="w-4 h-4 text-[#245B45]" />
              </div>
              <div className="font-display tabular-nums text-2xl font-semibold text-[#202923]">
                {formatINR(metrics?.net_collected_minor ?? metrics?.total_revenue_minor ?? 0)}
              </div>
              <p className="text-xs text-[#526157] tabular-nums">
                {metrics?.refunded_minor > 0
                  ? `Gross ${formatINR(metrics.gross_collected_minor)} · Refunded ${formatINR(metrics.refunded_minor)}`
                  : 'Settled across paid invoices'}
              </p>
            </div>

            <div className="hf-card p-5 space-y-1.5">
              <div className="flex justify-between items-center text-[#526157]">
                <span className="text-xs font-medium">Monthly Recurring Revenue</span>
                <BarChart3 className="w-4 h-4 text-[#245B45]" />
              </div>
              <div className="font-display tabular-nums text-2xl font-semibold text-[#245B45]">
                ₹{((analytics?.mrr_minor || 0) / 100).toLocaleString('en-IN')}
              </div>
              <p className="text-xs text-[#68736B] tabular-nums">
                ARR Run-rate: ₹{((analytics?.arr_minor || 0) / 100).toLocaleString('en-IN')}
              </p>
            </div>

            <div className="hf-card p-5 space-y-1.5">
              <div className="flex justify-between items-center text-[#526157]">
                <span className="text-xs font-medium">Active Subscriptions</span>
                <Users className="w-4 h-4 text-[#245B45]" />
              </div>
              <div className="font-display tabular-nums text-2xl font-semibold text-[#202923]">
                {metrics?.active_subscriptions || 0}
              </div>
              <p className="text-xs text-[#68736B]">Accounts in ACTIVE billing status</p>
            </div>

            <div className="hf-card p-5 space-y-1.5">
              <div className="flex justify-between items-center text-[#526157]">
                <span className="text-xs font-medium">Dunning (Past Due)</span>
                <AlertTriangle className="w-4 h-4 text-[#94601E]" />
              </div>
              <div className="font-display tabular-nums text-2xl font-semibold text-[#94601E]">
                {metrics?.past_due_subscriptions || 0}
              </div>
              <p className="text-xs text-[#68736B]">In automated retry recovery flow</p>
            </div>
          </div>

          {/* Collection Telemetry & Top Customers */}
          {analytics && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 hf-card p-5 space-y-4 flex flex-col justify-between">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-semibold text-[#202923] text-base">
                      Collection Health
                    </h2>
                    <p className="text-xs text-[#526157] mt-0.5">
                      Collected vs. invoiced &amp; outstanding balances
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-medium text-[#526157] block">
                      Non-Cancelled Ratio
                    </span>
                    <span className="font-display tabular-nums text-xl font-semibold text-[#245B45]">
                      {Number(
                        analytics.non_cancelled_ratio_percent ??
                          analytics.renewal_rate_percent ??
                          0
                      ).toFixed(1)}
                      %
                    </span>
                  </div>
                </div>

                {(() => {
                  const collected = analytics.metrics?.total_revenue_minor || 0;
                  const invoiced = analytics.metrics?.invoiced_revenue_minor || 0;
                  const outstanding = analytics.metrics?.outstanding_minor || 0;
                  const ratio =
                    invoiced > 0 ? Math.min(100, Math.round((collected / invoiced) * 100)) : 0;
                  return (
                    <div className="space-y-3">
                      <div className="flex justify-between text-xs font-medium text-[#526157]">
                        <span>Collection Ratio</span>
                        <span className="tabular-nums font-semibold text-[#202923]">
                          {ratio}% collected
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-[#E3EBE2] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#245B45] transition-all duration-300"
                          style={{ width: `${ratio}%` }}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-3 pt-2">
                        <div className="p-3 rounded-md bg-[#F8F8F4] border border-[#DADFD8]">
                          <span className="text-[11px] font-medium text-[#526157] uppercase block">
                            Collected
                          </span>
                          <span className="font-display tabular-nums text-sm font-semibold text-[#236443]">
                            {formatINR(collected)}
                          </span>
                        </div>
                        <div className="p-3 rounded-md bg-[#F8F8F4] border border-[#DADFD8]">
                          <span className="text-[11px] font-medium text-[#526157] uppercase block">
                            Invoiced
                          </span>
                          <span className="font-display tabular-nums text-sm font-semibold text-[#202923]">
                            {formatINR(invoiced)}
                          </span>
                        </div>
                        <div className="p-3 rounded-md bg-[#F8F8F4] border border-[#DADFD8]">
                          <span className="text-[11px] font-medium text-[#526157] uppercase block">
                            Outstanding
                          </span>
                          <span className="font-display tabular-nums text-sm font-semibold text-[#94601E]">
                            {formatINR(outstanding)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="lg:col-span-5 hf-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display font-semibold text-[#202923] text-base">
                      Top Customers
                    </h2>
                    <p className="text-xs text-[#526157]">Ranked by settled invoice revenue</p>
                  </div>
                  <span className="hf-badge hf-badge-neutral">Verified Ledger</span>
                </div>
                {!analytics.top_customers || analytics.top_customers.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#526157] bg-[#F8F8F4] rounded-md border border-dashed border-[#C4CEC5]">
                    No paid customer invoices recorded yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {analytics.top_customers.slice(0, 4).map((cust, idx) => (
                      <div
                        key={`${cust.customer_name}-${idx}`}
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-md bg-[#F8F8F4] border border-[#DADFD8]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-5 h-5 rounded bg-[#E3EBE2] text-[#142E25] text-xs tabular-nums font-semibold flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="text-xs font-semibold text-[#202923] truncate">
                            {cust.customer_name}
                          </span>
                        </div>
                        <span className="tabular-nums text-xs font-semibold text-[#245B45] shrink-0">
                          {formatINR(cust.paid_minor)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Charts Section */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 hf-card p-6 space-y-4">
              <div>
                <h2 className="font-display font-semibold text-[#202923] text-base">
                  Revenue &amp; Invoicing Trend
                </h2>
                <p className="text-xs text-[#526157] mt-0.5">
                  Monthly collected vs. invoiced totals (with tax)
                </p>
              </div>
              {revenueTrend.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-sm text-[#68736B] bg-[#F8F8F4] rounded-md border border-[#DADFD8]">
                  No revenue trend data available yet.
                </div>
              ) : (
                <div className="h-64">
                  <Line data={lineChartData} options={lineChartOptions} />
                </div>
              )}
            </div>

            <div className="lg:col-span-4 hf-card p-6 space-y-4">
              <div>
                <h2 className="font-display font-semibold text-[#202923] text-base">
                  Plan Distribution
                </h2>
                <p className="text-xs text-[#526157] mt-0.5">All subscriptions by plan tier</p>
              </div>
              {planDistribution.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-sm text-[#68736B] bg-[#F8F8F4] rounded-md border border-[#DADFD8]">
                  No active plan distribution data.
                </div>
              ) : (
                <div className="h-64 flex items-center justify-center">
                  <Doughnut data={doughnutData} options={doughnutOptions} />
                </div>
              )}
            </div>
          </div>

          {/* Renewal Calendar */}
          <div className="hf-table-wrap">
            <div className="px-6 py-4 border-b border-[#DADFD8] flex flex-wrap justify-between items-center gap-3">
              <div className="flex items-center gap-2.5">
                <Calendar className="w-4 h-4 text-[#245B45]" />
                <div>
                  <h2 className="font-display font-semibold text-[#202923] text-base">
                    Renewal Calendar
                  </h2>
                  <p className="text-xs text-[#526157]">
                    Upcoming renewals scheduled in the next 30 days
                  </p>
                </div>
              </div>
              <span className="hf-badge hf-badge-neutral">
                {analytics?.billing_calendar?.length || 0} Scheduled
              </span>
            </div>

            {!analytics?.billing_calendar || analytics.billing_calendar.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#526157]">
                No upcoming renewals scheduled in the next 30 days.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F8F8F4] text-xs uppercase tracking-wider font-semibold text-[#526157] border-b border-[#DADFD8]">
                    <tr>
                      <th className="px-6 py-3">Renewal Date</th>
                      <th className="px-6 py-3">Tenant Account</th>
                      <th className="px-6 py-3">Plan Tier</th>
                      <th className="px-6 py-3 text-right">Renewal Fee</th>
                      <th className="px-6 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs">
                    {analytics.billing_calendar.map((item) => (
                      <tr key={item.id} className="hf-table-row">
                        <td className="px-6 py-3.5 font-medium text-[#202923] tabular-nums">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[#68736B]" />
                            {new Date(item.renewal_date).toLocaleDateString()}
                          </span>
                        </td>
                        <td className="px-6 py-3.5">
                          <span className="font-semibold text-[#202923] block">
                            {item.customer_name}
                          </span>
                          <span className="text-[#68736B]">{item.customer_email}</span>
                        </td>
                        <td className="px-6 py-3.5 font-medium text-[#245B45]">{item.plan_name}</td>
                        <td className="px-6 py-3.5 text-right font-semibold tabular-nums text-[#202923]">
                          ₹{(item.renewal_amount_minor / 100).toLocaleString('en-IN')}
                        </td>
                        <td className="px-6 py-3.5">
                          <span
                            className={`${
                              item.status === 'active'
                                ? 'hf-badge hf-badge-success'
                                : 'hf-badge hf-badge-warning'
                            } uppercase`}
                          >
                            {item.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Background Worker Triggers */}
          <div className="hf-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display font-semibold text-[#202923] text-base">
                Background Job Controls
              </h2>
              <p className="text-xs text-[#526157] mt-0.5">
                Manually trigger Celery renewal scanning or dunning retry pipelines.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => triggerJob('trigger-renewals', 'Renewal Scanner')}
                disabled={!!triggeringJob}
                className="hf-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-[#245B45]" />
                <span>
                  {triggeringJob === 'Renewal Scanner'
                    ? 'Scanning...'
                    : 'Trigger Due Renewals Scanner'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => triggerJob('trigger-dunning', 'Dunning Engine')}
                disabled={!!triggeringJob}
                className="hf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  {triggeringJob === 'Dunning Engine'
                    ? 'Retrying...'
                    : 'Trigger Dunning Retry Engine'}
                </span>
              </button>
            </div>
          </div>

          {/* Subscriptions Table */}
          <div className="hf-table-wrap">
            <div className="px-6 py-4 border-b border-[#DADFD8] flex justify-between items-center">
              <div>
                <h2 className="font-display font-semibold text-[#202923] text-base">
                  All Subscriptions
                </h2>
                <p className="text-xs text-[#526157]">Active and historical contracts across tenants</p>
              </div>
              <span className="hf-badge hf-badge-neutral">{subscriptions.length} Total</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8F8F4] text-xs uppercase tracking-wider font-semibold text-[#526157] border-b border-[#DADFD8]">
                  <tr>
                    <th className="px-6 py-3">Subscription ID</th>
                    <th className="px-6 py-3">Plan</th>
                    <th className="px-6 py-3 text-right">Price</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3">Period End</th>
                  </tr>
                </thead>
                <tbody className="text-xs">
                  {subscriptions.map((s) => (
                    <tr key={s.id} className="hf-table-row">
                      <td className="px-6 py-3.5 font-mono-num text-[#526157]">
                        {s.id.substring(0, 13)}...
                      </td>
                      <td className="px-6 py-3.5 font-semibold text-[#202923]">{s.plan_name}</td>
                      <td className="px-6 py-3.5 text-right font-semibold tabular-nums text-[#202923]">
                        ₹{(s.plan_price_minor / 100).toLocaleString('en-IN')}/{s.billing_interval === 'yearly' ? 'yr' : 'mo'}
                      </td>
                      <td className="px-6 py-3.5">
                        <span className={`${getSubBadgeClass(s.status)} uppercase`}>{s.status}</span>
                      </td>
                      <td className="px-6 py-3.5 text-[#526157] tabular-nums">
                        {new Date(s.current_period_end).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Audit Logs Table */}
          <div className="hf-table-wrap">
            <div className="px-6 py-4 border-b border-[#DADFD8] flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#245B45]" />
                <h2 className="font-display font-semibold text-[#202923] text-base">
                  Audit Log Feed
                </h2>
              </div>
              <span className="hf-badge hf-badge-neutral">Latest 10 Events</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8F8F4] uppercase tracking-wider font-semibold text-[#526157] border-b border-[#DADFD8]">
                  <tr>
                    <th className="px-6 py-3">Timestamp</th>
                    <th className="px-6 py-3">Action</th>
                    <th className="px-6 py-3">Entity</th>
                    <th className="px-6 py-3">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.slice(0, 10).map((log) => (
                    <tr key={log.id} className="hf-table-row">
                      <td className="px-6 py-3 text-[#68736B] tabular-nums">
                        {new Date(log.created_at).toLocaleTimeString()}
                      </td>
                      <td className="px-6 py-3 font-mono-num font-semibold text-[#245B45]">
                        {log.action}
                      </td>
                      <td className="px-6 py-3 font-mono-num text-[#526157]">
                        {log.entity_type}:{log.entity_id.substring(0, 8)}
                      </td>
                      <td className="px-6 py-3 font-mono-num text-[#526157] max-w-xs truncate">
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
        <div className="space-y-6 hf-fade-in">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleCreatePlan} className="hf-card p-5 space-y-4">
              <h2 className="font-display font-semibold text-[#202923] text-sm">Create Plan</h2>

              {/* Basic Information */}
              <div className="space-y-2.5 pt-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#68736B]">
                  Basic Information
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="adm-plan-code" className="block text-xs font-medium text-[#526157] mb-1">
                      Plan Code <span className="text-[#A33C35]">*</span>
                    </label>
                    <input
                      id="adm-plan-code"
                      type="text"
                      required
                      minLength={2}
                      placeholder="e.g. growth"
                      value={newPlan.code}
                      onChange={(e) => setNewPlan({ ...newPlan, code: e.target.value })}
                      className="hf-input w-full px-3 py-2 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label htmlFor="adm-plan-name" className="block text-xs font-medium text-[#526157] mb-1">
                      Display Name <span className="text-[#A33C35]">*</span>
                    </label>
                    <input
                      id="adm-plan-name"
                      type="text"
                      required
                      minLength={2}
                      placeholder="e.g. Growth"
                      value={newPlan.name}
                      onChange={(e) => setNewPlan({ ...newPlan, name: e.target.value })}
                      className="hf-input w-full px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="adm-plan-desc" className="block text-xs font-medium text-[#526157] mb-1">
                    Description
                  </label>
                  <input
                    id="adm-plan-desc"
                    type="text"
                    placeholder="Concise summary for pricing cards"
                    value={newPlan.description}
                    onChange={(e) => setNewPlan({ ...newPlan, description: e.target.value })}
                    className="hf-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-[#526157] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newPlan.is_active}
                    onChange={(e) => setNewPlan({ ...newPlan, is_active: e.target.checked })}
                    className="accent-[#245B45]"
                  />
                  <span>Visible in public catalog</span>
                </label>
              </div>

              {/* Pricing & Billing */}
              <div className="space-y-2.5 pt-2 border-t border-[#DADFD8]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#68736B]">
                  Pricing &amp; Billing
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="adm-plan-price" className="block text-xs font-medium text-[#526157] mb-1">
                      Price (INR) <span className="text-[#A33C35]">*</span>
                    </label>
                    <input
                      id="adm-plan-price"
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      placeholder="799"
                      value={newPlan.price_rupees}
                      onChange={(e) => setNewPlan({ ...newPlan, price_rupees: e.target.value })}
                      className="hf-input w-full px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="adm-plan-int" className="block text-xs font-medium text-[#526157] mb-1">
                      Interval
                    </label>
                    <select
                      id="adm-plan-int"
                      value={newPlan.billing_interval}
                      onChange={(e) => setNewPlan({ ...newPlan, billing_interval: e.target.value })}
                      className="hf-input w-full px-2.5 py-2 text-sm"
                    >
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="adm-plan-trial" className="block text-xs font-medium text-[#526157] mb-1">
                      Trial (Days)
                    </label>
                    <input
                      id="adm-plan-trial"
                      type="number"
                      min="0"
                      max="365"
                      value={newPlan.trial_days}
                      onChange={(e) => setNewPlan({ ...newPlan, trial_days: e.target.value })}
                      className="hf-input w-full px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Cloud Resource Entitlements */}
              <div className="space-y-2.5 pt-2 border-t border-[#DADFD8]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#68736B]">
                  Cloud Resource Entitlements
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="adm-plan-srv" className="block text-xs font-medium text-[#526157] mb-1">
                      Max Servers
                    </label>
                    <input
                      id="adm-plan-srv"
                      type="number"
                      required
                      min="0"
                      max="1000"
                      value={newPlan.max_servers}
                      onChange={(e) => setNewPlan({ ...newPlan, max_servers: e.target.value })}
                      className="hf-input w-full px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="adm-plan-vcpu" className="block text-xs font-medium text-[#526157] mb-1">
                      Total vCPUs
                    </label>
                    <input
                      id="adm-plan-vcpu"
                      type="number"
                      required
                      min="0"
                      max="10000"
                      value={newPlan.max_vcpus}
                      onChange={(e) => setNewPlan({ ...newPlan, max_vcpus: e.target.value })}
                      className="hf-input w-full px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="adm-plan-ram" className="block text-xs font-medium text-[#526157] mb-1">
                      Total RAM (GB)
                    </label>
                    <input
                      id="adm-plan-ram"
                      type="number"
                      required
                      min="0"
                      max="100000"
                      value={newPlan.max_ram_gb}
                      onChange={(e) => setNewPlan({ ...newPlan, max_ram_gb: e.target.value })}
                      className="hf-input w-full px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-[#526157] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newPlan.load_balancer_allowed}
                    onChange={(e) =>
                      setNewPlan({ ...newPlan, load_balancer_allowed: e.target.checked })
                    }
                    className="accent-[#245B45]"
                  />
                  <span>Load Balancers Enabled</span>
                </label>
                <div>
                  <label htmlFor="adm-plan-feat" className="block text-xs font-medium text-[#526157] mb-1">
                    Optional Marketing Highlights (comma-separated)
                  </label>
                  <input
                    id="adm-plan-feat"
                    type="text"
                    placeholder="e.g. Priority Email Support, 99.9% SLA"
                    value={newPlan.highlights_text}
                    onChange={(e) => setNewPlan({ ...newPlan, highlights_text: e.target.value })}
                    className="hf-input w-full px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <button type="submit" className="hf-btn-primary w-full py-2 text-xs cursor-pointer">
                Add Plan
              </button>
            </form>

            <form onSubmit={handleCreateCoupon} className="hf-card p-5 space-y-3">
              <h2 className="font-display font-semibold text-[#202923] text-sm">Create Coupon</h2>
              <div>
                <label htmlFor="adm-coup-code" className="block text-xs font-medium text-[#526157] mb-1">
                  Coupon Code <span className="text-[#A33C35]">*</span>
                </label>
                <input
                  id="adm-coup-code"
                  type="text"
                  required
                  placeholder="e.g. SAVE25"
                  value={newCoupon.code}
                  onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value })}
                  className="hf-input w-full px-3 py-2 text-sm font-mono-num uppercase"
                />
              </div>
              <div>
                <label htmlFor="adm-coup-kind" className="block text-xs font-medium text-[#526157] mb-1">
                  Discount Type
                </label>
                <select
                  id="adm-coup-kind"
                  value={newCoupon.discount_kind}
                  onChange={(e) => setNewCoupon({ ...newCoupon, discount_kind: e.target.value })}
                  className="hf-input w-full px-3 py-2 text-sm"
                >
                  <option value="percent">Percentage (%)</option>
                  <option value="fixed">Fixed Amount (INR)</option>
                </select>
              </div>
              <div>
                <label htmlFor="adm-coup-val" className="block text-xs font-medium text-[#526157] mb-1">
                  Discount Value <span className="text-[#A33C35]">*</span>
                </label>
                <input
                  id="adm-coup-val"
                  type="number"
                  required
                  min="1"
                  placeholder="Value"
                  value={newCoupon.discount_value}
                  onChange={(e) => setNewCoupon({ ...newCoupon, discount_value: e.target.value })}
                  className="hf-input w-full px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <button type="submit" className="hf-btn-primary w-full py-2 text-xs cursor-pointer">
                Add Coupon
              </button>
            </form>

            <form onSubmit={handleCreateTax} className="hf-card p-5 space-y-3">
              <h2 className="font-display font-semibold text-[#202923] text-sm">
                Add Tax Configuration
              </h2>
              <div>
                <label htmlFor="adm-tax-name" className="block text-xs font-medium text-[#526157] mb-1">
                  Tax Name <span className="text-[#A33C35]">*</span>
                </label>
                <input
                  id="adm-tax-name"
                  type="text"
                  required
                  placeholder="e.g. GST 18%"
                  value={newTax.name}
                  onChange={(e) => setNewTax({ ...newTax, name: e.target.value })}
                  className="hf-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="adm-tax-rate" className="block text-xs font-medium text-[#526157] mb-1">
                  Rate (%) <span className="text-[#A33C35]">*</span>
                </label>
                <input
                  id="adm-tax-rate"
                  type="number"
                  required
                  min="0"
                  max="100"
                  step="0.01"
                  placeholder="18.00"
                  value={newTax.rate_percent}
                  onChange={(e) => setNewTax({ ...newTax, rate_percent: e.target.value })}
                  className="hf-input w-full px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#526157] pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newTax.is_default}
                  onChange={(e) => setNewTax({ ...newTax, is_default: e.target.checked })}
                  className="accent-[#245B45]"
                />
                <span>Set as default tax rate</span>
              </label>
              <button type="submit" className="hf-btn-primary w-full py-2 text-xs cursor-pointer">
                Add Tax Rate
              </button>
            </form>
          </div>

          <div className="hf-table-wrap overflow-x-auto">
            <div className="px-5 py-4 border-b border-[#DADFD8] font-display font-semibold text-sm text-[#202923]">
              Plans ({plans.length}) · Products ({products.length}) · Taxes ({taxes.length}) · Coupons ({coupons.length})
            </div>
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8F8F4] text-xs uppercase tracking-wider font-semibold text-[#526157] border-b border-[#DADFD8]">
                <tr>
                  <th className="px-5 py-3">Plan</th>
                  <th className="px-5 py-3">Code</th>
                  <th className="px-5 py-3 text-right">Price</th>
                  <th className="px-5 py-3">Interval</th>
                  <th className="px-5 py-3">Cloud Quotas</th>
                  <th className="px-5 py-3 text-right">Status / Action</th>
                </tr>
              </thead>
              <tbody>
                {plans.map((pl) => (
                  <tr key={pl.id} className="hf-table-row">
                    <td className="px-5 py-3.5 font-medium text-[#202923]">
                      {pl.name}
                      {!pl.is_active && (
                        <span className="ml-2 hf-badge hf-badge-neutral">Hidden</span>
                      )}
                      {pl.is_archived && (
                        <span className="ml-2 hf-badge hf-badge-warning">Archived</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-mono-num text-xs text-[#526157]">{pl.code}</td>
                    <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-[#202923]">
                      ₹{(pl.price_minor / 100).toLocaleString('en-IN')}
                    </td>
                    <td className="px-5 py-3.5 capitalize text-[#526157]">{pl.billing_interval}</td>
                    <td className="px-5 py-3.5 text-xs text-[#526157] tabular-nums">
                      {pl.entitlements
                        ? `${pl.entitlements.max_servers} srv · ${pl.entitlements.max_vcpus} vCPU · ${pl.entitlements.max_ram_gb} GB · ${pl.entitlements.load_balancer_allowed ? 'LB' : 'No LB'}`
                        : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-3">
                      <button
                        type="button"
                        onClick={() => openEditPlan(pl)}
                        className="text-xs font-semibold text-[#202923] hover:text-[#245B45] hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleArchivePlan(pl)}
                        className="text-xs font-semibold text-[#245B45] hover:underline cursor-pointer"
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
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 hf-fade-in">
          <form onSubmit={handleCreateStaff} className="hf-card p-5 space-y-3 h-fit">
            <h2 className="font-display font-semibold text-[#202923] text-sm">
              Create Staff / Admin User
            </h2>
            <div>
              <label htmlFor="adm-staff-email" className="block text-xs font-medium text-[#526157] mb-1">
                Email Address <span className="text-[#A33C35]">*</span>
              </label>
              <input
                id="adm-staff-email"
                type="email"
                required
                placeholder="staff@billwise.com"
                value={newStaff.email}
                onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="adm-staff-pw" className="block text-xs font-medium text-[#526157] mb-1">
                Password <span className="text-[#A33C35]">*</span>
              </label>
              <input
                id="adm-staff-pw"
                type="password"
                required
                minLength={8}
                placeholder="Min 8 characters"
                value={newStaff.password}
                onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="adm-staff-role" className="block text-xs font-medium text-[#526157] mb-1">
                Role
              </label>
              <select
                id="adm-staff-role"
                value={newStaff.role}
                onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm"
              >
                <option value="staff">Staff</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <button type="submit" className="hf-btn-primary w-full py-2 text-xs cursor-pointer">
              Create User
            </button>
          </form>

          <div className="lg:col-span-2 hf-table-wrap overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8F8F4] text-xs uppercase tracking-wider font-semibold text-[#526157] border-b border-[#DADFD8]">
                <tr>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {staffList.map((u) => (
                  <tr key={u.id} className="hf-table-row">
                    <td className="px-5 py-3.5 font-medium text-[#202923]">{u.email}</td>
                    <td className="px-5 py-3.5 uppercase text-xs font-semibold text-[#526157]">
                      {u.role}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={
                          u.is_active ? 'hf-badge hf-badge-success' : 'hf-badge hf-badge-neutral'
                        }
                      >
                        {u.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleStaff(u)}
                        className="text-xs font-semibold text-[#245B45] hover:underline cursor-pointer"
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
        <div className="hf-table-wrap overflow-x-auto hf-fade-in">
          <div className="px-5 py-4 border-b border-[#DADFD8] flex items-center justify-between gap-2">
            <span className="font-display font-semibold text-sm text-[#202923]">
              Append-Only Financial Ledger ({ledgerEntries.length})
            </span>
            <button
              type="button"
              onClick={handleExportLedgerCsv}
              className="hf-btn-secondary px-3 py-1 text-xs cursor-pointer"
            >
              Export CSV
            </button>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F8F8F4] text-xs uppercase tracking-wider font-semibold text-[#526157] border-b border-[#DADFD8]">
              <tr>
                <th className="px-5 py-3">Timestamp</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3 text-right">Amount</th>
                <th className="px-5 py-3">Reference</th>
                <th className="px-5 py-3">Description</th>
              </tr>
            </thead>
            <tbody>
              {ledgerEntries.map((le) => (
                <tr key={le.id} className="hf-table-row">
                  <td className="px-5 py-3.5 text-xs text-[#68736B] tabular-nums">
                    {new Date(le.created_at).toLocaleString()}
                  </td>
                  <td className="px-5 py-3.5 text-xs font-medium text-[#245B45]">
                    {formatLedgerLabel(le.entry_type)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-[#202923]">
                    {formatINR(le.amount_minor)}
                  </td>
                  <td className="px-5 py-3.5 font-mono-num text-xs text-[#526157]">
                    {le.reference_id}
                  </td>
                  <td className="px-5 py-3.5 text-[#526157]">{le.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adminTab === 'events' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start hf-fade-in">
          <div className="hf-table-wrap overflow-x-auto">
            <div className="px-5 py-4 border-b border-[#DADFD8] font-display font-semibold text-sm text-[#202923]">
              Billing Events ({billingEvents.length})
            </div>
            <div className="divide-y divide-[#DADFD8] text-sm">
              {billingEvents.map((ev) => (
                <div key={ev.id} className="px-5 py-3.5">
                  <div className="flex justify-between items-center gap-2">
                    <div>
                      <span className="text-xs font-semibold text-[#202923] block">
                        {formatEventLabel(ev.event_type)}
                      </span>
                      <span className="font-mono-num text-[11px] text-[#68736B]">
                        {ev.event_type}
                      </span>
                    </div>
                    <span className="hf-badge hf-badge-neutral">{ev.status}</span>
                  </div>
                  <p className="text-xs text-[#526157] mt-1 tabular-nums">
                    {new Date(ev.created_at).toLocaleString('en-IN')}
                  </p>
                </div>
              ))}
              {billingEvents.length === 0 && (
                <p className="p-5 text-sm text-[#526157]">No billing events yet.</p>
              )}
            </div>
          </div>

          <div className="hf-table-wrap overflow-x-auto">
            <div className="px-5 py-4 border-b border-[#DADFD8] font-display font-semibold text-sm text-[#202923]">
              Notification Dispatch Log ({notifications.length})
            </div>
            <div className="divide-y divide-[#DADFD8] text-sm">
              {notifications.map((n) => (
                <div key={n.id} className="px-5 py-3.5">
                  <div className="flex justify-between items-center gap-2">
                    <span className="font-semibold text-[#202923] truncate">{n.subject}</span>
                    <span className="hf-badge hf-badge-success uppercase shrink-0">{n.status}</span>
                  </div>
                  <p className="text-xs text-[#68736B] mt-1 tabular-nums">
                    To: {n.recipient_email} · {new Date(n.created_at).toLocaleString()}
                  </p>
                </div>
              ))}
              {notifications.length === 0 && (
                <p className="p-5 text-sm text-[#526157]">No notifications sent yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {editingPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#142E25]/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-plan-title"
        >
          <form
            onSubmit={handleUpdatePlan}
            className="hf-modal max-w-xl w-full p-5 space-y-3 max-h-[90vh] overflow-y-auto hf-fade-in"
          >
            <div className="flex items-center justify-between border-b border-[#DADFD8] pb-3">
              <div>
                <h3
                  id="edit-plan-title"
                  className="font-display font-semibold text-base text-[#202923]"
                >
                  Edit Plan
                </h3>
                <p className="text-xs text-[#526157] font-mono-num mt-0.5">
                  Code: {editingPlan.code} (locked) · Interval: {editingPlan.billing_interval} (locked)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="text-xs font-semibold text-[#526157] hover:text-[#202923] cursor-pointer"
              >
                Close
              </button>
            </div>

            {/* Basic Information */}
            <div className="space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#68736B]">
                Basic Information
              </p>
              <div>
                <label htmlFor="edit-plan-name" className="block text-xs font-medium text-[#526157] mb-1">
                  Display Name <span className="text-[#A33C35]">*</span>
                </label>
                <input
                  id="edit-plan-name"
                  type="text"
                  required
                  minLength={2}
                  value={editingPlan.name}
                  onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                  className="hf-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-plan-desc" className="block text-xs font-medium text-[#526157] mb-1">
                  Description
                </label>
                <input
                  id="edit-plan-desc"
                  type="text"
                  value={editingPlan.description}
                  onChange={(e) => setEditingPlan({ ...editingPlan, description: e.target.value })}
                  className="hf-input w-full px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#526157] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingPlan.is_active}
                  onChange={(e) => setEditingPlan({ ...editingPlan, is_active: e.target.checked })}
                  className="accent-[#245B45]"
                />
                <span>Plan is active and visible in public catalog</span>
              </label>
            </div>

            {/* Pricing & Billing */}
            <div className="space-y-2.5 pt-2 border-t border-[#DADFD8]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#68736B]">
                Pricing &amp; Billing
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-plan-price" className="block text-xs font-medium text-[#526157] mb-1">
                    Price (INR) <span className="text-[#A33C35]">*</span>
                  </label>
                  <input
                    id="edit-plan-price"
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={editingPlan.price_rupees}
                    onChange={(e) => setEditingPlan({ ...editingPlan, price_rupees: e.target.value })}
                    className="hf-input w-full px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="edit-plan-trial" className="block text-xs font-medium text-[#526157] mb-1">
                    Trial Duration (Days)
                  </label>
                  <input
                    id="edit-plan-trial"
                    type="number"
                    min="0"
                    max="365"
                    value={editingPlan.trial_days}
                    onChange={(e) => setEditingPlan({ ...editingPlan, trial_days: e.target.value })}
                    className="hf-input w-full px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Cloud Resource Entitlements */}
            <div className="space-y-2.5 pt-2 border-t border-[#DADFD8]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#68736B]">
                Cloud Resource Entitlements
              </p>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="edit-plan-srv" className="block text-xs font-medium text-[#526157] mb-1">
                    Max Servers
                  </label>
                  <input
                    id="edit-plan-srv"
                    type="number"
                    required
                    min="0"
                    max="1000"
                    value={editingPlan.max_servers}
                    onChange={(e) => setEditingPlan({ ...editingPlan, max_servers: e.target.value })}
                    className="hf-input w-full px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="edit-plan-vcpu" className="block text-xs font-medium text-[#526157] mb-1">
                    Total vCPUs
                  </label>
                  <input
                    id="edit-plan-vcpu"
                    type="number"
                    required
                    min="0"
                    max="10000"
                    value={editingPlan.max_vcpus}
                    onChange={(e) => setEditingPlan({ ...editingPlan, max_vcpus: e.target.value })}
                    className="hf-input w-full px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="edit-plan-ram" className="block text-xs font-medium text-[#526157] mb-1">
                    Total RAM (GB)
                  </label>
                  <input
                    id="edit-plan-ram"
                    type="number"
                    required
                    min="0"
                    max="100000"
                    value={editingPlan.max_ram_gb}
                    onChange={(e) => setEditingPlan({ ...editingPlan, max_ram_gb: e.target.value })}
                    className="hf-input w-full px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#526157] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingPlan.load_balancer_allowed}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, load_balancer_allowed: e.target.checked })
                  }
                  className="accent-[#245B45]"
                />
                <span>Load Balancers Enabled</span>
              </label>
              <div>
                <label htmlFor="edit-plan-feat" className="block text-xs font-medium text-[#526157] mb-1">
                  Optional Marketing Highlights (comma-separated)
                </label>
                <input
                  id="edit-plan-feat"
                  type="text"
                  value={editingPlan.highlights_text}
                  onChange={(e) => setEditingPlan({ ...editingPlan, highlights_text: e.target.value })}
                  className="hf-input w-full px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="sticky bottom-0 bg-white flex justify-end gap-2 pt-3 pb-1 border-t border-[#DADFD8]">
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="hf-btn-secondary px-4 py-2 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPlan}
                className="hf-btn-primary px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
              >
                {savingPlan ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardShell>
  );
}
