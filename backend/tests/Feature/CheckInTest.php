<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventCheckerAssignment;
use App\Models\Gate;
use App\Models\Membership;
use App\Models\Organization;
use App\Models\ScannerDevice;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CheckInTest extends TestCase
{
    use RefreshDatabase;

    private function setupOrgWithStaff(): array
    {
        $org = Organization::create(['name' => 'CheckIn Org', 'slug' => 'checkin-org-'.uniqid(), 'status' => 'active']);
        $staff = User::factory()->create();
        Membership::create([
            'organization_id' => $org->id,
            'user_id' => $staff->id,
            'role' => 'checkin_staff',
            'status' => 'active',
        ]);
        $owner = User::factory()->create();
        Membership::create([
            'organization_id' => $org->id,
            'user_id' => $owner->id,
            'role' => 'owner',
            'status' => 'active',
        ]);

        $event = Event::create([
            'organization_id' => $org->id,
            'title' => 'Main Event',
            'slug' => 'main-event-'.uniqid(),
            'start_at' => now()->addDay(),
            'end_at' => now()->addDays(2),
            'capacity' => 10,
            'status' => 'published',
            'visibility' => true,
        ]);

        $gate = Gate::create([
            'organization_id' => $org->id,
            'event_id' => $event->id,
            'name' => 'Gate A',
        ]);

        $device = ScannerDevice::create([
            'organization_id' => $org->id,
            'gate_id' => $gate->id,
            'device_label' => 'Handheld 1',
            'status' => 'active',
        ]);

        EventCheckerAssignment::create([
            'organization_id' => $org->id,
            'event_id' => $event->id,
            'user_id' => $staff->id,
        ]);

        return [$org, $staff, $owner, $event, $gate, $device];
    }

    private function registerAndGetToken(Event $event, string $email = 'guest@example.com'): string
    {
        $attendee = User::factory()->create(['email' => $email]);
        Sanctum::actingAs($attendee);

        $response = $this->postJson("/api/v1/events/{$event->id}/register", [
            'name' => 'Guest User',
            'email' => $email,
        ])->assertStatus(201);

        return $response->json('data.ticket_token');
    }

    public function test_valid_ticket_checkin_succeeds_and_prevents_double_checkin(): void
    {
        [$org, $staff, $owner, $event, $gate, $device] = $this->setupOrgWithStaff();
        $rawToken = $this->registerAndGetToken($event);

        Sanctum::actingAs($staff);

        // Passing the DB hash instead of raw token must fail
        $storedHash = hash('sha256', $rawToken);
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/events/{$event->id}/check-in", [
                'token' => $storedHash,
                'gate_id' => $gate->id,
                'device_id' => $device->id,
            ])
            ->assertStatus(404);

        // First scan with raw token succeeds
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/events/{$event->id}/check-in", [
                'token' => $rawToken,
                'gate_id' => $gate->id,
                'device_id' => $device->id,
            ])
            ->assertStatus(200)
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.participant.name', 'Guest User')
            ->assertJsonMissingPath('data.participant.email')
            ->assertJsonMissingPath('data.participant.phone');

        $this->assertDatabaseHas('tickets', ['token_hash' => $storedHash, 'status' => 'used']);
        $this->assertDatabaseHas('check_ins', ['event_id' => $event->id, 'result' => true]);

        // Second scan is blocked (Double check-in prevented)
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/events/{$event->id}/check-in", [
                'token' => $rawToken,
                'gate_id' => $gate->id,
                'device_id' => $device->id,
            ])
            ->assertStatus(400)
            ->assertJsonPath('status', 'error')
            ->assertJsonPath('message', 'Ticket has already been used (Double check-in prevented).');

        // Analytics only counts the successful check-in (1/1 = 100%)
        Sanctum::actingAs($owner);
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson("/api/v1/events/{$event->id}/stats")
            ->assertStatus(200)
            ->assertJsonPath('data.total_registrations', 1)
            ->assertJsonPath('data.total_check_ins', 1)
            ->assertJsonPath('data.attendance_rate', '100%');
    }

    public function test_revoked_and_invalid_tickets_are_rejected_at_checkin(): void
    {
        [$org, $staff, $owner, $event] = $this->setupOrgWithStaff();
        $rawToken = $this->registerAndGetToken($event);
        $ticket = Ticket::where('token_hash', hash('sha256', $rawToken))->firstOrFail();

        Sanctum::actingAs($owner);
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/tickets/{$ticket->id}/revoke")
            ->assertStatus(200);

        Sanctum::actingAs($staff);
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/events/{$event->id}/check-in", [
                'token' => $rawToken,
            ])
            ->assertStatus(400)
            ->assertJsonPath('message', 'Ticket has been revoked.');

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/events/{$event->id}/check-in", [
                'token' => 'invalid-fake-token',
            ])
            ->assertStatus(404);
    }

    public function test_ticket_from_another_event_in_same_or_foreign_org_cannot_be_checked_in(): void
    {
        [$orgA, $staffA, , $eventA] = $this->setupOrgWithStaff();
        $eventA2 = Event::create([
            'organization_id' => $orgA->id,
            'title' => 'Second Event Same Org',
            'slug' => 'second-event-'.uniqid(),
            'start_at' => now()->addDay(),
            'end_at' => now()->addDays(2),
            'status' => 'published',
            'visibility' => true,
        ]);

        [$orgB, , , $eventB, $gateB, $deviceB] = $this->setupOrgWithStaff();

        $tokenForEventA = $this->registerAndGetToken($eventA, 'a@example.com');
        $tokenForEventB = $this->registerAndGetToken($eventB, 'b@example.com');

        Sanctum::actingAs($staffA);

        // Staff A is NOT assigned to eventA2 -> 403 Forbidden
        $this->withHeader('X-Organization-Id', (string) $orgA->id)
            ->postJson("/api/v1/events/{$eventA2->id}/check-in", [
                'token' => $tokenForEventA,
            ])
            ->assertStatus(403);

        // Staff A IS assigned to eventA, but token belongs to eventB -> 404
        $this->withHeader('X-Organization-Id', (string) $orgA->id)
            ->postJson("/api/v1/events/{$eventA->id}/check-in", [
                'token' => $tokenForEventB,
            ])
            ->assertStatus(404);

        // Owner CAN attempt scan on eventA2 with eventA token -> 404 (ticket belongs to eventA, not eventA2)
        Sanctum::actingAs($this->createOwnerForOrg($orgA));
        $this->withHeader('X-Organization-Id', (string) $orgA->id)
            ->postJson("/api/v1/events/{$eventA2->id}/check-in", [
                'token' => $tokenForEventA,
            ])
            ->assertStatus(404);

        Sanctum::actingAs($staffA);

        $this->withHeader('X-Organization-Id', (string) $orgA->id)
            ->postJson("/api/v1/events/{$eventA->id}/check-in", [
                'token' => $tokenForEventA,
                'gate_id' => $gateB->id,
                'device_id' => $deviceB->id,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['gate_id', 'device_id']);
    }

    private function createOwnerForOrg(Organization $org): User
    {
        $owner = User::factory()->create();
        Membership::create([
            'organization_id' => $org->id,
            'user_id' => $owner->id,
            'role' => 'owner',
            'status' => 'active',
        ]);

        return $owner;
    }
}
