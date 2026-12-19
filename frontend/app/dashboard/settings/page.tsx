'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { isAxiosError } from 'axios';
import api from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { useAuth } from '@/providers/auth-provider';
import { useToast } from '@/hooks/use-toast';
import { User, Mail, Calendar, Shield, Trash2, AlertTriangle, Loader2 } from 'lucide-react';

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const infoItems = [
    { label: 'Nama', value: user?.name || '-', icon: User },
    { label: 'Email', value: user?.email || '-', icon: Mail },
    {
      label: 'Bergabung sejak',
      value: user?.created_at
        ? new Date(user.created_at).toLocaleDateString('id-ID')
        : '-',
      icon: Calendar,
    },
  ];

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setErrorMsg('Masukkan password kamu untuk konfirmasi.');
      return;
    }

    setDeleting(true);
    setErrorMsg(null);

    try {
      const res = await api.delete('/user', { data: { password } });
      toast({
        title: 'Akun dihapus',
        description: res.data?.message || 'Akun kamu berhasil dihapus permanen.',
      });
      await logout();
      router.replace('/login');
    } catch (err: unknown) {
      const data = isAxiosError<{ message?: string; errors?: { password?: string[] } }>(err)
        ? err.response?.data
        : undefined;
      const msg =
        data?.errors?.password?.[0] ||
        data?.message ||
        'Gagal menghapus akun. Periksa password dan coba lagi.';
      setErrorMsg(msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 p-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
          Pengaturan
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Kelola akun dan preferensi
        </p>
      </div>

      <Card className="border-0 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Profil
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {infoItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="flex items-start gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50"
              >
                <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-700 flex items-center justify-center flex-shrink-0">
                  <Icon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    {item.label}
                  </p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {item.value}
                  </p>
                </div>
              </div>
            );
          })}

          <Button variant="outline" className="w-full gap-2" disabled>
            <Shield className="h-4 w-4" />
            Ubah Password (segera)
          </Button>
        </CardContent>
      </Card>

      {/* Zona Berbahaya: Hapus Akun */}
      <Card className="border border-red-200 bg-red-50/30 shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-red-700 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Zona Berbahaya
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-slate-600 leading-relaxed">
            Menghapus akun bersifat <strong>permanen</strong>. Seluruh QR Code, short link,
            riwayat analitik scan, API key, serta workspace kosong milik akun ini akan ikut
            terhapus dan tidak bisa dikembalikan.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setPassword('');
              setErrorMsg(null);
              setDeleteOpen(true);
            }}
            className="border-red-300 bg-white text-red-700 hover:bg-red-50 hover:text-red-800 gap-2 text-xs font-semibold"
          >
            <Trash2 className="h-4 w-4" />
            Hapus Akun Permanen
          </Button>
        </CardContent>
      </Card>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-red-700 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Konfirmasi Hapus Akun
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 leading-relaxed">
              Tindakan ini tidak bisa dibatalkan. Masukkan password akun{' '}
              <span className="font-semibold text-slate-800">{user?.email}</span> untuk
              melanjutkan penghapusan permanen.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleDeleteAccount} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="delete-account-password" className="text-xs font-semibold">
                Password Saat Ini
              </Label>
              <PasswordInput
                id="delete-account-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password kamu"
                autoComplete="current-password"
                disabled={deleting}
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {errorMsg}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={deleting}
                onClick={() => setDeleteOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={deleting || !password}
                className="bg-red-600 hover:bg-red-700 text-white border-0 gap-1.5"
              >
                {deleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Ya, Hapus Akun
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
