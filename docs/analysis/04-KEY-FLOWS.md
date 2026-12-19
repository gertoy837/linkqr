# 04 — Key Flows

> Tanggal analisis: 2026-12-19 · Commit dianalisis: `2bc6ff8`

Dokumen ini merangkum 7 alur inti sistem langkah demi langkah beserta referensi file.

---

## 1. Autentikasi, Registrasi, dan Lupa Password

### Register & Intent Paket
1. Pengunjung membuka `/register` (opsional membawa query `?plan=business_pro&cycle=yearly` dari landing page) → `frontend/app/register/page.tsx`.
2. Frontend memanggil `POST /api/register` (rate limit `register`: 5/menit/IP di `AppServiceProvider.php`).
3. `AuthController::register()` (`backend/app/Http/Controllers/AuthController.php`):
   - Validasi input; menolak paket `contact_only` (Enterprise) dengan 422.
   - Selalu membuat `Tenant` baru dengan `plan = 'starter'`, `billing_cycle = 'monthly'`, `plan_expires_at = null` (paket berbayar **tidak pernah** aktif saat signup).
   - Membuat `User` di tenant tersebut, lalu menerbitkan Sanctum token (`auth_token`).
   - Mengembalikan `user`, `token`, `requested_plan`, `requested_billing_cycle`, dan `requires_payment` (`PlanPricing::requiresPayment()`).
4. Frontend `AuthProvider::register()` (`frontend/providers/auth-provider.tsx`) memanggil `setAuth()` (`frontend/lib/auth.ts`): menyimpan `token` & `user` ke `localStorage`, sekaligus menulis cookie `token` dan `role` (non-HttpOnly, 7 hari) agar terbaca `frontend/middleware.ts`.
5. Jika `requires_payment` bernilai true, halaman register mengarahkan ke `/dashboard/billing` untuk checkout; jika tidak, ke `/dashboard`.

### Login & Rekonsiliasi Sesi
1. `POST /api/login` (rate limit `login`: 8/menit per IP dan per IP+email) → `AuthController::login()`.
2. Cek kredensial + cek `$user->tenant->is_active` (user biasa dari workspace yang disuspend ditolak; admin tetap boleh login).
3. Login admin diarahkan ke `/admin`, user biasa ke `/dashboard` (`frontend/app/login/page.tsx`, `frontend/middleware.ts`).
4. Setiap mount, `AuthProvider` memanggil `GET /api/user` untuk menyinkronkan perubahan role, paket, atau sesi yang dicabut; jika gagal (401), `clearAuth()` menghapus localStorage dan cookie.

### Lupa Password
1. `POST /api/forgot-password` (throttle `password-reset`: 3/menit/IP, 2/menit/email) → `PasswordResetController::send()`.
2. Memakai Laravel `Password::broker()->createToken($user)` (tabel `password_reset_tokens`), menyusun link `{FRONTEND_URL}/reset-password?token=...&email=...`, dan mengirim `App\Mail\ResetPassword`.
3. Respons **selalu 200 dengan pesan sama** meski email tidak terdaftar (mencegah user enumeration).
4. `POST /api/reset-password` → `PasswordResetController::reset()`: mengganti password, mengacak `remember_token`, dan **mencabut seluruh token Sanctum** (`$user->tokens()->delete()`).

---

## 2. Redirect QR & Pencatatan Scan (Hot Path)
```mermaid
sequenceDiagram
    participant U as Pengunjung
    participant FE as Next.js /s/[shortCode]
    participant BE as Laravel /api/s/{shortCode}
    participant DB as Database
    participant GEO as ip-api.com (fallback)
    U->>FE: GET /s/abc123
    FE->>BE: GET /api/s/abc123 (redirect: manual, X-Visitor-IP, X-Visitor-Country, UA, Referer)
    BE->>DB: Cari QrCode + tenant
    alt Tidak ada / is_active=false
        BE-->>FE: 404
        FE-->>U: HTML "Link Tidak Ditemukan" (404)
    else tenant.is_active=false
        BE-->>FE: 410
        FE-->>U: HTML "Layanan Sedang Nonaktif" (410)
    else Aktif
        BE->>DB: Cek duplikat (qr_code_id + ip + device_type dalam 2 detik)
        opt Bukan duplikat
            BE->>GEO: Lookup geo jika header CF-IPCountry tidak ada (timeout 3s)
            BE->>DB: Insert qr_scan_logs + increment qr_codes.scan_count
        end
        BE-->>FE: 302 Location: target_url
        FE-->>U: 302 Location: target_url
    end
```
Referensi:
- Proxy frontend: `frontend/app/s/[shortCode]/route.ts` (mengambil IP asli dari `cf-connecting-ip` / `x-real-ip` / `x-forwarded-for` dan mengirimkannya lewat `X-Visitor-IP` agar tidak tertimpa IP Cloudflare Tunnel).
- Controller backend: `backend/app/Http/Controllers/RedirectController.php` (throttle `scan`: 120/menit per IP pengunjung).
- Parser UA & Geo: `backend/app/Support/RequestInspector.php`.
- **Soft limit scan:** kuota scan bulanan **tidak pernah** memblokir redirect (`Tenant::isOverScanLimit()`, `User::isOverScanLimit()`).

