import React, { useState, useEffect } from 'react';
import api from '../api/client';
import DashboardShell from '../components/DashboardShell';
import ChangePlanModal from '../components/ChangePlanModal';
import SimulatePaymentModal from '../components/SimulatePaymentModal';
import {
  LayoutDashboard,
  CreditCard,
  Download,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  Server,
  Cpu,
  Layers,
  Lock,
  Unlock,
  Trash2,
  Plus,
  ChevronRight,
  ShieldCheck,
  Zap,
  Globe,
  X,
} from 'lucide-react';

export default function CustomerDashboard() {
  const [activeTab, setActiveTab] = useState('billing'); // 'home' | 'billing' | 'cloud' | 'history' | 'profile'
  const [nowMs] = useState(() => Date.now());

  // Billing State
  const [subscription, setSubscription] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [profile, setProfile] = useState({
    name: '',
    phone: '',
    company_name: '',
    billing_address: '',
    gstin: '',
  });
  const [passwordForm, setPasswordForm] = useState({ current_password: '', new_password: '' });
  const [loading, setLoading] = useState(true);
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [simulatingInvoice, setSimulatingInvoice] = useState(null);
  const [actionMessage, setActionMessage] = useState('');

  // Cloud Infrastructure State
  const [cloudData, setCloudData] = useState(null);
  const [isDeployModalOpen, setIsDeployModalOpen] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [serverForm, setServerForm] = useState({
    name: 'web-prod-01',
    region: 'ap-south-1 (Mumbai)',
    vcpus: 2,
    ram_gb: 4,
    has_load_balancer: false,
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      const [subRes, invRes, cloudRes, payRes, ledRes, profRes] = await Promise.all([
        api.get('/subscriptions/me'),
        api.get('/invoices/me'),
        api.get('/cloud/resources').catch(() => ({ data: null })),
        api.get('/payments/me').catch(() => ({ data: [] })),
        api.get('/ledger/me').catch(() => ({ data: [] })),
        api.get('/auth/profile').catch(() => ({ data: null })),
      ]);
      setSubscription(subRes.data);
      setInvoices(invRes.data || []);
      if (cloudRes && cloudRes.data) {
        setCloudData(cloudRes.data);
      }
      setPayments(payRes.data || []);
      setLedger(ledRes.data || []);
      if (profRes.data?.customer) {
        setProfile({
          name: profRes.data.customer.name || '',
          phone: profRes.data.customer.phone || '',
          company_name: profRes.data.customer.company_name || '',
          billing_address: profRes.data.customer.billing_address || '',
          gstin: profRes.data.customer.gstin || '',
        });
      }
    } catch (err) {
      console.error('Failed to load customer dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handlePauseSubscription = async () => {
    if (!subscription || !window.confirm('Pause your subscription?')) return;
    try {
      await api.post(`/subscriptions/${subscription.id}/pause`);
      setActionMessage('Subscription paused.');
      fetchData();
    } catch (err) {
      setActionMessage(err.response?.data?.detail || 'Could not pause subscription.');
    }
  };

  const handleResumeSubscription = async () => {
    if (!subscription) return;
    try {
      await api.post(`/subscriptions/${subscription.id}/resume`);
      setActionMessage('Subscription resumed.');
      fetchData();
    } catch (err) {
      setActionMessage(err.response?.data?.detail || 'Could not resume subscription.');
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await api.patch('/auth/profile', profile);
      setActionMessage('Profile updated successfully.');
      fetchData();
    } catch (err) {
      setActionMessage(err.response?.data?.detail || 'Failed to update profile.');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    try {
      await api.post('/auth/change-password', passwordForm);
      setPasswordForm({ current_password: '', new_password: '' });
      setActionMessage('Password updated successfully.');
    } catch (err) {
      setActionMessage(err.response?.data?.detail || 'Failed to update password.');
    }
  };

  const handleExportLedgerCsv = async () => {
    try {
      const res = await api.get('/ledger/me/export.csv', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'billwise-my-ledger.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      alert('Failed to export ledger CSV.');
    }
  };

  const handleDownloadPdf = async (invoiceId, invoiceNumber) => {
    try {
      const res = await api.get(`/invoices/${invoiceId}/pdf`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${invoiceNumber}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      alert('Failed to download invoice PDF.');
    }
  };

  const handleDeployServer = async (e) => {
    e.preventDefault();
    try {
      setDeploying(true);
      const res = await api.post('/cloud/servers', serverForm);
      setActionMessage(res.data.message || 'Server deployed successfully!');
      setIsDeployModalOpen(false);
      setServerForm({
        name: `web-node-${Math.floor(Math.random() * 900 + 100)}`,
        region: 'ap-south-1 (Mumbai)',
        vcpus: 2,
        ram_gb: 4,
        has_load_balancer: false,
      });
      setTimeout(() => setActionMessage(''), 4000);
      await fetchData();
    } catch (err) {
      alert(err.response?.data?.detail || 'Deployment failed');
    } finally {
      setDeploying(false);
    }
  };

  const handleTerminateServer = async (serverId, serverName) => {
    if (!window.confirm(`Are you sure you want to terminate ${serverName}?`)) return;
    try {
      await api.delete(`/cloud/servers/${serverId}`);
      setActionMessage(`Server ${serverName} terminated.`);
      setTimeout(() => setActionMessage(''), 3000);
      await fetchData();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to terminate server');
    }
  };

  const handleCancelSubscription = async () => {
    if (!subscription) return;
    if (!window.confirm('Are you sure you want to cancel your subscription?')) return;
    try {
      await api.post(`/subscriptions/${subscription.id}/cancel`);
      setActionMessage('Subscription cancelled.');
      setTimeout(() => setActionMessage(''), 4000);
      await fetchData();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to cancel subscription');
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'active':
        return (
          <span className="hf-badge hf-badge-success">
            <CheckCircle2 className="w-3 h-3" />
            <span>Active</span>
          </span>
        );
      case 'past_due':
        return (
          <span className="hf-badge hf-badge-warning">
            <AlertTriangle className="w-3 h-3" />
            <span>Past Due (Dunning Active)</span>
          </span>
        );
      case 'suspended':
      case 'cancelled':
        return (
          <span className="hf-badge hf-badge-error">
            <AlertTriangle className="w-3 h-3" />
            <span className="capitalize">{status}</span>
          </span>
        );
      case 'trialing':
        return (
          <span className="hf-badge hf-badge-info">
            <Clock className="w-3 h-3" />
            <span>Trialing</span>
          </span>
        );
      default:
        return (
          <span className="hf-badge hf-badge-neutral capitalize">{status}</span>
        );
    }
  };

  const formatGatewayLabel = (gateway) => {
    switch ((gateway || '').toLowerCase()) {
      case 'fake':
        return 'Simulated Checkout (Test Mode)';
      case 'razorpay':
        return 'Razorpay Gateway';
      case 'manual':
        return 'Manual Staff Entry';
      default:
        return gateway || 'Unknown';
    }
  };

  const formatLedgerType = (entryType) => {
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

  const navItems = [
    { id: 'home', label: 'Overview', icon: LayoutDashboard },
    { id: 'billing', label: 'Billing & Invoices', icon: CreditCard },
    { id: 'cloud', label: 'Cloud Infrastructure', icon: Server },
    { id: 'history', label: 'Payments & Ledger', icon: Layers },
    { id: 'profile', label: 'Profile & Security', icon: ShieldCheck },
  ];

  const headerStatusBadge = subscription ? (
    getStatusBadge(subscription.status)
  ) : (
    <span className="hf-badge hf-badge-neutral">No Active Plan</span>
  );

  const outstandingInvoices = invoices.filter((i) => i.status !== 'paid' && i.status !== 'void');
  const totalOutstandingMinor = outstandingInvoices.reduce(
    (sum, i) => sum + (i.outstanding_minor ?? i.total_minor ?? 0),
    0
  );

  if (loading && !cloudData && !subscription) {
    return (
      <div className="min-h-screen bg-[#F4F3ED] flex items-center justify-center">
        <RefreshCw className="w-7 h-7 text-[#245B45] animate-spin" />
      </div>
    );
  }

  return (
    <DashboardShell
      roleLabel="Customer"
      title="Account & Billing"
      subtitle={
        profile.name
          ? `Signed in as ${profile.name} — manage your subscription, GST invoices, and account.`
          : 'Manage your subscription tier, GST invoices, cloud quotas, and account settings.'
      }
      headerRight={headerStatusBadge}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {actionMessage && (
        <div className="bg-[#E6F2E9] border border-[#BDD9C5] text-[#236443] px-4 py-3 rounded-lg text-sm font-medium flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionMessage('')}
            className="text-[#236443]/70 hover:text-[#236443] cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 0: OVERVIEW                                                      */}
      {/* ==================================================================== */}
      {activeTab === 'home' && (
        <div className="space-y-6 hf-fade-in">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="hf-card p-5">
              <p className="text-xs font-medium text-[#526157] mb-1.5">Current Plan</p>
              <div className="font-display text-2xl font-semibold text-[#202923] tracking-tight">
                {subscription?.plan?.name || 'No Active Plan'}
              </div>
              <p className="text-xs text-[#68736B] mt-1 tabular-nums">
                {subscription ? (
                  <>
                    ₹
                    {(
                      ((subscription.agreed_price_minor ?? subscription.plan?.price_minor ?? 0) / 100)
                    ).toLocaleString('en-IN')}
                    /{subscription.plan?.billing_interval === 'yearly' ? 'yr' : 'mo'}
                    {subscription.agreed_price_minor != null &&
                      subscription.plan?.price_minor != null &&
                      subscription.agreed_price_minor !== subscription.plan.price_minor && (
                        <span className="block text-[11px] text-[#236443]">
                          Agreed rate (Catalog: ₹
                          {(subscription.plan.price_minor / 100).toLocaleString('en-IN')})
                        </span>
                      )}
                  </>
                ) : (
                  'Choose a plan to get started'
                )}
              </p>
            </div>

            <div className="hf-card p-5">
              <p className="text-xs font-medium text-[#526157] mb-1.5">Next Billing Date</p>
              <div className="font-display text-2xl font-semibold text-[#202923] tracking-tight tabular-nums">
                {subscription?.current_period_end
                  ? new Date(subscription.current_period_end).toLocaleDateString()
                  : '—'}
              </div>
              <p className="text-xs text-[#68736B] mt-1 capitalize">
                Status: {subscription?.status || 'Inactive'}
              </p>
            </div>

            <div className="hf-card p-5">
              <p className="text-xs font-medium text-[#526157] mb-1.5">Outstanding Balance</p>
              <div className="font-display text-2xl font-semibold text-[#202923] tracking-tight tabular-nums">
                ₹{(totalOutstandingMinor / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
              <p className="text-xs text-[#68736B] mt-1">
                {outstandingInvoices.length} open of {invoices.length} total invoices
              </p>
            </div>

            <div className="hf-card p-5">
              <p className="text-xs font-medium text-[#526157] mb-1.5">Cloud Servers</p>
              <div className="font-display text-2xl font-semibold text-[#245B45] tracking-tight tabular-nums">
                {cloudData?.usage?.server_count || 0} / {cloudData?.limits?.max_servers || 1}
              </div>
              <p className="text-xs text-[#68736B] mt-1">
                {cloudData?.limits?.load_balancer_allowed
                  ? 'Load Balancers Unlocked'
                  : 'Load Balancers Locked'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Current Subscription & Cycle Summary */}
            <div className="lg:col-span-7 hf-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#202923]">
                    Subscription &amp; Billing Cycle
                  </h2>
                  <p className="text-xs text-[#526157] mt-0.5">
                    {subscription
                      ? `${subscription.plan?.name || 'Active'} plan · ${
                          subscription.plan?.billing_interval || 'monthly'
                        } billing`
                      : 'No active subscription selected'}
                  </p>
                </div>
                {subscription && getStatusBadge(subscription.status)}
              </div>

              {subscription ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-3.5 rounded-md bg-[#F8F8F4] border border-[#DADFD8]">
                    <span className="text-[11px] font-medium text-[#526157] uppercase block">
                      Cycle Start
                    </span>
                    <span className="text-sm font-semibold text-[#202923] tabular-nums mt-0.5 block">
                      {subscription.current_period_start
                        ? new Date(subscription.current_period_start).toLocaleDateString('en-IN')
                        : '—'}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-md bg-[#F8F8F4] border border-[#DADFD8]">
                    <span className="text-[11px] font-medium text-[#526157] uppercase block">
                      Next Billing / End
                    </span>
                    <span className="text-sm font-semibold text-[#202923] tabular-nums mt-0.5 block">
                      {subscription.current_period_end
                        ? new Date(subscription.current_period_end).toLocaleDateString('en-IN')
                        : '—'}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[#526157]">
                  Select a plan from the live catalog to activate automated billing and resource quotas.
                </p>
              )}

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsPlanModalOpen(true)}
                  className="hf-btn-primary px-4 py-2 text-xs sm:text-sm cursor-pointer"
                >
                  {subscription ? 'Change / Upgrade Plan' : 'Choose a Plan & Subscribe'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('billing')}
                  className="hf-btn-secondary px-4 py-2 text-xs sm:text-sm cursor-pointer"
                >
                  View Billing &amp; Invoices
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('cloud')}
                  className="hf-btn-secondary px-4 py-2 text-xs sm:text-sm cursor-pointer"
                >
                  Manage Cloud Quotas
                </button>
              </div>
            </div>

            {/* Resource Usage & Outstanding Summary */}
            <div className="lg:col-span-5 hf-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#202923]">
                  Resource Usage &amp; Quotas
                </h2>
                <span className="hf-badge hf-badge-neutral">Simulated VPC</span>
              </div>
              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between py-1.5 border-b border-[#DADFD8]">
                  <span className="text-[#526157]">Servers Used</span>
                  <span className="font-semibold tabular-nums text-[#202923]">
                    {cloudData?.usage?.server_count || 0} / {cloudData?.limits?.max_servers || 1}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#DADFD8]">
                  <span className="text-[#526157]">Allocated Compute</span>
                  <span className="font-semibold tabular-nums text-[#202923]">
                    {cloudData?.usage?.total_vcpus || 0} / {cloudData?.limits?.max_vcpus ?? cloudData?.limits?.max_vcpus_per_server ?? 1} vCPUs ·{' '}
                    {cloudData?.usage?.total_ram_gb || 0} / {cloudData?.limits?.max_ram_gb ?? cloudData?.limits?.max_ram_per_server ?? 2} GB RAM
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-[#526157]">Load Balancers</span>
                  <span
                    className={`font-semibold ${
                      cloudData?.limits?.load_balancer_allowed ? 'text-[#236443]' : 'text-[#94601E]'
                    }`}
                  >
                    {cloudData?.limits?.load_balancer_allowed ? 'Unlocked' : 'Not Included'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Recent Invoices */}
          <div className="hf-table-wrap">
            <div className="px-5 py-4 border-b border-[#DADFD8] flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-[#202923]">
                  Recent Invoices
                </h2>
                <p className="text-xs text-[#526157]">
                  {outstandingInvoices.length > 0
                    ? `${outstandingInvoices.length} open invoice(s) totaling ₹${(
                        totalOutstandingMinor / 100
                      ).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                    : 'All issued invoices are settled'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('billing')}
                className="text-xs font-semibold text-[#245B45] hover:underline cursor-pointer"
              >
                View all ({invoices.length})
              </button>
            </div>
            {invoices.length === 0 ? (
              <p className="p-6 text-sm text-[#526157]">No invoices generated yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F8F8F4] text-xs uppercase tracking-wider font-semibold text-[#526157] border-b border-[#DADFD8]">
                    <tr>
                      <th className="px-5 py-3">Invoice #</th>
                      <th className="px-5 py-3">Date</th>
                      <th className="px-5 py-3 text-right">Amount</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.slice(0, 4).map((inv) => (
                      <tr key={inv.id} className="hf-table-row">
                        <td className="px-5 py-3 font-mono-num text-xs font-semibold text-[#202923] whitespace-nowrap">
                          {inv.number}
                        </td>
                        <td className="px-5 py-3 text-xs text-[#526157] tabular-nums whitespace-nowrap">
                          {new Date(inv.created_at).toLocaleDateString('en-IN')}
                        </td>
                        <td className="px-5 py-3 text-right font-semibold tabular-nums text-[#202923] whitespace-nowrap">
                          ₹{(inv.total_minor / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap">
                          <span
                            className={`hf-badge ${
                              inv.status === 'paid'
                                ? 'hf-badge-success'
                                : inv.status === 'void'
                                ? 'hf-badge-neutral'
                                : 'hf-badge-warning'
                            } uppercase`}
                          >
                            {inv.status}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            {inv.status !== 'paid' && inv.status !== 'void' && (
                              <button
                                type="button"
                                onClick={() => setSimulatingInvoice(inv)}
                                className="hf-btn-primary px-3 py-1 text-xs cursor-pointer"
                              >
                                Simulate Pay
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDownloadPdf(inv.id, inv.number)}
                              className="hf-btn-secondary px-3 py-1 text-xs cursor-pointer"
                              title="Download ReportLab Tax Invoice"
                            >
                              PDF
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 1: BILLING & INVOICES                                            */}
      {/* ==================================================================== */}
      {activeTab === 'billing' && (
        <div className="space-y-6 hf-fade-in">
          {/* Subscription Status Card */}
          {subscription ? (
            <div className="hf-card p-6">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
                <div className="space-y-3 flex-1">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#68736B]">
                      Current Subscription
                    </span>
                    {getStatusBadge(subscription.status)}
                  </div>
                  <div className="flex items-baseline gap-3 flex-wrap">
                    <h2 className="font-display text-2xl font-semibold text-[#202923] tracking-tight">
                      {subscription.plan?.name || 'Starter'} Plan
                    </h2>
                    <span className="font-display tabular-nums text-lg font-semibold text-[#245B45]">
                      ₹
                      {(
                        (subscription.agreed_price_minor ?? subscription.plan?.price_minor ?? 0) /
                        100
                      ).toLocaleString('en-IN')}
                      /{subscription.plan?.billing_interval === 'yearly' ? 'yr' : 'mo'}
                    </span>
                    {subscription.agreed_price_minor != null &&
                      subscription.plan?.price_minor != null &&
                      subscription.agreed_price_minor !== subscription.plan.price_minor && (
                        <span className="text-xs text-[#526157] tabular-nums">
                          Agreed rate · Catalog: ₹
                          {(subscription.plan.price_minor / 100).toLocaleString('en-IN')}/
                          {subscription.plan?.billing_interval === 'yearly' ? 'yr' : 'mo'}
                        </span>
                      )}
                  </div>
                  <div className="flex items-center gap-4 text-xs text-[#526157]">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#68736B]" />
                      <span className="tabular-nums">
                        Cycle Period: {new Date(subscription.current_period_start).toLocaleDateString()} –{' '}
                        {new Date(subscription.current_period_end).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  {/* Billing Cycle Progress Bar */}
                  {(() => {
                    if (!subscription.current_period_start || !subscription.current_period_end) {
                      return null;
                    }
                    if (['cancelled', 'expired', 'paused'].includes(subscription.status)) {
                      return (
                        <p className="pt-1 text-xs font-medium text-[#526157]">
                          Cycle progress is paused while subscription is{' '}
                          <span className="font-semibold uppercase">{subscription.status}</span>.
                        </p>
                      );
                    }
                    const startMs = new Date(subscription.current_period_start).getTime();
                    const endMs = new Date(subscription.current_period_end).getTime();
                    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
                      return null;
                    }
                    if (nowMs < startMs) {
                      const daysUntilStart = Math.max(
                        1,
                        Math.ceil((startMs - nowMs) / (1000 * 60 * 60 * 24))
                      );
                      return (
                        <div className="pt-1.5 max-w-md space-y-1.5">
                          <div className="flex justify-between text-xs font-medium text-[#526157]">
                            <span>Scheduled Billing Cycle</span>
                            <span className="tabular-nums text-[#202923] font-semibold">
                              Starts in {daysUntilStart} {daysUntilStart === 1 ? 'day' : 'days'}
                            </span>
                          </div>
                          <div className="w-full h-2 bg-[#E3EBE2] rounded-full overflow-hidden">
                            <div className="h-full rounded-full bg-[#8FA493]" style={{ width: '0%' }} />
                          </div>
                        </div>
                      );
                    }
                    const total = endMs - startMs;
                    const pct = Math.min(
                      100,
                      Math.max(4, Math.round(((nowMs - startMs) / total) * 100))
                    );
                    const daysLeft = Math.max(0, Math.ceil((endMs - nowMs) / (1000 * 60 * 60 * 24)));
                    return (
                      <div className="pt-1.5 max-w-md space-y-1.5">
                        <div className="flex justify-between text-xs font-medium text-[#526157]">
                          <span>Billing Cycle Progress</span>
                          <span className="tabular-nums text-[#202923] font-semibold">
                            {daysLeft} {daysLeft === 1 ? 'day' : 'days'} left in cycle
                          </span>
                        </div>
                        <div className="w-full h-2 bg-[#E3EBE2] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#245B45] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="flex flex-wrap sm:flex-nowrap gap-2.5 shrink-0">
                  {subscription.status === 'cancelled' ? (
                    <button
                      type="button"
                      onClick={() => setIsPlanModalOpen(true)}
                      className="hf-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm cursor-pointer"
                    >
                      <span>Subscribe to a New Plan</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsPlanModalOpen(true)}
                        className="hf-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm cursor-pointer"
                      >
                        <span>Change / Upgrade Plan</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      {subscription.status === 'active' && (
                        <button
                          type="button"
                          onClick={handlePauseSubscription}
                          className="hf-btn-secondary inline-flex items-center justify-center px-3.5 py-2 text-xs sm:text-sm text-[#94601E] border-[#E8CFA1] hover:bg-[#FBF0DB] cursor-pointer"
                        >
                          Pause
                        </button>
                      )}
                      {subscription.status === 'paused' && (
                        <button
                          type="button"
                          onClick={handleResumeSubscription}
                          className="hf-btn-secondary inline-flex items-center justify-center px-3.5 py-2 text-xs sm:text-sm text-[#236443] border-[#BDD9C5] hover:bg-[#E6F2E9] cursor-pointer"
                        >
                          Resume
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleCancelSubscription}
                        className="hf-btn-danger inline-flex items-center justify-center px-3.5 py-2 text-xs sm:text-sm cursor-pointer"
                      >
                        Cancel Plan
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Status Notice if Past Due */}
              {subscription.status === 'past_due' && (
                <div className="mt-5 p-4 rounded-lg bg-[#FBF0DB] border border-[#E8CFA1] flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-[#94601E] shrink-0 mt-0.5" />
                  <div className="text-xs text-[#94601E] space-y-1">
                    <p className="font-semibold">Dunning Grace Period Active</p>
                    <p>
                      Your latest invoice renewal failed. BillWise is executing scheduled retries (Days 1, 3, 5).
                      Cloud compute resources are throttled until payment is resolved.
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="hf-card p-8 text-center space-y-4">
              <CreditCard className="w-10 h-10 text-[#68736B] mx-auto" />
              <div>
                <h3 className="font-display text-base font-semibold text-[#202923]">
                  No Active Subscription
                </h3>
                <p className="text-sm text-[#526157] mt-1 max-w-sm mx-auto">
                  Select a subscription tier to activate automated billing and cloud compute quotas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPlanModalOpen(true)}
                className="hf-btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 text-xs sm:text-sm cursor-pointer"
              >
                <span>Choose a Plan &amp; Subscribe</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Invoices Table */}
          <div className="hf-table-wrap">
            <div className="px-6 py-4 border-b border-[#DADFD8] flex justify-between items-center bg-white">
              <div>
                <h3 className="font-display font-semibold text-[#202923] text-base">
                  Invoices &amp; Statements
                </h3>
                <p className="text-xs text-[#526157] mt-0.5">
                  Itemized tax invoices with GST breakdown and PDF download
                </p>
              </div>
              <span className="hf-badge hf-badge-neutral">{invoices.length} Invoices</span>
            </div>

            {invoices.length === 0 ? (
              <div className="py-12 text-center text-[#526157] text-sm">
                No invoices generated yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-[#202923]">
                  <thead className="bg-[#F8F8F4] text-xs uppercase tracking-wider font-semibold text-[#526157] border-b border-[#DADFD8]">
                    <tr>
                      <th className="px-6 py-3">Invoice #</th>
                      <th className="px-6 py-3">Date</th>
                      <th className="px-6 py-3 text-right">Amount</th>
                      <th className="px-6 py-3 text-right">Outstanding</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((inv) => (
                      <tr key={inv.id} className="hf-table-row">
                        <td className="px-6 py-3.5 font-mono-num text-xs font-semibold text-[#202923]">
                          {inv.number}
                        </td>
                        <td className="px-6 py-3.5 text-xs text-[#526157] tabular-nums">
                          {new Date(inv.created_at).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-3.5 text-right font-semibold tabular-nums text-[#202923]">
                          ₹{(inv.total_minor / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-6 py-3.5 text-right tabular-nums text-xs text-[#526157]">
                          ₹{((inv.outstanding_minor ?? (inv.status === 'paid' ? 0 : inv.total_minor)) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-6 py-3.5">
                          {inv.status === 'paid' ? (
                            <span className="hf-badge hf-badge-success">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Paid</span>
                            </span>
                          ) : inv.status === 'partially_paid' ? (
                            <span className="hf-badge hf-badge-warning">
                              <Clock className="w-3 h-3" />
                              <span>Partial</span>
                            </span>
                          ) : inv.status === 'void' ? (
                            <span className="hf-badge hf-badge-neutral">Void</span>
                          ) : (
                            <span className="hf-badge hf-badge-warning">
                              <Clock className="w-3 h-3" />
                              <span>Due</span>
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            {inv.status !== 'paid' && inv.status !== 'void' && (
                              <button
                                type="button"
                                onClick={() => setSimulatingInvoice(inv)}
                                className="hf-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs cursor-pointer"
                                title="Test payment gateway simulator"
                              >
                                <Zap className="w-3.5 h-3.5" />
                                <span>Simulate Pay</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleDownloadPdf(inv.id, inv.number)}
                              className="hf-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs cursor-pointer"
                              title="Download ReportLab Tax Invoice"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>PDF</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: CLOUD INFRASTRUCTURE CONSOLE                                  */}
      {/* ==================================================================== */}
      {activeTab === 'cloud' && (
        <div className="space-y-6 hf-fade-in">
          <div className="hf-card p-6 border-l-4 border-l-[#245B45]">
            <div className="space-y-2">
              <span className="hf-badge hf-badge-info">Subscription-Gated Resource Console</span>
              <h2 className="font-display text-xl font-semibold tracking-tight text-[#202923]">
                Simulated Cloud Infrastructure Provider
              </h2>
              <p className="text-sm text-[#526157] max-w-3xl leading-relaxed">
                This simulated cloud console consumes the <strong className="text-[#202923]">BillWise Billing Engine</strong>.
                Maximum servers, CPU/RAM quotas, and Load Balancers are enforced based on your active subscription tier.
              </p>
            </div>
          </div>

          {/* Locked Alert if PAST_DUE or SUSPENDED */}
          {cloudData?.subscription?.is_locked && (
            <div className="p-4 rounded-lg bg-[#FBF0DB] border border-[#E8CFA1] flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#94601E] shrink-0 mt-0.5" />
              <div className="text-xs text-[#94601E] space-y-1">
                <h4 className="font-semibold text-sm">Feature Gating Suspension Alert</h4>
                <p>{cloudData.subscription.lock_reason}</p>
                <button
                  type="button"
                  onClick={() => setActiveTab('billing')}
                  className="font-semibold underline hover:opacity-80 mt-1 cursor-pointer block"
                >
                  Go to Billing &amp; Invoices to settle balance →
                </button>
              </div>
            </div>
          )}

          {cloudData?.over_quota && (
            <div className="bg-[#FBF0DB] border border-[#E5C98E] rounded-lg p-4 text-xs text-[#94601E] space-y-1">
              <p className="font-semibold">
                Account Over Quota — Existing resources are preserved, but new provisioning is blocked until usage is within plan limits or you upgrade.
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {(cloudData.over_quota_reasons || []).map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Quota & Feature Gating Metrics Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="hf-card p-5 space-y-1.5">
              <div className="flex justify-between items-center text-[#526157]">
                <span className="text-xs font-medium">Server Capacity</span>
                <Server className="w-4 h-4 text-[#245B45]" />
              </div>
              <div className="font-display tabular-nums text-2xl font-semibold text-[#202923]">
                {cloudData?.usage?.server_count || 0} / {cloudData?.limits?.max_servers || 1}
              </div>
              <p className="text-xs text-[#68736B]">
                Current tier: <strong className="text-[#202923]">{cloudData?.limits?.tier_name || 'Free'}</strong>
              </p>
            </div>

            <div className="hf-card p-5 space-y-1.5">
              <div className="flex justify-between items-center text-[#526157]">
                <span className="text-xs font-medium">Allocated Compute</span>
                <Cpu className="w-4 h-4 text-[#245B45]" />
              </div>
              <div className="font-display tabular-nums text-2xl font-semibold text-[#202923]">
                {cloudData?.usage?.total_vcpus || 0} / {cloudData?.limits?.max_vcpus ?? cloudData?.limits?.max_vcpus_per_server ?? 1}{' '}
                <span className="text-xs font-normal text-[#526157]">vCPUs</span>
              </div>
              <p className="text-xs text-[#68736B]">
                RAM:{' '}
                <strong className="text-[#202923]">
                  {cloudData?.usage?.total_ram_gb || 0} / {cloudData?.limits?.max_ram_gb ?? cloudData?.limits?.max_ram_per_server ?? 2} GB
                </strong>{' '}
                total
              </p>
            </div>

            <div className="hf-card p-5 space-y-1.5">
              <div className="flex justify-between items-center text-[#526157]">
                <span className="text-xs font-medium">Load Balancers</span>
                {cloudData?.limits?.load_balancer_allowed ? (
                  <Unlock className="w-4 h-4 text-[#236443]" />
                ) : (
                  <Lock className="w-4 h-4 text-[#94601E]" />
                )}
              </div>
              <div className="font-display text-lg font-semibold">
                {cloudData?.limits?.load_balancer_allowed ? (
                  <span className="text-[#236443]">Unlocked</span>
                ) : (
                  <span className="text-[#94601E]">Locked</span>
                )}
              </div>
              <p className="text-xs text-[#68736B]">
                {cloudData?.limits?.load_balancer_allowed
                  ? 'Included in your current plan'
                  : 'Not included in your current plan'}
              </p>
            </div>

            <div className="hf-card p-5 bg-[#F8F8F4] flex flex-col justify-between">
              <div>
                <span className="text-xs font-semibold text-[#202923]">Deploy Instance</span>
                <p className="text-xs text-[#526157] mt-0.5">Spin up simulated compute node</p>
              </div>
              <button
                type="button"
                onClick={() => setIsDeployModalOpen(true)}
                disabled={cloudData?.subscription?.is_locked}
                className="hf-btn-primary mt-3 inline-flex items-center justify-center gap-1.5 w-full py-2 px-4 text-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Deploy Server</span>
              </button>
            </div>
          </div>

          {/* Deployed Cloud Servers Grid */}
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="font-display font-semibold text-[#202923] text-base">
                  Active Cloud Instances
                </h3>
                <p className="text-xs text-[#526157]">
                  Simulated virtual machines running in customer VPC
                </p>
              </div>
              <span className="hf-badge hf-badge-neutral">
                {cloudData?.servers?.length || 0} Instances
              </span>
            </div>

            {!cloudData?.servers || cloudData.servers.length === 0 ? (
              <div className="hf-card p-10 text-center space-y-2.5">
                <Server className="w-10 h-10 text-[#68736B] mx-auto" />
                <h4 className="font-display font-semibold text-[#202923] text-base">
                  No Servers Deployed
                </h4>
                <p className="text-xs text-[#526157] max-w-sm mx-auto">
                  Click <strong>Deploy Server</strong> to simulate provisioning a compute instance within your subscription quotas.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {cloudData.servers.map((srv) => (
                  <div key={srv.id} className="hf-card p-5 space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Server className="w-4 h-4 text-[#245B45]" />
                          <h4 className="font-display font-semibold text-[#202923] text-sm">
                            {srv.name}
                          </h4>
                        </div>
                        <p className="text-xs text-[#68736B] flex items-center gap-1">
                          <Globe className="w-3 h-3" />
                          <span>{srv.region}</span>
                        </p>
                      </div>

                      {srv.status === 'RUNNING' ? (
                        <span className="hf-badge hf-badge-success">Running</span>
                      ) : (
                        <span className="hf-badge hf-badge-warning">Throttled</span>
                      )}
                    </div>

                    <div className="p-3 rounded-md bg-[#F8F8F4] text-xs font-mono-num space-y-1.5 border border-[#DADFD8]">
                      <div className="flex justify-between text-[#526157]">
                        <span>CPU Cores</span>
                        <span className="font-semibold text-[#202923]">{srv.vcpus} vCPUs</span>
                      </div>
                      <div className="flex justify-between text-[#526157]">
                        <span>RAM Memory</span>
                        <span className="font-semibold text-[#202923]">{srv.ram_gb} GB</span>
                      </div>
                      <div className="flex justify-between text-[#526157] pt-1.5 border-t border-[#DADFD8]">
                        <span>Load Balancer</span>
                        <span
                          className={
                            srv.has_load_balancer
                              ? 'text-[#236443] font-semibold'
                              : 'text-[#68736B]'
                          }
                        >
                          {srv.has_load_balancer ? 'ATTACHED' : 'NONE'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleTerminateServer(srv.id, srv.name)}
                      className="w-full py-2 px-3 rounded-md border border-[#E5BDBA] text-[#A33C35] bg-[#FBE9E6]/50 hover:bg-[#FBE9E6] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Terminate Instance</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Deploy Server Modal */}
      {isDeployModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#142E25]/55 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="deploy-server-title"
        >
          <div className="hf-modal max-w-lg w-full p-6 relative space-y-5 hf-fade-in">
            <div className="flex justify-between items-center pb-3 border-b border-[#DADFD8]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#E3EBE2] border border-[#C4CEC5] text-[#245B45] flex items-center justify-center">
                  <Server className="w-4 h-4" />
                </div>
                <div>
                  <h3
                    id="deploy-server-title"
                    className="font-display font-semibold text-[#202923] text-base"
                  >
                    Provision Cloud Server
                  </h3>
                  <p className="text-xs text-[#526157]">
                    Feature gated according to your {cloudData?.limits?.tier_name || 'current'} tier
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDeployModalOpen(false)}
                className="bg-[#F0F2ED] hover:bg-[#E3EBE2] text-[#526157] hover:text-[#202923] border border-[#DADFD8] w-8 h-8 rounded-md flex items-center justify-center cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleDeployServer} className="space-y-4">
              <div>
                <label
                  htmlFor="srv-name"
                  className="block text-xs font-semibold text-[#202923] mb-1.5"
                >
                  Server Name
                </label>
                <input
                  id="srv-name"
                  type="text"
                  required
                  value={serverForm.name}
                  onChange={(e) => setServerForm({ ...serverForm, name: e.target.value })}
                  className="hf-input w-full px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="srv-region"
                  className="block text-xs font-semibold text-[#202923] mb-1.5"
                >
                  Cloud Region
                </label>
                <select
                  id="srv-region"
                  value={serverForm.region}
                  onChange={(e) => setServerForm({ ...serverForm, region: e.target.value })}
                  className="hf-input w-full px-3 py-2 text-sm"
                >
                  <option value="ap-south-1 (Mumbai)">ap-south-1 (Mumbai)</option>
                  <option value="ap-southeast-1 (Singapore)">ap-southeast-1 (Singapore)</option>
                  <option value="eu-central-1 (Frankfurt)">eu-central-1 (Frankfurt)</option>
                  <option value="us-east-1 (N. Virginia)">us-east-1 (N. Virginia)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="srv-vcpus"
                    className="block text-xs font-semibold text-[#202923] mb-1.5"
                  >
                    vCPUs (Plan Quota {cloudData?.limits?.max_vcpus ?? cloudData?.limits?.max_vcpus_per_server ?? 2})
                  </label>
                  <input
                    id="srv-vcpus"
                    type="number"
                    min="1"
                    max={cloudData?.limits?.max_vcpus ?? cloudData?.limits?.max_vcpus_per_server ?? 2}
                    value={serverForm.vcpus}
                    onChange={(e) =>
                      setServerForm({ ...serverForm, vcpus: parseInt(e.target.value, 10) || 1 })
                    }
                    className="hf-input w-full px-3 py-2 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="srv-ram"
                    className="block text-xs font-semibold text-[#202923] mb-1.5"
                  >
                    RAM GB (Plan Quota {cloudData?.limits?.max_ram_gb ?? cloudData?.limits?.max_ram_per_server ?? 4})
                  </label>
                  <input
                    id="srv-ram"
                    type="number"
                    min="1"
                    max={cloudData?.limits?.max_ram_gb ?? cloudData?.limits?.max_ram_per_server ?? 4}
                    value={serverForm.ram_gb}
                    onChange={(e) =>
                      setServerForm({ ...serverForm, ram_gb: parseInt(e.target.value, 10) || 1 })
                    }
                    className="hf-input w-full px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Feature Gating: Load Balancer Option */}
              <div className="p-3.5 rounded-lg bg-[#F8F8F4] border border-[#DADFD8] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="srv-lb"
                      className="text-xs font-semibold text-[#202923] cursor-pointer"
                    >
                      Attach Cloud Load Balancer
                    </label>
                    {cloudData?.limits?.load_balancer_allowed ? (
                      <span className="hf-badge hf-badge-success">Unlocked</span>
                    ) : (
                      <span className="hf-badge hf-badge-warning">Locked</span>
                    )}
                  </div>
                  <input
                    id="srv-lb"
                    type="checkbox"
                    disabled={!cloudData?.limits?.load_balancer_allowed}
                    checked={serverForm.has_load_balancer}
                    onChange={(e) =>
                      setServerForm({ ...serverForm, has_load_balancer: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#245B45] rounded disabled:opacity-40 cursor-pointer"
                  />
                </div>
                {!cloudData?.limits?.load_balancer_allowed && (
                  <p className="text-[11px] text-[#94601E]">
                    Load balancing is not included in your current subscription plan.
                  </p>
                )}
              </div>

              <div className="pt-2 flex justify-end gap-2.5 border-t border-[#DADFD8]">
                <button
                  type="button"
                  onClick={() => setIsDeployModalOpen(false)}
                  className="hf-btn-secondary px-4 py-2 text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deploying}
                  className="hf-btn-primary px-5 py-2 text-xs cursor-pointer"
                >
                  {deploying ? 'Deploying...' : 'Provision Server'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: PAYMENTS & FINANCIAL LEDGER                                   */}
      {/* ==================================================================== */}
      {activeTab === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start hf-fade-in">
          <div className="hf-table-wrap">
            <div className="px-5 py-4 border-b border-[#DADFD8] flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#202923]">
                Payment History
              </h2>
              <span className="hf-badge hf-badge-neutral">{payments.length}</span>
            </div>
            {payments.length === 0 ? (
              <p className="p-6 text-sm text-[#526157]">No payments recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#DADFD8]">
                {payments.map((p) => (
                  <div key={p.id} className="px-5 py-3.5 flex items-center justify-between text-sm gap-4">
                    <div>
                      <p className="font-mono-num text-xs font-semibold text-[#202923]">
                        {p.invoice_number}
                      </p>
                      <p className="text-xs text-[#526157] mt-0.5">
                        {formatGatewayLabel(p.gateway)} ·{' '}
                        {new Date(p.created_at).toLocaleDateString('en-IN')}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-[#202923] tabular-nums">
                        ₹{((p.amount_minor || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                      <span className="text-[11px] uppercase font-semibold text-[#526157]">
                        {p.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="hf-table-wrap">
            <div className="px-5 py-4 border-b border-[#DADFD8] flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-[#202923]">
                Financial Ledger (Append-Only)
              </h2>
              <div className="flex items-center gap-2">
                <span className="hf-badge hf-badge-neutral">{ledger.length}</span>
                <button
                  type="button"
                  onClick={handleExportLedgerCsv}
                  className="hf-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>CSV</span>
                </button>
              </div>
            </div>
            {ledger.length === 0 ? (
              <p className="p-6 text-sm text-[#526157]">No ledger entries yet.</p>
            ) : (
              <div className="divide-y divide-[#DADFD8]">
                {ledger.map((le) => (
                  <div key={le.id} className="px-5 py-3.5 flex items-center justify-between text-sm gap-4">
                    <div className="min-w-0">
                      <p className="font-medium text-[#202923] truncate">{le.description}</p>
                      <p className="text-xs text-[#526157] mt-0.5">
                        <span className="font-medium text-[#245B45]">
                          {formatLedgerType(le.entry_type)}
                        </span>{' '}
                        · {new Date(le.created_at).toLocaleString('en-IN')}
                      </p>
                    </div>
                    <span className="font-semibold text-[#202923] tabular-nums shrink-0">
                      ₹{((le.amount_minor || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: PROFILE & SECURITY                                            */}
      {/* ==================================================================== */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 hf-fade-in">
          <form onSubmit={handleSaveProfile} className="hf-card p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#202923]">
                Billing &amp; Account Profile
              </h2>
              <p className="text-xs text-[#526157] mt-0.5">
                Details displayed on generated GST tax invoices
              </p>
            </div>

            <div>
              <label htmlFor="prof-name" className="block text-xs font-semibold text-[#202923] mb-1">
                Full Name <span className="text-[#A33C35]">*</span>
              </label>
              <input
                id="prof-name"
                type="text"
                required
                placeholder="Full Name"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prof-phone" className="block text-xs font-semibold text-[#202923] mb-1">
                Phone Number
              </label>
              <input
                id="prof-phone"
                type="text"
                placeholder="Phone Number"
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prof-company" className="block text-xs font-semibold text-[#202923] mb-1">
                Company Name
              </label>
              <input
                id="prof-company"
                type="text"
                placeholder="Company Name"
                value={profile.company_name}
                onChange={(e) => setProfile({ ...profile, company_name: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prof-address" className="block text-xs font-semibold text-[#202923] mb-1">
                Billing Address
              </label>
              <input
                id="prof-address"
                type="text"
                placeholder="Billing Address"
                value={profile.billing_address}
                onChange={(e) => setProfile({ ...profile, billing_address: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prof-gstin" className="block text-xs font-semibold text-[#202923] mb-1">
                GSTIN (Optional)
              </label>
              <input
                id="prof-gstin"
                type="text"
                placeholder="e.g. 29ABCDE1234F1Z5"
                value={profile.gstin}
                onChange={(e) => setProfile({ ...profile, gstin: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm font-mono-num uppercase placeholder:normal-case"
              />
            </div>

            <button type="submit" className="hf-btn-primary px-5 py-2 text-xs sm:text-sm cursor-pointer">
              Save Profile
            </button>
          </form>

          <form onSubmit={handleChangePassword} className="hf-card p-6 space-y-4 h-fit">
            <div>
              <h2 className="font-display text-base font-semibold text-[#202923]">
                Change Password
              </h2>
              <p className="text-xs text-[#526157] mt-0.5">
                Update your account login credentials
              </p>
            </div>

            <div>
              <label htmlFor="pw-current" className="block text-xs font-semibold text-[#202923] mb-1">
                Current Password <span className="text-[#A33C35]">*</span>
              </label>
              <input
                id="pw-current"
                type="password"
                required
                placeholder="Current Password"
                value={passwordForm.current_password}
                onChange={(e) =>
                  setPasswordForm({ ...passwordForm, current_password: e.target.value })
                }
                className="hf-input w-full px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="pw-new" className="block text-xs font-semibold text-[#202923] mb-1">
                New Password (min 6 chars) <span className="text-[#A33C35]">*</span>
              </label>
              <input
                id="pw-new"
                type="password"
                required
                minLength={6}
                placeholder="New Password"
                value={passwordForm.new_password}
                onChange={(e) =>
                  setPasswordForm({ ...passwordForm, new_password: e.target.value })
                }
                className="hf-input w-full px-3 py-2 text-sm"
              />
            </div>

            <button type="submit" className="hf-btn-primary px-5 py-2 text-xs sm:text-sm cursor-pointer">
              Update Password
            </button>
          </form>
        </div>
      )}

      {/* Plan Change Modal */}
      <ChangePlanModal
        subscription={subscription}
        isOpen={isPlanModalOpen}
        onClose={() => setIsPlanModalOpen(false)}
        onPlanChanged={fetchData}
      />

      {/* Payment Gateway Simulator Modal */}
      <SimulatePaymentModal
        invoice={simulatingInvoice}
        isOpen={!!simulatingInvoice}
        onClose={() => setSimulatingInvoice(null)}
        onPaymentSimulated={fetchData}
      />
    </DashboardShell>
  );
}
