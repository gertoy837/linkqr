# 07 — Risks, Technical Debt & TODO

> Tanggal analisis: 2026-12-19 · Commit dianalisis: `2bc6ff8`

Semua temuan di bawah berdasarkan bukti langsung di kode pada commit `2bc6ff8`.

---

## 1. Keamanan & Kebersihan Repo (Prioritas Tinggi)
| # | Temuan | Bukti | Dampak & Rekomendasi |
|---|---|---|---|
| 1 | **File `.env.bak-payment` ter-commit di git** | `backend/.env.bak-payment` (memuat `APP_KEY` sepanjang 51 char, `MAIL_PASSWORD` 4 char, dll.) | **Terkonfirmasi user:** tidak dipakai di produksi, hanya backup lama. Tetap disarankan dihapus dari repo agar bersih. |
| 2 | **Binary `cloudflared.deb` (19,1 MB) ter-commit** | `backend/cloudflared.deb` | Membengkakkan ukuran repo; seharusnya diunduh saat provisioning server, bukan di-commit. |
| 3 | **Token auth di `localStorage` + cookie non-HttpOnly** | `frontend/lib/auth.ts` (`setAuth`) | Sudah disadari & didokumentasikan di komentar kode (mitigasi: `SANCTUM_EXPIRATION=14 hari`). Tetap rentan jika ada XSS; jangka panjang pertimbangkan BFF / HttpOnly cookie. |
| 4 | **Header `X-Visitor-IP` / `X-Visitor-Country` dipercaya langsung** | `backend/app/Support/RequestInspector.php` (`clientIp`, `geo`) | Siapa pun yang memanggil API langsung (`qr-api.*`) dapat memalsukan `X-Visitor-IP` untuk melewati rate limit `scan` (120/menit/IP) atau memalsukan data analitik. Pertimbangkan shared secret header antara proxy Next.js dan API. |
| 5 | **CORS belum dikonfigurasi eksplisit** | `backend/config/cors.php` tidak ada | Mengandalkan default Laravel (umumnya `allowed_origins: ['*']`). Perlu diverifikasi dan diperketat ke domain frontend saja. |
| 6 | **Endpoint `/api/s/{shortCode}` melakukan HTTP call sinkron ke `ip-api.com`** | `RedirectController.php` + `RequestInspector::geo()` | Jika Cloudflare header kosong, timeout 3s + retry 1x bisa memperlambat redirect hingga >6 detik, plus limit free tier 45 req/menit. |

---

## 2. Bug Potensial & Ketidakkonsistenan Fungsional
| # | Temuan | Bukti | Catatan |
|---|---|---|---|
| 1 | **Perhitungan MRR berpotensi menghitung ganda invoice lama** | `AdminInvoiceController.php` baris 184–201 | Menjumlahkan *semua* `Invoice` berstatus `paid` milik tenant yang paketnya sama dan belum expired. Jika tenant memperpanjang paket yang sama 2–3 kali, seluruh invoice `paid` lamanya ikut dijumlahkan ke MRR. |
| 2 | **`backend/phpunit.xml` tidak ada di repo (di-ignore)** | `backend/.gitignore` baris 24 | Developer baru tidak bisa langsung menjalankan `composer test` tanpa membuat `phpunit.xml` sendiri. |
| 3 | **Duplikat key di `backend/.env.example` & `FRONTEND_URL` absen** | `backend/.env.example` (`APP_ENV`, `APP_DEBUG`, `APP_URL` muncul 2x; `FRONTEND_URL` tidak ditulis) | Setup lokal baru akan otomatis masuk `APP_ENV=production` & `APP_DEBUG=false`, dan tautan di email/short link berisiko salah mengarah ke `APP_URL` (domain API) jika `FRONTEND_URL` lupa diisi. |
| 4 | **Domain lama masih tertinggal di beberapa file & port tidak konsisten** | `frontend/app/layout.tsx`, `sitemap.ts`, `robots.ts` sudah memakai `qr.kovarastudio.id` (migrasi selesai); namun `README.md` & `frontend/.env.example` masih menyebut `qr.gertoy.biz.id`; port backend berbeda antara `README.md` (3005), `INSTALL.md` (3011), `sdd.md` (3010/3011) | Karena dijalankan eksklusif sebagai SaaS Kovara Studio, hard-code `qr.kovarastudio.id` tidak masalah, tetapi referensi `gertoy.biz.id` dan perbedaan port sebaiknya diselaraskan agar tidak membingungkan. |
| 5 | **Isolasi multi-tenant vs per-user bercampur** | `QrCodeController.php` (filter `user_id`), `Api/V1/QrCodeApiController.php` (filter `tenant_id`), `User::qrUsed()` (per `user_id`), `Tenant::qrUsed()` (per `tenant_id`) | Aman selama 1 tenant = 1 user (perilaku signup sekarang). Jika suatu saat 1 workspace punya >1 user, API v1 akan mengekspos QR lintas user sementara dashboard tidak. |
| 6 | **Fitur `custom_domain` diiklankan di Enterprise tapi belum ada implementasinya** | `backend/config/plans.php` (`features_enabled.custom_domain = true`), kolom `tenants.domain` | Tidak ada route/middleware yang membaca `tenants.domain`. |
| 7 | **Versi PHP di `INSTALL.md` vs `composer.json` tidak sinkron** | `INSTALL.md` §1 (`>= 8.2`) vs `backend/composer.json` (`php: ^8.3`) | Di mesin dengan PHP 8.2 (seperti mesin lokal ini), `composer install` akan ditolak. |

