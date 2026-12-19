# 00 — Overview

> Tanggal analisis: 2026-12-19 · Commit dianalisis: `2bc6ff8` (commit terakhir 2026-09-23)

## Tujuan project
**LinkQR** = micro-SaaS untuk membuat **QR Code dinamis** + **short link** (`/s/{kode}`) dengan **analitik scan**. Target URL bisa diubah tanpa mencetak ulang QR. Monetisasi: paket berlangganan (Starter gratis / Business Pro berbayar / Enterprise via sales) dengan pembayaran **QRIS statis + verifikasi admin manual**.
Sumber: `README.md`, `prd.md`, `config/plans.php`, `backend/app/Payments/ManualQrisGateway.php`.

## Pengguna
| Peran | Bukti | Akses |
|---|---|---|
| Pelanggan (UMKM, restoran, EO, agensi, kreator) | `prd.md` §2 | `/dashboard/*` (frontend), `/api/*` (Sanctum) |
| Admin/operator | `users.is_admin`, `EnsureUserIsAdmin` | `/admin/*` (frontend), `/api/admin/*` |
| Integrator (paket Enterprise) | `AuthenticateApiKey` | `/api/v1/*` via header `X-API-Key` |
| Pengunjung yang scan QR | `RedirectController` | `/s/{kode}` (publik) |

## Fitur utama (terverifikasi di kode)
- CRUD QR + toggle aktif/nonaktif, warna & logo (logo disimpan sebagai data URL) — `QrCodeController.php`
- Redirect + pencatatan scan (device/OS/browser dari UA, negara dari header CF / ip-api.com) — `RedirectController.php`, `Support/RequestInspector.php`
- Analitik agregat & per QR — `AnalyticsController.php`, `QrCodeController@stats`
- Kuota paket (QR per user, scan = soft limit) — `User::createQrWithinQuota`, `config/plans.php`
- Billing: invoice + kode unik + upload bukti + verifikasi admin — `InvoiceController.php`, `Admin/AdminInvoiceController.php`
- Console admin: invoice, workspace (tenant), user, MRR/ARR — `Admin/*`
- Ekspor PDF/CSV (Pro+) — `ExportController.php` (dompdf)
- API key & REST API v1 (Enterprise) — `ApiKeyController.php`, `Api/V1/QrCodeApiController.php`
- Email: invoice dibuat, ditolak, paket aktif, pengingat H-7/3/1, reset password — `app/Mail/*`
- Job terjadwal: auto-downgrade, expire invoice, pengingat — `routes/console.php`
- Lupa password — `PasswordResetController.php`
- Landing, legal (terms/privacy), SEO (sitemap, robots, JSON-LD), PWA manifest — `frontend/app/*`

**Belum ada di kode** walau disebut di PRD/plan: custom domain (`features_enabled.custom_domain` ada tapi tidak dipakai di mana pun), webhook payment gateway, role "Member" per workspace, soft delete QR, embed iframe.

## Tech stack (versi dari lockfile)
| Layer | Teknologi | Versi | Sumber |
|---|---|---|---|
| Backend | PHP | ^8.3 | `backend/composer.json` |
| | Laravel framework | 13.29.0 | `composer.lock` |
| | Laravel Sanctum (token API) | 4.3.3 | `composer.lock` |
| | barryvdh/laravel-dompdf | 3.1.2 | `composer.lock` |
| | PHPUnit / Pint | 12.5.34 / 1.30.5 | `composer.lock` |
| DB | SQLite (default; MySQL/Pg didukung via `DateGrouping`) | – | `.env.example`, `Support/DateGrouping.php` |
| Frontend | Next.js (App Router) | 16.3.3 | `frontend/package-lock.json` |
| | React / TypeScript | 19.2.8 / 5.9.3 | `package-lock.json` |
| | Tailwind CSS v3 + shadcn/Radix + lucide | 3.4.19 | `package.json` |
| | axios, framer-motion, qrcode.react, sonner | 1.20.0, 13.1.1, 4.2.0, 2.x | `package.json` |
| Ops | PM2, Cloudflare Tunnel | – | `INSTALL.md` |

Catatan: `backend/package.json` (Vite + Tailwind v4) hanyalah sisa skeleton Laravel. Backend tidak menyajikan UI (`resources/views/welcome.blade.php` bawaan Laravel).

## Status kematangan
- **Tahap:** MVP yang sudah live di production untuk **SaaS internal Kovara Studio** (`kovarastudio.id` — migrasi dari domain lama `gertoy.biz.id` sudah selesai, terkonfirmasi user). 34 commit dalam ±10 hari (2026-09-14 s/d 09-23).
- **Kelebihan:** ada 140 test feature (`backend/tests/Feature`), komentar kode yang menjelaskan alasan, rate limiting, dan perbaikan dari audit keamanan.
- **Kekurangan:** tidak ada CI, Docker, atau test frontend. `phpunit.xml` tidak ter-commit. Dokumen `sdd.md`, `README.md`, dan `INSTALL.md` sebagian masih memuat referensi lama (`gertoy.biz.id`, distribusi CodeCanyon). Server dijalankan dengan `php artisan serve` + database produksi masih SQLite (lihat `07-RISKS-AND-TODO.md`).
- **Model bisnis (terkonfirmasi):** dijalankan eksklusif sebagai **SaaS milik Kovara Studio**, bukan produk *self-host* untuk dijual di CodeCanyon/Gumroad (catatan di `prd.md` baris 5 sudah tidak berlaku).
