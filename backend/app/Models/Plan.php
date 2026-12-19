<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Plan extends Model
{
    public const FEATURE_KEYS = [
        'export',
        'logo_branding',
        'api_access',
        'custom_domain',
    ];

    protected $fillable = [
        'key',
        'name',
        'tagline',
        'price_monthly',
        'price_yearly',
        'qr_limit',
        'scan_limit',
        'features_enabled',
        'features',
        'is_popular',
        'contact_only',
        'is_active',
        'sort_order',
    ];

    protected $casts = [
        'price_monthly' => 'integer',
        'price_yearly' => 'integer',
        'qr_limit' => 'integer',
        'scan_limit' => 'integer',
        'features_enabled' => 'array',
        'features' => 'array',
        'is_popular' => 'boolean',
        'contact_only' => 'boolean',
        'is_active' => 'boolean',
        'sort_order' => 'integer',
    ];

    /** Persentase hemat siklus tahunan dibanding bulanan (0 jika tidak ada diskon). */
    public function yearlyDiscountPercent(): int
    {
        if ($this->contact_only || !$this->price_monthly || $this->price_monthly <= 0) {
            return 0;
        }

        $yearly = $this->price_yearly ?? 0;

        if ($yearly >= $this->price_monthly) {
            return 0;
        }

        return (int) round((1 - ($yearly / $this->price_monthly)) * 100);
    }

    /** Konversi ke struktur array standar yang dipakai seluruh aplikasi. */
    public function toDefinition(): array
    {
        $flags = [];
        foreach (self::FEATURE_KEYS as $flag) {
            $flags[$flag] = (bool) ($this->features_enabled[$flag] ?? false);
        }

        return [
            'id' => $this->id,
            'key' => $this->key,
            'name' => $this->name,
            'tagline' => $this->tagline ?? '',
            'price' => [
                'monthly' => $this->contact_only ? null : ($this->price_monthly ?? 0),
                'yearly' => $this->contact_only ? null : ($this->price_yearly ?? 0),
            ],
            'yearly_discount_percent' => $this->yearlyDiscountPercent(),
            'limits' => [
                'qr_codes' => $this->qr_limit,
                'scans_per_month' => $this->scan_limit,
            ],
            'features_enabled' => $flags,
            'features' => array_values($this->features ?? []),
            'popular' => (bool) $this->is_popular,
            'contact_only' => (bool) $this->contact_only,
            'is_active' => (bool) $this->is_active,
            'sort_order' => (int) $this->sort_order,
        ];
    }
}