---

## 3. Pembuatan & Edit QR Code (Kuota + Gate Fitur)
1. Frontend (`frontend/app/dashboard/qr-codes/new/page.tsx` dan `[id]/edit/page.tsx`) merender pratinjau QR di browser memakai `QRCodeCanvas` (`qrcode.react`). Logo di-resize di browser lalu dikirim sebagai data URL.
2. `POST /api/qr-codes` → `QrCodeController::store()` (`backend/app/Http/Controllers/QrCodeController.php`):
   - Validasi `title`, `target_url`, `color` (hex 6 digit), `logo` (string opsional).
   - Gate fitur `logo_branding` (`$user->canUseFeature('logo_branding')`): paket Starter hanya boleh memakai warna default (`QrCode::DEFAULT_COLOR` = `#2563EB`) dan tanpa logo; selain itu balas `403` (`plan_upgrade_required`).
   - Validasi konten logo: `QrLogo::isValid()` (PNG/JPG/WEBP, <= 200 KB, <= 1024 px, <= 280.000 karakter data URL).
   - Validasi keterbacaan warna: `QrColor::isScannable()` (rasio kontras dengan putih >= 3.0).
   - Eksekusi `User::createQrWithinQuota()` (`backend/app/Models/User.php`): dalam `DB::transaction` + `lockForUpdate()`, cek `canCreateQr()` (Starter = 5 per user; Pro/Enterprise = unlimited), generate `short_code` acak 6 karakter unik, lalu insert. Jika kuota penuh → `403` (`qr_limit_reached`).
3. `PUT /api/qr-codes/{id}` → `QrCodeController::update()`: otorisasi via `QrCodePolicy::update` (`user_id` cocok). User Starter yang sebelumnya punya QR berwarna/berlogo (mis. pasca downgrade) tetap bisa mempertahankan atau mengembalikannya ke default, tapi tidak boleh menambah warna/logo baru.

---

## 4. Pembayaran Paket (QRIS Statis + Verifikasi Admin)
```mermaid
stateDiagram-v2
    [*] --> pending: POST /api/invoices
    pending --> awaiting_verification: POST /invoices/{id}/proof
    awaiting_verification --> paid: Admin verify() -> Invoice::markPaid()
    awaiting_verification --> rejected: Admin reject()
    rejected --> awaiting_verification: Upload ulang bukti
    pending --> expired: expireIfLapsed() / invoices:expire-stale
    rejected --> expired: expireIfLapsed() / invoices:expire-stale
    pending --> cancelled: POST /invoices/{id}/cancel
    awaiting_verification --> cancelled: POST /invoices/{id}/cancel
    rejected --> cancelled: POST /invoices/{id}/cancel
```
1. **Buat invoice:** `POST /api/invoices` (`InvoiceController::store()`):
   - Hitung nominal lewat `PlanPricing::chargeAmount($plan, $cycle)` (tahunan = `price.yearly * 12`).
   - Jika paket gratis (`amount === 0`), langsung ubah `tenant.plan` tanpa invoice.
   - Jika sudah ada invoice aktif (`pending` / `awaiting_verification`) untuk plan & cycle yang sama, invoice itu dipakai ulang (reuse).
   - Jika belum, `ManualQrisGateway::createInvoice()` membuat invoice dengan `unique_code` (1–99 yang belum dipakai invoice aktif lain di paket+siklus sama), `total_amount = amount + unique_code`, `expires_at = +24 jam`.
   - Kirim email `InvoiceCreated` lewat `Notifier::send()`.
2. **Upload bukti transfer:** `POST /api/invoices/{id}/proof` (throttle `proof-upload`: 10/menit) → `InvoiceController::uploadProof()`:
   - File (`jpg/jpeg/png/webp/pdf`, maks 4 MB) disimpan di **disk privat** `local` folder `payment-proofs/` (`PaymentProofController::DISK`).
   - Status berubah ke `awaiting_verification`.
   - Akses bukti hanya via endpoint ber-auth: `GET /api/invoices/{id}/proof` (pemilik/admin) atau `GET /api/admin/invoices/{id}/proof` (admin).
