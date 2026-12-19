<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Invoice;
use App\Models\Plan;
use App\Models\Tenant;
use App\Support\PlanPricing;
use Illuminate\Http\Request;

/**
 * Manajemen katalog paket dari Console Admin.
 *
 * Setiap perubahan di sini langsung berlaku ke halaman tagihan pelanggan,
 * perhitungan nominal invoice (bulanan & tahunan), kuota QR/scan, serta
 * gate fitur (export, logo_branding, api_access, custom_domain).
 */
class AdminPlanController extends Controller
{
    /** GET /api/admin/plans */
    public function index()
    {
        $plans = Plan::query()
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        $tenantCounts = Tenant::query()
            ->selectRaw('plan, COUNT(*) as total')
            ->groupBy('plan')
            ->pluck('total', 'plan');

        $invoiceCounts = Invoice::query()
            ->selectRaw('plan, COUNT(*) as total')
            ->groupBy('plan')
            ->pluck('total', 'plan');

        $rows = $plans->map(function (Plan $plan) use ($tenantCounts, $invoiceCounts) {
            $tenantsCount = (int) ($tenantCounts[$plan->key] ?? 0);
            $invoicesCount = (int) ($invoiceCounts[$plan->key] ?? 0);

            return $this->payload($plan, $tenantsCount, $invoicesCount);
        });

        return response()->json([
            'plans' => $rows,
            'counts' => [
                'total' => $plans->count(),
                'active' => $plans->where('is_active', true)->count(),
                'paying_tenants' => Tenant::where('plan', '!=', 'starter')->count(),
            ],
        ]);
    }

    /** POST /api/admin/plans */
    public function store(Request $request)
    {
        $validated = $this->validatePlan($request, isCreate: true);

        $data = $this->normalizeData($validated);
        $data['key'] = $validated['key'];

        if (!empty($data['is_popular'])) {
            Plan::where('is_popular', true)->update(['is_popular' => false]);
        }

        $plan = Plan::create($data);

        return response()->json([
            'message' => "Paket {$plan->name} berhasil dibuat.",
            'plan' => $this->payload($plan, 0, 0),
        ], 201);
    }

    /** PUT /api/admin/plans/{plan} */
    public function update(Request $request, Plan $plan)
    {
        $validated = $this->validatePlan($request, isCreate: false);

        if ($plan->key === 'starter') {
            if (array_key_exists('is_active', $validated) && !$validated['is_active']) {
                return response()->json([
                    'message' => 'Paket Starter adalah paket gratis bawaan dan tidak bisa dinonaktifkan.',
                    'code' => 'starter_protected',
                ], 422);
            }

            if (!empty($validated['contact_only'])) {
                return response()->json([
                    'message' => 'Paket Starter tidak boleh diubah menjadi khusus hubungi tim.',
                    'code' => 'starter_protected',
                ], 422);
            }
        }

        $data = $this->normalizeData($validated);

        if (!empty($data['is_popular'])) {
            Plan::where('id', '!=', $plan->id)
                ->where('is_popular', true)
                ->update(['is_popular' => false]);
        }

        $plan->update($data);

        $tenantsCount = Tenant::where('plan', $plan->key)->count();
        $invoicesCount = Invoice::where('plan', $plan->key)->count();

        return response()->json([
            'message' => "Paket {$plan->name} berhasil diperbarui.",
            'plan' => $this->payload($plan->fresh(), $tenantsCount, $invoicesCount),
        ]);
    }

    /** DELETE /api/admin/plans/{plan} */
    public function destroy(Plan $plan)
    {
        $tenantsCount = Tenant::where('plan', $plan->key)->count();
        $invoicesCount = Invoice::where('plan', $plan->key)->count();
        $reason = $this->deletableReason($plan, $tenantsCount, $invoicesCount);

        if ($reason !== null) {
            return response()->json([
                'message' => $reason,
                'code' => 'plan_not_deletable',
            ], 422);
        }

        $name = $plan->name;
        $plan->delete();

        return response()->json([
            'message' => "Paket {$name} berhasil dihapus.",
        ]);
    }

    // ---------------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------------