---

## 3. Technical Debt & Infrastruktur
- **Production server memakai `php artisan serve`:** (`INSTALL.md` §5, `README.md`). Built-in PHP dev server single-threaded (kecuali `PHP_CLI_SERVER_WORKERS`), tidak direkomendasikan untuk produksi; sebaiknya pindah ke PHP-FPM + Nginx/Caddy atau FrankenPHP/Octane.
- **Email dikirim sinkron di request HTTP:** semua class `app/Mail/*` belum mengimplementasikan `ShouldQueue`, sehingga latency SMTP langsung dirasakan user saat buat invoice, verifikasi, atau reset password.
- **SQLite di produksi + `lockForUpdate()`:** produksi terkonfirmasi masih memakai SQLite. Komentar di `User::createQrWithinQuota()` sudah mencatat bahwa `lockForUpdate()` diabaikan di SQLite; jika trafik atau concurrency tulis meningkat, rencanakan migrasi ke MySQL/MariaDB/PostgreSQL (query analitik sudah portabel lewat `DateGrouping`).
- **Dependensi tidak terpakai / sisa boilerplate:**
  - `frontend/package.json`: `@tanstack/react-query`, `recharts`, `@base-ui/react`, `shadcn` tidak terlihat dipakai aktif di halaman utama (perlu audit sebelum dihapus).
  - `backend/package.json`, `backend/vite.config.js`, `backend/resources/views/welcome.blade.php`: sisa skeleton Laravel, tidak dipakai oleh produk.
  - `routes/web.php` menduplikasi `/api/health` yang sudah ada di `routes/api.php`.
- **Tidak ada CI/CD, Docker, atau test frontend:** regresi pada UI/middleware Next.js tidak terjaga otomatis.
- **Tidak ada interceptor 401 global di `frontend/lib/api.ts`:** jika token kedaluwarsa di tengah sesi, request gagal dengan toast error sampai halaman di-refresh.
- **File `LICENSE` hilang** meski ditautkan dari `README.md`.
- **Dokumen lama (`sdd.md`, `prd.md`) usang:** `sdd.md` masih menyebut tabel `ShortLinks` dan endpoint `/api/short-links/{slug}` yang tidak pernah dibuat.

---

## 4. Pertanyaan Terbuka (Tersisa)
1. **Port produksi aktual:** port internal mana yang aktif di server PM2 sekarang (`3006`/`3011` seperti `INSTALL.md` atau `3005`/`3006` seperti `README.md`)?
2. **Status `phpunit.xml`:** mengapa `phpunit.xml` masuk `backend/.gitignore`? Apakah ada standar config test lokal yang biasa dipakai?
3. **Prioritas roadmap:** apakah `custom_domain`, integrasi payment gateway otomatis (Midtrans/Xendit/Tripay), atau perbaikan perhitungan MRR sudah masuk rencana dekat?

### Sudah Terkonfirmasi (2026-12-19)
- **Model bisnis:** SaaS eksklusif milik Kovara Studio (bukan produk self-host).
- **Domain:** migrasi ke `kovarastudio.id` sudah selesai.
- **Database produksi:** masih SQLite.
- **File `backend/.env.bak-payment`:** tidak dipakai di produksi, hanya backup lama.
