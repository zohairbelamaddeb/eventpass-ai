<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventCheckerAssignment;
use App\Models\Membership;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EventAndRolePermissionsTest extends TestCase
{
    use RefreshDatabase;

    private function createMemberWithRole(Organization $org, string $role): User
    {
        $user = User::factory()->create();
        Membership::create([
            'organization_id' => $org->id,
            'user_id' => $user->id,
            'role' => $role,
            'status' => 'active',
        ]);

        return $user;
    }

    public function test_event_manager_admin_and_owner_can_manage_events_forms_gates_and_stats(): void
    {
        $org = Organization::create(['name' => 'Tech Org', 'slug' => 'tech-org', 'status' => 'active']);
        $manager = $this->createMemberWithRole($org, 'event_manager');

        Sanctum::actingAs($manager);

        $createResponse = $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson('/api/v1/events', [
                'title' => 'AI Conf 2026',
                'description' => 'Conference description',
                'start_at' => now()->addDays(5)->toDateTimeString(),
                'end_at' => now()->addDays(6)->toDateTimeString(),
                'capacity' => 250,
                'status' => 'published',
                'visibility' => true,
            ]);

        $createResponse->assertStatus(201)
            ->assertJsonPath('data.title', 'AI Conf 2026')
            ->assertJsonPath('data.capacity', 250);

        $eventId = $createResponse->json('data.id');

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson("/api/v1/events/{$eventId}")
            ->assertStatus(200)
            ->assertJsonPath('data.id', $eventId);

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->putJson("/api/v1/events/{$eventId}", [
                'title' => 'AI Conf 2026 Updated',
                'start_at' => now()->addDays(5)->toDateTimeString(),
                'end_at' => now()->addDays(6)->toDateTimeString(),
                'capacity' => 300,
                'status' => 'published',
                'visibility' => true,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.title', 'AI Conf 2026 Updated');

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/events/{$eventId}/form", [
                'schema_json' => ['fields' => [['name' => 'company', 'type' => 'text', 'required' => true]]],
            ])
            ->assertStatus(201);

        $this->getJson("/api/v1/events/{$eventId}/form")
            ->assertStatus(200)
            ->assertJsonPath('event_id', $eventId)
            ->assertJsonMissingPath('organization_id');

        $gateResponse = $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson('/api/v1/gates', [
                'event_id' => $eventId,
                'name' => 'Main Entrance',
            ])
            ->assertStatus(201);

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson('/api/v1/devices', [
                'gate_id' => $gateResponse->json('data.id'),
                'device_label' => 'Scanner 01',
            ])
            ->assertStatus(201);

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson("/api/v1/events/{$eventId}/stats")
            ->assertStatus(200)
            ->assertJsonPath('data.event_title', 'AI Conf 2026 Updated');

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->deleteJson("/api/v1/events/{$eventId}")
            ->assertStatus(200);
    }

    public function test_checkin_staff_and_participant_roles_have_restricted_permissions(): void
    {
        $org = Organization::create(['name' => 'Role Org', 'slug' => 'role-org', 'status' => 'active']);
        $event = Event::create([
            'organization_id' => $org->id,
            'title' => 'Restricted Event',
            'slug' => 'restricted-event',
            'start_at' => now()->addDays(2),
            'end_at' => now()->addDays(3),
            'capacity' => 50,
            'status' => 'published',
        ]);

        $checkinStaff = $this->createMemberWithRole($org, 'checkin_staff');
        EventCheckerAssignment::create([
            'organization_id' => $org->id,
            'event_id' => $event->id,
            'user_id' => $checkinStaff->id,
        ]);
        $participant = $this->createMemberWithRole($org, 'participant');

        $payload = [
            'title' => 'Unauthorized Event',
            'start_at' => now()->addDays(2)->toDateTimeString(),
            'end_at' => now()->addDays(3)->toDateTimeString(),
        ];

        Sanctum::actingAs($checkinStaff);
        $this->withHeader('X-Organization-Id', (string) $org->id)->getJson('/api/v1/events')->assertStatus(200);
        $this->withHeader('X-Organization-Id', (string) $org->id)->getJson('/api/v1/gates')->assertStatus(200);
        $this->withHeader('X-Organization-Id', (string) $org->id)->postJson('/api/v1/events', $payload)->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)->putJson("/api/v1/events/{$event->id}", $payload)->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)->deleteJson("/api/v1/events/{$event->id}")->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)->postJson("/api/v1/events/{$event->id}/form", ['schema_json' => ['fields' => []]])->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)->postJson('/api/v1/gates', ['event_id' => $event->id, 'name' => 'Gate'])->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)->postJson('/api/v1/devices', ['device_label' => 'Dev'])->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)->getJson("/api/v1/events/{$event->id}/stats")->assertStatus(403);

        Sanctum::actingAs($participant);
        $this->withHeader('X-Organization-Id', (string) $org->id)->getJson('/api/v1/events')->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)->postJson('/api/v1/events', $payload)->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)->putJson("/api/v1/events/{$event->id}", $payload)->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)->deleteJson("/api/v1/events/{$event->id}")->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)->getJson('/api/v1/gates')->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)->postJson("/api/v1/events/{$event->id}/check-in", ['token' => 'abc'])->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)->getJson("/api/v1/events/{$event->id}/stats")->assertStatus(403);
    }

    public function test_event_creation_validates_dates_and_capacity(): void
    {
        $org = Organization::create(['name' => 'Val Org', 'slug' => 'val-org', 'status' => 'active']);
        $owner = $this->createMemberWithRole($org, 'owner');
        Sanctum::actingAs($owner);

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson('/api/v1/events', [
                'title' => 'Invalid Dates Event',
                'start_at' => now()->addDays(5)->toDateTimeString(),
                'end_at' => now()->addDays(2)->toDateTimeString(),
                'capacity' => 0,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['end_at', 'capacity']);
    }
}
