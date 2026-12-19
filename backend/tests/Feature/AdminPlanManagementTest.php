<?php

namespace Tests\Feature;

use App\Models\Plan;
use App\Support\PlanPricing;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminPlanManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_list_default_seeded_plans(): void
    {
        $adminTenant = $this->makeTenant();
        $admin = $this->makeUser($adminTenant, ['is_admin' => true]);

        $res = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/admin/plans')
            ->assertOk();

        $keys = collect($res->json('plans'))->pluck('key')->all();
        $this->assertSame(['starter', 'business_pro', 'enterprise'], $keys);
    }

    public function test_non_admin_cannot_access_admin_plans(): void
    {
        $tenant = $this->makeTenant();
        $user = $this->makeUser($tenant);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/admin/plans')
            ->assertStatus(403);
    }

    public function test_admin_can_create_plan_and_customer_can_see_it_and_create_invoice(): void
    {
        $adminTenant = $this->makeTenant();
        $admin = $this->makeUser($adminTenant, ['is_admin' => true]);

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/admin/plans', [
                'key' => 'agency_pro',
                'name' => 'Agency Pro',
                'tagline' => 'Untuk agensi digital',
                'price_monthly' => 149000,
                'price_yearly' => 119000,
                'qr_limit' => null,
                'scan_limit' => null,
                'features_enabled' => [
                    'export' => true,
                    'logo_branding' => true,
                    'api_access' => true,
                    'custom_domain' => false,
                ],
                'features' => ['Unlimited QR', 'API Developer'],
                'is_popular' => false,
                'contact_only' => false,
                'is_active' => true,
                'sort_order' => 3,
            ])
            ->assertCreated()
            ->assertJsonPath('plan.key', 'agency_pro')
            ->assertJsonPath('plan.yearly_total', 119000 * 12);

        $this->assertSame(119000 * 12, PlanPricing::chargeAmount('agency_pro', 'yearly'));

        $customerTenant = $this->makeTenant();
        $customer = $this->makeUser($customerTenant);

        $catalogueKeys = collect(
            $this->actingAs($customer, 'sanctum')->getJson('/api/plan')->assertOk()->json('plans')
        )->pluck('key')->all();

        $this->assertContains('agency_pro', $catalogueKeys);
    }

    public function test_admin_can_update_plan_price_and_limits_immediately(): void
    {
        $adminTenant = $this->makeTenant();
        $admin = $this->makeUser($adminTenant, ['is_admin' => true]);

        $pro = Plan::where('key', 'business_pro')->firstOrFail();

        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/admin/plans/{$pro->id}", [
                'name' => 'Business Pro Plus',
                'tagline' => 'Untuk bisnis berkembang',
                'price_monthly' => 79000,
                'price_yearly' => 65000,
                'qr_limit' => 50,
                'scan_limit' => null,
                'features_enabled' => [
                    'export' => true,
                    'logo_branding' => true,
                    'api_access' => false,
                    'custom_domain' => false,
                ],
                'features' => ['50 QR Code Dinamis'],
                'is_popular' => true,
                'contact_only' => false,
                'is_active' => true,
                'sort_order' => 1,
            ])
            ->assertOk()
            ->assertJsonPath('plan.name', 'Business Pro Plus');

        $this->assertSame(79000, PlanPricing::chargeAmount('business_pro', 'monthly'));
        $this->assertSame(65000 * 12, PlanPricing::chargeAmount('business_pro', 'yearly'));
    }

    public function test_starter_plan_cannot_be_deleted_or_deactivated(): void
    {
        $adminTenant = $this->makeTenant();
        $admin = $this->makeUser($adminTenant, ['is_admin' => true]);

        $starter = Plan::where('key', 'starter')->firstOrFail();

        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/admin/plans/{$starter->id}", [
                'name' => 'Starter',
                'is_active' => false,
            ])
            ->assertStatus(422)
            ->assertJsonPath('code', 'starter_protected');

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/admin/plans/{$starter->id}")
            ->assertStatus(422)
            ->assertJsonPath('code', 'plan_not_deletable');
    }

    public function test_admin_can_delete_unused_custom_plan_but_not_used_plan(): void
    {
        $adminTenant = $this->makeTenant();
        $admin = $this->makeUser($adminTenant, ['is_admin' => true]);

        $custom = Plan::create([
            'key' => 'temp_plan',
            'name' => 'Temp Plan',
            'price_monthly' => 10000,
            'price_yearly' => 8000,
            'is_active' => true,
            'sort_order' => 9,
        ]);

        // Dipakai tenant -> tidak boleh dihapus
        $usedTenant = $this->makeTenant(['plan' => 'temp_plan']);

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/admin/plans/{$custom->id}")
            ->assertStatus(422)
            ->assertJsonPath('code', 'plan_not_deletable');

        // Pindahkan tenant ke starter -> boleh dihapus
        $usedTenant->update(['plan' => 'starter']);

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/admin/plans/{$custom->id}")
            ->assertOk();

        $this->assertNull(Plan::find($custom->id));
    }

    public function test_yearly_discount_percent_is_computed_and_returned(): void
    {
        $adminTenant = $this->makeTenant();
        $admin = $this->makeUser($adminTenant, ['is_admin' => true]);

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/admin/plans', [
                'key' => 'promo_30',
                'name' => 'Promo 30',
                'price_monthly' => 100000,
                'yearly_discount_percent' => 30,
                'is_active' => true,
            ])
            ->assertCreated()
            ->assertJsonPath('plan.price_yearly', 70000)
            ->assertJsonPath('plan.yearly_discount_percent', 30)
            ->assertJsonPath('plan.yearly_total', 840000);

        $customer = $this->makeUser($this->makeTenant());
        $plans = collect(
            $this->actingAs($customer, 'sanctum')->getJson('/api/plan')->assertOk()->json('plans')
        );
        $promo = $plans->firstWhere('key', 'promo_30');
        $this->assertSame(30, $promo['yearly_discount_percent']);

        // Endpoint publik /api/plans juga langsung menampilkan perubahan tanpa login
        $publicPlans = collect($this->getJson('/api/plans')->assertOk()->json('plans'));
        $publicPromo = $publicPlans->firstWhere('key', 'promo_30');
        $this->assertNotNull($publicPromo);
        $this->assertSame(70000, $publicPromo['price']['yearly']);
        $this->assertSame(30, $publicPromo['yearly_discount_percent']);
    }
}
