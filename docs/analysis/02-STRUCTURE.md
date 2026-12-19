# 02 — Structure

> Tanggal analisis: 2026-12-19 · Commit dianalisis: `2bc6ff8`

## Root
| Path | Fungsi |
|---|---|
| `README.md` | Ringkasan produk + quick start (sebagian usang: port, domain) |
| `INSTALL.md` | Panduan deploy VPS (PM2, Cloudflare Tunnel, QRIS, admin pertama, troubleshooting) |
| `prd.md` | Product requirements (visi awal, belum semuanya terimplementasi) |
| `sdd.md` | Desain sistem awal. **Usang**: skema `ShortLinks` dan endpoint `/api/short-links` tidak ada di kode |
| `desain.md`, `design-system/linkqr/MASTER.md` | Design token & guideline UI (dibuat dengan skill `ui-ux-pro-max`) |
| `.gitignore` | Termasuk `.env`, `.backup-*/`, `*.bak-audit` |
| `docs/analysis/` | Dokumentasi onboarding ini |

Tidak ada `.github/`, `Dockerfile`, `docker-compose`, ataupun file `LICENSE` (padahal README menautkannya).

## `backend/` (Laravel 13)
```
backend/
├── app/
│   ├── Console/Commands/      DowngradeExpiredPlans, ExpireStaleInvoices, NotifyExpiringPlans
│   ├── Http/
│   │   ├── Controllers/       Auth, PasswordReset, QrCode, Redirect, Analytics, Plan, Invoice,
│   │   │   │                  PaymentProof, Export, ApiKey
│   │   │   ├── Admin/         AdminInvoice (+overview MRR), AdminTenant, AdminUser
│   │   │   └── Api/V1/        QrCodeApiController (API publik X-API-Key)
│   │   └── Middleware/        AuthenticateApiKey, EnsurePlanFeature, EnsureUserIsAdmin
│   ├── Mail/                  InvoiceCreated, InvoiceRejected, PlanActivated, PlanExpiring, ResetPassword
│   ├── Models/                Tenant, User, QrCode, QrScanLog, Invoice, ApiKey
│   ├── Payments/              PaymentGateway (interface), PaymentManager, ManualQrisGateway
│   ├── Policies/              QrCodePolicy (auto-discovered)
│   ├── Providers/             AppServiceProvider (rate limiter), PaymentServiceProvider
│   └── Support/               PlanPricing, RequestInspector, Notifier, QrColor, QrLogo,
│                              DateGrouping, ShortLink
├── bootstrap/app.php          routing, alias middleware, JSON exception untuk api/*
├── config/plans.php           ★ definisi paket, harga, limit, features_enabled
├── config/payment.php         ★ driver pembayaran, QRIS, bank, expiry invoice
├── config/app.php             + key custom `frontend_url`
├── config/sanctum.php         expiration default 14 hari
├── database/migrations/       16 migrasi (lihat 05-DATA-MODEL.md)
├── database/seeders/          DatabaseSeeder: tenant default + user demo
├── lang/id/validation.php     pesan validasi Bahasa Indonesia
├── resources/views/emails/    template email (Blade) + partial tombol
├── resources/views/exports/   analytics.blade.php (PDF)
├── routes/api.php             ★ semua endpoint
├── routes/console.php         ★ jadwal job
├── routes/web.php             `/`, `/health`, `/api/health` (duplikat)
├── tests/Feature/             15 file, ±140 test
├── tests/TestCase.php         helper makeTenant(), makeUser()
├── public/storage             symlink (ter-commit sebagai symlink git)
├── .env.example               template env (ada key duplikat, lihat 03)
├── .env.bak-payment           ⚠ backup env ter-commit (lihat 07)
├── cloudflared.deb            ⚠ binary 19 MB ter-commit
├── AGENTS.md / CLAUDE.md      instruksi Laravel Boost untuk AI agent (bukan dokumentasi project)
└── package.json, vite.config.js  sisa skeleton Laravel, tidak dipakai produk
```

## `frontend/` (Next.js 16)
```
frontend/
├── app/
│   ├── layout.tsx              root: metadata SEO, JSON-LD, <AuthProvider>, <Toaster>
│   ├── page.tsx                landing + pricing + playground QR (framer-motion)
│   ├── login/ register/ forgot-password/ reset-password/
│   ├── terms/ privacy/         halaman legal
│   ├── s/[shortCode]/route.ts  ★ proxy redirect QR ke API (server-side, runtime nodejs)
│   ├── dashboard/
│   │   ├── layout.tsx          guard client-side + sidebar
│   │   ├── page.tsx            ringkasan (qr-codes, analytics/summary, plan)
│   │   ├── qr-codes/           list, new, [id] (detail+stats), [id]/edit
│   │   ├── analytics/          analitik agregat + ExportMenu
│   │   ├── billing/            paket, invoice, upload bukti (InvoiceDialog)
│   │   └── settings/           settings + api-keys
│   ├── admin/                  layout (guard is_admin), page (antrian invoice), tenants, users
│   ├── robots.ts, sitemap.ts   BASE_URL hard-coded `https://qr.kovarastudio.id`
│   └── manifest.json, icon.png, favicon.ico
├── components/
│   ├── ui/                     primitive shadcn (button, card, dialog, form, input, sheet, toast…)
│   ├── dashboard/              sidebar, export-menu, invoice-dialog
│   └── auth/auth-shell.tsx     layout halaman auth
├── lib/api.ts                  ★ instance axios + interceptor Bearer
├── lib/auth.ts                 ★ login/register/logout, setAuth (localStorage+cookie), canUseFeature
├── lib/utils.ts                cn() helper
├── providers/auth-provider.tsx ★ context auth + rekonsiliasi /api/user
├── hooks/use-toast.ts          toast shadcn
├── middleware.ts               ★ guard rute berdasarkan cookie `token`/`role`
├── public/                     aset statis, manifest PWA
├── AGENTS.md / CLAUDE.md       catatan otomatis dari `next dev` untuk AI agent
└── tailwind.config.js, postcss.config.mjs, eslint.config.mjs, components.json, tsconfig.json (alias @/*)
```

## File yang paling sering perlu disentuh
| Mau mengubah… | File |
|---|---|
| Harga/limit/fitur paket | `backend/config/plans.php` (+ copy pricing di `frontend/app/page.tsx`, `app/register/page.tsx`, JSON-LD di `app/layout.tsx`) |
| Endpoint baru | `backend/routes/api.php` + controller |
| Aturan kuota | `backend/app/Models/User.php`, `Tenant.php` |
| Alur pembayaran | `InvoiceController.php`, `Models/Invoice.php`, `app/Payments/*` |
| Tracking scan | `RedirectController.php`, `Support/RequestInspector.php`, `frontend/app/s/[shortCode]/route.ts` |
| Guard halaman | `frontend/middleware.ts`, `app/dashboard/layout.tsx`, `app/admin/layout.tsx` |
