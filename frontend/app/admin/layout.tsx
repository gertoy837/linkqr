'use client';

import { ReactNode, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/auth-provider';
import { AdminSidebar } from '@/components/admin/sidebar';

/**
 * Guard for the operator console.
 *
 * The API enforces `is_admin` server-side with the `admin` middleware; this is
 * the UX layer so a non-admin never sees the shell at all. Never treat this as
 * the security boundary — a crafted request still has to pass the API.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (!user.is_admin) {
      router.replace('/dashboard');
    }
  }, [user, isLoading, router]);

  if (isLoading || !user || !user.is_admin) {
    return (
      <div className="min-h-screen bg-neutral-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 animate-pulse flex items-center justify-center text-white font-bold text-lg">
            QR
          </div>
          <p className="text-xs text-neutral-500 font-medium">Memeriksa akses admin...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen lg:h-screen lg:flex bg-neutral-50/80 antialiased font-sans">
      <AdminSidebar />
      <main className="flex-1 lg:overflow-y-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}