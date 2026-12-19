<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventCheckerAssignment;
use App\Models\Gate;
use App\Models\Membership;
use App\Models\Organization;
use App\Models\Participant;
use App\Models\Registration;
use App\Models\ScannerDevice;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CheckerAssignmentTest extends TestCase
{
    use RefreshDatabase;

    private function seedScenario(): array
    {
        $org = Organization::create(['name' => 'Org Alpha', 'slug' => 'org-alpha', 'status' => 'active']);
        $otherOrg = Organization::create(['name' => 'Org Beta', 'slug' => 'org-beta', 'status' => 'active']);

        $owner = User::factory()->create();
        $checker = User::factory()->create();
        $participantMember = User::factory()->create();
        $foreignChecker = User::factory()->create();

        Membership::create(['organization_id' => $org->id, 'user_id' => $owner->id, 'role' => 'owner', 'status' => 'active']);
        Membership::create(['organization_id' => $org->id, 'user_id' => $checker->id, 'role' => 'checkin_staff', 'status' => 'active']);
        Membership::create(['organization_id' => $org->id, 'user_id' => $participantMember->id, 'role' => 'participant', 'status' => 'active']);
        Membership::create(['organization_id' => $otherOrg->id, 'user_id' => $foreignChecker->id, 'role' => 'checkin_staff', 'status' => 'active']);

        $assignedEvent = Event::create([
            'organization_id' => $org->id,
            'title' => 'Assigned Event',
            'slug' => 'assigned-event',
            'start_at' => now()->addDay(),
            'end_at' => now()->addDays(2),
            'status' => 'published',
            'visibility' => true,
        ]);

        $unassignedEvent = Event::create([
            'organization_id' => $org->id,
            'title' => 'Unassigned Event',
            'slug' => 'unassigned-event',
            'start_at' => now()->addDays(3),
            'end_at' => now()->addDays(4),
            'status' => 'published',
            'visibility' => true,
        ]);

        $assignedGate = Gate::create(['organization_id' => $org->id, 'event_id' => $assignedEvent->id, 'name' => 'North Gate']);
        $unassignedGate = Gate::create(['organization_id' => $org->id, 'event_id' => $unassignedEvent->id, 'name' => 'South Gate']);

        $assignedDevice = ScannerDevice::create([
            'organization_id' => $org->id,
            'gate_id' => $assignedGate->id,
            'device_label' => 'Scanner Assigned',
            'status' => 'active',
        ]);
        $unassignedDevice = ScannerDevice::create([
            'organization_id' => $org->id,
            'gate_id' => $unassignedGate->id,
            'device_label' => 'Scanner Unassigned',
            'status' => 'active',
        ]);

        $p1 = Participant::create(['organization_id' => $org->id, 'name' => 'Alice Assigned', 'email' => 'alice-a@example.com']);
        $r1 = Registration::create(['organization_id' => $org->id, 'event_id' => $assignedEvent->id, 'participant_id' => $p1->id, 'status' => 'confirmed']);
        $rawTokenAssigned = Ticket::generateRawToken();
        Ticket::create([
            'organization_id' => $org->id,
            'registration_id' => $r1->id,
            'token_hash' => Ticket::hashToken($rawTokenAssigned),
            'token_encrypted' => $rawTokenAssigned,
            'status' => 'valid',
            'issued_at' => now(),
        ]);

        $p2 = Participant::create(['organization_id' => $org->id, 'name' => 'Bob Unassigned', 'email' => 'bob-u@example.com']);
        $r2 = Registration::create(['organization_id' => $org->id, 'event_id' => $unassignedEvent->id, 'participant_id' => $p2->id, 'status' => 'confirmed']);
        $rawTokenUnassigned = Ticket::generateRawToken();
        Ticket::create([
            'organization_id' => $org->id,
            'registration_id' => $r2->id,
            'token_hash' => Ticket::hashToken($rawTokenUnassigned),
            'token_encrypted' => $rawTokenUnassigned,
            'status' => 'valid',
            'issued_at' => now(),
        ]);

        EventCheckerAssignment::create([
            'organization_id' => $org->id,
            'event_id' => $assignedEvent->id,
            'user_id' => $checker->id,
        ]);

        return [
            'org' => $org,
            'owner' => $owner,
            'checker' => $checker,
            'participantMember' => $participantMember,
            'foreignChecker' => $foreignChecker,
            'assignedEvent' => $assignedEvent,
            'unassignedEvent' => $unassignedEvent,
            'assignedGate' => $assignedGate,
            'unassignedGate' => $unassignedGate,
            'assignedDevice' => $assignedDevice,
            'unassignedDevice' => $unassignedDevice,
            'p1' => $p1,
            'p2' => $p2,
            'rawTokenAssigned' => $rawTokenAssigned,
            'rawTokenUnassigned' => $rawTokenUnassigned,
        ];
    }

    public function test_checker_only_accesses_assigned_events_and_gets_403_on_unassigned_resources(): void
    {
        $s = $this->seedScenario();
        $orgHeader = ['X-Organization-Id' => (string) $s['org']->id];

        Sanctum::actingAs($s['checker']);

        // Events list only includes assignedEvent
        $this->getJson('/api/v1/events', $orgHeader)
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $s['assignedEvent']->id);

        // Assigned event allowed, unassigned event returns 403
        $this->getJson("/api/v1/events/{$s['assignedEvent']->id}", $orgHeader)->assertStatus(200);
        $this->getJson("/api/v1/events/{$s['unassignedEvent']->id}", $orgHeader)->assertStatus(403);

        // Check-in history and scan allowed on assigned, 403 on unassigned
        $this->getJson("/api/v1/events/{$s['assignedEvent']->id}/check-ins", $orgHeader)->assertStatus(200);
        $this->getJson("/api/v1/events/{$s['unassignedEvent']->id}/check-ins", $orgHeader)->assertStatus(403);

        $this->postJson("/api/v1/events/{$s['unassignedEvent']->id}/check-in", [
            'token' => $s['rawTokenUnassigned'],
        ], $orgHeader)->assertStatus(403);

        $this->postJson("/api/v1/events/{$s['assignedEvent']->id}/check-in", [
            'token' => $s['rawTokenAssigned'],
            'gate_id' => $s['assignedGate']->id,
            'device_id' => $s['assignedDevice']->id,
        ], $orgHeader)->assertStatus(200);

        // Gates & devices scoped to assigned events
        $this->getJson("/api/v1/gates?event_id={$s['assignedEvent']->id}", $orgHeader)
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $s['assignedGate']->id);
        $this->getJson("/api/v1/gates?event_id={$s['unassignedEvent']->id}", $orgHeader)->assertStatus(403);
        $this->getJson("/api/v1/gates/{$s['assignedGate']->id}", $orgHeader)->assertStatus(200);
        $this->getJson("/api/v1/gates/{$s['unassignedGate']->id}", $orgHeader)->assertStatus(403);

        $this->getJson('/api/v1/devices', $orgHeader)
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $s['assignedDevice']->id);
        $this->getJson("/api/v1/devices/{$s['assignedDevice']->id}", $orgHeader)->assertStatus(200);
        $this->getJson("/api/v1/devices/{$s['unassignedDevice']->id}", $orgHeader)->assertStatus(403);

        // Participants scoped to assigned events
        $this->getJson('/api/v1/participants', $orgHeader)
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $s['p1']->id);
        $this->getJson("/api/v1/participants/{$s['p1']->id}", $orgHeader)->assertStatus(200);
        $this->getJson("/api/v1/participants/{$s['p2']->id}", $orgHeader)->assertStatus(403);
    }

    public function test_only_authorized_organizers_can_manage_checker_assignments(): void
    {
        $s = $this->seedScenario();
        $orgHeader = ['X-Organization-Id' => (string) $s['org']->id];

        // Checker and participant cannot manage assignments
        Sanctum::actingAs($s['checker']);
        $this->getJson("/api/v1/events/{$s['unassignedEvent']->id}/checkers", $orgHeader)->assertStatus(403);
        $this->postJson("/api/v1/events/{$s['unassignedEvent']->id}/checkers", ['user_id' => $s['checker']->id], $orgHeader)->assertStatus(403);

        Sanctum::actingAs($s['participantMember']);
        $this->postJson("/api/v1/events/{$s['unassignedEvent']->id}/checkers", ['user_id' => $s['checker']->id], $orgHeader)->assertStatus(403);

        // Owner cannot assign foreign-org checker or non-checker participant member
        Sanctum::actingAs($s['owner']);
        $this->postJson("/api/v1/events/{$s['unassignedEvent']->id}/checkers", [
            'user_id' => $s['foreignChecker']->id,
        ], $orgHeader)->assertStatus(422);

        $this->postJson("/api/v1/events/{$s['unassignedEvent']->id}/checkers", [
            'user_id' => $s['participantMember']->id,
        ], $orgHeader)->assertStatus(422);

        // Owner assigns checker -> checker now gains access; then unassigns -> checker loses access
        $this->postJson("/api/v1/events/{$s['unassignedEvent']->id}/checkers", [
            'user_id' => $s['checker']->id,
        ], $orgHeader)->assertStatus(201);

        $this->getJson("/api/v1/events/{$s['unassignedEvent']->id}/checkers", $orgHeader)
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $s['checker']->id);

        Sanctum::actingAs($s['checker']);
        $this->getJson('/api/v1/events', $orgHeader)->assertStatus(200)->assertJsonCount(2, 'data');

        Sanctum::actingAs($s['owner']);
        $this->deleteJson("/api/v1/events/{$s['unassignedEvent']->id}/checkers/{$s['checker']->id}", [], $orgHeader)
            ->assertStatus(200);

        Sanctum::actingAs($s['checker']);
        $this->getJson("/api/v1/events/{$s['unassignedEvent']->id}", $orgHeader)->assertStatus(403);
    }
}
