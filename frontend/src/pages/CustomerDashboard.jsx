import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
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
  Radio,
} from 'lucide-react';

export default function CustomerDashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('billing'); // 'billing' | 'cloud'
  
  // Billing State
  const [subscription, setSubscription] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [profile, setProfile] = useState({ name: '', phone: '', company_name: '', billing_address: '', gstin: '' });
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

  useEffect(() => {
    fetchData();
  }, []);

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
    } catch (err) {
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
          <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#0B2E1E] text-[#9BE7B5] border border-[#35B875]/45 shadow-[0_2px_10px_rgba(53,184,117,0.18)]">
            <span className="w-2 h-2 rounded-full bg-[#35B875] animate-pulse"></span>
            <span>Active</span>
          </span>
        );
      case 'past_due':
        return (
          <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#2A200B] text-[#F7C873] border border-[#E9A23B]/45">
            <AlertTriangle className="w-3.5 h-3.5 text-[#E9A23B]" />
            <span>Past Due (Dunning Active)</span>
          </span>
        );
      case 'suspended':
      case 'cancelled':
        return (
          <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#2E1118] text-[#F49AA6] border border-[#E45D70]/45">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E45D70]"></span>
            <span className="capitalize">{status}</span>
          </span>
        );
      case 'trialing':
        return (
          <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#123B2A] text-[#B9E7C8] border border-[#9BE7B5]/35">
            <span className="w-1.5 h-1.5 rounded-full bg-[#9BE7B5]"></span>
            <span>Trialing</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-[#0D281C] text-[#A7B9AD] border border-[rgba(155,231,181,0.2)] capitalize">
            {status}
          </span>
        );
    }
  };

  const navItems = [
    { id: 'home', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'billing', label: 'Billing & Invoices', icon: CreditCard },
    { id: 'cloud', label: 'Cloud Infrastructure', icon: Server },
    { id: 'history', label: 'Payments & Ledger', icon: Layers },
    { id: 'profile', label: 'Profile & Security', icon: ShieldCheck },
  ];

  const headerStatusBadge = subscription ? (
    getStatusBadge(subscription.status)
  ) : (
    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-[#0D281C] text-[#475569]">
      No Active Plan
    </span>
  );

  if (loading && !cloudData && !subscription) {
    return (
      <div className="min-h-screen bg-[#0D281C] flex items-center justify-center">
        <RefreshCw className="w-8 h-8 text-[#35B875] animate-spin" />
      </div>
    );
  }

  return (
    <DashboardShell
      roleLabel="USER"
      title="Your subscriptions,"
      accentTitle="at a glance."
      subtitle={
        profile.name
          ? `Signed in as ${profile.name} — manage plans, cloud quotas, and GST invoices.`
          : 'Manage your account settings, subscription tiers, cloud quotas, and invoices.'
      }
      headerRight={headerStatusBadge}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {actionMessage && (
        <div className="bg-[#123B2A] border border-[rgba(155,231,181,0.22)] text-[#9BE7B5] px-4 py-3 rounded-xl text-sm font-medium flex items-center space-x-2 shadow-sm">
          <CheckCircle2 className="w-4 h-4 text-[#35B875] shrink-0" />
          <span>{actionMessage}</span>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 0: OVERVIEW / DASHBOARD HOME (Main branch style summary)         */}
      {/* ==================================================================== */}
      {activeTab === 'home' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bw-card bw-card-accent bw-card-hover p-7">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#A7B9AD] mb-3">
                Current Plan
              </h3>
              <div className="text-3xl font-extrabold text-[#F3F5EC] tracking-tight mb-1">
                {subscription?.plan?.name || 'Free Tier'}
              </div>
              <p className="text-xs font-medium text-[#A7B9AD]">
                {subscription
                  ? `₹${((subscription.plan?.price_minor || 0) / 100).toLocaleString('en-IN')}/${
                      subscription.plan?.billing_interval === 'yearly' ? 'yr' : 'mo'
                    }`
                  : 'Choose a plan to get started'}
              </p>
            </div>

            <div className="bw-card bw-card-accent bw-card-hover p-7">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#A7B9AD] mb-3">
                Invoices Issued
              </h3>
              <div className="text-3xl font-extrabold text-[#F3F5EC] tracking-tight mb-1">
                {invoices.length}
              </div>
              <p className="text-xs font-medium text-[#A7B9AD]">
                {invoices.filter((i) => i.status !== 'paid' && i.status !== 'void').length} awaiting payment
              </p>
            </div>

            <div className="bw-card bw-card-accent bw-card-hover p-7">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#A7B9AD] mb-3">
                Cloud Servers
              </h3>
              <div className="text-3xl font-extrabold text-[#35B875] tracking-tight mb-1">
                {cloudData?.usage?.server_count || 0} / {cloudData?.limits?.max_servers || 1}
              </div>
              <p className="text-xs font-medium text-[#A7B9AD]">
                {cloudData?.limits?.load_balancer_allowed ? 'Load Balancers Unlocked' : 'Load Balancers Locked'}
              </p>
            </div>
          </div>

          <div className="bw-card bw-card-accent p-7">
            <h3 className="text-lg font-extrabold text-[#F3F5EC] mb-2">
              Subscription Quick Actions
            </h3>
            <p className="text-sm text-[#A7B9AD] mb-5">
              Review your plan options, upgrade tiers with automatic proration, or download GST invoices.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => setIsPlanModalOpen(true)}
                className="bw-btn-mint px-6 py-3 text-xs sm:text-sm cursor-pointer"
              >
                {subscription ? 'Change / Upgrade Plan' : 'Choose a Plan & Subscribe'}
              </button>
              <button
                onClick={() => setActiveTab('billing')}
                className="bw-btn-outline px-6 py-3 text-xs sm:text-sm cursor-pointer"
              >
                View Billing &amp; Invoices
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 1: BILLING & INVOICES                                            */}
      {/* ==================================================================== */}
      {activeTab === 'billing' && (
        <div className="space-y-8 bw-fade-up">
          {/* Subscription Status Card */}
          {subscription ? (
            <div className="bw-card bw-card-accent p-6 sm:p-8">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-3 flex-1">
                  <div className="flex items-center space-x-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#738A7B]">Current Plan</span>
                    {getStatusBadge(subscription.status)}
                  </div>
                  <div className="flex items-baseline space-x-3">
                    <h2 className="text-3xl font-black text-[#F3F5EC] tracking-tight">
                      {subscription.plan?.name || 'Starter'} Plan
                    </h2>
                    <span className="text-xl font-bold text-[#9BE7B5]">
                      ₹{((subscription.plan?.price_minor || 0) / 100).toLocaleString('en-IN')}/
                      {subscription.plan?.billing_interval === 'yearly' ? 'yr' : 'mo'}
                    </span>
                  </div>
                  <div className="flex items-center space-x-4 text-xs text-[#A7B9AD]">
                    <div className="flex items-center space-x-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#738A7B]" />
                      <span>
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
                        <p className="pt-1 text-xs font-medium text-[#A7B9AD]">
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
                    const nowMs = Date.now();
                    const total = endMs - startMs;
                    const pct = Math.min(100, Math.max(4, Math.round(((nowMs - startMs) / total) * 100)));
                    const daysLeft = Math.max(0, Math.ceil((endMs - nowMs) / (1000 * 60 * 60 * 24)));
                    return (
                      <div className="pt-2 max-w-md space-y-1.5">
                        <div className="flex justify-between text-[11px] font-semibold text-[#A7B9AD]">
                          <span>Billing Cycle Progress</span>
                          <span className="font-mono-num text-[#9BE7B5]">{daysLeft} days left in cycle</span>
                        </div>
                        <div className="w-full h-2 bg-[#071A13] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-700"
                            style={{
                              width: `${pct}%`,
                              background: 'linear-gradient(90deg, #35B875 0%, #9BE7B5 100%)',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  {subscription.status === 'cancelled' ? (
                    <button
                      onClick={() => setIsPlanModalOpen(true)}
                      className="bw-btn-mint inline-flex items-center justify-center space-x-2 px-5 py-3 text-xs cursor-pointer"
                    >
                      <span>Subscribe to a New Plan</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => setIsPlanModalOpen(true)}
                        className="bw-btn-mint inline-flex items-center justify-center space-x-2 px-5 py-3 text-xs cursor-pointer"
                      >
                        <span>Change / Upgrade Plan</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      {subscription.status === 'active' && (
                        <button
                          onClick={handlePauseSubscription}
                          className="bw-btn-outline inline-flex items-center justify-center px-4 py-3 text-xs text-amber-700 border-amber-200 hover:bg-amber-50 hover:border-amber-300 cursor-pointer"
                        >
                          Pause
                        </button>
                      )}
                      {subscription.status === 'paused' && (
                        <button
                          onClick={handleResumeSubscription}
                          className="bw-btn-outline inline-flex items-center justify-center px-4 py-3 text-xs text-[#9BE7B5] border-[#36b37e]/40 cursor-pointer"
                        >
                          Resume
                        </button>
                      )}
                      <button
                        onClick={handleCancelSubscription}
                        className="inline-flex items-center justify-center px-4 py-3 bg-[#ef4444] hover:bg-[#dc2626] text-white rounded-full text-xs font-bold transition shadow-[0_4px_14px_rgba(239,68,68,0.3)] cursor-pointer"
                      >
                        Cancel Plan
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Status Notice if Past Due */}
              {subscription.status === 'past_due' && (
                <div className="mt-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start space-x-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-900 space-y-1">
                    <p className="font-bold">Dunning Grace Period Active</p>
                    <p>
                      Your latest invoice renewal failed. BillWise is actively executing smart retries (Days 1, 3, 5). 
                      Cloud compute resources are throttled until payment is resolved.
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-[#153D2B] rounded-3xl p-8 border border-[rgba(155,231,181,0.14)] text-center shadow-sm space-y-4">
              <CreditCard className="w-12 h-12 text-[#738A7B] mx-auto" />
              <div>
                <h3 className="text-lg font-bold text-[#F3F5EC]">No Active Subscription</h3>
                <p className="text-sm text-[#A7B9AD] mt-1 max-w-sm mx-auto">
                  Select a subscription tier to activate automatic billing and cloud compute features.
                </p>
              </div>
              <button
                onClick={() => setIsPlanModalOpen(true)}
                className="inline-flex items-center space-x-2 px-5 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold transition shadow-md shadow-blue-500/20 cursor-pointer"
              >
                <span>Choose a Plan & Subscribe</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Invoices Table */}
          <div className="bg-[#153D2B] rounded-3xl border border-[rgba(155,231,181,0.14)] shadow-sm overflow-hidden">
            <div className="px-6 py-5 border-b border-[rgba(155,231,181,0.1)] flex justify-between items-center">
              <div>
                <h3 className="font-bold text-[#F3F5EC] text-base">Invoices & Statements</h3>
                <p className="text-xs text-[#A7B9AD] mt-0.5">Itemized tax invoices with GST and PDF download</p>
              </div>
              <span className="text-xs font-bold px-3 py-1 bg-[#123B2A] text-[#A7B9AD] rounded-full">
                {invoices.length} Invoices
              </span>
            </div>

            {invoices.length === 0 ? (
              <div className="py-12 text-center text-[#A7B9AD] text-sm">
                No invoices generated yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-[#A7B9AD]">
                  <thead className="bg-[#0D281C] text-xs uppercase font-semibold text-[#A7B9AD] border-b border-[rgba(155,231,181,0.14)]">
                    <tr>
                      <th className="px-6 py-3.5">Invoice #</th>
                      <th className="px-6 py-3.5">Date</th>
                      <th className="px-6 py-3.5">Amount</th>
                      <th className="px-6 py-3.5">Status</th>
                      <th className="px-6 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(155,231,181,0.1)]">
                    {invoices.map((inv) => (
                      <tr key={inv.id} className="bw-table-row transition">
                        <td className="px-6 py-4 font-semibold text-[#F3F5EC]">
                          {inv.number}
                        </td>
                        <td className="px-6 py-4 text-xs text-[#A7B9AD]">
                          {new Date(inv.created_at).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4 font-bold text-[#F3F5EC]">
                          ₹{(inv.total_minor / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-6 py-4">
                          {inv.status === 'paid' ? (
                            <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#0B2E1E] text-[#9BE7B5] border border-[#35B875]/45">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#35B875]" />
                              <span>Paid</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#2A200B] text-[#F7C873] border border-[#E9A23B]/45">
                              <Clock className="w-3.5 h-3.5 text-[#E9A23B]" />
                              <span>Due</span>
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right space-x-2">
                          {inv.status !== 'paid' && inv.status !== 'void' && (
                            <button
                              onClick={() => setSimulatingInvoice(inv)}
                              className="bw-btn-mint inline-flex items-center space-x-1 px-3.5 py-1.5 text-xs cursor-pointer"
                              title="Test payment gateway simulator"
                            >
                              <Zap className="w-3.5 h-3.5" />
                              <span>Simulate Pay</span>
                            </button>
                          )}

                          <button
                            onClick={() => handleDownloadPdf(inv.id, inv.number)}
                            className="bw-btn-outline inline-flex items-center space-x-1 px-3.5 py-1.5 text-xs cursor-pointer"
                            title="Download ReportLab Tax Invoice"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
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
      {/* TAB 2: CLOUD INFRASTRUCTURE CONSOLE (DECOUPLED SAAS FEATURE GATING) */}
      {/* ==================================================================== */}
      {activeTab === 'cloud' && (
        <div className="space-y-6 bw-fade-up">
          {/* Feature Gating Explainer Banner */}
          <div className="bw-hero-banner p-6 sm:p-8 relative overflow-hidden">
            <div className="relative z-10 space-y-3">
              <div className="inline-flex items-center space-x-2 px-3.5 py-1 rounded-full bg-[#8065FF]/20 border border-[#8065FF]/35 text-[#8CE6C0] text-xs font-mono-num font-semibold uppercase tracking-wider">
                <Radio className="w-3 h-3 text-[#8CE6C0] animate-pulse" />
                <span>Decoupled Microservice Demonstration</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Simulated Cloud Infrastructure Provider
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
                This simulated cloud console acts as a separate application consuming the <strong className="text-white">BillWise Billing Engine</strong>.
                Maximum servers, CPU/RAM quotas, and premium features (like <strong className="text-white">Cloud Load Balancers</strong>) are automatically locked or unlocked based on the user&apos;s active billing tier.
              </p>
            </div>
          </div>

          {/* Locked Alert if PAST_DUE or SUSPENDED */}
          {cloudData?.subscription?.is_locked && (
            <div className="p-5 rounded-2xl bg-amber-50 border border-amber-300 flex items-start space-x-3.5 shadow-sm">
              <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 space-y-1">
                <h4 className="font-bold text-sm">Feature Gating Suspension Alert</h4>
                <p>{cloudData.subscription.lock_reason}</p>
                <button
                  onClick={() => setActiveTab('billing')}
                  className="font-bold underline text-amber-800 hover:text-amber-950 mt-1 cursor-pointer block"
                >
                  Go to Billing & Invoices to settle balance →
                </button>
              </div>
            </div>
          )}

          {/* Quota & Feature Gating Metrics Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Card 1: Servers Quota */}
            <div className="obs-card p-5 space-y-2">
              <div className="flex justify-between items-center text-[#A7B9AD]">
                <span className="text-xs font-semibold uppercase tracking-wider">Server Capacity</span>
                <Server className="w-4 h-4 text-[#35B875]" />
              </div>
              <div className="font-mono-num text-2xl font-bold text-[#F3F5EC]">
                {cloudData?.usage?.server_count || 0} / {cloudData?.limits?.max_servers || 1}
              </div>
              <p className="text-xs text-[#A7B9AD]">
                Current tier: <strong className="text-[#9BE7B5]">{cloudData?.limits?.tier_name || 'Free'}</strong>
              </p>
            </div>

            {/* Card 2: Compute Power */}
            <div className="obs-card p-5 space-y-2">
              <div className="flex justify-between items-center text-[#A7B9AD]">
                <span className="text-xs font-semibold uppercase tracking-wider">Allocated Compute</span>
                <Cpu className="w-4 h-4 text-[#35B875]" />
              </div>
              <div className="font-mono-num text-2xl font-bold text-[#F3F5EC]">
                {cloudData?.usage?.total_vcpus || 0} <span className="text-xs font-normal text-[#A7B9AD]">vCPUs</span>
              </div>
              <p className="text-xs text-[#A7B9AD]">
                RAM: <strong className="text-[#F3F5EC]">{cloudData?.usage?.total_ram_gb || 0} GB</strong> total
              </p>
            </div>

            {/* Card 3: Feature Gated Load Balancers */}
            <div className="obs-card p-5 space-y-2">
              <div className="flex justify-between items-center text-[#A7B9AD]">
                <span className="text-xs font-semibold uppercase tracking-wider">Load Balancers</span>
                {cloudData?.limits?.load_balancer_allowed ? (
                  <Unlock className="w-4 h-4 text-[#9BE7B5]" />
                ) : (
                  <Lock className="w-4 h-4 text-[#E9A23B]" />
                )}
              </div>
              <div className="font-mono-num text-2xl font-bold text-[#F3F5EC]">
                {cloudData?.limits?.load_balancer_allowed ? (
                  <span className="text-[#9BE7B5] text-lg">UNLOCKED</span>
                ) : (
                  <span className="text-[#E9A23B] text-lg">LOCKED</span>
                )}
              </div>
              <p className="text-xs text-[#A7B9AD]">
                {cloudData?.limits?.load_balancer_allowed
                  ? 'Active in Pro/Enterprise'
                  : 'Requires Pro Tier or higher'}
              </p>
            </div>

            {/* Card 4: Action Deploy Button */}
            <div className="obs-card p-5 bg-[#123B2A] border-[rgba(155,231,181,0.22)] flex flex-col justify-between">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#9BE7B5]">Deploy Instance</span>
                <p className="text-xs text-[#A7B9AD] mt-1">Spin up cloud compute node</p>
              </div>
              <button
                onClick={() => setIsDeployModalOpen(true)}
                disabled={cloudData?.subscription?.is_locked}
                className="obs-btn-primary mt-3 inline-flex items-center justify-center space-x-1.5 w-full py-2.5 px-4 text-xs cursor-pointer"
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
                <h3 className="font-bold text-[#F3F5EC] text-base">Active Cloud Instances</h3>
                <p className="text-xs text-[#A7B9AD]">Simulated virtual machines running in customer VPC</p>
              </div>
              <span className="text-xs font-bold px-3 py-1 bg-[#123B2A] text-[#A7B9AD] rounded-full">
                {cloudData?.servers?.length || 0} Instances
              </span>
            </div>

            {(!cloudData?.servers || cloudData.servers.length === 0) ? (
              <div className="bg-[#153D2B] rounded-3xl p-12 text-center border border-[rgba(155,231,181,0.14)] shadow-sm space-y-3">
                <Server className="w-12 h-12 text-[#738A7B] mx-auto" />
                <h4 className="font-bold text-[#F3F5EC] text-base">No Servers Deployed</h4>
                <p className="text-xs text-[#A7B9AD] max-w-sm mx-auto">
                  Click the <strong>Deploy Server</strong> button to simulate spinning up a cloud compute instance within your subscription quotas.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {cloudData.servers.map((srv) => (
                  <div
                    key={srv.id}
                    className="bg-[#153D2B] rounded-3xl p-6 border border-[rgba(155,231,181,0.14)] shadow-sm hover:shadow-md transition space-y-4 relative"
                  >
                    <div className="flex items-start justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <Server className="w-4 h-4 text-[#9BE7B5]" />
                          <h4 className="font-bold text-[#F3F5EC] text-base">{srv.name}</h4>
                        </div>
                        <p className="text-xs text-[#738A7B] flex items-center space-x-1">
                          <Globe className="w-3 h-3" />
                          <span>{srv.region}</span>
                        </p>
                      </div>

                      {srv.status === 'RUNNING' ? (
                        <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#0B2E1E] text-[#9BE7B5] border border-[#35B875]/45">
                          <span className="w-2 h-2 rounded-full bg-[#35B875] animate-pulse"></span>
                          <span>Running</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#2A200B] text-[#F7C873] border border-[#E9A23B]/45">
                          <AlertTriangle className="w-3.5 h-3.5 text-[#E9A23B]" />
                          <span>Throttled</span>
                        </span>
                      )}
                    </div>

                    <div className="p-3.5 rounded-2xl bg-[#0D281C] text-xs font-mono space-y-1.5 border border-[rgba(155,231,181,0.1)]">
                      <div className="flex justify-between text-[#A7B9AD]">
                        <span>CPU Cores:</span>
                        <span className="font-bold text-[#F3F5EC]">{srv.vcpus} vCPUs</span>
                      </div>
                      <div className="flex justify-between text-[#A7B9AD]">
                        <span>RAM Memory:</span>
                        <span className="font-bold text-[#F3F5EC]">{srv.ram_gb} GB</span>
                      </div>
                      <div className="flex justify-between text-[#A7B9AD] pt-1 border-t border-[rgba(155,231,181,0.14)]">
                        <span>Load Balancer:</span>
                        <span className={srv.has_load_balancer ? 'text-[#9BE7B5] font-bold' : 'text-[#738A7B]'}>
                          {srv.has_load_balancer ? 'ATTACHED' : 'NONE'}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleTerminateServer(srv.id, srv.name)}
                      className="w-full py-2 px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#35B875]/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#153D2B] rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-[rgba(155,231,181,0.1)] relative space-y-5">
            <div className="flex justify-between items-center pb-3 border-b border-[rgba(155,231,181,0.1)]">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-[#9BE7B5] flex items-center justify-center">
                  <Server className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-[#F3F5EC] text-base">Provision Cloud Server</h3>
                  <p className="text-xs text-[#A7B9AD]">Feature gated according to your {cloudData?.limits?.tier_name}</p>
                </div>
              </div>
              <button
                onClick={() => setIsDeployModalOpen(false)}
                className="text-[#738A7B] hover:text-[#A7B9AD] p-1 rounded-full"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleDeployServer} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#A7B9AD] uppercase tracking-wider mb-1">
                  Server Name
                </label>
                <input
                  type="text"
                  required
                  value={serverForm.name}
                  onChange={(e) => setServerForm({ ...serverForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[rgba(155,231,181,0.22)] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#A7B9AD] uppercase tracking-wider mb-1">
                  Cloud Region
                </label>
                <select
                  value={serverForm.region}
                  onChange={(e) => setServerForm({ ...serverForm, region: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[rgba(155,231,181,0.22)] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="ap-south-1 (Mumbai)">ap-south-1 (Mumbai)</option>
                  <option value="ap-southeast-1 (Singapore)">ap-southeast-1 (Singapore)</option>
                  <option value="eu-central-1 (Frankfurt)">eu-central-1 (Frankfurt)</option>
                  <option value="us-east-1 (N. Virginia)">us-east-1 (N. Virginia)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#A7B9AD] uppercase tracking-wider mb-1">
                    vCPUs (Max {cloudData?.limits?.max_vcpus_per_server || 2})
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={cloudData?.limits?.max_vcpus_per_server || 2}
                    value={serverForm.vcpus}
                    onChange={(e) => setServerForm({ ...serverForm, vcpus: parseInt(e.target.value) || 1 })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[rgba(155,231,181,0.22)] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#A7B9AD] uppercase tracking-wider mb-1">
                    RAM GB (Max {cloudData?.limits?.max_ram_per_server || 4})
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={cloudData?.limits?.max_ram_per_server || 4}
                    value={serverForm.ram_gb}
                    onChange={(e) => setServerForm({ ...serverForm, ram_gb: parseInt(e.target.value) || 1 })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[rgba(155,231,181,0.22)] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Feature Gating: Load Balancer Option */}
              <div className="p-4 rounded-2xl bg-[#0D281C] border border-[rgba(155,231,181,0.14)] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-bold text-[#F3F5EC]">Attach Cloud Load Balancer</span>
                    {cloudData?.limits?.load_balancer_allowed ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">PRO FEATURE</span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">LOCKED</span>
                    )}
                  </div>
                  <input
                    type="checkbox"
                    disabled={!cloudData?.limits?.load_balancer_allowed}
                    checked={serverForm.has_load_balancer}
                    onChange={(e) => setServerForm({ ...serverForm, has_load_balancer: e.target.checked })}
                    className="w-4 h-4 text-[#9BE7B5] rounded disabled:opacity-40 cursor-pointer"
                  />
                </div>
                {!cloudData?.limits?.load_balancer_allowed && (
                  <p className="text-[11px] text-amber-700">
                    🔒 Load Balancers are locked on Starter. Upgrade to <strong>Pro</strong> to enable traffic distribution.
                  </p>
                )}
              </div>

              <div className="pt-2 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsDeployModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-[rgba(155,231,181,0.22)] text-[#A7B9AD] text-xs font-bold hover:bg-[#123B2A]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deploying}
                  className="obs-btn-primary px-6 py-2.5 text-xs cursor-pointer"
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[#153D2B] rounded-3xl border border-[rgba(155,231,181,0.14)] overflow-hidden shadow-sm">
            <div className="p-5 border-b border-[rgba(155,231,181,0.14)]">
              <h2 className="text-lg font-bold text-[#F3F5EC]">Payment History</h2>
            </div>
            {payments.length === 0 ? (
              <p className="p-6 text-sm text-[#A7B9AD]">No payments recorded yet.</p>
            ) : (
              <div className="divide-y divide-[rgba(155,231,181,0.12)]">
                {payments.map((p) => (
                  <div key={p.id} className="p-4 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-semibold text-[#F3F5EC]">{p.invoice_number}</p>
                      <p className="text-xs text-[#A7B9AD]">
                        {p.gateway} · {new Date(p.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-[#F3F5EC]">
                        ₹{((p.amount_minor || 0) / 100).toLocaleString('en-IN')}
                      </p>
                      <span className="text-xs uppercase font-semibold text-[#A7B9AD]">
                        {p.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#153D2B] rounded-3xl border border-[rgba(155,231,181,0.14)] overflow-hidden shadow-sm">
            <div className="p-5 border-b border-[rgba(155,231,181,0.14)]">
              <h2 className="text-lg font-bold text-[#F3F5EC]">Financial Ledger (Append-Only)</h2>
            </div>
            {ledger.length === 0 ? (
              <p className="p-6 text-sm text-[#A7B9AD]">No ledger entries yet.</p>
            ) : (
              <div className="divide-y divide-[rgba(155,231,181,0.12)]">
                {ledger.map((le) => (
                  <div key={le.id} className="p-4 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-semibold text-[#F3F5EC]">{le.description}</p>
                      <p className="text-xs text-[#A7B9AD]">
                        {le.entry_type} · {new Date(le.created_at).toLocaleString()}
                      </p>
                    </div>
                    <span className="font-bold text-[#F3F5EC]">
                      ₹{((le.amount_minor || 0) / 100).toLocaleString('en-IN')}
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveProfile}
            className="bg-[#153D2B] rounded-3xl border border-[rgba(155,231,181,0.14)] p-6 space-y-4 shadow-sm"
          >
            <h2 className="text-lg font-bold text-[#F3F5EC]">Billing & Account Profile</h2>
            <input
              type="text"
              required
              placeholder="Full Name"
              value={profile.name}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-xl text-sm"
            />
            <input
              type="text"
              placeholder="Phone Number"
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-xl text-sm"
            />
            <input
              type="text"
              placeholder="Company Name"
              value={profile.company_name}
              onChange={(e) => setProfile({ ...profile, company_name: e.target.value })}
              className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-xl text-sm"
            />
            <input
              type="text"
              placeholder="Billing Address"
              value={profile.billing_address}
              onChange={(e) => setProfile({ ...profile, billing_address: e.target.value })}
              className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-xl text-sm"
            />
            <input
              type="text"
              placeholder="GSTIN (optional)"
              value={profile.gstin}
              onChange={(e) => setProfile({ ...profile, gstin: e.target.value })}
              className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-xl text-sm"
            />
            <button
              type="submit"
              className="obs-btn-primary px-5 py-2.5 text-xs cursor-pointer"
            >
              Save Profile
            </button>
          </form>

          <form
            onSubmit={handleChangePassword}
            className="bg-[#153D2B] rounded-3xl border border-[rgba(155,231,181,0.14)] p-6 space-y-4 shadow-sm h-fit"
          >
            <h2 className="text-lg font-bold text-[#F3F5EC]">Change Password</h2>
            <input
              type="password"
              required
              placeholder="Current Password"
              value={passwordForm.current_password}
              onChange={(e) =>
                setPasswordForm({ ...passwordForm, current_password: e.target.value })
              }
              className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-xl text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="New Password (min 6 chars)"
              value={passwordForm.new_password}
              onChange={(e) =>
                setPasswordForm({ ...passwordForm, new_password: e.target.value })
              }
              className="w-full px-3 py-2 border border-[rgba(155,231,181,0.22)] rounded-xl text-sm"
            />
            <button
              type="submit"
              className="px-5 py-2.5 bg-[#35B875] text-white rounded-xl text-xs font-bold hover:bg-[#2CA366]"
            >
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
