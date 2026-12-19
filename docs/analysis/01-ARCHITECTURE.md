# 01 — Architecture

> Tanggal analisis: 2026-12-19 · Commit dianalisis: `2bc6ff8`

## Gambaran tingkat tinggi
Monorepo berisi dua aplikasi yang **di-deploy terpisah** (dua subdomain):
- `frontend/`: Next.js 16 App Router. Hampir semua halaman adalah **client component** (`'use client'`) yang memanggil API langsung dari browser lewat axios (`frontend/lib/api.ts`). Satu-satunya logika server-side adalah route handler `/s/[shortCode]` (`frontend/app/s/[shortCode]/route.ts`) dan `middleware.ts`.
- `backend/`: Laravel 13 yang berfungsi murni sebagai **REST API JSON** (`routes/api.php`). Auth memakai Sanctum personal access token (Bearer). Tidak ada view selain email dan PDF.
- Proses ketiga: **scheduler** (`php artisan schedule:work`) untuk job billing (`routes/console.php`).
- Gambar QR **dirender di browser** (`qrcode.react` → canvas). Backend hanya menyimpan metadata, warna, dan logo (data URL).

```mermaid
flowchart LR
    V["Pengunjung scan QR"] -->|"GET /s/kode"| CF["Cloudflare Tunnel"]
    U["Pelanggan / Admin (browser)"] -->|"halaman"| CF
    CF --> FE["Next.js frontend (PM2, port 3006)"]
    U -->|"axios + Bearer token"| CF2["Cloudflare (qr-api.*)"]
    FE -->|"route handler /s/kode: fetch + X-Visitor-IP/Country"| CF2
    CF2 --> BE["Laravel API (php artisan serve, port 3011)"]
    INT["Integrator Enterprise"] -->|"X-API-Key /api/v1/*"| CF2
    BE --> DB[("SQLite / MySQL / Pg")]
    BE --> FS["storage/app/private/payment-proofs"]
    BE -->|"geo fallback"| IPAPI["ip-api.com"]
    BE -->|"SMTP"| MAIL["Mail server"]
    SCH["Scheduler (schedule:work)"] --> DB
    SCH --> MAIL
```
Sumber port & topologi: `INSTALL.md` §1, §5, §7. Port di `README.md` (3005/3006) dan `sdd.md` (3010/3011) tidak konsisten. Port aktual di server **perlu konfirmasi**.

## Lapisan backend
| Lapisan | Lokasi | Catatan |
|---|---|---|
| Routing & middleware | `routes/api.php`, `bootstrap/app.php` | alias `admin`, `api.key`, `feature:{flag}`; throttle bernama |
| Rate limiter | `app/Providers/AppServiceProvider.php` | `login`, `register`, `password-reset`, `scan`, `api-key`, `proof-upload` |
| Controller (tebal) | `app/Http/Controllers/**` | validasi inline `$request->validate()`, tanpa FormRequest atau Resource |
| Otorisasi | `app/Policies/QrCodePolicy.php` (QR: pemilik = `user_id`), cek manual `authorizeInvoice`/`authorizeKey` | |
| Domain logic di model | `Models/User.php` (kuota), `Models/Tenant.php` (paket), `Models/Invoice.php` (`markPaid`, `activatePlan`) | "fat model" |
| Helper statis | `app/Support/*` | `PlanPricing`, `RequestInspector`, `Notifier`, `QrColor`, `QrLogo`, `DateGrouping`, `ShortLink` |
| Payment (Strategy) | `app/Payments/*` | interface `PaymentGateway`, `PaymentManager` (registry driver), `ManualQrisGateway`; singleton di `PaymentServiceProvider` |
| Mail | `app/Mail/*` + `resources/views/emails/*` | dikirim **sinkron** (tidak ada `ShouldQueue`) |
| Command terjadwal | `app/Console/Commands/*` | idempoten, ada `--dry-run` |

## Pola desain yang dipakai
- **Strategy + Registry** untuk payment gateway (`PaymentGateway`, `PaymentManager::$drivers`).
- **Single source of truth konfigurasi paket**: `config/plans.php` dibaca oleh backend, lalu dikirim ke frontend lewat `/api/plan` dan atribut `tenant.features_enabled` (`Tenant::$appends`).
- **Feature flag per paket** lewat middleware `EnsurePlanFeature` (`feature:export`, `feature:api_access`) dan `User::canUseFeature('logo_branding')` di controller.
- **Multi-tenant sederhana**: kolom `tenant_id`. Paket melekat pada tenant, tetapi **kuota dihitung per user** (`User.php` baris 65-72). Isolasi data QR di dashboard berbasis `user_id`, sedangkan di API v1 berbasis `tenant_id`.
- **Fail-soft side effect**: `Support/Notifier` menelan error email agar alur uang tidak gagal. Geo lookup juga best-effort.
- **Transaksi + lock** untuk kuota (`User::createQrWithinQuota`) dan aktivasi paket (`Invoice::markPaid`).

## Alur request umum (dashboard)
```mermaid
sequenceDiagram
    participant B as Browser (Next.js client)
    participant MW as middleware.ts
    participant API as Laravel /api
    B->>MW: GET /dashboard (cookie token, role)
    MW-->>B: redirect /login jika tidak ada cookie token
    B->>API: GET /api/user (Bearer dari localStorage)
    API-->>B: user + tenant (features_enabled)
    B->>API: GET /api/qr-codes, /api/analytics/summary, /api/plan
    API-->>B: JSON
```
- Token disimpan di **localStorage** sekaligus di-mirror ke **cookie** `token` dan `role` (non-HttpOnly) supaya `middleware.ts` bisa membaca (`frontend/lib/auth.ts` `setAuth`).
- `AuthProvider` merekonsiliasi user dengan `/api/user` saat load (`frontend/providers/auth-provider.tsx`).
- Gate admin di frontend (`app/admin/layout.tsx`) hanya UX. Gate sebenarnya adalah middleware `admin` di API.

## Alur redirect QR (jalur publik paling kritis)
Lihat `04-KEY-FLOWS.md` §2. Ringkasnya: `frontend /s/{kode}` → fetch `API /api/s/{kode}` (redirect manual) → API mencatat scan → frontend meneruskan `302` ke `Location`.

## Konfigurasi lintas aplikasi
- Frontend → API: `NEXT_PUBLIC_API_URL` (build-time, di-inline ke bundle).
- API → Frontend (link email, short link API v1/CSV): `config('app.frontend_url')` = env `FRONTEND_URL` (fallback ke `APP_URL`). Lihat `backend/config/app.php` baris 138.
- CORS: `config/cors.php` **tidak ada**, sehingga yang berlaku adalah default framework. Konfigurasi CORS efektif perlu dicek dengan `php artisan config:show cors`.
