# 06 — Conventions

> Tanggal analisis: 2026-12-19 · Commit dianalisis: `2bc6ff8`

## 1. Bahasa & Gaya Dokumentasi di Kode
- **UI, pesan error, validasi, email:** Bahasa Indonesia (`backend/lang/id/validation.php`, pesan respons JSON di controller, template `resources/views/emails/*`).
- **Komentar kode:** sangat deskriptif — rata-rata menjelaskan *mengapa* suatu keputusan dibuat atau bug lama apa yang pernah terjadi (sebagian Bahasa Inggris di commit awal, mayoritas Bahasa Indonesia di commit terbaru).
- **Penamaan simbol (campuran):**
  - Backend: PSR-4 standar Laravel (`PascalCase` class, `camelCase` method/properti, `snake_case` kolom DB & key JSON). Beberapa file/variabel baru memakai nama Bahasa Indonesia, mis. `BahasaPesanTest.php`, `HargaTahunanTest.php`, `PaketMauHabisTest.php`, `tombol.blade.php`, variabel `$ambang`, `$pemilik`, `$kembaliKeBawaan`.
  - Frontend: file komponen `kebab-case` (`invoice-dialog.tsx`, `export-menu.tsx`, `auth-shell.tsx`), komponen React `PascalCase`, fungsi/variabel `camelCase`. Beberapa variabel state baru berbahasa Indonesia (`bisaKustom`, `logoAsli`).
  - Commit message: Conventional Commits (`feat(scope): ...`, `fix(scope): ...`, `test: ...`, `chore: ...`).

## 2. Pola Backend (Laravel)
- **Validasi:** inline `$request->validate([...])` langsung di controller; belum memakai `FormRequest`.
- **Respons JSON:** langsung `response()->json([...], $status)` tanpa `JsonResource`.
  - Format error terstruktur memakai field `message` (manusia) + `code` (`snake_case` stabil untuk frontend/test), contoh: `qr_limit_reached`, `plan_upgrade_required`, `not_admin`, `api_key_invalid`, `invoice_not_actionable`, `invalid_logo`, `color_too_light`, `last_admin`, `tenant_has_admin`.
  - Pengecualian untuk `/api/*` selalu dirender sebagai JSON (`backend/bootstrap/app.php` `shouldRenderJsonWhen`) dan guest tidak pernah diarahkan ke route web `login` (`redirectGuestsTo(fn () => null)`).
- **Otorisasi:**
  - QR Code: `QrCodePolicy` dipanggil lewat `$this->authorize(...)` dengan trait `AuthorizesRequests` di `QrCodeController`.
  - Invoice, API Key, PaymentProof: helper private di controller (`authorizeInvoice`, `authorizeKey`) atau cek `is_admin` + `abort(403, ...)`.
  - Admin & fitur paket: middleware route `admin`, `feature:{name}`, `api.key`.
- **Logika bisnis:** diletakkan di Model (`User`, `Tenant`, `Invoice`, `ApiKey`) dan class statis di `app/Support/*`. Operasi sensitif dibungkus `DB::transaction()`.
- **Format kode:** `laravel/pint` terpasang di `require-dev`, `.editorconfig` standar Laravel.

## 3. Pola Frontend (Next.js / React)
- **Rendering:** mayoritas halaman menggunakan `'use client'` dan mengambil data memakai `useEffect` + `axios` (`frontend/lib/api.ts`), bukan React Server Components atau React Query (meski `@tanstack/react-query` ada di `package.json`).
- **State auth:** `AuthProvider` (`frontend/providers/auth-provider.tsx`) + helper `frontend/lib/auth.ts` (`localStorage` + mirror cookie `token`/`role`).
- **Styling & UI:** Tailwind CSS v3 + `cn()` (`clsx` + `tailwind-merge` di `lib/utils.ts`) + primitive Radix/shadcn di `components/ui/`.
- **Notifikasi UI:** `useToast()` (`hooks/use-toast.ts` + `<Toaster />` di `app/layout.tsx`).
- **TypeScript:** `strict: true`, path alias `@/*` ke root `frontend/` (`frontend/tsconfig.json`).
- **Lint:** ESLint v9 flat config dengan `eslint-config-next/core-web-vitals` dan `typescript` (`frontend/eslint.config.mjs`).

## 4. Error Handling & Logging
- **Backend:**
  - Validasi gagal → `422` otomatis (Laravel `ValidationException`).
  - Side effect email: dibungkus `App\Support\Notifier::send()` yang menangkap `\Throwable`, mencatat `Log::error('Gagal mengirim email: ...', $konteks)`, dan mengembalikan `false` tanpa membatalkan transaksi.
  - Reset password gagal kirim email: `report($e)` lalu tetap mengembalikan `200` (`PasswordResetController.php` baris 54).
  - Geo lookup gagal: `try/catch` senyap (`RequestInspector::geo()`), fallback `['country' => null, 'city' => null]`.
  - Tidak ada custom log channel; memakai default `config/logging.php` (`stack` → `single` di `storage/logs/laravel.log`).
- **Frontend:**
  - `try/catch` pada panggilan axios di tiap halaman/komponen, menampilkan toast destructive. Belum ada interceptor global untuk `401` di `frontend/lib/api.ts` (rekonsiliasi hanya terjadi saat mount di `AuthProvider`).
  - Proxy `/s/[shortCode]/route.ts` membedakan 404 (tidak ditemukan/nonaktif), 410 (workspace disuspend), dan 502 (API tidak terjangkau) dengan halaman HTML khusus.

## 5. Pola Testing
- **Backend:** PHPUnit 12, 15 file di `backend/tests/Feature/` dengan ±140 test case; seluruhnya memakai `RefreshDatabase` dan helper `makeTenant()` / `makeUser()` dari `backend/tests/TestCase.php`.
  - Pola umum: `$this->actingAs($user, 'sanctum')->postJson(...)`, `Mail::fake()`, `Http::fake()`, `Carbon::setTestNow` / `travelTo`, serta `$this->artisan(...)` untuk menguji scheduled commands.
  - Fokus cakupan: kuota QR, pembayaran & harga tahunan, proteksi bukti transfer, admin user management, akurasi analitik, fitur kustomisasi QR (warna & logo), API key gate, redirect & throttle, email notifikasi, pengingat paket habis, dan bahasa pesan.
- **Frontend:** belum ada unit/integration/E2E test.
