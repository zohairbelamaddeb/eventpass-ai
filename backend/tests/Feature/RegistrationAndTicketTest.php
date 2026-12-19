<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Membership;
use App\Models\Organization;
use App\Models\RegistrationForm;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RegistrationAndTicketTest extends TestCase
{
    use RefreshDatabase;

    private function createEvent(array $overrides = []): Event
    {
        $org = Organization::create([
            'name' => 'Conf Org',
            'slug' => 'conf-org-'.uniqid(),
            'status' => 'active',
        ]);

        return Event::create(array_merge([
            'organization_id' => $org->id,
            'title' => 'Public Conference',
            'slug' => 'public-conf-'.uniqid(),
            'start_at' => now()->addDays(3),
            'end_at' => now()->addDays(4),
            'capacity' => 2,
            'status' => 'published',
            'visibility' => true,
        ], $overrides));
    }

    public function test_unauthenticated_event_registration_is_rejected_with_401(): void
    {
        $event = $this->createEvent();

        $this->postJson("/api/v1/events/{$event->id}/register", [
            'name' => 'Anon',
            'email' => 'anon@example.com',
        ])->assertStatus(401);
    }

    public function test_public_registration_hashes_ticket_token_and_sanitizes_public_ticket_response(): void
    {
        $event = $this->createEvent();
        $user = User::factory()->create(['email' => 'alice@example.com']);
        Sanctum::actingAs($user);

        $response = $this->postJson("/api/v1/events/{$event->id}/register", [
            'name' => 'Alice Smith',
            'email' => 'alice@example.com',
            'phone' => '+33612345678',
            'external_reference' => 'EMP-999',
            'answers' => ['t_shirt_size' => 'M'],
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('status', 'success')
            ->assertJsonStructure([
                'data' => [
                    'registration' => ['id', 'event_id', 'status', 'created_at'],
                    'ticket_token',
                ],
            ])
            ->assertJsonMissingPath('data.registration.organization_id')
            ->assertJsonMissingPath('data.token_hash');

        $rawToken = $response->json('data.ticket_token');
        $this->assertSame(64, strlen($rawToken));

        $expectedHash = hash('sha256', $rawToken);
        $this->assertNotSame($rawToken, $expectedHash);

        // Database stores SHA-256 hash and encrypted token (never raw plaintext token in token_hash/token_encrypted)
        $this->assertDatabaseMissing('tickets', ['token_hash' => $rawToken]);
        $this->assertDatabaseMissing('tickets', ['token_encrypted' => $rawToken]);
        $this->assertDatabaseHas('tickets', [
            'organization_id' => $event->organization_id,
            'token_hash' => $expectedHash,
            'status' => 'valid',
        ]);

        // Public verification with raw token returns minimal public fields only
        $verifyResponse = $this->getJson("/api/v1/tickets/{$rawToken}");
        $verifyResponse->assertStatus(200)
            ->assertJsonPath('status', 'success')
            ->assertJsonPath('data.status', 'valid')
            ->assertJsonPath('data.event.id', $event->id)
            ->assertJsonPath('data.event.title', $event->title)
            ->assertJsonPath('data.participant.name', 'Alice Smith')
            ->assertJsonMissingPath('data.token_hash')
            ->assertJsonMissingPath('data.token_encrypted')
            ->assertJsonMissingPath('data.qr_token')
            ->assertJsonMissingPath('data.event.organization_id')
            ->assertJsonMissingPath('data.participant.organization_id')
            ->assertJsonMissingPath('data.participant.email')
            ->assertJsonMissingPath('data.participant.phone')
            ->assertJsonMissingPath('data.participant.external_reference');

        // Passing the stored SHA-256 hash directly must NOT resolve the ticket
        $this->getJson("/api/v1/tickets/{$expectedHash}")->assertStatus(404);
    }

    public function test_ticket_can_be_revoked_by_authorized_organizer_and_not_by_unauthorized_users(): void
    {
        $event = $this->createEvent();
        $owner = User::factory()->create();
        Membership::create([
            'organization_id' => $event->organization_id,
            'user_id' => $owner->id,
            'role' => 'owner',
            'status' => 'active',
        ]);

        $staff = User::factory()->create();
        Membership::create([
            'organization_id' => $event->organization_id,
            'user_id' => $staff->id,
            'role' => 'checkin_staff',
            'status' => 'active',
        ]);

        $attendee = User::factory()->create(['email' => 'bob@example.com']);
        Sanctum::actingAs($attendee);
        $registerResponse = $this->postJson("/api/v1/events/{$event->id}/register", [
            'name' => 'Bob',
            'email' => 'bob@example.com',
        ])->assertStatus(201);

        $rawToken = $registerResponse->json('data.ticket_token');
        $ticket = Ticket::where('token_hash', hash('sha256', $rawToken))->firstOrFail();

        // Check-in staff cannot revoke tickets
        Sanctum::actingAs($staff);
        $this->withHeader('X-Organization-Id', (string) $event->organization_id)
            ->postJson("/api/v1/tickets/{$ticket->id}/revoke")
            ->assertStatus(403);

        // Owner can revoke ticket
        Sanctum::actingAs($owner);
        $this->withHeader('X-Organization-Id', (string) $event->organization_id)
            ->postJson("/api/v1/tickets/{$ticket->id}/revoke")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'revoked')
            ->assertJsonMissingPath('data.token_hash');

        // Revoking twice fails cleanly
        $this->withHeader('X-Organization-Id', (string) $event->organization_id)
            ->postJson("/api/v1/tickets/{$ticket->id}/revoke")
            ->assertStatus(400);

        // Public verification reports revoked
        $this->getJson("/api/v1/tickets/{$rawToken}")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'revoked');

        // Audit log recorded without leaking token
        $this->assertDatabaseHas('audit_logs', [
            'organization_id' => $event->organization_id,
            'actor_id' => $owner->id,
            'action' => 'ticket.revoked',
            'target_type' => 'ticket',
            'target_id' => $ticket->id,
        ]);
    }

    public function test_registration_prevents_duplicates_even_with_different_email_casing(): void
    {
        $event = $this->createEvent(['capacity' => 10]);
        $attendee = User::factory()->create(['email' => 'alice@example.com']);
        Sanctum::actingAs($attendee);

        $this->postJson("/api/v1/events/{$event->id}/register", [
            'name' => 'Alice',
            'email' => 'Alice@Example.COM',
        ])->assertStatus(201);

        $this->postJson("/api/v1/events/{$event->id}/register", [
            'name' => 'Alice Again',
            'email' => 'alice@example.com',
        ])->assertStatus(422)
            ->assertJsonPath('message', 'Participant is already registered for this event.');

        $this->assertDatabaseCount('registrations', 1);
        $this->assertDatabaseCount('tickets', 1);
    }

    public function test_registration_rejects_when_event_capacity_is_reached(): void
    {
        $event = $this->createEvent(['capacity' => 2]);

        Sanctum::actingAs(User::factory()->create(['email' => 'one@example.com']));
        $this->postJson("/api/v1/events/{$event->id}/register", [
            'name' => 'User One',
            'email' => 'one@example.com',
        ])->assertStatus(201);

        Sanctum::actingAs(User::factory()->create(['email' => 'two@example.com']));
        $this->postJson("/api/v1/events/{$event->id}/register", [
            'name' => 'User Two',
            'email' => 'two@example.com',
        ])->assertStatus(201);

        Sanctum::actingAs(User::factory()->create(['email' => 'three@example.com']));
        $this->postJson("/api/v1/events/{$event->id}/register", [
            'name' => 'User Three',
            'email' => 'three@example.com',
        ])->assertStatus(422)
            ->assertJsonPath('message', 'Event has reached its maximum capacity.');

        $this->assertDatabaseCount('registrations', 2);
    }

    public function test_public_form_and_registration_are_blocked_for_draft_archived_hidden_and_ended_events(): void
    {
        $cases = [
            'draft' => ['status' => 'draft', 'visibility' => true],
            'archived' => ['status' => 'archived', 'visibility' => true],
            'hidden' => ['status' => 'published', 'visibility' => false],
            'ended' => ['status' => 'published', 'visibility' => true, 'start_at' => now()->subDays(3), 'end_at' => now()->subDay()],
        ];

        $tester = User::factory()->create();

        foreach ($cases as $label => $overrides) {
            $event = $this->createEvent($overrides);
            RegistrationForm::create([
                'organization_id' => $event->organization_id,
                'event_id' => $event->id,
                'schema_json' => ['fields' => [['name' => 'company', 'type' => 'text', 'required' => true]]],
                'version' => '1.0',
            ]);

            $this->getJson("/api/v1/events/{$event->id}/form")
                ->assertStatus(403, "Expected GET form to be forbidden for {$label} event");

            Sanctum::actingAs($tester);
            $this->postJson("/api/v1/events/{$event->id}/register", [
                'name' => 'Tester',
                'email' => "{$label}@example.com",
                'answers' => ['company' => 'Acme'],
            ])->assertStatus(403, "Expected POST register to be forbidden for {$label} event");
        }
    }

    public function test_ticket_verification_handles_invalid_tokens(): void
    {
        $this->getJson('/api/v1/tickets/non-existent-token-hash')
            ->assertStatus(404)
            ->assertJsonPath('status', 'error');
    }
}
