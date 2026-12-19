<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Gate;
use App\Models\Membership;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrganizationMultiTenancyTest extends TestCase
{
    use RefreshDatabase;

    private function createTenantWithOwner(string $slug): array
    {
        $user = User::factory()->create();
        $org = Organization::create([
            'name' => ucfirst($slug),
            'slug' => $slug,
            'status' => 'active',
        ]);
        Membership::create([
            'organization_id' => $org->id,
            'user_id' => $user->id,
            'role' => 'owner',
            'status' => 'active',
        ]);

        return [$user, $org];
    }

    public function test_authorized_member_can_access_their_organization_resources(): void
    {
        [$userA, $orgA] = $this->createTenantWithOwner('org-a');
        $eventA = Event::create([
            'organization_id' => $orgA->id,
            'title' => 'Org A Summit',
            'slug' => 'org-a-summit',
            'start_at' => now()->addDay(),
            'end_at' => now()->addDays(2),
            'capacity' => 100,
        ]);

        Sanctum::actingAs($userA);

        $this->withHeader('X-Organization-Id', (string) $orgA->id)
            ->getJson('/api/v1/events')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $eventA->id);

        $this->withHeader('X-Organization-Id', (string) $orgA->id)
            ->getJson("/api/v1/events/{$eventA->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.title', 'Org A Summit');
    }

    public function test_missing_or_invalid_organization_header_is_rejected(): void
    {
        [$userA] = $this->createTenantWithOwner('org-a');
        Sanctum::actingAs($userA);

        $this->getJson('/api/v1/events')->assertStatus(400);
        $this->withHeader('X-Organization-Id', 'not-a-number')->getJson('/api/v1/events')->assertStatus(400);
        $this->withHeader('X-Organization-Id', '0')->getJson('/api/v1/events')->assertStatus(400);
        $this->withHeader('X-Organization-Id', '-5')->getJson('/api/v1/events')->assertStatus(400);
    }

    public function test_user_cannot_access_foreign_organization_using_header_spoofing(): void
    {
        [$userA, $orgA] = $this->createTenantWithOwner('org-a');
        [, $orgB] = $this->createTenantWithOwner('org-b');

        $eventB = Event::create([
            'organization_id' => $orgB->id,
            'title' => 'Secret Org B Event',
            'slug' => 'secret-org-b-event',
            'start_at' => now()->addDay(),
            'end_at' => now()->addDays(2),
        ]);

        Sanctum::actingAs($userA);

        $this->withHeader('X-Organization-Id', (string) $orgB->id)
            ->getJson('/api/v1/events')
            ->assertStatus(403);

        $this->withHeader('X-Organization-Id', (string) $orgB->id)
            ->postJson('/api/v1/events', [
                'title' => 'Injected Event',
                'start_at' => now()->addDay()->toDateTimeString(),
                'end_at' => now()->addDays(2)->toDateTimeString(),
            ])
            ->assertStatus(403);

        $this->withHeader('X-Organization-Id', '999999')
            ->getJson('/api/v1/events')
            ->assertStatus(403);

        $this->withHeader('X-Organization-Id', (string) $orgA->id)
            ->getJson("/api/v1/events/{$eventB->id}")
            ->assertStatus(404);

        $this->withHeader('X-Organization-Id', (string) $orgA->id)
            ->putJson("/api/v1/events/{$eventB->id}", [
                'title' => 'Hijacked',
                'start_at' => now()->addDay()->toDateTimeString(),
                'end_at' => now()->addDays(2)->toDateTimeString(),
            ])
            ->assertStatus(404);

        $this->withHeader('X-Organization-Id', (string) $orgA->id)
            ->deleteJson("/api/v1/events/{$eventB->id}")
            ->assertStatus(404);

        $this->withHeader('X-Organization-Id', (string) $orgA->id)
            ->getJson("/api/v1/events/{$eventB->id}/stats")
            ->assertStatus(404);

        $this->withHeader('X-Organization-Id', (string) $orgA->id)
            ->postJson("/api/v1/events/{$eventB->id}/form", ['schema_json' => ['fields' => []]])
            ->assertStatus(404);
    }

    public function test_invited_or_suspended_membership_and_suspended_org_are_denied(): void
    {
        $user = User::factory()->create();
        $invitedOrg = Organization::create(['name' => 'Invited Org', 'slug' => 'invited-org', 'status' => 'active']);
        $suspendedMemberOrg = Organization::create(['name' => 'Suspended Member Org', 'slug' => 'susp-mem-org', 'status' => 'active']);
        $suspendedOrg = Organization::create(['name' => 'Suspended Org', 'slug' => 'susp-org', 'status' => 'suspended']);

        Membership::create(['organization_id' => $invitedOrg->id, 'user_id' => $user->id, 'role' => 'admin', 'status' => 'invited']);
        Membership::create(['organization_id' => $suspendedMemberOrg->id, 'user_id' => $user->id, 'role' => 'admin', 'status' => 'suspended']);
        Membership::create(['organization_id' => $suspendedOrg->id, 'user_id' => $user->id, 'role' => 'owner', 'status' => 'active']);

        Sanctum::actingAs($user);

        $this->withHeader('X-Organization-Id', (string) $invitedOrg->id)->getJson('/api/v1/events')->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $suspendedMemberOrg->id)->getJson('/api/v1/events')->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $suspendedOrg->id)->getJson('/api/v1/events')->assertStatus(403);
    }

    public function test_cross_tenant_reference_injection_in_gates_and_devices_is_blocked(): void
    {
        [$userA, $orgA] = $this->createTenantWithOwner('org-a');
        [, $orgB] = $this->createTenantWithOwner('org-b');

        $eventB = Event::create([
            'organization_id' => $orgB->id,
            'title' => 'Org B Event',
            'slug' => 'org-b-event',
            'start_at' => now()->addDay(),
            'end_at' => now()->addDays(2),
        ]);
        $gateB = Gate::create([
            'organization_id' => $orgB->id,
            'event_id' => $eventB->id,
            'name' => 'Org B Gate',
        ]);

        Sanctum::actingAs($userA);

        $this->withHeader('X-Organization-Id', (string) $orgA->id)
            ->postJson('/api/v1/gates', [
                'event_id' => $eventB->id,
                'name' => 'Cross-tenant Gate',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['event_id']);

        $this->withHeader('X-Organization-Id', (string) $orgA->id)
            ->postJson('/api/v1/devices', [
                'gate_id' => $gateB->id,
                'device_label' => 'Cross-tenant Scanner',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['gate_id']);

        $this->withHeader('X-Organization-Id', (string) $orgA->id)
            ->getJson("/api/v1/gates/{$gateB->id}")
            ->assertStatus(404);
    }

    public function test_multi_org_user_switching_context_has_no_stale_data_leakage(): void
    {
        $user = User::factory()->create();
        $org1 = Organization::create(['name' => 'Org One', 'slug' => 'org-one', 'status' => 'active']);
        $org2 = Organization::create(['name' => 'Org Two', 'slug' => 'org-two', 'status' => 'active']);

        Membership::create(['organization_id' => $org1->id, 'user_id' => $user->id, 'role' => 'owner', 'status' => 'active']);
        Membership::create(['organization_id' => $org2->id, 'user_id' => $user->id, 'role' => 'owner', 'status' => 'active']);

        $event1 = Event::create(['organization_id' => $org1->id, 'title' => 'Event Org 1', 'slug' => 'e1', 'start_at' => now()->addDay(), 'end_at' => now()->addDays(2)]);
        $event2 = Event::create(['organization_id' => $org2->id, 'title' => 'Event Org 2', 'slug' => 'e2', 'start_at' => now()->addDay(), 'end_at' => now()->addDays(2)]);

        Sanctum::actingAs($user);

        $this->withHeader('X-Organization-Id', (string) $org1->id)
            ->getJson('/api/v1/events')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $event1->id);

        $this->withHeader('X-Organization-Id', (string) $org2->id)
            ->getJson('/api/v1/events')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $event2->id);
    }

    public function test_organization_endpoints_enforce_membership_and_role(): void
    {
        [$owner, $orgA] = $this->createTenantWithOwner('org-a');
        [$stranger, $orgB] = $this->createTenantWithOwner('org-b');

        $member = User::factory()->create();
        Membership::create([
            'organization_id' => $orgA->id,
            'user_id' => $member->id,
            'role' => 'participant',
            'status' => 'active',
        ]);

        $admin = User::factory()->create();
        Membership::create([
            'organization_id' => $orgA->id,
            'user_id' => $admin->id,
            'role' => 'admin',
            'status' => 'active',
        ]);

        $manager = User::factory()->create();
        Membership::create([
            'organization_id' => $orgA->id,
            'user_id' => $manager->id,
            'role' => 'event_manager',
            'status' => 'active',
        ]);

        $checker = User::factory()->create();
        Membership::create([
            'organization_id' => $orgA->id,
            'user_id' => $checker->id,
            'role' => 'checkin_staff',
            'status' => 'active',
        ]);

        Sanctum::actingAs($owner);
        $this->getJson('/api/v1/organizations')->assertStatus(200)->assertJsonCount(1, 'data');
        $this->getJson("/api/v1/organizations/{$orgB->id}")->assertStatus(403);

        Sanctum::actingAs($member);
        $this->getJson("/api/v1/organizations/{$orgA->id}")->assertStatus(200);
        $this->putJson("/api/v1/organizations/{$orgA->id}", ['name' => 'Renamed'])->assertStatus(403);
        $this->deleteJson("/api/v1/organizations/{$orgA->id}")->assertStatus(403);

        foreach ([$admin, $manager, $checker, $stranger] as $nonOwner) {
            Sanctum::actingAs($nonOwner);
            $this->deleteJson("/api/v1/organizations/{$orgA->id}")->assertStatus(403);
        }

        Sanctum::actingAs($stranger);
        $this->putJson("/api/v1/organizations/{$orgA->id}", ['name' => 'Hacked'])->assertStatus(403);

        // Only owner can delete organization
        Sanctum::actingAs($owner);
        $this->deleteJson("/api/v1/organizations/{$orgA->id}")->assertStatus(200);
        $this->assertDatabaseMissing('organizations', ['id' => $orgA->id]);
    }
}
