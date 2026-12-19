# CONTEXT — LinkQR

> Tanggal analisis: 2026-12-19 · Commit dianalisis: `2bc6ff8`

> **Instruksi untuk sesi berikutnya:**
> Baca `CONTEXT.md` dan `docs/analysis/` terlebih dahulu. Jangan analisis ulang seluruh repo. Hanya periksa file yang berubah sejak commit yang tercatat (`git diff 2bc6ff8..HEAD --stat`), lalu perbarui dokumen terkait.

## Inti Project
**LinkQR** adalah micro-SaaS **QR Code dinamis, short link (`/s/{kode}`), dan analitik scan real-time** yang dioperasikan eksklusif sebagai SaaS milik **Kovara Studio** (`qr.kovarastudio.id` / `qr-api.kovarastudio.id`, DB produksi: SQLite). Terdiri dari 2 aplikasi terpisah dalam satu monorepo:
- `frontend/` — Next.js 16 (App Router) untuk landing, dashboard pelanggan, console admin, dan proxy redirect `/s/[shortCode]`.
- `backend/` — Laravel 13 murni REST API (`/api/*` via Sanctum Bearer token, `/api/v1/*` via `X-API-Key` paket Enterprise), plus proses scheduler (`schedule:work`) untuk auto-downgrade paket, expire invoice, dan email pengingat H-7/H-3/H-1.
- Pembayaran default: **QRIS statis + verifikasi admin manual** (`ManualQrisGateway`), siap ditambah payment gateway otomatis lewat interface `App\Payments\PaymentGateway`.

## Tech Stack
- **Backend:** PHP `^8.3`, Laravel `13.29.0`, Sanctum `4.3.3`, `barryvdh/laravel-dompdf` `3.1.2`, PHPUnit `12.5.34`, SQLite (default; MySQL/Pg didukung).
- **Frontend:** Next.js `16.3.3`, React `19.2.8`, TypeScript `5.9.3`, Tailwind CSS `3.4.19`, shadcn/Radix UI, axios, Framer Motion, `qrcode.react`.
- **Ops:** PM2 (3 proses: frontend, backend, scheduler) + Cloudflare Tunnel. Belum ada CI/CD atau Docker.

## Perintah Penting *(belum dieksekusi lokal saat analisis — mesin lokal PHP 8.2, butuh PHP 8.3)*
```bash
# Backend (cd backend)
composer install && cp .env.example .env && php artisan key:generate
php artisan migrate --seed && php artisan storage:link
php artisan serve --port=8000             # API lokal
php artisan schedule:work                 # Scheduler billing (wajib di prod)
php artisan test                          # Perlu buat phpunit.xml (di-ignore git)
./vendor/bin/pint --test                  # Cek format PHP

# Frontend (cd frontend)
npm install && cp .env.example .env.local # Set NEXT_PUBLIC_API_URL=http://localhost:8000/api
npm run dev                               # http://localhost:3000
npm run lint && npm run build
```

## Dokumentasi Onboarding (`docs/analysis/`)
- [00-OVERVIEW.md](docs/analysis/00-OVERVIEW.md) — Tujuan, pengguna, fitur (ada vs belum ada), tech stack, status kematangan.
- [01-ARCHITECTURE.md](docs/analysis/01-ARCHITECTURE.md) — Arsitektur monorepo, diagram topologi, pola desain, lapisan backend/frontend.
- [02-STRUCTURE.md](docs/analysis/02-STRUCTURE.md) — Peta folder/file penting dan lokasi cepat untuk perubahan umum.
- [03-SETUP-AND-RUN.md](docs/analysis/03-SETUP-AND-RUN.md) — Setup lokal, daftar variabel `.env` (tanpa secret), test, build, dan deploy PM2/Cloudflare.
- [04-KEY-FLOWS.md](docs/analysis/04-KEY-FLOWS.md) — Alur auth/reset password, redirect QR + tracking, kuota QR, billing QRIS, analitik/ekspor, API v1, dan scheduled jobs.
- [05-DATA-MODEL.md](docs/analysis/05-DATA-MODEL.md) — ERD, 16 migrasi, indeks performa, definisi paket (`config/plans.php`), dan integrasi eksternal (`ip-api.com`, Cloudflare, SMTP).
- [06-CONVENTIONS.md](docs/analysis/06-CONVENTIONS.md) — Gaya kode, penamaan, format error JSON (`message` + `code`), logging, dan pola testing.
- [07-RISKS-AND-TODO.md](docs/analysis/07-RISKS-AND-TODO.md) — Temuan keamanan (`.env.bak-payment`, header spoofing), bug potensial (MRR), technical debt, dan pertanyaan terbuka.
