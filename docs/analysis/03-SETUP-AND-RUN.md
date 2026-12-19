# 03 — Setup and Run

> Tanggal analisis: 2026-12-19 · Commit dianalisis: `2bc6ff8`

> **Status verifikasi environment lokal saat analisis (2026-12-19):**
> - **Terverifikasi di mesin ini:** PHP `8.2.12` (di bawah syarat `composer.json` `^8.3`!), Composer `2.8.4`, Node `v24.14.0`, npm `11.19.0`.
> - **Belum terpasang di workspace ini:** `backend/vendor`, `backend/.env`, `backend/phpunit.xml`, `backend/database/database.sqlite`, `frontend/node_modules`, `frontend/.env.local`.
> - Karena itu, seluruh langkah install, run, test, build, dan deploy di bawah berstatus **[ASUMSI / DARI DOKUMEN & KODE]** — belum dijalankan langsung di sesi ini.

---

## Prasyarat
| Komponen | Versi wajib | Bukti |
|---|---|---|
| PHP | `^8.3` (catatan: `INSTALL.md` menulis >= 8.2, tapi `backend/composer.json` & `composer.lock` mengunci `^8.3`) | `backend/composer.json` |
| Extension PHP | `dom`, `gd`, `mbstring`, `xml`, `zip`, `fileinfo` (dan `pdo_sqlite` / `pdo_mysql`) | `INSTALL.md` §1 |
| Composer | v2 | `INSTALL.md` §1 |
| Node.js & npm | >= 18.x (lockfile v3) | `README.md`, `INSTALL.md` §1 |
| PM2 (opsional, untuk produksi) | global | `INSTALL.md` §1, §5 |

---

## 1. Setup Backend (`backend/`) — [ASUMSI / DARI KODE]

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
```

> **Perhatian pada `backend/.env.example`:** file ini memiliki key duplikat (`APP_ENV`, `APP_DEBUG`, `APP_URL` muncul dua kali — di bagian atas `local`/`true`/`http://localhost:8000` dan di bagian bawah `production`/`false`/`https://qr-api.example.com`). Nilai yang bawah akan menimpa yang atas. Untuk development lokal, rapikan `.env` hasil salinan agar tidak membingungkan.

Siapkan SQLite (jika pakai `DB_CONNECTION=sqlite`) & migrasi:
```bash
# Buat file sqlite jika belum ada
touch database/database.sqlite   # di PowerShell: New-Item database/database.sqlite
php artisan migrate --seed       # membuat tenant "Default Tenant" + user demo@linkqr.id
php artisan storage:link         # untuk aset publik (gambar QRIS)
```
> Catatan Windows: `backend/public/storage` ter-commit sebagai symlink git. Di Windows tanpa symlink enabled, `php artisan storage:link` mungkin perlu dijalankan ulang atau hapus file placeholder-nya dulu.

Jalankan server API lokal:
```bash
php artisan serve --port=8000
```
Health check: `GET http://localhost:8000/api/health` → `{"status":"ok","service":"linkqr-api",...}`.

---

## 2. Setup Frontend (`frontend/`) — [ASUMSI / DARI KODE]

```bash
cd frontend
npm install
cp .env.example .env.local
```
Ubah `NEXT_PUBLIC_API_URL` di `.env.local` ke `http://localhost:8000/api` (default di `.env.example` menunjuk domain produksi lama `https://qr-api.gertoy.biz.id/api`).

Jalankan dev server:
```bash
npm run dev
```
Aplikasi berjalan di `http://localhost:3000`.

---

## 3. Daftar Variabel Environment (tanpa nilai rahasia)

### Backend (`backend/.env`)
Sumber: `backend/.env.example`, `backend/config/*.php`, `INSTALL.md`.

