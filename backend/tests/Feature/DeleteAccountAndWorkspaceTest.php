<?php

namespace Tests\Feature;

use App\Models\Invoice;
use App\Models\QrCode;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DeleteAccountAndWorkspaceTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_delete_regular_workspace_with_its_users_and_qrs(): void
    {
        $adminTenant = $this->makeTenant(['name' => 'Admin WS']);
        $admin = $this->makeUser($adminTenant, ['is_admin' => true]);

        $targetTenant = $this->makeTenant(['name' => 'Target WS']);
        $customer = $this->makeUser($targetTenant);
        $qr = QrCode::create([
            'user_id' => $customer->id,
            'tenant_id' => $targetTenant->id,
            'title' => 'Menu',
            'target_url' => 'https://example.com',
            'short_code' => 'delws1',
        ]);

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/admin/tenants/{$targetTenant->id}")
            ->assertOk();

        $this->assertNull(Tenant::find($targetTenant->id));
        $this->assertNull(User::find($customer->id));
        $this->assertNull(QrCode::find($qr->id));
    }

    public function test_admin_cannot_delete_workspace_containing_admin(): void
    {
        $adminTenant = $this->makeTenant(['name' => 'Admin WS']);
        $admin = $this->makeUser($adminTenant, ['is_admin' => true]);

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/admin/tenants/{$adminTenant->id}")
            ->assertStatus(422)
            ->assertJsonPath('code', 'tenant_not_deletable');

        $this->assertNotNull(Tenant::find($adminTenant->id));
    }

    public function test_admin_cannot_delete_workspace_with_paid_invoice(): void
    {
        $adminTenant = $this->makeTenant();
        $admin = $this->makeUser($adminTenant, ['is_admin' => true]);

        $targetTenant = $this->makeTenant();
        $customer = $this->makeUser($targetTenant);
        Invoice::create([
            'tenant_id' => $targetTenant->id,
            'user_id' => $customer->id,
            'plan' => 'business_pro',
            'billing_cycle' => 'monthly',
            'amount' => 59000,
            'unique_code' => 12,
            'total_amount' => 59012,
            'status' => Invoice::STATUS_PAID,
        ]);

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/admin/tenants/{$targetTenant->id}")
            ->assertStatus(422)
            ->assertJsonPath('code', 'tenant_not_deletable');

        $this->assertNotNull(Tenant::find($targetTenant->id));
    }

    public function test_user_can_delete_own_account_with_valid_password_and_empty_workspace_is_removed(): void
    {
        $tenant = $this->makeTenant();
        $user = $this->makeUser($tenant);
        $user->createToken('auth_token');

        $this->actingAs($user, 'sanctum')
            ->deleteJson('/api/user', ['password' => 'password123'])
            ->assertOk();

        $this->assertNull(User::find($user->id));
        $this->assertNull(Tenant::find($tenant->id));
    }

    public function test_user_cannot_delete_own_account_with_wrong_password(): void
    {
        $tenant = $this->makeTenant();
        $user = $this->makeUser($tenant);

        $this->actingAs($user, 'sanctum')
            ->deleteJson('/api/user', ['password' => 'salah-banget'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('password');

        $this->assertNotNull(User::find($user->id));
    }

    public function test_last_admin_cannot_self_delete(): void
    {
        $tenant = $this->makeTenant();
        $admin = $this->makeUser($tenant, ['is_admin' => true]);

        $this->actingAs($admin, 'sanctum')
            ->deleteJson('/api/user', ['password' => 'password123'])
            ->assertStatus(422)
            ->assertJsonPath('code', 'last_admin');

        $this->assertNotNull(User::find($admin->id));
    }

    public function test_user_with_paid_invoice_cannot_self_delete(): void
    {
        $tenant = $this->makeTenant();
        $user = $this->makeUser($tenant);
        Invoice::create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'plan' => 'business_pro',
            'billing_cycle' => 'monthly',
            'amount' => 59000,
            'unique_code' => 7,
            'total_amount' => 59007,
            'status' => Invoice::STATUS_PAID,
        ]);

        $this->actingAs($user, 'sanctum')
            ->deleteJson('/api/user', ['password' => 'password123'])
            ->assertStatus(422)
            ->assertJsonPath('code', 'has_paid_invoices');

        $this->assertNotNull(User::find($user->id));
    }
}
