'use client';

import { useCallback, useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import {
  Crown,
  Plus,
  RefreshCw,
  Pencil,
  Trash2,
  Check,
  Loader2,
  Building2,
  QrCode,
  MousePointerClick,
  Sparkles,
  FileDown,
  Key,
  Globe,
  Palette,
} from 'lucide-react';

interface FeatureFlags {
  export: boolean;
  logo_branding: boolean;
  api_access: boolean;
  custom_domain: boolean;
}

interface AdminPlanRow {
  id: number;
  key: string;
  name: string;
  tagline: string;
  price_monthly: number | null;
  price_yearly: number | null;
  yearly_discount_percent: number;
  yearly_total: number | null;
  qr_limit: number | null;
  scan_limit: number | null;
  features_enabled: FeatureFlags;
  features: string[];
  popular: boolean;
  contact_only: boolean;
  is_active: boolean;
  sort_order: number;
  tenants_count: number;
  invoices_count: number;
  deletable: boolean;
  deletable_reason: string | null;
}

interface PlanCounts {
  total: number;
  active: number;
  paying_tenants: number;
}

interface PlanFormState {
  key: string;
  name: string;
  tagline: string;
  price_monthly: string;
  price_yearly: string;
  yearly_discount_percent: string;
  qr_limit: string;
  scan_limit: string;
  features_enabled: FeatureFlags;
  features_text: string;
  is_popular: boolean;
  contact_only: boolean;
  is_active: boolean;
  sort_order: string;
}

const EMPTY_FORM: PlanFormState = {
  key: '',
  name: '',
  tagline: '',
  price_monthly: '0',
  price_yearly: '0',
  yearly_discount_percent: '20',
  qr_limit: '',
  scan_limit: '',
  features_enabled: {
    export: false,
    logo_branding: false,
    api_access: false,
    custom_domain: false,
  },
  features_text: '',
  is_popular: false,
  contact_only: false,
  is_active: true,
  sort_order: '10',
};

const FEATURE_META: Array<{
  key: keyof FeatureFlags;
  label: string;
  desc: string;
  icon: typeof FileDown;
}> = [
  {
    key: 'logo_branding',
    label: 'Logo & Warna Kustom',
    desc: 'Ubah warna QR & unggah logo di tengah QR',
    icon: Palette,
  },
  {
    key: 'export',
    label: 'Ekspor PDF & CSV',
    desc: 'Unduh laporan analitik & daftar QR',
    icon: FileDown,
  },
  {
    key: 'api_access',
    label: 'Akses API Developer',
    desc: 'Buat API key & akses endpoint /api/v1/*',
    icon: Key,
  },
  {
    key: 'custom_domain',
    label: 'Custom Domain',
    desc: 'Flag fitur custom domain (Enterprise)',
    icon: Globe,
  },
];

function rupiah(n: number): string {
  return 'Rp ' + n.toLocaleString('id-ID');
}

function getApiErrorMessage(err: unknown, fallback: string): string {
  if (isAxiosError<{ message?: string; errors?: Record<string, string[]> }>(err)) {
    const errors = err.response?.data?.errors;
    if (errors) {
      const firstKey = Object.keys(errors)[0];
      if (firstKey && errors[firstKey]?.[0]) {
        return errors[firstKey][0];
      }
    }
    if (err.response?.data?.message) {
      return err.response.data.message;
    }
  }
  return fallback;
}

export default function AdminPlansPage() {
  const { toast } = useToast();

  const [plans, setPlans] = useState<AdminPlanRow[]>([]);
  const [counts, setCounts] = useState<PlanCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AdminPlanRow | null>(null);
  const [form, setForm] = useState<PlanFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await api.get<{ plans: AdminPlanRow[]; counts: PlanCounts }>('/admin/plans');
      setPlans(res.data.plans || []);
      setCounts(res.data.counts || null);
    } catch (err: unknown) {
      toast({
        title: 'Gagal memuat paket',
        description: getApiErrorMessage(err, 'Coba muat ulang.'),
        variant: 'destructive',
      });
    } finally {
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    let cancelled = false;
    api
      .get<{ plans: AdminPlanRow[]; counts: PlanCounts }>('/admin/plans')
      .then((res) => {
        if (cancelled) return;
        setPlans(res.data.plans || []);
        setCounts(res.data.counts || null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        toast({
          title: 'Gagal memuat paket',
          description: getApiErrorMessage(err, 'Coba muat ulang.'),
          variant: 'destructive',
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [toast]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      sort_order: String(plans.length),
    });
    setDialogOpen(true);
  };

  const openEdit = (plan: AdminPlanRow) => {
    setEditing(plan);
    setForm({
      key: plan.key,
      name: plan.name,
      tagline: plan.tagline || '',
      price_monthly: plan.price_monthly !== null ? String(plan.price_monthly) : '0',
      price_yearly: plan.price_yearly !== null ? String(plan.price_yearly) : '0',
      yearly_discount_percent: String(plan.yearly_discount_percent ?? 0),
      qr_limit: plan.qr_limit !== null ? String(plan.qr_limit) : '',
      scan_limit: plan.scan_limit !== null ? String(plan.scan_limit) : '',
      features_enabled: {
        export: !!plan.features_enabled?.export,
        logo_branding: !!plan.features_enabled?.logo_branding,
        api_access: !!plan.features_enabled?.api_access,
        custom_domain: !!plan.features_enabled?.custom_domain,
      },
      features_text: (plan.features || []).join('\n'),
      is_popular: plan.popular,
      contact_only: plan.contact_only,
      is_active: plan.is_active,
      sort_order: String(plan.sort_order ?? 0),
    });
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    const payload = {
      ...(editing ? {} : { key: form.key.trim().toLowerCase() }),
      name: form.name.trim(),
      tagline: form.tagline.trim() || null,
      price_monthly: form.contact_only ? null : Math.max(0, Number(form.price_monthly || 0)),
      price_yearly: form.contact_only ? null : Math.max(0, Number(form.price_yearly || 0)),
      qr_limit: form.qr_limit.trim() === '' ? null : Number(form.qr_limit),
      scan_limit: form.scan_limit.trim() === '' ? null : Number(form.scan_limit),
      features_enabled: form.features_enabled,
      features: form.features_text
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      is_popular: form.is_popular,
      contact_only: form.contact_only,
      is_active: form.is_active,
      sort_order: Math.max(0, Number(form.sort_order || 0)),
    };

    try {
      const res = editing
        ? await api.put(`/admin/plans/${editing.id}`, payload)
        : await api.post('/admin/plans', payload);

      toast({
        title: 'Berhasil',
        description: res.data?.message || 'Paket tersimpan.',
      });
      setDialogOpen(false);
      await load();
    } catch (err: unknown) {
      toast({
        title: 'Gagal menyimpan paket',
        description: getApiErrorMessage(err, 'Periksa input lalu coba lagi.'),
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (plan: AdminPlanRow) => {
    if (!plan.deletable) return;
    if (
      !confirm(
        `Hapus paket "${plan.name}" (${plan.key})? Tindakan ini tidak bisa dibatalkan.`
      )
    ) {
      return;
    }

    setDeletingId(plan.id);
    try {
      const res = await api.delete(`/admin/plans/${plan.id}`);
      toast({
        title: 'Berhasil',
        description: res.data?.message || 'Paket dihapus.',
      });
      await load();
    } catch (err: unknown) {
      toast({
        title: 'Gagal menghapus paket',
        description: getApiErrorMessage(err, 'Coba lagi.'),
        variant: 'destructive',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const yearlyPreview =
    !form.contact_only && Number(form.price_yearly || 0) > 0
      ? Number(form.price_yearly) * 12
      : 0;
  const yearlySavings =
    !form.contact_only && Number(form.price_monthly || 0) > Number(form.price_yearly || 0)
      ? (Number(form.price_monthly) - Number(form.price_yearly)) * 12
      : 0;

  const handleMonthlyChange = (raw: string) => {
    const monthly = Math.max(0, Number(raw || 0));
    const pct = Math.min(99, Math.max(0, Number(form.yearly_discount_percent || 0)));
    const nextYearly = monthly > 0 ? Math.round((monthly * (100 - pct)) / 100) : 0;
    setForm((f) => ({
      ...f,
      price_monthly: raw,
      price_yearly: String(nextYearly),
    }));
  };

  const handleDiscountChange = (raw: string) => {
    const clamped = raw === '' ? '' : String(Math.min(99, Math.max(0, Number(raw))));
    const pct = Math.min(99, Math.max(0, Number(raw || 0)));
    const monthly = Math.max(0, Number(form.price_monthly || 0));
    const nextYearly = monthly > 0 ? Math.round((monthly * (100 - pct)) / 100) : 0;
    setForm((f) => ({
      ...f,
      yearly_discount_percent: clamped,
      price_yearly: String(nextYearly),
    }));
  };

  const handleYearlyChange = (raw: string) => {
    const monthly = Math.max(0, Number(form.price_monthly || 0));
    const yearly = Math.max(0, Number(raw || 0));
    const pct =
      monthly > 0 && yearly < monthly
        ? Math.round((1 - yearly / monthly) * 100)
        : 0;
    setForm((f) => ({
      ...f,
      price_yearly: raw,
      yearly_discount_percent: String(pct),
    }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex items-center gap-3 text-neutral-500 font-medium text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          Memuat katalog paket...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900 tracking-tight flex items-center gap-2.5">
            <Crown className="h-6 w-6 text-indigo-600" />
            Manajemen Paket
          </h1>
          <p className="text-xs text-neutral-500 mt-1">
            Atur harga, kuota QR &amp; scan, serta fitur berbayar. Perubahan langsung berlaku
            ke halaman tagihan dan penegakan server.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void load()}
            disabled={refreshing}
            className="h-9 rounded-xl text-xs font-semibold gap-1.5 border-neutral-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Muat Ulang
          </Button>
          <Button
            size="sm"
            onClick={openCreate}
            className="h-9 rounded-xl text-xs font-semibold gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white border-0 shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Tambah Paket
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-neutral-200/80 shadow-sm rounded-2xl">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
                Total Paket
              </p>
              <p className="text-2xl font-bold text-neutral-900 mt-1">
                {counts?.total ?? plans.length}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Crown className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-neutral-200/80 shadow-sm rounded-2xl">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
                Paket Aktif
              </p>
              <p className="text-2xl font-bold text-emerald-700 mt-1">
                {counts?.active ?? 0}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Sparkles className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-neutral-200/80 shadow-sm rounded-2xl">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
                Workspace Berbayar
              </p>
              <p className="text-2xl font-bold text-neutral-900 mt-1">
                {counts?.paying_tenants ?? 0}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Building2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {plans.map((plan) => (
          <Card
            key={plan.id}
            className={`rounded-2xl shadow-sm flex flex-col justify-between transition-shadow hover:shadow-md ${
              plan.popular
                ? 'border-2 border-indigo-500'
                : 'border border-neutral-200/90'
            } ${!plan.is_active ? 'opacity-75 bg-neutral-50/70' : 'bg-white'}`}
          >
            <CardContent className="p-6 space-y-5 flex-1 flex flex-col">
              {/* Top Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-bold text-neutral-900 truncate">
                      {plan.name}
                    </h2>
                    {plan.popular && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold">
                        Populer
                      </span>
                    )}
                    {!plan.is_active && (
                      <span className="px-2 py-0.5 rounded-full bg-neutral-200 text-neutral-700 text-[10px] font-bold">
                        Nonaktif
                      </span>
                    )}
                    {plan.contact_only && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                        Contact Only
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-neutral-400 mt-0.5">
                    key: {plan.key} · urutan: {plan.sort_order}
                  </p>
                  {plan.tagline && (
                    <p className="text-xs text-neutral-500 mt-1.5">{plan.tagline}</p>
                  )}
                </div>
              </div>

              {/* Pricing */}
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-100">
                {plan.contact_only ? (
                  <p className="text-base font-bold text-neutral-800">
                    Hubungi Tim (Sales-led)
                  </p>
                ) : (
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="text-neutral-500 text-xs">Bulanan</span>
                      <span className="font-bold text-neutral-900">
                        {rupiah(plan.price_monthly ?? 0)}
                        <span className="text-[11px] font-normal text-neutral-400">/bln</span>
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="text-neutral-500 text-xs flex items-center gap-1.5">
                        Tahunan
                        {plan.yearly_discount_percent > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                            Hemat {plan.yearly_discount_percent}%
                          </span>
                        )}
                      </span>
                      <span className="font-bold text-indigo-700">
                        {rupiah(plan.price_yearly ?? 0)}
                        <span className="text-[11px] font-normal text-neutral-400">/bln</span>
                      </span>
                    </div>
                    {(plan.yearly_total ?? 0) > 0 && (
                      <p className="text-[11px] text-neutral-400 text-right">
                        Tagihan tahunan: {rupiah(plan.yearly_total ?? 0)}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Quotas */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-xl border border-neutral-100 bg-white">
                  <p className="text-[10px] text-neutral-400 font-semibold uppercase flex items-center gap-1">
                    <QrCode className="h-3 w-3" /> Kuota QR
                  </p>
                  <p className="text-sm font-bold text-neutral-900 mt-0.5">
                    {plan.qr_limit === null ? 'Unlimited' : plan.qr_limit.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl border border-neutral-100 bg-white">
                  <p className="text-[10px] text-neutral-400 font-semibold uppercase flex items-center gap-1">
                    <MousePointerClick className="h-3 w-3" /> Scan / bln
                  </p>
                  <p className="text-sm font-bold text-neutral-900 mt-0.5">
                    {plan.scan_limit === null
                      ? 'Unlimited'
                      : plan.scan_limit.toLocaleString('id-ID')}
                  </p>
                </div>
              </div>

              {/* Enforced feature flags */}
              <div className="space-y-1.5">
                <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">
                  Fitur Server Aktif
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {FEATURE_META.map((fm) => {
                    const enabled = !!plan.features_enabled?.[fm.key];
                    return (
                      <span
                        key={fm.key}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                          enabled
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-neutral-50 text-neutral-400 border-neutral-200 line-through'
                        }`}
                      >
                        {enabled && <Check className="h-3 w-3" />}
                        {fm.label}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Marketing features */}
              {plan.features.length > 0 && (
                <ul className="space-y-1 text-xs text-neutral-600 flex-1">
                  {plan.features.map((f, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <Check className="h-3.5 w-3.5 text-indigo-500 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              )}

              {/* Footer Actions */}
              <div className="pt-4 border-t border-neutral-100 space-y-2 mt-auto">
                <div className="flex items-center justify-between text-[11px] text-neutral-500">
                  <span>{plan.tenants_count} workspace</span>
                  <span>{plan.invoices_count} invoice</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEdit(plan)}
                    className="flex-1 h-9 rounded-xl text-xs font-semibold gap-1.5 border-neutral-200"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Paket
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!plan.deletable || deletingId === plan.id}
                    title={plan.deletable_reason || 'Hapus paket'}
                    onClick={() => void handleDelete(plan)}
                    className="h-9 px-3 rounded-xl text-xs font-semibold border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-40"
                  >
                    {deletingId === plan.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Create / Edit Plan Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crown className="h-5 w-5 text-indigo-600" />
              {editing ? `Edit Paket: ${editing.name}` : 'Tambah Paket Baru'}
            </DialogTitle>
            <DialogDescription className="text-xs text-neutral-500">
              Harga tahunan adalah tarif per bulan (total tagihan otomatis dikali 12 bulan).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {!editing && (
                <div className="space-y-1.5">
                  <Label htmlFor="plan-key" className="text-xs font-semibold">
                    Key Paket (unik)
                  </Label>
                  <Input
                    id="plan-key"
                    required
                    value={form.key}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''),
                      }))
                    }
                    placeholder="contoh: agency_pro"
                    className="h-9 rounded-xl font-mono text-xs"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="plan-name" className="text-xs font-semibold">
                  Nama Paket
                </Label>
                <Input
                  id="plan-name"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Business Pro"
                  className="h-9 rounded-xl text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="plan-order" className="text-xs font-semibold">
                  Urutan Tampil
                </Label>
                <Input
                  id="plan-order"
                  type="number"
                  min={0}
                  value={form.sort_order}
                  onChange={(e) => setForm((f) => ({ ...f, sort_order: e.target.value }))}
                  className="h-9 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="plan-tagline" className="text-xs font-semibold">
                Tagline Singkat
              </Label>
              <Input
                id="plan-tagline"
                value={form.tagline}
                onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
                placeholder="Untuk UMKM & Restoran"
                className="h-9 rounded-xl text-sm"
              />
            </div>

            {/* Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <label className="flex items-center gap-2 p-2.5 rounded-xl border border-neutral-200 cursor-pointer text-xs font-medium text-neutral-700">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  disabled={editing?.key === 'starter'}
                  onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                  className="rounded border-neutral-300 text-indigo-600"
                />
                Paket Aktif
              </label>
              <label className="flex items-center gap-2 p-2.5 rounded-xl border border-neutral-200 cursor-pointer text-xs font-medium text-neutral-700">
                <input
                  type="checkbox"
                  checked={form.is_popular}
                  onChange={(e) => setForm((f) => ({ ...f, is_popular: e.target.checked }))}
                  className="rounded border-neutral-300 text-indigo-600"
                />
                Tandai Populer
              </label>
              <label className="flex items-center gap-2 p-2.5 rounded-xl border border-neutral-200 cursor-pointer text-xs font-medium text-neutral-700">
                <input
                  type="checkbox"
                  checked={form.contact_only}
                  disabled={editing?.key === 'starter'}
                  onChange={(e) => setForm((f) => ({ ...f, contact_only: e.target.checked }))}
                  className="rounded border-neutral-300 text-indigo-600"
                />
                Hubungi Tim
              </label>
            </div>

            {/* Prices & Yearly Discount */}
            {!form.contact_only && (
              <div className="space-y-3 p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/80">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="plan-monthly" className="text-xs font-semibold">
                      Harga Bulanan (Rp)
                    </Label>
                    <Input
                      id="plan-monthly"
                      type="number"
                      min={0}
                      value={form.price_monthly}
                      onChange={(e) => handleMonthlyChange(e.target.value)}
                      className="h-9 rounded-xl text-sm bg-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="plan-discount" className="text-xs font-semibold">
                      Diskon Tahunan (%)
                    </Label>
                    <Input
                      id="plan-discount"
                      type="number"
                      min={0}
                      max={99}
                      value={form.yearly_discount_percent}
                      onChange={(e) => handleDiscountChange(e.target.value)}
                      className="h-9 rounded-xl text-sm bg-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="plan-yearly" className="text-xs font-semibold">
                      Harga Tahunan (/bln)
                    </Label>
                    <Input
                      id="plan-yearly"
                      type="number"
                      min={0}
                      value={form.price_yearly}
                      onChange={(e) => handleYearlyChange(e.target.value)}
                      className="h-9 rounded-xl text-sm bg-white"
                    />
                  </div>
                </div>

                {/* Preset diskon cepat */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-neutral-500">Preset:</span>
                    {[0, 10, 15, 20, 30].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => handleDiscountChange(String(pct))}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                          Number(form.yearly_discount_percent || 0) === pct
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-neutral-600 border-neutral-200 hover:border-indigo-300'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                  {yearlyPreview > 0 && (
                    <p className="text-[11px] text-indigo-700 font-medium">
                      Tagihan 1 thn: <strong>{rupiah(yearlyPreview)}</strong>
                      {yearlySavings > 0 && (
                        <span className="text-emerald-600">
                          {' '}
                          (hemat {rupiah(yearlySavings)})
                        </span>
                      )}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Limits */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="plan-qr-limit" className="text-xs font-semibold">
                  Kuota QR Code (kosong = Unlimited)
                </Label>
                <Input
                  id="plan-qr-limit"
                  type="number"
                  min={1}
                  value={form.qr_limit}
                  onChange={(e) => setForm((f) => ({ ...f, qr_limit: e.target.value }))}
                  placeholder="Unlimited"
                  className="h-9 rounded-xl text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="plan-scan-limit" className="text-xs font-semibold">
                  Kuota Scan/bulan (kosong = Unlimited)
                </Label>
                <Input
                  id="plan-scan-limit"
                  type="number"
                  min={1}
                  value={form.scan_limit}
                  onChange={(e) => setForm((f) => ({ ...f, scan_limit: e.target.value }))}
                  placeholder="Unlimited"
                  className="h-9 rounded-xl text-sm"
                />
              </div>
            </div>

            {/* Feature flags */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold">Fitur Server yang Diaktifkan</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {FEATURE_META.map((fm) => {
                  const Icon = fm.icon;
                  const checked = form.features_enabled[fm.key];
                  return (
                    <label
                      key={fm.key}
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? 'border-indigo-300 bg-indigo-50/50'
                          : 'border-neutral-200 bg-white'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            features_enabled: {
                              ...f.features_enabled,
                              [fm.key]: e.target.checked,
                            },
                          }))
                        }
                        className="mt-0.5 rounded border-neutral-300 text-indigo-600"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-neutral-800 flex items-center gap-1.5">
                          <Icon className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                          {fm.label}
                        </p>
                        <p className="text-[10px] text-neutral-500 mt-0.5">{fm.desc}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Marketing bullet list */}
            <div className="space-y-1.5">
              <Label htmlFor="plan-features-text" className="text-xs font-semibold">
                Daftar Poin Fitur (1 baris per fitur)
              </Label>
              <textarea
                id="plan-features-text"
                rows={4}
                value={form.features_text}
                onChange={(e) => setForm((f) => ({ ...f, features_text: e.target.value }))}
                placeholder={'Unlimited QR Code Dinamis\nAnalitik Lengkap & Lokasi\nEkspor Laporan PDF & Excel'}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-xs text-neutral-800 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => setDialogOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={saving}
                className="bg-indigo-600 hover:bg-indigo-700 text-white border-0 gap-1.5"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editing ? 'Simpan Perubahan' : 'Buat Paket'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