| Variabel | Wajib | Default / Contoh | Fungsi & Referensi |
|---|---|---|---|
| `APP_NAME` | Ya | `LinkQR` | Nama aplikasi & default nama pengirim email (`config/app.php`) |
| `APP_ENV` | Ya | `local` / `production` | Mode environment (`config/app.php`) |
| `APP_KEY` | Ya | *(generate via artisan)* | Kunci enkripsi Laravel (`config/app.php`) |
| `APP_DEBUG` | Ya | `true` (dev) / `false` (prod) | Stack trace error (`config/app.php`) |
| `APP_URL` | Ya | `http://localhost:8000` | URL dasar backend & URL `/storage` (`config/app.php`, `config/filesystems.php`) |
| `FRONTEND_URL` | **Sangat disarankan** | fallback ke `APP_URL` / `http://localhost:3006` | URL frontend untuk tautan di email (reset password, billing, dashboard) & short link `/s/{kode}` di API v1 / CSV (`config/app.php` baris 138, `Support/ShortLink.php`). **Tidak tercantum di `.env.example`!** |
| `APP_LOCALE` | Disarankan | `id` (default kode: `en`) | Set ke `id` agar validasi memakai `backend/lang/id/validation.php` |
| `DB_CONNECTION` | Ya | `sqlite` (opsi: `mysql`, `mariadb`, `pgsql`) | Driver database (`config/database.php`) |
| `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | Jika non-SQLite | – | Koneksi DB (`config/database.php`) |
| `FILESYSTEM_DISK` | Ya | `local` (`INSTALL.md` menyarankan `public`) | Disk default. Bukti transfer selalu pakai disk `local` (`PaymentProofController::DISK`), sedangkan QRIS statis ditaruh di `public` (`config/filesystems.php`) |
| `SANCTUM_EXPIRATION` | Disarankan | `20160` (14 hari, dalam menit) | Masa berlaku token login Sanctum (`config/sanctum.php`) |
| `CACHE_STORE` | Opsional | `database` | Backend cache & rate limiter (`config/cache.php`) |
| `SESSION_DRIVER`, `QUEUE_CONNECTION` | Opsional | `database` | Driver session & queue (saat ini email belum di-queue) |
| `MAIL_MAILER`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_SCHEME`, `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME` | Ya (di prod) | `log` (dev) | Pengiriman email notifikasi & reset password (`config/mail.php`) |
| `PAYMENT_DRIVER` | Opsional | `manual_qris` | Driver aktif di `PaymentManager` (`config/payment.php`) |
| `PAYMENT_INVOICE_EXPIRY_HOURS` | Opsional | `24` | Masa berlaku invoice dalam jam (`config/payment.php`) |
| `PAYMENT_UNIQUE_CODE` | Opsional | `true` | Tambah kode unik Rp 1–99 pada nominal invoice (`config/payment.php`) |
| `PAYMENT_QRIS_MERCHANT` | Disarankan | `Kovara Studio` | Nama merchant di instruksi QRIS (`config/payment.php`) |
| `PAYMENT_QRIS_NMID` | Disarankan | – | NMID yang tampil ke pelanggan (`config/payment.php`) |
| `PAYMENT_QRIS_IMAGE` | Disarankan | URL publik gambar QRIS | Gambar QRIS statis di dialog pembayaran (`config/payment.php`) |
| `PAYMENT_BANK_NAME`, `PAYMENT_BANK_ACCOUNT`, `PAYMENT_BANK_HOLDER` | Opsional | – | Rekening bank alternatif di instruksi pembayaran (`config/payment.php`) |

### Frontend (`frontend/.env.local`)
Sumber: `frontend/.env.example`, `frontend/lib/api.ts`, `frontend/app/s/[shortCode]/route.ts`.

| Variabel | Wajib | Default / Contoh | Fungsi |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | Ya | `http://localhost:8000/api` | Base URL axios & proxy `/s/[shortCode]` (fallback hard-coded di `route.ts`: `https://qr-api.kovarastudio.id/api`) |
| `NEXT_PUBLIC_APP_NAME` | Opsional | `LinkQR` | Nama aplikasi di UI |

---

## 4. Menjalankan Test, Lint, dan Build — [ASUMSI / DARI KODE]

### Backend Tests
```bash
cd backend
composer test
# atau
php artisan test
```
> **Catatan penting:** `backend/phpunit.xml` di-ignore oleh `backend/.gitignore` (baris 24) dan **tidak ada di repo**. Tanpa `phpunit.xml`, `php artisan test` / PHPUnit tidak punya konfigurasi environment test (seperti `DB_CONNECTION=sqlite`, `DB_DATABASE=:memory:`). Perlu membuat `phpunit.xml` lokal sebelum menjalankan test — lihat `07-RISKS-AND-TODO.md`.

Code formatter (Pint):
```bash
cd backend
./vendor/bin/pint --test
```

### Frontend Lint & Build
```bash
cd frontend
npm run lint     # eslint (flat config eslint.config.mjs)
npm run build    # next build
npm start        # next start
```
Tidak ada test suite (Jest/Vitest/Playwright) di `frontend/`.

---

## 5. Membuat Akun Admin Pertama — [ASUMSI / DARI INSTALL.MD]
Registrasi UI selalu membuat user biasa (`is_admin = false`). Untuk mempromosikan admin pertama:
1. Daftar akun lewat `/register`.
2. Jalankan via `php artisan tinker`:
```bash
cd backend
php artisan tinker --execute="
\$u = App\Models\User::where('email','emailkamu@example.com')->first();
\$u->is_admin = true;
\$u->save();
"
```
(Sumber: `INSTALL.md` §6).

---

## 6. Deployment & Proses Produksi — [ASUMSI / DARI INSTALL.MD]
Tidak ada CI/CD atau Docker di repo. Deployment dilakukan manual di VPS dengan **PM2** (3 proses wajib) + **Cloudflare Tunnel**:

1. **Backend API:** `pm2 start php --name linkqr-backend -- artisan serve --host=0.0.0.0 --port=3011`
2. **Scheduler (WAJIB):** `pm2 start php --name linkqr-scheduler -- artisan schedule:work`
   - Menjalankan `plans:downgrade-expired` (tiap jam), `invoices:expire-stale` (tiap jam), `plans:notify-expiring` (09:00 WIB).
3. **Frontend:** `pm2 start npm --name linkqr-frontend -- start -- --port=3006`
4. **Cloudflare Tunnel:** ingress `qr-api.<domain>` → `localhost:3011` dan `qr.<domain>` → `localhost:3006` (`INSTALL.md` §7).

> **Catatan:** Jangan jalankan `php artisan serve` untuk beban produksi tinggi — lihat rekomendasi di `07-RISKS-AND-TODO.md`.
