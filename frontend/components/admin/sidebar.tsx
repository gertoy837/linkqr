'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/providers/auth-provider';
import {
  QrCode,
  ShieldCheck,
  ReceiptText,
  Building2,
  Users,
  Crown,
  LayoutDashboard,
  ExternalLink,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type AdminNavItem = {
  href: string;
  label: string;
  icon: typeof ReceiptText;
  match: (pathname: string) => boolean;
};

const adminNavItems: AdminNavItem[] = [
  {
    href: '/admin',
    label: 'Invoice',
    icon: ReceiptText,
    match: (p) => p === '/admin',
  },
  {
    href: '/admin/tenants',
    label: 'Workspace',
    icon: Building2,
    match: (p) => p === '/admin/tenants' || p.startsWith('/admin/tenants/'),
  },
  {
    href: '/admin/plans',
    label: 'Paket',
    icon: Crown,
    match: (p) => p === '/admin/plans' || p.startsWith('/admin/plans/'),
  },
  {
    href: '/admin/users',
    label: 'User',
    icon: Users,
    match: (p) => p === '/admin/users' || p.startsWith('/admin/users/'),
  },
];

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  return (
    <div className="flex flex-col h-full bg-white select-none">
      {/* Header Logo */}
      <div className="p-5 border-b border-neutral-200/80">
        <Link
          href="/admin"
          onClick={onNavigate}
          className="flex items-center gap-3 group"
        >
          <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shadow-md shadow-indigo-500/20 group-hover:scale-105 transition-transform shrink-0">
            <QrCode className="h-5 w-5 text-white" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-lg font-bold text-neutral-900 tracking-tight leading-none">
              Link<span className="text-indigo-600">QR</span>
            </span>
            <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-indigo-600">
              <ShieldCheck className="h-3 w-3 shrink-0" />
              Admin Console
            </span>
          </div>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
        <div className="px-3 pb-2 text-[10px] font-bold text-neutral-400 uppercase tracking-widest">
          Manajemen
        </div>

        {adminNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.match(pathname);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'group relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-all duration-150',
                isActive
                  ? 'bg-indigo-50 text-indigo-700 font-semibold border border-indigo-100/80 shadow-sm'
                  : 'text-neutral-600 font-medium hover:bg-neutral-50 hover:text-neutral-900'
              )}
            >
              <span
                className={cn(
                  'absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-r-full bg-indigo-600 transition-all duration-200',
                  isActive ? 'h-5 opacity-100' : 'h-0 opacity-0'
                )}
              />
              <Icon
                className={cn(
                  'h-4 w-4 shrink-0 transition-colors',
                  isActive
                    ? 'text-indigo-600'
                    : 'text-neutral-400 group-hover:text-neutral-600'
                )}
              />
              <span className="truncate">{item.label}</span>
              {isActive && (
                <span className="ml-auto w-1.5 h-1.5 rounded-full bg-indigo-600 shrink-0" />
              )}
            </Link>
          );
        })}

        <div className="pt-4 px-3 pb-2 text-[10px] font-bold text-neutral-400 uppercase tracking-widest">
          Pintasan
        </div>
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="group flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900 transition-colors"
        >
          <LayoutDashboard className="h-4 w-4 text-neutral-400 group-hover:text-neutral-600 shrink-0" />
          <span className="truncate">Dashboard Klien</span>
        </Link>
        <Link
          href="/"
          target="_blank"
          onClick={onNavigate}
          className="group flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900 transition-colors"
        >
          <ExternalLink className="h-4 w-4 text-neutral-400 group-hover:text-neutral-600 shrink-0" />
          <span className="truncate">Lihat Landing Page</span>
        </Link>
      </nav>

      {/* Profile & Logout Footer */}
      <div className="p-4 border-t border-neutral-200/80 bg-neutral-50/50">
        <div className="flex items-center gap-3 p-2 rounded-xl bg-white border border-neutral-200/80 shadow-sm mb-2">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-indigo-600 to-indigo-500 flex items-center justify-center text-white font-bold text-sm shrink-0">
            {user?.name?.[0]?.toUpperCase() || 'A'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-neutral-900 truncate">
              {user?.name || 'Admin'}
            </p>
            <p className="text-[11px] text-neutral-500 truncate">
              {user?.email || ''}
            </p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start gap-2 text-neutral-600 hover:text-red-600 hover:bg-red-50 rounded-xl h-9 text-xs font-semibold"
          onClick={handleLogout}
        >
          <LogOut className="h-3.5 w-3.5" />
          Keluar dari Akun
        </Button>
      </div>
    </div>
  );
}

export function AdminSidebar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      {/* Mobile Top Bar */}
      <div className="lg:hidden sticky top-0 z-40 flex items-center justify-between gap-3 px-4 h-14 bg-white/95 backdrop-blur border-b border-neutral-200">
        <Link href="/admin" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shadow-sm">
            <QrCode className="h-4 w-4 text-white" />
          </div>
          <span className="text-sm font-bold text-neutral-900 tracking-tight">
            Link<span className="text-indigo-600">QR</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-100 text-[10px] font-bold uppercase tracking-wide text-indigo-600">
            <ShieldCheck className="h-3 w-3" />
            Admin
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Buka menu admin"
          className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-100 transition-colors"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-neutral-900/40 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full border-r border-neutral-200 shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Tutup menu admin"
              className="absolute top-4 right-3 z-20 inline-flex items-center justify-center w-8 h-8 rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
            >
              <X className="h-4 w-4" />
            </button>
            <SidebarBody onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-neutral-200/80 h-screen sticky top-0 z-30">
        <SidebarBody />
      </aside>
    </>
  );
}
