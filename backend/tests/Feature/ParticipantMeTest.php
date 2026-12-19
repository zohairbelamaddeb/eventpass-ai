<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Organization;
use App\Models\Participant;
use App\Models\Registration;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ParticipantMeTest extends TestCase
{
    use RefreshDatabase;

    public function test_participant_can_view_their_registrations_and_tickets_across_organizations(): void
    {
        $user = User::factory()->create(['email' => 'participant@example.com']);

        // Org 1
        $org1 = Organization::create(['name' => 'Org One', 'slug' => 'org-one-'.uniqid(), 'status' => 'active']);
        $event1 = Event::create([
            'organization_id' => $org1->id,
            'title' => 'Event One',
            'slug' => 'event-one-'.uniqid(),
            'status' => 'published',
            'visibility' => true,
            'start_at' => now()->addDays(1),
            'end_at' => now()->addDays(1)->addHours(2),
        ]);
        $participant1 = Participant::create([
            'organization_id' => $org1->id,
            'user_id' => $user->id,
            'name' => 'Participant One',
            'email' => 'participant@example.com',
        ]);
        $reg1 = Registration::create([
            'organization_id' => $org1->id,
            'event_id' => $event1->id,
            'participant_id' => $participant1->id,
            'status' => 'confirmed',
        ]);
        $rawToken1 = Ticket::generateRawToken();
        Ticket::create([
            'organization_id' => $org1->id,
            'registration_id' => $reg1->id,
            'token_hash' => Ticket::hashToken($rawToken1),
            'token_encrypted' => $rawToken1,
            'status' => 'valid',
            'issued_at' => now(),
        ]);

        // Org 2
        $org2 = Organization::create(['name' => 'Org Two', 'slug' => 'org-two-'.uniqid(), 'status' => 'active']);
        $event2 = Event::create([
            'organization_id' => $org2->id,
            'title' => 'Event Two',
            'slug' => 'event-two-'.uniqid(),
            'status' => 'published',
            'visibility' => true,
            'start_at' => now()->addDays(2),
            'end_at' => now()->addDays(2)->addHours(2),
        ]);
        $participant2 = Participant::create([
            'organization_id' => $org2->id,
            'user_id' => $user->id,
            'name' => 'Participant One',
            'email' => 'participant@example.com',
        ]);
        $reg2 = Registration::create([
            'organization_id' => $org2->id,
            'event_id' => $event2->id,
            'participant_id' => $participant2->id,
            'status' => 'confirmed',
        ]);

        // Unowned historical participant with same email must NOT leak to user without verified ownership
        $unownedHistorical = Participant::create([
            'organization_id' => $org1->id,
            'user_id' => null,
            'name' => 'Legacy Record',
            'email' => 'legacy-same@example.com',
        ]);
        Registration::create([
            'organization_id' => $org1->id,
            'event_id' => $event1->id,
            'participant_id' => $unownedHistorical->id,
            'status' => 'confirmed',
        ]);

        // Another user's registration (should not appear)
        $participantOther = Participant::create([
            'organization_id' => $org1->id,
            'name' => 'Other',
            'email' => 'other@example.com',
        ]);
        Registration::create([
            'organization_id' => $org1->id,
            'event_id' => $event1->id,
            'participant_id' => $participantOther->id,
            'status' => 'confirmed',
        ]);

        $response = $this->actingAs($user)->getJson('/api/v1/me/registrations');

        $response->assertStatus(200)
            ->assertJsonCount(2, 'data')
            ->assertJsonMissingPath('data.0.ticket.qr_token')
            ->assertJsonMissingPath('data.0.ticket.token_encrypted');

        $responseTickets = $this->actingAs($user)->getJson('/api/v1/me/tickets');

        $responseTickets->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.qr_token', $rawToken1)
            ->assertJsonMissingPath('data.0.token_encrypted');
    }

    public function test_unverified_user_cannot_claim_unowned_historical_participant_or_see_their_records(): void
    {
        $unverifiedUser = User::factory()->unverified()->create(['email' => 'legacy@example.com']);
        $org = Organization::create(['name' => 'Hist Org', 'slug' => 'hist-org-'.uniqid(), 'status' => 'active']);
        $event = Event::create([
            'organization_id' => $org->id,
            'title' => 'Hist Event',
            'slug' => 'hist-event-'.uniqid(),
            'status' => 'published',
            'visibility' => true,
            'start_at' => now()->addDays(2),
            'end_at' => now()->addDays(3),
        ]);

        $legacyParticipant = Participant::create([
            'organization_id' => $org->id,
            'user_id' => null,
            'name' => 'Legacy Holder',
            'email' => 'legacy@example.com',
        ]);
        $reg = Registration::create([
            'organization_id' => $org->id,
            'event_id' => $event->id,
            'participant_id' => $legacyParticipant->id,
            'status' => 'confirmed',
        ]);
        $rawToken = Ticket::generateRawToken();
        Ticket::create([
            'organization_id' => $org->id,
            'registration_id' => $reg->id,
            'token_hash' => Ticket::hashToken($rawToken),
            'token_encrypted' => $rawToken,
            'status' => 'valid',
            'issued_at' => now(),
        ]);

        $this->actingAs($unverifiedUser)->getJson('/api/v1/me/registrations')->assertStatus(200)->assertJsonCount(0, 'data');
        $this->actingAs($unverifiedUser)->getJson('/api/v1/me/tickets')->assertStatus(200)->assertJsonCount(0, 'data');

        $this->actingAs($unverifiedUser)
            ->postJson("/api/v1/events/{$event->id}/register", [
                'name' => 'Attacker Claiming Email',
                'email' => 'legacy@example.com',
            ])
            ->assertStatus(422);
    }

    public function test_participant_cannot_view_others_registrations_or_tickets(): void
    {
        $user = User::factory()->create(['email' => 'user1@example.com']);

        $org = Organization::create(['name' => 'Org X', 'slug' => 'org-x-'.uniqid(), 'status' => 'active']);
        $event = Event::create([
            'organization_id' => $org->id,
            'title' => 'Event X',
            'slug' => 'event-x-'.uniqid(),
            'status' => 'published',
            'visibility' => true,
            'start_at' => now()->addDays(1),
            'end_at' => now()->addDays(1)->addHours(2),
        ]);

        $participantOther = Participant::create([
            'organization_id' => $org->id,
            'name' => 'User Two',
            'email' => 'user2@example.com',
        ]);

        Registration::create([
            'organization_id' => $org->id,
            'event_id' => $event->id,
            'participant_id' => $participantOther->id,
            'status' => 'confirmed',
        ]);

        $response = $this->actingAs($user)->getJson('/api/v1/me/registrations');
        $response->assertStatus(200)->assertJsonCount(0, 'data');
    }

    public function test_unauthenticated_cannot_access_me_endpoints(): void
    {
        $this->getJson('/api/v1/me/registrations')->assertStatus(401);
        $this->getJson('/api/v1/me/tickets')->assertStatus(401);
    }
}
