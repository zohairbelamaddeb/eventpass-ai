<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Gate;
use App\Models\Membership;
use App\Models\Organization;
use App\Models\RegistrationForm;
use App\Models\ScannerDevice;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrganizerEndpointsTest extends TestCase
{
    use RefreshDatabase;

    private function createOrgWithRole(string $role = 'owner'): array
    {
        $org = Organization::create(['name' => 'Suite Org', 'slug' => 'suite-org-'.uniqid(), 'status' => 'active']);
        $user = User::factory()->create();
        Membership::create([
            'organization_id' => $org->id,
            'user_id' => $user->id,
            'role' => $role,
            'status' => 'active',
        ]);

        return [$org, $user];
    }

    public function test_event_filters_partial_patch_and_draft_form_management_work(): void
    {
        [$org, $owner] = $this->createOrgWithRole('owner');
        $draftEvent = Event::create([
            'organization_id' => $org->id,
            'title' => 'Draft Workshop',
            'slug' => 'draft-workshop-'.uniqid(),
            'start_at' => now()->addDays(2),
            'end_at' => now()->addDays(3),
            'status' => 'draft',
            'visibility' => true,
        ]);
        Event::create([
            'organization_id' => $org->id,
            'title' => 'Published Summit',
            'slug' => 'published-summit-'.uniqid(),
            'start_at' => now()->addDays(4),
            'end_at' => now()->addDays(5),
            'status' => 'published',
            'visibility' => true,
        ]);

        RegistrationForm::create([
            'organization_id' => $org->id,
            'event_id' => $draftEvent->id,
            'schema_json' => ['fields' => [['name' => 'role', 'type' => 'text', 'required' => true]]],
            'version' => '1.0',
        ]);

        Sanctum::actingAs($owner);

        // Filter & search events
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson('/api/v1/events?status=published&search=Summit')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Published Summit');

        // Partial PATCH updates title only without requiring start_at/end_at
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->patchJson("/api/v1/events/{$draftEvent->id}", ['title' => 'Draft Workshop v2'])
            ->assertStatus(200)
            ->assertJsonPath('data.title', 'Draft Workshop v2');

        // Organizer can manage draft event's form while public route stays blocked
        $this->getJson("/api/v1/events/{$draftEvent->id}/form")->assertStatus(403);
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson("/api/v1/events/{$draftEvent->id}/form/manage")
            ->assertStatus(200)
            ->assertJsonPath('data.event_id', $draftEvent->id);
    }

    public function test_public_events_endpoints_expose_only_open_events_without_sensitive_data(): void
    {
        [$org] = $this->createOrgWithRole('owner');
        $openEvent = Event::create([
            'organization_id' => $org->id,
            'title' => 'Open Expo',
            'slug' => 'open-expo-'.uniqid(),
            'start_at' => now()->addDays(2),
            'end_at' => now()->addDays(3),
            'capacity' => 50,
            'status' => 'published',
            'visibility' => true,
        ]);
        $hiddenEvent = Event::create([
            'organization_id' => $org->id,
            'title' => 'Hidden Expo',
            'slug' => 'hidden-expo-'.uniqid(),
            'start_at' => now()->addDays(2),
            'end_at' => now()->addDays(3),
            'status' => 'published',
            'visibility' => false,
        ]);

        $this->getJson('/api/v1/public/events')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $openEvent->id)
            ->assertJsonPath('data.0.remaining_capacity', 50)
            ->assertJsonMissingPath('data.0.organization_id');

        $this->getJson("/api/v1/public/events/{$openEvent->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.remaining_capacity', 50);

        $this->getJson("/api/v1/public/events/{$hiddenEvent->id}")->assertStatus(403);
    }

    public function test_organizer_can_list_registrations_participants_tickets_cancel_and_view_checkin_history(): void
    {
        [$org, $owner] = $this->createOrgWithRole('owner');
        $event = Event::create([
            'organization_id' => $org->id,
            'title' => 'Managed Event',
            'slug' => 'managed-event-'.uniqid(),
            'start_at' => now()->addDay(),
            'end_at' => now()->addDays(2),
            'capacity' => 1,
            'status' => 'published',
            'visibility' => true,
        ]);

        $gate = Gate::create(['organization_id' => $org->id, 'event_id' => $event->id, 'name' => 'Gate 1']);
        $device = ScannerDevice::create([
            'organization_id' => $org->id,
            'gate_id' => $gate->id,
            'device_label' => 'Scanner A',
            'status' => 'active',
        ]);

        Sanctum::actingAs(User::factory()->create(['email' => 'claire@example.com']));
        $regRes = $this->postJson("/api/v1/events/{$event->id}/register", [
            'name' => 'Claire Participant',
            'email' => 'claire@example.com',
        ])->assertStatus(201);

        $rawToken = $regRes->json('data.ticket_token');
        $registrationId = $regRes->json('data.registration.id');

        Sanctum::actingAs($owner);

        // Organizer lists registrations, participants, tickets (without token_hash)
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson("/api/v1/events/{$event->id}/registrations?search=Claire")
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.participant.email', 'claire@example.com');

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson('/api/v1/participants?search=Claire')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson("/api/v1/events/{$event->id}/tickets?status=valid")
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonMissingPath('data.0.token_hash');

        // Disabled device cannot scan
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->patchJson("/api/v1/devices/{$device->id}", ['status' => 'disabled'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'disabled');

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/events/{$event->id}/check-in", [
                'token' => $rawToken,
                'gate_id' => $gate->id,
                'device_id' => $device->id,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['device_id']);

        // Re-enable device and scan
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->patchJson("/api/v1/devices/{$device->id}", ['status' => 'active'])
            ->assertStatus(200);

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/events/{$event->id}/check-in", [
                'token' => $rawToken,
                'gate_id' => $gate->id,
                'device_id' => $device->id,
            ])
            ->assertStatus(200);

        // Check-in history
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson("/api/v1/events/{$event->id}/check-ins?result=true")
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.participant.name', 'Claire Participant');

        // Cancel second registration & free capacity
        $event->update(['capacity' => 2]);
        Sanctum::actingAs(User::factory()->create(['email' => 'david@example.com']));
        $reg2 = $this->postJson("/api/v1/events/{$event->id}/register", [
            'name' => 'David Guest',
            'email' => 'david@example.com',
        ])->assertStatus(201);
        $reg2Id = $reg2->json('data.registration.id');
        $rawToken2 = $reg2->json('data.ticket_token');

        Sanctum::actingAs($owner);
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/registrations/{$reg2Id}/cancel")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'cancelled')
            ->assertJsonPath('data.ticket.status', 'revoked');

        // Cancelled registration's ticket is revoked
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/events/{$event->id}/check-in", ['token' => $rawToken2])
            ->assertStatus(400);

        // Audit logs accessible to owner, forbidden to event_manager
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson('/api/v1/audit-logs')
            ->assertStatus(200);

        $manager = User::factory()->create();
        Membership::create(['organization_id' => $org->id, 'user_id' => $manager->id, 'role' => 'event_manager', 'status' => 'active']);
        Sanctum::actingAs($manager);
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson('/api/v1/audit-logs')
            ->assertStatus(403);
    }
}