3. **Verifikasi admin:** `POST /api/admin/invoices/{id}/verify` (`AdminInvoiceController::verify()`):
   - Memanggil `Invoice::markPaid($adminId, $note)` dalam `DB::transaction()`: set status `paid`, `paid_at`, `verified_at`, lalu panggil `Invoice::activatePlan()`.
   - `activatePlan()`: jika perpanjangan paket sama yang masih aktif, tambah 1 bulan / 1 tahun dari `plan_expires_at` lama; jika ganti paket atau sudah expired, mulai dari `now()`. Reset `renewal_reminder_stage = 0`.
   - Kirim email `PlanActivated` lewat `Notifier::send()`.
4. **Penolakan admin:** `POST /api/admin/invoices/{id}/reject` → status `rejected`, simpan `admin_note`, kirim email `InvoiceRejected`. Pelanggan dapat mengunggah ulang bukti selama belum kedaluwarsa.

---

## 5. Analitik & Ekspor Laporan
- **Dashboard & halaman Analitik:** `GET /api/analytics/summary?days=30&qr_code_id=...` (`AnalyticsController::summary()`): agregasi SQL (scan total, hari ini, jendela aktif vs sebelumnya, growth %, unique visitors berdasarkan IP, breakdown `device_type`, `os`, `browser`, `country`, top QR, dan 10 log terbaru). Menggunakan `DateGrouping::dayExpression()` agar portabel antar SQLite/MySQL/PostgreSQL.
- **Detail 1 QR:** `GET /api/qr-codes/{id}/stats` (`QrCodeController::stats()`): 30 hari terakhir, device, top 5 negara, 10 log terbaru.
- **Ekspor (Pro+):** dilindungi middleware `feature:export`:
  - `GET /api/export/analytics?format=pdf|csv&days=...` (`ExportController::analytics()`): PDF dirender via `barryvdh/laravel-dompdf` dari view `resources/views/exports/analytics.blade.php`; CSV via `streamDownload`.
  - `GET /api/export/qr-codes` (`ExportController::qrCodes()`): stream CSV daftar QR lengkap dengan short link dari `ShortLink::for()`.

---

## 6. Public API v1 (Enterprise)
1. Pelanggan Enterprise membuat kunci di `/dashboard/settings/api-keys` → `POST /api/api-keys` (dilindungi `feature:api_access`).
2. `ApiKey::generate()` (`backend/app/Models/ApiKey.php`) menghasilkan kunci `lqr_<40 random>`, menampilkan plaintext **hanya sekali**, dan menyimpan `key_prefix` (12 char) + `key_hash` (SHA-256).
3. Integrator memanggil `/api/v1/qr-codes` (GET/POST), `/api/v1/qr-codes/{shortCode}`, `/api/v1/qr-codes/{shortCode}/stats`, atau `/api/v1/me` dengan header `X-API-Key` (atau `Authorization: Bearer`).
4. Middleware `AuthenticateApiKey` (`backend/app/Http/Middleware/AuthenticateApiKey.php`) memverifikasi hash, `is_active`, `expires_at`, status aktif tenant, dan `features_enabled.api_access`, lalu memperbarui `last_used_at` secara senyap (`updateQuietly`). Rate limit `api-key`: 60/menit per hash kunci.

---

## 7. Background / Scheduled Jobs
Didefinisikan di `backend/routes/console.php`, dijalankan oleh proses PM2 `php artisan schedule:work`:

| Jadwal | Command | File | Fungsi |
|---|---|---|---|
| Setiap jam (`hourly`) | `plans:downgrade-expired` | `Console/Commands/DowngradeExpiredPlans.php` | Menurunkan tenant non-starter dengan `plan_expires_at <= now()` kembali ke `starter` (QR yang ada tetap aktif). |
| Setiap jam (`hourly`) | `invoices:expire-stale` | `Console/Commands/ExpireStaleInvoices.php` | Mengubah invoice `pending` / `rejected` dengan `expires_at <= now()` menjadi `expired`. |
| Harian 09:00 `Asia/Jakarta` | `plans:notify-expiring` | `Console/Commands/NotifyExpiringPlans.php` | Mengirim email pengingat `PlanExpiring` pada H-7, H-3, dan H-1 ke seluruh user di tenant aktif; memakai kolom `tenants.renewal_reminder_stage` (0 → 7 → 3 → 1) agar tidak mengirim dobel. |

Ketiga command mendukung opsi `--dry-run`.
