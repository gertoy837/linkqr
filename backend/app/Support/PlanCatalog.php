<?php

namespace App\Support;

use App\Models\Plan;
use Illuminate\Support\Facades\Schema;

/**
 * Sumber kebenaran katalog paket di runtime.
 *
 * Membaca dari tabel `plans` sehingga admin dapat menambah/mengubah paket
 * langsung dari Console Admin. Jika tabel belum tersedia (mis. saat proses
 * migrasi awal), otomatis jatuh kembali ke `config/plans.php`.
 */
class PlanCatalog
{
    /**
     * @return array<string, array<string, mixed>>
     */
    public static function all(bool $onlyActive = false): array
    {
        try {
            if (Schema::hasTable('plans')) {
                $query = Plan::query()->orderBy('sort_order')->orderBy('id');

                if ($onlyActive) {
                    $query->where('is_active', true);
                }

                $rows = $query->get();

                if ($rows->isNotEmpty() || $onlyActive) {
                    $result = [];
                    foreach ($rows as $plan) {
                        $result[$plan->key] = $plan->toDefinition();
                    }

                    return $result;
                }
            }
        } catch (\Throwable) {
            // Fallback ke config/plans.php bila DB belum siap.
        }

        return config('plans', []);
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function get(string $key): ?array
    {
        $all = self::all();

        return $all[$key] ?? null;
    }

    /**
     * @return array<int, string>
     */
    public static function keys(bool $onlyActive = false): array
    {
        return array_keys(self::all($onlyActive));
    }
}
