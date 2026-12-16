import React, { useCallback, useEffect, useState } from 'react';
import api from '../api/client';
import DashboardShell from '../components/DashboardShell';
import {
  LayoutDashboard,
  Users,
  Package,
  FileText,
  CreditCard,
  RefreshCw,
  Search,
  Plus,
  Download,
  Mail,
  PauseCircle,
  PlayCircle,
  XCircle,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';

export default function StaffDashboard() {
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [plans, setPlans] = useState([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  // Forms
  const [newCust, setNewCust] = useState({ name: '', email: '', password: '', company_name: '' });
  const [newSub, setNewSub] = useState({ customer_id: '', plan_code: 'starter', coupon_code: '' });
  const [newInv, setNewInv] = useState({
    customer_id: '',
    description: '',
    amount_rupees: '',
    coupon_code: '',
  });
  const [payModal, setPayModal] = useState(null);
  const [payAmountRupees, setPayAmountRupees] = useState('');

  const formatINR = (minor) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format((minor || 0) / 100);

  const notify = (type, text) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 5000);
  };

  const loadAll = useCallback(async (custQ = '', invQ = '') => {
    setLoading(true);
    try {
      const [ov, custs, subs, invs, pays, pls] = await Promise.all([
        api.get('/staff/overview'),
        api.get('/customers', { params: custQ ? { q: custQ } : {} }),
        api.get('/subscriptions'),
        api.get('/invoices', { params: invQ ? { q: invQ } : {} }),
        api.get('/payments'),
        api.get('/catalog/plans'),
      ]);
      setOverview(ov.data);
      setCustomers(custs.data || []);
      setSubscriptions(subs.data || []);
      setInvoices(invs.data || []);
      setPayments(pays.data || []);
      setPlans(pls.data || []);
    } catch (err) {
      notify('error', err.response?.data?.detail || 'Failed to load staff workspace data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateCustomer = async (e) => {
    e.preventDefault();
    try {
      await api.post('/customers', newCust);
      setNewCust({ name: '', email: '', password: '', company_name: '' });
      notify('success', 'Customer account created.');
      loadAll(customerSearch, invoiceSearch);
    } catch (err) {
      notify('error', err.response?.data?.detail || 'Failed to create customer.');
    }
  };

  const handleCreateSubscription = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/subscriptions/admin/create', {
        customer_id: newSub.customer_id,
        plan_code: newSub.plan_code,
        coupon_code: newSub.coupon_code || null,
      });
      setNewSub({ customer_id: '', plan_code: 'starter', coupon_code: '' });
      notify('success', data.subscription.status === 'trialing'
        ? 'Trial started. Billing begins when the trial ends.'
        : data.invoice ? 'Subscription created and initial invoice generated.' : 'Subscription created.');
      loadAll(customerSearch, invoiceSearch);
    } catch (err) {
      notify('error', err.response?.data?.detail || 'Failed to create subscription.');
    }
  };

  const handleSubAction = async (subId, action) => {
    if (action === 'cancel' && !window.confirm('Cancel this subscription immediately?')) return;
    try {
      await api.post(`/subscriptions/${subId}/${action}`);
      notify('success', `Subscription ${action}d successfully.`);
      loadAll(customerSearch, invoiceSearch);
    } catch (err) {
      notify('error', err.response?.data?.detail || `Failed to ${action} subscription.`);
    }
  };

  const handleCreateOneTimeInvoice = async (e) => {
    e.preventDefault();
    const amountMinor = Math.round(Number(newInv.amount_rupees) * 100);
    if (!amountMinor || amountMinor <= 0) {
      notify('error', 'Enter a valid amount in INR.');
      return;
    }
    try {
      await api.post('/invoices/one-time', {
        customer_id: newInv.customer_id,
        items: [{ description: newInv.description, amount_minor: amountMinor }],
        coupon_code: newInv.coupon_code || null,
      });
      setNewInv({ customer_id: '', description: '', amount_rupees: '', coupon_code: '' });
      notify('success', 'One-time invoice created.');
      loadAll(customerSearch, invoiceSearch);
    } catch (err) {
      notify('error', err.response?.data?.detail || 'Failed to create invoice.');
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!payModal) return;
    const amountMinor = Math.round(Number(payAmountRupees) * 100);
    try {
      await api.post(
        `/invoices/${payModal.id}/record-payment`,
        { amount_minor: amountMinor, outcome: 'succeeded', gateway: 'manual' },
        { headers: { 'Idempotency-Key': `staff_${payModal.id}_${Date.now()}` } }
      );
      setPayModal(null);
      setPayAmountRupees('');
      notify('success', 'Payment recorded and ledger updated.');
      loadAll(customerSearch, invoiceSearch);
    } catch (err) {
      notify('error', err.response?.data?.detail || 'Failed to record payment.');
    }
  };

  const handleRefund = async (payment) => {
    if (!window.confirm(`Issue full refund of ${formatINR(payment.amount_minor)}?`)) return;
    try {
      await api.post(`/payments/${payment.id}/refund`, {
        amount_minor: payment.amount_minor,
        reason: 'Staff initiated refund',
      });
      notify('success', 'Refund processed and ledger updated.');
      loadAll(customerSearch, invoiceSearch);
    } catch (err) {
      notify('error', err.response?.data?.detail || 'Refund failed.');
    }
  };

  const handleExportInvoicesCsv = async () => {
    try {
      const res = await api.get('/invoices/export.csv', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'billwise-invoices.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      notify('error', 'Failed to export invoices CSV.');
    }
  };

  const handleDownloadPdf = async (inv) => {
    try {
      const res = await api.get(`/invoices/${inv.id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${inv.number}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      notify('error', 'Failed to download PDF.');
    }
  };

  const handleSendEmail = async (inv) => {
    try {
      const res = await api.post(`/invoices/${inv.id}/send-email`);
      notify('success', `Invoice email logged (${res.data.status}) to ${res.data.recipient_email}`);
    } catch {
      notify('error', 'Failed to send invoice email.');
    }
  };

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'subscriptions', label: 'Subscriptions', icon: Package },
    { id: 'invoices', label: 'Invoices', icon: FileText },
    { id: 'payments', label: 'Payments & Refunds', icon: CreditCard },
  ];

  const formatGatewayLabel = (gateway) => {
    switch ((gateway || '').toLowerCase()) {
      case 'fake':
        return 'Simulated Checkout';
      case 'razorpay':
        return 'Razorpay';
      case 'manual':
        return 'Manual Entry';
      default:
        return gateway || 'Unknown';
    }
  };

  const getBadgeClass = (status) => {
    switch (status) {
      case 'active':
      case 'paid':
      case 'succeeded':
        return 'hf-badge hf-badge-success';
      case 'past_due':
      case 'partially_paid':
      case 'paused':
        return 'hf-badge hf-badge-warning';
      case 'failed':
      case 'overdue':
      case 'cancelled':
        return 'hf-badge hf-badge-error';
      default:
        return 'hf-badge hf-badge-neutral';
    }
  };

  return (
    <DashboardShell
      roleLabel="Staff"
      title="Customer Operations"
      subtitle="Manage customer accounts, subscriptions, itemized invoices, and payment collections."
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
      headerRight={
        <button
          type="button"
          onClick={() => loadAll(customerSearch, invoiceSearch)}
          className="hf-btn-secondary inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      }
    >
      {banner && (
        <div
          className={`px-4 py-3 rounded-lg border text-sm font-medium flex items-center justify-between gap-2 ${
            banner.type === 'success'
              ? 'bg-[#E6F2E9] border-[#BDD9C5] text-[#236443]'
              : 'bg-[#FBE9E6] border-[#E5BDBA] text-[#A33C35]'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {tab === 'overview' && overview && (
        <div className="space-y-6 hf-fade-in">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="hf-card p-5">
              <div className="flex items-center justify-between text-[#526157] text-xs font-medium mb-2">
                <span>Collected Revenue (Net)</span>
                <CreditCard className="w-4 h-4 text-[#245B45]" />
              </div>
              <div className="font-display tabular-nums text-2xl font-semibold text-[#202923] tracking-tight">
                {formatINR(overview.total_revenue_minor)}
              </div>
              <p className="text-xs text-[#526157] mt-1.5 tabular-nums">
                Outstanding: {formatINR(overview.outstanding_minor)}
              </p>
            </div>

            <div className="hf-card p-5">
              <div className="flex items-center justify-between text-[#526157] text-xs font-medium mb-2">
                <span>Active Subscriptions</span>
                <Package className="w-4 h-4 text-[#245B45]" />
              </div>
              <div className="font-display tabular-nums text-2xl font-semibold text-[#202923] tracking-tight">
                {overview.active_subscriptions}
              </div>
              <p className="text-xs text-[#526157] mt-1.5 tabular-nums">
                Past Due: {overview.past_due_subscriptions} · Paused: {overview.paused_subscriptions}
              </p>
            </div>

            <div className="hf-card p-5">
              <div className="flex items-center justify-between text-[#526157] text-xs font-medium mb-2">
                <span>Total Customers</span>
                <Users className="w-4 h-4 text-[#245B45]" />
              </div>
              <div className="font-display tabular-nums text-2xl font-semibold text-[#202923] tracking-tight">
                {overview.total_customers}
              </div>
              <p className="text-xs text-[#526157] mt-1.5">Registered tenant accounts</p>
            </div>

            <div className="hf-card p-5">
              <div className="flex items-center justify-between text-[#526157] text-xs font-medium mb-2">
                <span>Invoices &amp; Overdue</span>
                <FileText className="w-4 h-4 text-[#94601E]" />
              </div>
              <div className="font-display tabular-nums text-2xl font-semibold text-[#202923] tracking-tight">
                {overview.total_invoices}
              </div>
              <p className="text-xs font-medium text-[#94601E] mt-1.5 tabular-nums">
                Overdue: {overview.overdue_invoices} · Failed: {overview.failed_payments}
              </p>
            </div>
          </div>

          {/* Quick Actions & Operational Attention Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 hf-card p-6 space-y-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[#202923]">
                  Quick Operations
                </h2>
                <p className="text-xs text-[#526157] mt-0.5">
                  Jump directly to daily customer onboarding, subscription assignment, and invoicing workflows.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTab('customers')}
                  className="hf-btn-primary py-2.5 px-3 text-xs cursor-pointer"
                >
                  New Customer
                </button>
                <button
                  type="button"
                  onClick={() => setTab('subscriptions')}
                  className="hf-btn-secondary py-2.5 px-3 text-xs cursor-pointer"
                >
                  Assign Plan
                </button>
                <button
                  type="button"
                  onClick={() => setTab('invoices')}
                  className="hf-btn-secondary py-2.5 px-3 text-xs cursor-pointer"
                >
                  Create Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setTab('invoices')}
                  className="hf-btn-secondary py-2.5 px-3 text-xs cursor-pointer"
                >
                  Record Payment
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 hf-card p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#202923]">
                  Attention Required
                </h2>
                <span className="hf-badge hf-badge-warning">Live Queue</span>
              </div>
              <div className="space-y-2 text-sm">
                <button
                  type="button"
                  onClick={() => setTab('invoices')}
                  className="w-full flex items-center justify-between px-3.5 py-2 rounded-md bg-[#F8F8F4] border border-[#DADFD8] hover:border-[#8FA493] transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium text-[#202923]">Overdue Invoices</span>
                  <span className="hf-badge hf-badge-error tabular-nums">
                    {overview.overdue_invoices}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('subscriptions')}
                  className="w-full flex items-center justify-between px-3.5 py-2 rounded-md bg-[#F8F8F4] border border-[#DADFD8] hover:border-[#8FA493] transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium text-[#202923]">Past-Due Subscriptions</span>
                  <span className="hf-badge hf-badge-warning tabular-nums">
                    {overview.past_due_subscriptions}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('payments')}
                  className="w-full flex items-center justify-between px-3.5 py-2 rounded-md bg-[#F8F8F4] border border-[#DADFD8] hover:border-[#8FA493] transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium text-[#202923]">Failed Payment Attempts</span>
                  <span className="hf-badge hf-badge-neutral tabular-nums">
                    {overview.failed_payments}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Recent Customers & Recent Invoices */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className="hf-table-wrap">
              <div className="px-5 py-3.5 border-b border-[#DADFD8] flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[#202923]">
                  Recent Customers
                </h3>
                <button
                  type="button"
                  onClick={() => setTab('customers')}
                  className="text-xs font-semibold text-[#245B45] hover:underline cursor-pointer"
                >
                  View all ({customers.length})
                </button>
              </div>
              <div className="divide-y divide-[#DADFD8]">
                {customers.slice(0, 5).map((c) => (
                  <div key={c.id} className="px-5 py-3 flex items-center justify-between text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#202923] truncate">{c.name}</p>
                      <p className="text-[#526157] truncate">{c.email}</p>
                    </div>
                    <span
                      className={
                        c.is_active ? 'hf-badge hf-badge-success' : 'hf-badge hf-badge-neutral'
                      }
                    >
                      {c.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                ))}
                {customers.length === 0 && (
                  <p className="p-5 text-xs text-[#526157]">No customers found.</p>
                )}
              </div>
            </div>

            <div className="hf-table-wrap">
              <div className="px-5 py-3.5 border-b border-[#DADFD8] flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[#202923]">
                  Recent Invoices
                </h3>
                <button
                  type="button"
                  onClick={() => setTab('invoices')}
                  className="text-xs font-semibold text-[#245B45] hover:underline cursor-pointer"
                >
                  View all ({overview.total_invoices ?? invoices.length})
                </button>
              </div>
              <div className="divide-y divide-[#DADFD8]">
                {invoices.slice(0, 5).map((inv) => (
                  <div key={inv.id} className="px-5 py-3 flex items-center justify-between text-xs gap-3">
                    <div className="min-w-0">
                      <p className="font-mono-num font-semibold text-[#202923]">{inv.number}</p>
                      <p className="text-[#526157] tabular-nums">
                        Total {formatINR(inv.total_minor)} · Out {formatINR(inv.outstanding_minor)}
                      </p>
                    </div>
                    <span className={`${getBadgeClass(inv.status)} uppercase shrink-0`}>
                      {inv.status}
                    </span>
                  </div>
                ))}
                {invoices.length === 0 && (
                  <p className="p-5 text-xs text-[#526157]">No invoices found.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 hf-fade-in">
          <form onSubmit={handleCreateCustomer} className="lg:col-span-4 hf-card p-6 space-y-4 h-fit">
            <h2 className="font-display font-semibold text-base text-[#202923] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#245B45]" />
              <span>New Customer</span>
            </h2>
            <div>
              <label htmlFor="staff-cust-name" className="block text-xs font-semibold text-[#202923] mb-1">
                Full Name <span className="text-[#A33C35]">*</span>
              </label>
              <input
                id="staff-cust-name"
                type="text"
                required
                placeholder="Full Name"
                value={newCust.name}
                onChange={(e) => setNewCust({ ...newCust, name: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="staff-cust-email" className="block text-xs font-semibold text-[#202923] mb-1">
                Email Address <span className="text-[#A33C35]">*</span>
              </label>
              <input
                id="staff-cust-email"
                type="email"
                required
                placeholder="name@company.com"
                value={newCust.email}
                onChange={(e) => setNewCust({ ...newCust, email: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="staff-cust-pw" className="block text-xs font-semibold text-[#202923] mb-1">
                Temporary Password <span className="text-[#A33C35]">*</span>
              </label>
              <input
                id="staff-cust-pw"
                type="password"
                required
                minLength={8}
                placeholder="Min 8 characters"
                value={newCust.password}
                onChange={(e) => setNewCust({ ...newCust, password: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="staff-cust-co" className="block text-xs font-semibold text-[#202923] mb-1">
                Company Name
              </label>
              <input
                id="staff-cust-co"
                type="text"
                placeholder="Optional"
                value={newCust.company_name}
                onChange={(e) => setNewCust({ ...newCust, company_name: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm"
              />
            </div>
            <button type="submit" className="hf-btn-primary w-full py-2 text-sm cursor-pointer">
              Create Customer
            </button>
          </form>

          <div className="lg:col-span-8 hf-table-wrap">
            <div className="px-5 py-4 border-b border-[#DADFD8] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h2 className="font-display font-semibold text-base text-[#202923]">
                Customers ({customers.length})
              </h2>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="w-4 h-4 text-[#68736B] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search name or email..."
                    aria-label="Search customers"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    className="hf-input pl-9 pr-3 py-1.5 text-sm w-full"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => loadAll(customerSearch, invoiceSearch)}
                  className="hf-btn-secondary px-3.5 py-1.5 text-xs cursor-pointer"
                >
                  Search
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8F8F4] text-xs uppercase tracking-wider text-[#526157] border-b border-[#DADFD8]">
                  <tr>
                    <th className="px-5 py-3">Name</th>
                    <th className="px-5 py-3">Email</th>
                    <th className="px-5 py-3">Company</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.id} className="hf-table-row">
                      <td className="px-5 py-3.5 font-semibold text-[#202923]">{c.name}</td>
                      <td className="px-5 py-3.5 text-[#526157]">{c.email}</td>
                      <td className="px-5 py-3.5 text-[#526157]">{c.company_name || '—'}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={
                            c.is_active ? 'hf-badge hf-badge-success' : 'hf-badge hf-badge-neutral'
                          }
                        >
                          {c.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'subscriptions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 hf-fade-in">
          <form onSubmit={handleCreateSubscription} className="lg:col-span-4 hf-card p-6 space-y-4 h-fit">
            <h2 className="font-display font-semibold text-base text-[#202923]">
              Assign Subscription
            </h2>
            <div>
              <label htmlFor="staff-sub-cust" className="block text-xs font-semibold text-[#202923] mb-1">
                Customer <span className="text-[#A33C35]">*</span>
              </label>
              <select
                id="staff-sub-cust"
                required
                value={newSub.customer_id}
                onChange={(e) => setNewSub({ ...newSub, customer_id: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm"
              >
                <option value="">Select Customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.email})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="staff-sub-plan" className="block text-xs font-semibold text-[#202923] mb-1">
                Plan
              </label>
              <select
                id="staff-sub-plan"
                value={newSub.plan_code}
                onChange={(e) => setNewSub({ ...newSub, plan_code: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.code}>
                    {p.name} — {formatINR(p.price_minor)}/{p.billing_interval}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="staff-sub-coupon" className="block text-xs font-semibold text-[#202923] mb-1">
                Coupon Code
              </label>
              <input
                id="staff-sub-coupon"
                type="text"
                placeholder="Optional (e.g. WELCOME20)"
                value={newSub.coupon_code}
                onChange={(e) => setNewSub({ ...newSub, coupon_code: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm font-mono-num uppercase"
              />
            </div>
            <button type="submit" className="hf-btn-primary w-full py-2 text-sm cursor-pointer">
              Create Subscription
            </button>
          </form>

          <div className="lg:col-span-8 hf-table-wrap overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8F8F4] text-xs uppercase tracking-wider text-[#526157] border-b border-[#DADFD8]">
                <tr>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Plan</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {subscriptions.map((s) => (
                  <tr key={s.id} className="hf-table-row">
                    <td className="px-5 py-3.5 font-semibold text-[#202923]">
                      {s.customer_name || s.customer_id.slice(0, 8)}
                    </td>
                    <td className="px-5 py-3.5 text-[#526157]">{s.plan_name}</td>
                    <td className="px-5 py-3.5">
                      <span className={`${getBadgeClass(s.status)} uppercase`}>{s.status}</span>
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-3">
                      {s.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => handleSubAction(s.id, 'pause')}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#94601E] hover:underline cursor-pointer"
                        >
                          <PauseCircle className="w-3.5 h-3.5" />
                          <span>Pause</span>
                        </button>
                      )}
                      {s.status === 'paused' && (
                        <button
                          type="button"
                          onClick={() => handleSubAction(s.id, 'resume')}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#236443] hover:underline cursor-pointer"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />
                          <span>Resume</span>
                        </button>
                      )}
                      {!['cancelled', 'expired'].includes(s.status) && (
                        <button
                          type="button"
                          onClick={() => handleSubAction(s.id, 'cancel')}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#A33C35] hover:underline cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'invoices' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 hf-fade-in">
          <form onSubmit={handleCreateOneTimeInvoice} className="lg:col-span-4 hf-card p-6 space-y-4 h-fit">
            <h2 className="font-display font-semibold text-base text-[#202923]">
              Create One-Time Invoice
            </h2>
            <div>
              <label htmlFor="staff-inv-cust" className="block text-xs font-semibold text-[#202923] mb-1">
                Customer <span className="text-[#A33C35]">*</span>
              </label>
              <select
                id="staff-inv-cust"
                required
                value={newInv.customer_id}
                onChange={(e) => setNewInv({ ...newInv, customer_id: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm"
              >
                <option value="">Select Customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.email})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="staff-inv-desc" className="block text-xs font-semibold text-[#202923] mb-1">
                Line Item Description <span className="text-[#A33C35]">*</span>
              </label>
              <input
                id="staff-inv-desc"
                type="text"
                required
                placeholder="e.g. Onboarding & Setup Fee"
                value={newInv.description}
                onChange={(e) => setNewInv({ ...newInv, description: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="staff-inv-amt" className="block text-xs font-semibold text-[#202923] mb-1">
                Amount (INR) <span className="text-[#A33C35]">*</span>
              </label>
              <input
                id="staff-inv-amt"
                type="number"
                required
                min="1"
                step="0.01"
                placeholder="0.00"
                value={newInv.amount_rupees}
                onChange={(e) => setNewInv({ ...newInv, amount_rupees: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="staff-inv-coupon" className="block text-xs font-semibold text-[#202923] mb-1">
                Coupon Code
              </label>
              <input
                id="staff-inv-coupon"
                type="text"
                placeholder="Optional"
                value={newInv.coupon_code}
                onChange={(e) => setNewInv({ ...newInv, coupon_code: e.target.value })}
                className="hf-input w-full px-3 py-2 text-sm font-mono-num uppercase"
              />
            </div>
            <button type="submit" className="hf-btn-primary w-full py-2 text-sm cursor-pointer">
              Generate Invoice
            </button>
          </form>

          <div className="lg:col-span-8 hf-table-wrap">
            <div className="px-5 py-4 border-b border-[#DADFD8] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h2 className="font-display font-semibold text-base text-[#202923]">
                Invoices ({overview.total_invoices ?? invoices.length})
              </h2>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Search invoice #..."
                  aria-label="Search invoices"
                  value={invoiceSearch}
                  onChange={(e) => setInvoiceSearch(e.target.value)}
                  className="hf-input px-3 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => loadAll(customerSearch, invoiceSearch)}
                  className="hf-btn-secondary px-3.5 py-1.5 text-xs cursor-pointer"
                >
                  Filter
                </button>
                <button
                  type="button"
                  onClick={handleExportInvoicesCsv}
                  className="hf-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8F8F4] text-xs uppercase tracking-wider text-[#526157] border-b border-[#DADFD8]">
                  <tr>
                    <th className="px-5 py-3">Number</th>
                    <th className="px-5 py-3 text-right">Total</th>
                    <th className="px-5 py-3 text-right">Outstanding</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hf-table-row">
                      <td className="px-4 py-3.5 font-mono-num text-xs font-semibold text-[#202923] whitespace-nowrap">
                        {inv.number}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-[#202923] whitespace-nowrap">
                        {formatINR(inv.total_minor)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#526157] whitespace-nowrap">
                        {formatINR(inv.outstanding_minor)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`${getBadgeClass(inv.status)} uppercase`}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {inv.outstanding_minor > 0 && inv.status !== 'void' && inv.status !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayModal(inv);
                                setPayAmountRupees((inv.outstanding_minor / 100).toFixed(2));
                              }}
                              className="hf-btn-primary px-2.5 py-1 text-xs whitespace-nowrap cursor-pointer"
                            >
                              Record Pay
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(inv)}
                            className="hf-btn-secondary inline-flex items-center p-1.5 text-xs cursor-pointer"
                            title="Download PDF"
                            aria-label={`Download PDF for ${inv.number}`}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSendEmail(inv)}
                            className="hf-btn-secondary inline-flex items-center p-1.5 text-xs cursor-pointer"
                            title="Email Invoice"
                            aria-label={`Email invoice ${inv.number}`}
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'payments' && (
        <div className="hf-table-wrap overflow-x-auto hf-fade-in">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F8F8F4] text-xs uppercase tracking-wider text-[#526157] border-b border-[#DADFD8]">
              <tr>
                <th className="px-5 py-3">Invoice</th>
                <th className="px-5 py-3 text-right">Amount</th>
                <th className="px-5 py-3">Gateway</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3 text-right">Refund</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="hf-table-row">
                  <td className="px-5 py-3.5 font-mono-num text-xs font-semibold text-[#202923]">
                    {p.invoice_number}
                  </td>
                  <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-[#202923]">
                    {formatINR(p.amount_minor)}
                  </td>
                  <td className="px-5 py-3.5 text-[#526157] whitespace-nowrap">
                    {formatGatewayLabel(p.gateway)}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className={`${getBadgeClass(p.status)} uppercase`}>{p.status}</span>
                  </td>
                  <td className="px-5 py-3.5 text-[#526157] tabular-nums">
                    {new Date(p.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {p.status === 'succeeded' && (
                      <button
                        type="button"
                        onClick={() => handleRefund(p)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#A33C35] hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Refund</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {payModal && (
        <div
          className="fixed inset-0 bg-[#142E25]/55 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-pay-title"
        >
          <form
            onSubmit={handleRecordPayment}
            className="hf-modal p-6 max-w-md w-full space-y-4 hf-fade-in"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DADFD8]">
              <h3 id="record-pay-title" className="font-display text-base font-semibold text-[#202923]">
                Record Payment for {payModal.number}
              </h3>
              <button
                type="button"
                onClick={() => setPayModal(null)}
                className="bg-[#F0F2ED] hover:bg-[#E3EBE2] text-[#526157] border border-[#DADFD8] w-7 h-7 rounded-md flex items-center justify-center cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-[#526157]">
              Outstanding balance:{' '}
              <strong className="text-[#202923] tabular-nums">
                {formatINR(payModal.outstanding_minor)}
              </strong>{' '}
              (supports partial payments)
            </p>

            <div>
              <label htmlFor="staff-pay-amt" className="block text-xs font-semibold text-[#202923] mb-1">
                Payment Amount (INR) <span className="text-[#A33C35]">*</span>
              </label>
              <input
                id="staff-pay-amt"
                type="number"
                required
                min="0.01"
                step="0.01"
                max={(payModal.outstanding_minor / 100).toFixed(2)}
                value={payAmountRupees}
                onChange={(e) => setPayAmountRupees(e.target.value)}
                className="hf-input w-full px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#DADFD8]">
              <button
                type="button"
                onClick={() => setPayModal(null)}
                className="hf-btn-secondary px-4 py-2 text-xs sm:text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button type="submit" className="hf-btn-primary px-4 py-2 text-xs sm:text-sm cursor-pointer">
                Record Payment
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardShell>
  );
}
