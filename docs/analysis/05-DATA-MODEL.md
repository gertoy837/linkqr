# 05 — Data Model & External Integrations

> Tanggal analisis: 2026-12-19 · Commit dianalisis: `2bc6ff8`

## Diagram Entitas & Relasi (ERD)
Disusun langsung dari 16 file migrasi di `backend/database/migrations/` dan model di `backend/app/Models/`.

```mermaid
erDiagram
    tenants ||--o{ users : "hasMany"
    tenants ||--o{ qr_codes : "hasMany"
    tenants ||--o{ invoices : "hasMany"
    tenants ||--o{ api_keys : "hasMany"
    users ||--o{ qr_codes : "hasMany"
    users ||--o{ invoices : "hasMany (owner)"
    users ||--o{ invoices : "verified_by"
    users ||--o{ api_keys : "hasMany"
    qr_codes ||--o{ qr_scan_logs : "hasMany"

    tenants {
        bigint id PK
        string name
        string slug UK
        string domain "nullable (belum dipakai)"
        boolean is_active "default true"
        string plan "default starter"
        string billing_cycle "default monthly"
        timestamp plan_expires_at "nullable"
        tinyint renewal_reminder_stage "default 0 (0/7/3/1)"
        timestamp renewal_reminder_sent_at "nullable"
    }

    users {
        bigint id PK
        string name
        string email UK
        timestamp email_verified_at "nullable"
        string password
        bigint tenant_id FK "nullable, nullOnDelete"
        boolean is_admin "default false"
        string remember_token
    }

    qr_codes {
        bigint id PK
        bigint user_id FK "cascadeOnDelete"
        bigint tenant_id FK "nullable, nullOnDelete"
        string title
        text target_url
        string short_code UK
        boolean is_active "default true"
        string color "char(7), default #2563EB"
        mediumText logo "nullable, data URL"
        uint scan_count "default 0"
        timestamp last_scanned_at "nullable"
    }

    qr_scan_logs {
        bigint id PK
        bigint qr_code_id FK "cascadeOnDelete"
        string ip_address "len 45, nullable"
        text user_agent "nullable"
        text referer "nullable"
        string country "nullable"
        string city "nullable"
        string device_type "nullable (mobile/desktop/tablet/unknown)"
        string os "nullable"
        string browser "nullable"
        timestamp scanned_at "useCurrent"
    }

    invoices {
        bigint id PK
        string number UK "INV-YYYYMMDD-XXXXX"
        bigint tenant_id FK "cascadeOnDelete"
        bigint user_id FK "cascadeOnDelete"
        string plan
        string billing_cycle "len 16, default monthly"
        ubigint amount
        usmallint unique_code "default 0 (1..99)"
        ubigint total_amount
        string status "len 32, default pending"
        string driver "len 32, default manual_qris"
        string proof_path "nullable (disk local)"
        string payer_note "len 500, nullable"
        string admin_note "len 500, nullable"
        timestamp submitted_at "nullable"
        timestamp paid_at "nullable"
        timestamp verified_at "nullable"
        bigint verified_by FK "nullable, nullOnDelete"
        timestamp expires_at "nullable"
    }

    api_keys {
        bigint id PK
        bigint tenant_id FK "cascadeOnDelete"
        bigint user_id FK "cascadeOnDelete"
        string name
        string key_prefix "len 12"
        string key_hash "len 64, sha256"
        timestamp last_used_at "nullable"
        timestamp expires_at "nullable"
        boolean is_active "default true"
    }
```

### Tabel Infrastruktur Laravel
- `personal_access_tokens` (Sanctum): token Bearer login user (`2026_08_28_134540_create_personal_access_tokens_table.php`).
- `password_reset_tokens`, `sessions`: bawaan Laravel (`0001_01_01_000000_create_users_table.php`).
- `cache`, `cache_locks`: bawaan Laravel (`0001_01_01_000001_create_cache_table.php`) — dipakai juga oleh rate limiter jika `CACHE_STORE=database`.
- `jobs`, `job_batches`, `failed_jobs`: bawaan Laravel (`0001_01_01_000002_create_jobs_table.php`).

---

