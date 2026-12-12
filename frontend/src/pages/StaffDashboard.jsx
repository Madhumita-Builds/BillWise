import React, { useEffect, useState } from 'react';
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

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ov, custs, subs, invs, pays, pls] = await Promise.all([
        api.get('/staff/overview'),
        api.get('/customers', { params: customerSearch ? { q: customerSearch } : {} }),
        api.get('/subscriptions'),
        api.get('/invoices', { params: invoiceSearch ? { q: invoiceSearch } : {} }),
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
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateCustomer = async (e) => {
    e.preventDefault();
    try {
      await api.post('/customers', newCust);
      setNewCust({ name: '', email: '', password: '', company_name: '' });
      notify('success', 'Customer account created.');
      loadAll();
    } catch (err) {
      notify('error', err.response?.data?.detail || 'Failed to create customer.');
    }
  };

  const handleCreateSubscription = async (e) => {
    e.preventDefault();
    try {
      await api.post('/subscriptions/admin/create', {
        customer_id: newSub.customer_id,
        plan_code: newSub.plan_code,
        coupon_code: newSub.coupon_code || null,
      });
      setNewSub({ customer_id: '', plan_code: 'starter', coupon_code: '' });
      notify('success', 'Subscription created and initial invoice generated.');
      loadAll();
    } catch (err) {
      notify('error', err.response?.data?.detail || 'Failed to create subscription.');
    }
  };

  const handleSubAction = async (subId, action) => {
    if (action === 'cancel' && !window.confirm('Cancel this subscription immediately?')) return;
    try {
      await api.post(`/subscriptions/${subId}/${action}`);
      notify('success', `Subscription ${action}d successfully.`);
      loadAll();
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
      loadAll();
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
      loadAll();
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
      loadAll();
    } catch (err) {
      notify('error', err.response?.data?.detail || 'Refund failed.');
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

  return (
    <DashboardShell
      roleLabel="STAFF"
      title="Customer operations."
      accentTitle="in control."
      subtitle="Manage customers, subscriptions, itemized invoices, and payment collections."
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
      headerRight={
        <button
          onClick={loadAll}
          className="obs-btn-outline inline-flex items-center space-x-2 px-4 py-2 text-xs sm:text-sm cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      }
    >
      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-sm font-medium flex items-center space-x-2 ${
            banner.type === 'success'
              ? 'bg-[#123B2A] border-[rgba(155,231,181,0.22)] text-[#9BE7B5]'
              : 'bg-[#E45D70]/10 border-[#E45D70]/30 text-[#B83246]'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#35B875] shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {tab === 'overview' && overview && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 bw-fade-up">
          <div className="bw-card bw-card-accent bw-card-hover p-6">
            <div className="flex items-center justify-between text-[#A7B9AD] text-xs font-semibold uppercase tracking-wider mb-3">
              <span>Collected Revenue</span>
              <CreditCard className="w-4 h-4 text-[#35B875]" />
            </div>
            <div className="font-mono-num text-3xl font-bold text-[#F3F5EC] tracking-tight">
              {formatINR(overview.total_revenue_minor)}
            </div>
            <p className="text-xs font-medium text-[#A7B9AD] mt-2">
              Outstanding: {formatINR(overview.outstanding_minor)}
            </p>
          </div>
          <div className="bw-card bw-card-accent bw-card-hover p-6">
            <div className="flex items-center justify-between text-[#A7B9AD] text-xs font-bold uppercase tracking-wider mb-3">
              <span>Active Subscriptions</span>
              <Users className="w-4 h-4 text-[#35B875]" />
            </div>
            <div className="text-3xl font-extrabold text-[#F3F5EC] tracking-tight">
              {overview.active_subscriptions}
            </div>
            <p className="text-xs font-medium text-[#A7B9AD] mt-2">
              Past Due: {overview.past_due_subscriptions} | Paused: {overview.paused_subscriptions}
            </p>
          </div>
          <div className="bw-card bw-card-accent bw-card-hover p-6">
            <div className="flex items-center justify-between text-[#A7B9AD] text-xs font-bold uppercase tracking-wider mb-3">
              <span>Total Customers</span>
              <Users className="w-4 h-4 text-[#35B875]" />
            </div>
            <div className="text-3xl font-extrabold text-[#F3F5EC] tracking-tight">
              {overview.total_customers}
            </div>
            <p className="text-xs font-medium text-[#A7B9AD] mt-2">Active tenant accounts</p>
          </div>
          <div className="bw-card bw-card-accent bw-card-hover p-6">
            <div className="flex items-center justify-between text-[#A7B9AD] text-xs font-bold uppercase tracking-wider mb-3">
              <span>Invoices &amp; Overdue</span>
              <FileText className="w-4 h-4 text-[#f59e0b]" />
            </div>
            <div className="text-3xl font-extrabold text-[#F3F5EC] tracking-tight">
              {overview.total_invoices}
            </div>
            <p className="text-xs font-semibold text-amber-700 mt-2">
              Overdue: {overview.overdue_invoices} | Failed: {overview.failed_payments}
            </p>
          </div>
        </div>
      )}

      {tab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateCustomer}
            className="bw-card bw-card-accent p-6 space-y-4 h-fit"
          >
            <h2 className="font-extrabold text-[#F3F5EC] flex items-center space-x-2">
              <Plus className="w-4 h-4 text-[#35B875]" />
              <span>New Customer</span>
            </h2>
            <input
              type="text"
              required
              placeholder="Full Name"
              value={newCust.name}
              onChange={(e) => setNewCust({ ...newCust, name: e.target.value })}
              className="bw-input w-full px-3.5 py-2.5 text-sm"
            />
            <input
              type="email"
              required
              placeholder="Email"
              value={newCust.email}
              onChange={(e) => setNewCust({ ...newCust, email: e.target.value })}
              className="bw-input w-full px-3.5 py-2.5 text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Temporary Password (min 6 chars)"
              value={newCust.password}
              onChange={(e) => setNewCust({ ...newCust, password: e.target.value })}
              className="bw-input w-full px-3.5 py-2.5 text-sm"
            />
            <input
              type="text"
              placeholder="Company Name (optional)"
              value={newCust.company_name}
              onChange={(e) => setNewCust({ ...newCust, company_name: e.target.value })}
              className="bw-input w-full px-3.5 py-2.5 text-sm"
            />
            <button type="submit" className="bw-btn-mint w-full py-2.5 text-sm cursor-pointer">
              Create Customer
            </button>
          </form>

          <div className="lg:col-span-2 bw-table-wrap">
            <div className="p-5 border-b border-[rgba(155,231,181,0.14)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h2 className="font-extrabold text-[#F3F5EC]">Customers ({customers.length})</h2>
              <div className="flex items-center space-x-2">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="w-4 h-4 text-[#738A7B] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search name or email..."
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    className="bw-input pl-9 pr-3 py-1.5 text-sm w-full"
                  />
                </div>
                <button
                  onClick={loadAll}
                  className="bw-btn-outline px-4 py-1.5 text-xs cursor-pointer"
                >
                  Search
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#0D281C] text-xs uppercase tracking-wider text-[#A7B9AD] border-b border-[rgba(155,231,181,0.14)]">
                  <tr>
                    <th className="px-5 py-3.5">Name</th>
                    <th className="px-5 py-3.5">Email</th>
                    <th className="px-5 py-3.5">Company</th>
                    <th className="px-5 py-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1f5f9]">
                  {customers.map((c) => (
                    <tr key={c.id} className="bw-table-row transition">
                      <td className="px-5 py-3.5 font-semibold text-[#F3F5EC]">{c.name}</td>
                      <td className="px-5 py-3.5 text-[#A7B9AD]">{c.email}</td>
                      <td className="px-5 py-3.5 text-[#A7B9AD]">{c.company_name || '—'}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`px-3 py-1 text-xs rounded-full font-bold uppercase ${
                            c.is_active
                              ? 'bg-[#123B2A] text-[#9BE7B5]'
                              : 'bg-[#0D281C] text-[#475569]'
                          }`}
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
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateSubscription}
            className="bw-card bw-card-accent p-6 space-y-4 h-fit"
          >
            <h2 className="font-extrabold text-[#F3F5EC]">Assign Subscription</h2>
            <select
              required
              value={newSub.customer_id}
              onChange={(e) => setNewSub({ ...newSub, customer_id: e.target.value })}
              className="bw-input w-full px-3.5 py-2.5 text-sm"
            >
              <option value="">Select Customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.email})
                </option>
              ))}
            </select>
            <select
              value={newSub.plan_code}
              onChange={(e) => setNewSub({ ...newSub, plan_code: e.target.value })}
              className="bw-input w-full px-3.5 py-2.5 text-sm"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.code}>
                  {p.name} — {formatINR(p.price_minor)}/{p.billing_interval}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Coupon Code (optional, e.g. WELCOME20)"
              value={newSub.coupon_code}
              onChange={(e) => setNewSub({ ...newSub, coupon_code: e.target.value })}
              className="bw-input w-full px-3.5 py-2.5 text-sm"
            />
            <button type="submit" className="bw-btn-mint w-full py-2.5 text-sm cursor-pointer">
              Create Subscription
            </button>
          </form>

          <div className="lg:col-span-2 bw-table-wrap overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#0D281C] text-xs uppercase tracking-wider text-[#A7B9AD] border-b border-[rgba(155,231,181,0.14)]">
                <tr>
                  <th className="px-5 py-3.5">Customer</th>
                  <th className="px-5 py-3.5">Plan</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9]">
                {subscriptions.map((s) => (
                  <tr key={s.id} className="bw-table-row transition">
                    <td className="px-5 py-3.5 font-semibold text-[#F3F5EC]">
                      {s.customer_name || s.customer_id.slice(0, 8)}
                    </td>
                    <td className="px-5 py-3.5 text-[#A7B9AD]">{s.plan_name}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`px-3 py-1 text-xs font-bold rounded-full uppercase ${
                          s.status === 'active'
                            ? 'bg-[#123B2A] text-[#9BE7B5]'
                            : s.status === 'past_due'
                            ? 'bg-[#fef3c7] text-[#b45309]'
                            : 'bg-[#0D281C] text-[#475569]'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-3">
                      {s.status === 'active' && (
                        <button
                          onClick={() => handleSubAction(s.id, 'pause')}
                          className="inline-flex items-center space-x-1 text-xs font-bold text-amber-700 hover:underline cursor-pointer"
                        >
                          <PauseCircle className="w-3.5 h-3.5" />
                          <span>Pause</span>
                        </button>
                      )}
                      {s.status === 'paused' && (
                        <button
                          onClick={() => handleSubAction(s.id, 'resume')}
                          className="inline-flex items-center space-x-1 text-xs font-bold text-[#9BE7B5] hover:underline cursor-pointer"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />
                          <span>Resume</span>
                        </button>
                      )}
                      {!['cancelled', 'expired'].includes(s.status) && (
                        <button
                          onClick={() => handleSubAction(s.id, 'cancel')}
                          className="inline-flex items-center space-x-1 text-xs font-bold text-red-600 hover:underline cursor-pointer"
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
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateOneTimeInvoice}
            className="bw-card bw-card-accent p-6 space-y-4 h-fit"
          >
            <h2 className="font-extrabold text-[#F3F5EC]">Create One-Time Invoice</h2>
            <select
              required
              value={newInv.customer_id}
              onChange={(e) => setNewInv({ ...newInv, customer_id: e.target.value })}
              className="bw-input w-full px-3.5 py-2.5 text-sm"
            >
              <option value="">Select Customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.email})
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Line Item Description"
              value={newInv.description}
              onChange={(e) => setNewInv({ ...newInv, description: e.target.value })}
              className="bw-input w-full px-3.5 py-2.5 text-sm"
            />
            <input
              type="number"
              required
              min="1"
              step="0.01"
              placeholder="Amount (INR)"
              value={newInv.amount_rupees}
              onChange={(e) => setNewInv({ ...newInv, amount_rupees: e.target.value })}
              className="bw-input w-full px-3.5 py-2.5 text-sm"
            />
            <input
              type="text"
              placeholder="Coupon Code (optional)"
              value={newInv.coupon_code}
              onChange={(e) => setNewInv({ ...newInv, coupon_code: e.target.value })}
              className="bw-input w-full px-3.5 py-2.5 text-sm"
            />
            <button type="submit" className="bw-btn-mint w-full py-2.5 text-sm cursor-pointer">
              Generate Invoice
            </button>
          </form>

          <div className="lg:col-span-2 bw-table-wrap">
            <div className="p-5 border-b border-[rgba(155,231,181,0.14)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h2 className="font-extrabold text-[#F3F5EC]">Invoices ({invoices.length})</h2>
              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  placeholder="Search invoice #..."
                  value={invoiceSearch}
                  onChange={(e) => setInvoiceSearch(e.target.value)}
                  className="bw-input px-3 py-1.5 text-sm"
                />
                <button
                  onClick={loadAll}
                  className="bw-btn-outline px-4 py-1.5 text-xs cursor-pointer"
                >
                  Filter
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#0D281C] text-xs uppercase tracking-wider text-[#A7B9AD] border-b border-[rgba(155,231,181,0.14)]">
                  <tr>
                    <th className="px-5 py-3.5">Number</th>
                    <th className="px-5 py-3.5">Total</th>
                    <th className="px-5 py-3.5">Outstanding</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1f5f9]">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="bw-table-row transition">
                      <td className="px-5 py-3.5 font-semibold text-[#F3F5EC]">{inv.number}</td>
                      <td className="px-5 py-3.5 font-semibold">{formatINR(inv.total_minor)}</td>
                      <td className="px-5 py-3.5 text-[#A7B9AD]">{formatINR(inv.outstanding_minor)}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`px-3 py-1 text-xs font-bold rounded-full uppercase ${
                            inv.status === 'paid'
                              ? 'bg-[#123B2A] text-[#9BE7B5]'
                              : inv.status === 'partially_paid'
                              ? 'bg-[#fef3c7] text-[#b45309]'
                              : 'bg-[#0D281C] text-[#475569]'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-2">
                        {inv.outstanding_minor > 0 && inv.status !== 'void' && (
                          <button
                            onClick={() => {
                              setPayModal(inv);
                              setPayAmountRupees((inv.outstanding_minor / 100).toFixed(2));
                            }}
                            className="bw-btn-mint px-3 py-1 text-xs cursor-pointer"
                          >
                            Record Pay
                          </button>
                        )}
                        <button
                          onClick={() => handleDownloadPdf(inv)}
                          className="bw-btn-outline inline-flex items-center p-1.5 text-xs cursor-pointer"
                          title="Download PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleSendEmail(inv)}
                          className="bw-btn-outline inline-flex items-center p-1.5 text-xs cursor-pointer"
                          title="Email Invoice"
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </button>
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
        <div className="bw-table-wrap overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#0D281C] text-xs uppercase tracking-wider text-[#A7B9AD] border-b border-[rgba(155,231,181,0.14)]">
              <tr>
                <th className="px-5 py-3.5">Invoice</th>
                <th className="px-5 py-3.5">Amount</th>
                <th className="px-5 py-3.5">Gateway</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Date</th>
                <th className="px-5 py-3.5 text-right">Refund</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9]">
              {payments.map((p) => (
                <tr key={p.id} className="bw-table-row transition">
                  <td className="px-5 py-3.5 font-semibold text-[#F3F5EC]">{p.invoice_number}</td>
                  <td className="px-5 py-3.5 font-semibold">{formatINR(p.amount_minor)}</td>
                  <td className="px-5 py-3.5 text-[#A7B9AD]">{p.gateway}</td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`px-3 py-1 text-xs font-bold rounded-full uppercase ${
                        p.status === 'succeeded'
                          ? 'bg-[#123B2A] text-[#9BE7B5]'
                          : p.status === 'failed'
                          ? 'bg-[#fee2e2] text-[#dc2626]'
                          : 'bg-[#0D281C] text-[#475569]'
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-[#A7B9AD]">
                    {new Date(p.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {p.status === 'succeeded' && (
                      <button
                        onClick={() => handleRefund(p)}
                        className="inline-flex items-center space-x-1 text-xs font-bold text-red-600 hover:underline cursor-pointer"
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
        <div className="fixed inset-0 bg-[#071A13]/85 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleRecordPayment}
            className="bw-card bw-card-accent rounded-[28px] p-6 sm:p-8 max-w-md w-full space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-extrabold text-[#F3F5EC]">
              Record Payment for {payModal.number}
            </h3>
            <p className="text-sm text-[#A7B9AD]">
              Outstanding balance: <strong className="text-[#F3F5EC]">{formatINR(payModal.outstanding_minor)}</strong> (supports partial payments)
            </p>
            <input
              type="number"
              required
              min="0.01"
              step="0.01"
              max={(payModal.outstanding_minor / 100).toFixed(2)}
              value={payAmountRupees}
              onChange={(e) => setPayAmountRupees(e.target.value)}
              className="bw-input w-full px-3.5 py-2.5 text-sm"
            />
            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setPayModal(null)}
                className="bw-btn-outline px-4 py-2 text-xs sm:text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button type="submit" className="bw-btn-mint px-5 py-2 text-xs sm:text-sm cursor-pointer">
                Record Payment
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardShell>
  );
}
