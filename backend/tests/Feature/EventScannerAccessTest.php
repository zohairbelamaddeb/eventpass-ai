<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventScannerAccess;
use App\Models\Gate;
use App\Models\Membership;
use App\Models\Organization;
use App\Models\Participant;
use App\Models\Registration;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EventScannerAccessTest extends TestCase
{
    use RefreshDatabase;

    private function createOrganizerEvent(): array
    {
        $organization = Organization::create(['name' => 'Scanner Org', 'slug' => 'scanner-'.uniqid(), 'status' => 'active']);
        $organizer = User::factory()->create();
        Membership::create(['organization_id' => $organization->id, 'user_id' => $organizer->id, 'role' => 'owner', 'status' => 'active']);
        $event = Event::create([
            'organization_id' => $organization->id,
            'title' => 'Scanner Event',
            'slug' => 'scanner-event-'.uniqid(),
            'start_at' => now()->addHour(),
            'end_at' => now()->addHours(4),
            'status' => 'published',
            'visibility' => true,
        ]);
        $gate = Gate::create(['organization_id' => $organization->id, 'event_id' => $event->id, 'name' => 'Entrée']);

        return [$organization, $organizer, $event, $gate];
    }

    private function createTicket(Event $event, string $name = 'Participant Test'): string
    {
        $participant = Participant::create([
            'organization_id' => $event->organization_id,
            'name' => $name,
            'email' => strtolower(str_replace(' ', '.', $name)).'@example.test',
        ]);
        $registration = Registration::create([
            'organization_id' => $event->organization_id,
            'event_id' => $event->id,
            'participant_id' => $participant->id,
            'status' => 'confirmed',
        ]);
        $token = Ticket::generateRawToken();
        Ticket::create([
            'organization_id' => $event->organization_id,
            'registration_id' => $registration->id,
            'token_hash' => Ticket::hashToken($token),
            'status' => 'valid',
            'issued_at' => now(),
        ]);

        return $token;
    }

    public function test_public_scanner_requires_valid_activation_and_organizer_can_revoke_it(): void
    {
        [$organization, $organizer, $event] = $this->createOrganizerEvent();
        Sanctum::actingAs($organizer);

        $this->postJson('/api/v1/scanner/activate', ['code' => 'BADCODE'.str_repeat('0', 41)])->assertStatus(422);
        $this->postJson("/api/v1/scanner/events/{$event->id}/check-in", ['token' => 'anything'])->assertUnauthorized();

        $organizerResponse = $this->withHeader('X-Organization-Id', (string) $organization->id)
            ->postJson("/api/v1/events/{$event->id}/scanner-access");
        $activationCode = $organizerResponse->json('data.activation_code');
        $this->assertNotEmpty($activationCode);
        $this->assertSame(hash('sha256', $activationCode), EventScannerAccess::latest('id')->firstOrFail()->code_hash);

        $activation = $this->postJson('/api/v1/scanner/activate', ['code' => $activationCode])->assertOk();
        $scannerToken = $activation->json('data.session_token');
        $this->withToken($scannerToken)->getJson('/api/v1/scanner/session')->assertOk()->assertJsonPath('data.event.id', $event->id);

        $this->withHeader('X-Organization-Id', (string) $organization->id)
            ->deleteJson("/api/v1/events/{$event->id}/scanner-access")
            ->assertOk();
        $this->withToken($scannerToken)->getJson('/api/v1/scanner/session')->assertUnauthorized();
    }

    public function test_event_scanner_checks_only_its_event_and_rejects_duplicate_checkins(): void
    {
        [$organization, $organizer, $event, $gate] = $this->createOrganizerEvent();
        $otherEvent = Event::create([
            'organization_id' => $organization->id,
            'title' => 'Other Event',
            'slug' => 'other-event-'.uniqid(),
            'start_at' => now()->addHour(),
            'end_at' => now()->addHours(4),
            'status' => 'published',
            'visibility' => true,
        ]);
        $token = $this->createTicket($event);
        $otherToken = $this->createTicket($otherEvent, 'Other Participant');

        Sanctum::actingAs($organizer);
        $code = $this->withHeader('X-Organization-Id', (string) $organization->id)
            ->postJson("/api/v1/events/{$event->id}/scanner-access", ['gate_id' => $gate->id])
            ->assertOk()
            ->json('data.activation_code');
        $scannerToken = $this->postJson('/api/v1/scanner/activate', ['code' => $code])->assertOk()->json('data.session_token');

        $this->withToken($scannerToken)
            ->postJson("/api/v1/scanner/events/{$event->id}/check-in", ['token' => $otherToken])
            ->assertNotFound();
        $this->assertDatabaseHas('tickets', ['token_hash' => Ticket::hashToken($otherToken), 'status' => 'valid']);

        $this->withToken($scannerToken)
            ->postJson("/api/v1/scanner/events/{$event->id}/check-in", ['token' => $token])
            ->assertOk()
            ->assertJsonPath('data.participant.name', 'Participant Test')
            ->assertJsonMissingPath('data.participant.email');
        $this->withToken($scannerToken)
            ->postJson("/api/v1/scanner/events/{$event->id}/check-in", ['token' => $token])
            ->assertStatus(400)
            ->assertJsonPath('message', 'Ticket has already been used (Double check-in prevented).');
        $this->withToken($scannerToken)
            ->postJson("/api/v1/scanner/events/{$otherEvent->id}/check-in", ['token' => $otherToken])
            ->assertForbidden();
    }

    public function test_scanner_activation_expires_with_event_access(): void
    {
        [$organization, $organizer, $event] = $this->createOrganizerEvent();
        $event->update(['end_at' => now()->subHours(7)]);
        Sanctum::actingAs($organizer);

        $this->withHeader('X-Organization-Id', (string) $organization->id)
            ->postJson("/api/v1/events/{$event->id}/scanner-access")
            ->assertStatus(422);
    }
}