## Ringkasan Indeks Performa
Ditambahkan khusus pada migrasi `2026_09_22_120000_add_performance_indexes.php` (selain indeks bawaan saat create table):
- `qr_scan_logs`: `(qr_code_id, scanned_at)`, indeks dedup (`qr_scan_logs_dedup_idx`), dan `scanned_at`.
- `qr_codes`: `user_id`, `tenant_id`, dan unique `short_code`.
- `invoices`: `(tenant_id, status)`, `status`, `(user_id, status)`, `(plan, billing_cycle, status)`.
- `api_keys`: `key_hash`, `(tenant_id, is_active)`, `user_id`.

---

## Daftar Migrasi & Evolusi Skema
Urutan di `backend/database/migrations/`:
1. `0001_01_01_000000..000002` — tabel standar Laravel (`users`, `password_reset_tokens`, `sessions`, `cache`, `jobs`).
2. `2026_08_28_134540` — `personal_access_tokens`.
3. `2026_08_28_134549..140000` — `tenants`, `qr_codes`, `qr_scan_logs`, dan tambah `users.tenant_id`.
4. `2026_09_15_100000..120000` — kolom paket di `tenants`, tabel `invoices`, `users.is_admin`, tabel `api_keys`.
5. `2026_09_22_120000` — indeks performa.
6. `2026_09_22_130000` — ubah `qr_codes.logo` dari `string` menjadi `mediumText` (untuk menampung data URL gambar hingga ~280 KB).
7. `2026_09_23_080000` — tambah `renewal_reminder_stage` & `renewal_reminder_sent_at` di `tenants`.

**Seeder (`backend/database/seeders/DatabaseSeeder.php`):** membuat 1 tenant (`slug: default`) dan 1 user (`demo@linkqr.id`, non-admin).

---

## Definisi Paket (`backend/config/plans.php`)
| Plan key | Harga / bln | Harga / bln (tahunan) | Tagihan tahunan | Kuota QR | Kuota scan/bln | Fitur server (`features_enabled`) |
|---|---|---|---|---|---|---|
| `starter` | Rp 0 | Rp 0 | Rp 0 | 5 | 1.000 (soft) | semua `false` |
| `business_pro` | Rp 59.000 | Rp 47.200 | Rp 566.400 | Unlimited | Unlimited | `export`, `logo_branding` |
| `enterprise` | `contact_only` | `contact_only` | – | Unlimited | Unlimited | `export`, `api_access`, `custom_domain`*, `logo_branding` |

*\*`custom_domain` belum memiliki implementasi routing/domain di kode.*

---

## Integrasi API & Layanan Eksternal
| Layanan | Tujuan | Lokasi di Kode | Sifat / Fallback |
|---|---|---|---|
| **ip-api.com** (`http://ip-api.com/json/{ip}`) | Geolocation (country/city) dari IP pengunjung saat scan QR | `backend/app/Support/RequestInspector.php` (`geo()`) | Best-effort (timeout 3s, retry 1x). Hanya dipanggil jika header `X-Visitor-Country` / `CF-IPCountry` kosong dan IP bukan private/reserved. Limit free tier ~45 req/menit. |
| **Cloudflare (header + Tunnel)** | Reverse proxy HTTPS, header `CF-Connecting-IP` & `CF-IPCountry` | `frontend/app/s/[shortCode]/route.ts`, `RequestInspector.php`, `INSTALL.md` §7 | Jika tanpa Cloudflare, geo jatuh ke `ip-api.com`. |
| **SMTP / Mail Provider** | Mengirim 5 jenis email (`InvoiceCreated`, `InvoiceRejected`, `PlanActivated`, `PlanExpiring`, `ResetPassword`) | `backend/config/mail.php`, `Support/Notifier.php`, `PasswordResetController.php` | Dikonfigurasi via `MAIL_*` di `.env`. Kegagalan dicatat ke log dan tidak menggagalkan transaksi. |
| **Payment Gateway Eksternal** | Belum ada — hanya `manual_qris` | `backend/app/Payments/PaymentGateway.php`, `PaymentManager.php` | Arsitektur siap ditambah driver (Midtrans/Xendit/Tripay) lewat `PaymentGateway::handleWebhook()` + `Invoice::markPaid()`. |