    private function validatePlan(Request $request, bool $isCreate): array
    {
        $rules = [
            'name' => 'required|string|max:120',
            'tagline' => 'nullable|string|max:255',
            'price_monthly' => 'nullable|integer|min:0',
            'price_yearly' => 'nullable|integer|min:0',
            'yearly_discount_percent' => 'nullable|integer|min:0|max:99',
            'qr_limit' => 'nullable|integer|min:1',
            'scan_limit' => 'nullable|integer|min:1',
            'features_enabled' => 'nullable|array',
            'features_enabled.export' => 'sometimes|boolean',
            'features_enabled.logo_branding' => 'sometimes|boolean',
            'features_enabled.api_access' => 'sometimes|boolean',
            'features_enabled.custom_domain' => 'sometimes|boolean',
            'features' => 'nullable|array',
            'features.*' => 'string|max:200',
            'is_popular' => 'sometimes|boolean',
            'contact_only' => 'sometimes|boolean',
            'is_active' => 'sometimes|boolean',
            'sort_order' => 'nullable|integer|min:0|max:999',
        ];

        if ($isCreate) {
            $rules['key'] = [
                'required',
                'string',
                'max:64',
                'regex:/^[a-z0-9]+(?:_[a-z0-9]+)*$/',
                'unique:plans,key',
            ];
        }

        return $request->validate($rules);
    }

    private function normalizeData(array $validated): array
    {
        $contactOnly = (bool) ($validated['contact_only'] ?? false);

        $flags = [];
        foreach (Plan::FEATURE_KEYS as $flag) {
            $flags[$flag] = (bool) ($validated['features_enabled'][$flag] ?? false);
        }

        $features = array_values(array_filter(
            array_map(fn ($line) => trim((string) $line), $validated['features'] ?? []),
            fn ($line) => $line !== ''
        ));

        $priceMonthly = $contactOnly ? null : (int) ($validated['price_monthly'] ?? 0);

        if ($contactOnly) {
            $priceYearly = null;
        } elseif (isset($validated['price_yearly']) && $validated['price_yearly'] !== null) {
            $priceYearly = (int) $validated['price_yearly'];
        } elseif (isset($validated['yearly_discount_percent']) && $priceMonthly > 0) {
            $pct = (int) $validated['yearly_discount_percent'];
            $priceYearly = (int) round($priceMonthly * (100 - $pct) / 100);
        } else {
            $priceYearly = $priceMonthly;
        }

        return [
            'name' => trim($validated['name']),
            'tagline' => isset($validated['tagline']) ? trim((string) $validated['tagline']) : null,
            'price_monthly' => $priceMonthly,
            'price_yearly' => $priceYearly,
            'qr_limit' => $validated['qr_limit'] ?? null,
            'scan_limit' => $validated['scan_limit'] ?? null,
            'features_enabled' => $flags,
            'features' => $features,
            'is_popular' => (bool) ($validated['is_popular'] ?? false),
            'contact_only' => $contactOnly,
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'sort_order' => (int) ($validated['sort_order'] ?? 0),
        ];
    }

    private function deletableReason(Plan $plan, int $tenantsCount, int $invoicesCount): ?string
    {
        if ($plan->key === 'starter') {
            return 'Paket Starter adalah paket gratis bawaan dan tidak bisa dihapus.';
        }

        if ($tenantsCount > 0) {
            return "Masih ada {$tenantsCount} workspace yang memakai paket ini. Pindahkan workspace atau nonaktifkan paket saja.";
        }

        if ($invoicesCount > 0) {
            return "Paket ini tercatat di {$invoicesCount} riwayat invoice. Nonaktifkan paket saja supaya histori tetap utuh.";
        }

        return null;
    }

    private function payload(Plan $plan, int $tenantsCount, int $invoicesCount): array
    {
        $reason = $this->deletableReason($plan, $tenantsCount, $invoicesCount);
        $yearlyRate = $plan->contact_only ? null : ($plan->price_yearly ?? 0);

        return array_merge($plan->toDefinition(), [
            'price_monthly' => $plan->contact_only ? null : ($plan->price_monthly ?? 0),
            'price_yearly' => $yearlyRate,
            'yearly_total' => $yearlyRate !== null ? $yearlyRate * PlanPricing::MONTHS_PER_YEAR : null,
            'qr_limit' => $plan->qr_limit,
            'scan_limit' => $plan->scan_limit,
            'tenants_count' => $tenantsCount,
            'invoices_count' => $invoicesCount,
            'deletable' => $reason === null,
            'deletable_reason' => $reason,
        ]);
    }
}
