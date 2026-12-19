<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('plans', function (Blueprint $table) {
            $table->id();
            $table->string('key', 64)->unique();
            $table->string('name', 120);
            $table->string('tagline', 255)->nullable();
            $table->unsignedBigInteger('price_monthly')->nullable();
            $table->unsignedBigInteger('price_yearly')->nullable();
            $table->unsignedInteger('qr_limit')->nullable();
            $table->unsignedInteger('scan_limit')->nullable();
            $table->json('features_enabled')->nullable();
            $table->json('features')->nullable();
            $table->boolean('is_popular')->default(false);
            $table->boolean('contact_only')->default(false);
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        // Seed paket bawaan dari config/plans.php supaya database produksi &
        // test langsung memiliki definisi paket yang sama tanpa breaking change.
        $defaults = config('plans', []);
        $now = now();
        $order = 0;

        foreach ($defaults as $key => $def) {
            DB::table('plans')->insert([
                'key' => $key,
                'name' => $def['name'] ?? ucfirst((string) $key),
                'tagline' => $def['tagline'] ?? null,
                'price_monthly' => $def['price']['monthly'] ?? null,
                'price_yearly' => $def['price']['yearly'] ?? null,
                'qr_limit' => $def['limits']['qr_codes'] ?? null,
                'scan_limit' => $def['limits']['scans_per_month'] ?? null,
                'features_enabled' => json_encode($def['features_enabled'] ?? []),
                'features' => json_encode(array_values($def['features'] ?? [])),
                'is_popular' => !empty($def['popular']),
                'contact_only' => !empty($def['contact_only']),
                'is_active' => true,
                'sort_order' => $order++,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('plans');
    }
};
