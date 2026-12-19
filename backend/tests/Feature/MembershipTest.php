<?php

namespace Tests\Feature;

use App\Models\Membership;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MembershipTest extends TestCase
{
    use RefreshDatabase;

    private function createOrgWithOwner(): array
    {
        $owner = User::factory()->create();
        $org = Organization::create(['name' => 'Member Org', 'slug' => 'member-org-'.uniqid(), 'status' => 'active']);
        $ownerMembership = Membership::create([
            'organization_id' => $org->id,
            'user_id' => $owner->id,
            'role' => 'owner',
            'status' => 'active',
        ]);

        return [$org, $owner, $ownerMembership];
    }

    public function test_owner_and_admin_can_list_add_update_and_remove_memberships(): void
    {
        [$org, $owner] = $this->createOrgWithOwner();
        $candidate = User::factory()->create(['name' => 'Jane Staff', 'email' => 'jane@example.com']);

        Sanctum::actingAs($owner);

        // Add as checkin_staff
        $createRes = $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson('/api/v1/memberships', [
                'email' => 'jane@example.com',
                'role' => 'checkin_staff',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.role', 'checkin_staff')
            ->assertJsonPath('data.user.email', 'jane@example.com');

        $membershipId = $createRes->json('data.id');

        // Duplicate membership rejected
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson('/api/v1/memberships', [
                'email' => 'jane@example.com',
                'role' => 'admin',
            ])
            ->assertStatus(422);

        // Filter and search
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson('/api/v1/memberships?role=checkin_staff&search=Jane')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');

        // Promote to admin
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->patchJson("/api/v1/memberships/{$membershipId}", [
                'role' => 'admin',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.role', 'admin');

        // Remove member
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->deleteJson("/api/v1/memberships/{$membershipId}")
            ->assertStatus(200);

        $this->assertDatabaseMissing('memberships', ['id' => $membershipId]);
    }

    public function test_last_active_owner_cannot_be_demoted_suspended_or_removed(): void
    {
        [$org, $owner, $ownerMembership] = $this->createOrgWithOwner();

        Sanctum::actingAs($owner);

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->patchJson("/api/v1/memberships/{$ownerMembership->id}", ['role' => 'admin'])
            ->assertStatus(422);

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->patchJson("/api/v1/memberships/{$ownerMembership->id}", ['status' => 'suspended'])
            ->assertStatus(422);

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->deleteJson("/api/v1/memberships/{$ownerMembership->id}")
            ->assertStatus(422);
    }

    public function test_admin_cannot_modify_owner_and_non_admins_cannot_manage_members(): void
    {
        [$org, , $ownerMembership] = $this->createOrgWithOwner();

        $admin = User::factory()->create();
        Membership::create(['organization_id' => $org->id, 'user_id' => $admin->id, 'role' => 'admin', 'status' => 'active']);

        $staff = User::factory()->create();
        $staffMembership = Membership::create(['organization_id' => $org->id, 'user_id' => $staff->id, 'role' => 'checkin_staff', 'status' => 'active']);

        $otherOrg = Organization::create(['name' => 'Other Org', 'slug' => 'other-org-'.uniqid(), 'status' => 'active']);
        $otherUser = User::factory()->create();
        $foreignMembership = Membership::create(['organization_id' => $otherOrg->id, 'user_id' => $otherUser->id, 'role' => 'participant', 'status' => 'active']);

        Sanctum::actingAs($admin);
        // Admin cannot modify owner or promote to owner or touch foreign org membership
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->patchJson("/api/v1/memberships/{$ownerMembership->id}", ['role' => 'participant'])
            ->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->patchJson("/api/v1/memberships/{$staffMembership->id}", ['role' => 'owner'])
            ->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->patchJson("/api/v1/memberships/{$foreignMembership->id}", ['role' => 'admin'])
            ->assertStatus(403);

        // Staff cannot list or manage memberships
        Sanctum::actingAs($staff);
        $this->withHeader('X-Organization-Id', (string) $org->id)->getJson('/api/v1/memberships')->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)->postJson('/api/v1/memberships', ['email' => $otherUser->email, 'role' => 'participant'])->assertStatus(403);
    }
}
