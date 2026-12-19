<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Membership;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_register_with_initial_organization_and_receive_token(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Alice Organizer',
            'email' => 'alice@eventpass.test',
            'password' => 'SecretPass123!',
            'organization_name' => 'EventPass Corp',
            'organization_slug' => 'eventpass-corp',
        ]);

        $response->assertStatus(201)
            ->assertJsonStructure([
                'message',
                'access_token',
                'token_type',
                'user' => ['id', 'name', 'email'],
                'organization' => ['id', 'name', 'slug', 'status'],
            ]);

        $this->assertDatabaseHas('users', ['email' => 'alice@eventpass.test']);
        $this->assertDatabaseHas('organizations', ['slug' => 'eventpass-corp', 'status' => 'active']);
        $this->assertDatabaseHas('memberships', [
            'user_id' => $response->json('user.id'),
            'organization_id' => $response->json('organization.id'),
            'role' => 'owner',
            'status' => 'active',
        ]);
    }

    public function test_register_fails_with_duplicate_email_or_organization_slug(): void
    {
        $this->postJson('/api/v1/auth/register', [
            'name' => 'First User',
            'email' => 'dup@eventpass.test',
            'password' => 'SecretPass123!',
            'organization_name' => 'Org One',
            'organization_slug' => 'org-one',
        ])->assertStatus(201);

        $this->postJson('/api/v1/auth/register', [
            'name' => 'Second User',
            'email' => 'dup@eventpass.test',
            'password' => 'SecretPass123!',
            'organization_name' => 'Org Two',
            'organization_slug' => 'org-two',
        ])->assertStatus(422)->assertJsonValidationErrors(['email']);

        $this->postJson('/api/v1/auth/register', [
            'name' => 'Third User',
            'email' => 'third@eventpass.test',
            'password' => 'SecretPass123!',
            'organization_name' => 'Org Duplicate',
            'organization_slug' => 'org-one',
        ])->assertStatus(422)->assertJsonValidationErrors(['organization_slug']);
    }

    public function test_participant_can_register_without_organization_and_later_create_organization(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Samira Participant',
            'email' => 'samira@eventpass.test',
            'password' => 'SecretPass123!',
            'account_purpose' => 'participant',
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('user.email', 'samira@eventpass.test')
            ->assertJsonPath('organization', null)
            ->assertJsonCount(0, 'organizations');

        $this->assertDatabaseHas('users', ['email' => 'samira@eventpass.test']);
        $this->assertDatabaseCount('organizations', 0);
        $this->assertDatabaseCount('memberships', 0);

        $token = $response->json('access_token');

        // Organizer registration accepts an organization name and generates its slug.
        $organizerResponse = $this->postJson('/api/v1/auth/register', [
            'name' => 'Partial',
            'email' => 'partial@eventpass.test',
            'password' => 'SecretPass123!',
            'account_purpose' => 'organizer',
            'organization_name' => 'Only Name',
        ]);

        $organizerResponse->assertStatus(201)
            ->assertJsonPath('organization.name', 'Only Name')
            ->assertJsonPath('organization.slug', 'only-name-'.$organizerResponse->json('user.id'));

        // Participant upgrades later to Organizer by creating an organization with the same account
        $orgRes = $this->withToken($token)
            ->postJson('/api/v1/organizations', [
                'name' => 'Samira Events',
                'slug' => 'samira-events',
            ]);

        $orgRes->assertStatus(201)
            ->assertJsonPath('data.slug', 'samira-events')
            ->assertJsonPath('data.role', 'owner')
            ->assertJsonPath('data.membership_status', 'active');

        $this->withToken($token)
            ->getJson('/api/v1/user')
            ->assertStatus(200)
            ->assertJsonCount(1, 'organizations')
            ->assertJsonPath('organizations.0.role', 'owner');
    }

    public function test_login_and_user_profile_consistently_exclude_inactive_memberships_and_orgs(): void
    {
        $user = User::factory()->create([
            'email' => 'multi@eventpass.test',
            'password' => Hash::make('SecretPass123!'),
        ]);

        $activeOrg = Organization::create(['name' => 'Active Org', 'slug' => 'active-org', 'status' => 'active']);
        $invitedOrg = Organization::create(['name' => 'Invited Org', 'slug' => 'invited-org', 'status' => 'active']);
        $suspendedMemberOrg = Organization::create(['name' => 'Susp Member Org', 'slug' => 'susp-mem-org', 'status' => 'active']);
        $suspendedOrg = Organization::create(['name' => 'Suspended Org', 'slug' => 'susp-org', 'status' => 'suspended']);

        Membership::create(['organization_id' => $activeOrg->id, 'user_id' => $user->id, 'role' => 'admin', 'status' => 'active']);
        Membership::create(['organization_id' => $invitedOrg->id, 'user_id' => $user->id, 'role' => 'owner', 'status' => 'invited']);
        Membership::create(['organization_id' => $suspendedMemberOrg->id, 'user_id' => $user->id, 'role' => 'owner', 'status' => 'suspended']);
        Membership::create(['organization_id' => $suspendedOrg->id, 'user_id' => $user->id, 'role' => 'owner', 'status' => 'active']);

        $loginRes = $this->postJson('/api/v1/auth/login', [
            'email' => 'multi@eventpass.test',
            'password' => 'SecretPass123!',
        ])->assertStatus(200)
            ->assertJsonCount(1, 'organizations')
            ->assertJsonPath('organizations.0.id', $activeOrg->id);

        $token = $loginRes->json('access_token');

        $this->withToken($token)
            ->getJson('/api/v1/user')
            ->assertStatus(200)
            ->assertJsonCount(1, 'organizations')
            ->assertJsonPath('organizations.0.id', $activeOrg->id)
            ->assertJsonPath('organizations.0.role', 'admin');
    }

    public function test_user_can_login_and_logout_and_token_is_revoked(): void
    {
        $user = User::factory()->create([
            'email' => 'bob@eventpass.test',
            'password' => Hash::make('SecretPass123!'),
        ]);
        $org = Organization::create([
            'name' => 'Bob Org',
            'slug' => 'bob-org',
            'status' => 'active',
        ]);
        Membership::create([
            'organization_id' => $org->id,
            'user_id' => $user->id,
            'role' => 'owner',
            'status' => 'active',
        ]);

        // Bad password rejected
        $this->postJson('/api/v1/auth/login', [
            'email' => 'bob@eventpass.test',
            'password' => 'wrong-password',
        ])->assertStatus(422);

        // Valid login
        $loginResponse = $this->postJson('/api/v1/auth/login', [
            'email' => 'bob@eventpass.test',
            'password' => 'SecretPass123!',
        ]);

        $loginResponse->assertStatus(200)
            ->assertJsonStructure(['access_token', 'token_type', 'user', 'organizations']);

        $token = $loginResponse->json('access_token');

        // Token grants access to /api/v1/user
        $this->withToken($token)
            ->getJson('/api/v1/user')
            ->assertStatus(200)
            ->assertJsonPath('user.email', 'bob@eventpass.test');

        // Logout revokes token
        $this->withToken($token)
            ->postJson('/api/v1/auth/logout')
            ->assertStatus(200);

        $this->assertDatabaseCount('personal_access_tokens', 0);

        Auth::forgetGuards();

        $this->withToken($token)
            ->getJson('/api/v1/user')
            ->assertStatus(401);
    }

    public function test_unauthenticated_requests_are_rejected_across_protected_endpoints(): void
    {
        $org = Organization::create(['name' => 'Public Org', 'slug' => 'public-org', 'status' => 'active']);
        $event = Event::create([
            'organization_id' => $org->id,
            'title' => 'Sample Event',
            'slug' => 'sample-event',
            'start_at' => now()->addDay(),
            'end_at' => now()->addDays(2),
        ]);

        $this->getJson('/api/v1/user')->assertStatus(401);
        $this->postJson('/api/v1/auth/logout')->assertStatus(401);
        $this->getJson('/api/v1/organizations')->assertStatus(401);
        $this->getJson('/api/v1/events', ['X-Organization-Id' => $org->id])->assertStatus(401);
        $this->postJson('/api/v1/events', [], ['X-Organization-Id' => $org->id])->assertStatus(401);
        $this->postJson("/api/v1/events/{$event->id}/check-in", [], ['X-Organization-Id' => $org->id])->assertStatus(401);
        $this->postJson("/api/v1/events/{$event->id}/form", [], ['X-Organization-Id' => $org->id])->assertStatus(401);
        $this->postJson('/api/v1/tickets/1/revoke', [], ['X-Organization-Id' => $org->id])->assertStatus(401);
        $this->getJson('/api/v1/gates', ['X-Organization-Id' => $org->id])->assertStatus(401);
        $this->postJson('/api/v1/devices', [], ['X-Organization-Id' => $org->id])->assertStatus(401);
        $this->getJson("/api/v1/events/{$event->id}/stats", ['X-Organization-Id' => $org->id])->assertStatus(401);
    }
}
