<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Event;
use App\Models\Membership;
use App\Models\Organization;
use App\Models\Participant;
use App\Models\User;
use App\Notifications\RegistrationConfirmedNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AuditLogAndNotificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_registration_dispatches_confirmation_notification_and_records_notification_log(): void
    {
        Notification::fake();

        $org = Organization::create(['name' => 'Notif Org', 'slug' => 'notif-org', 'status' => 'active']);
        $event = Event::create([
            'organization_id' => $org->id,
            'title' => 'Notif Event',
            'slug' => 'notif-event',
            'start_at' => now()->addDay(),
            'end_at' => now()->addDays(2),
            'capacity' => 10,
            'status' => 'published',
            'visibility' => true,
        ]);

        Sanctum::actingAs(User::factory()->create(['email' => 'claire@example.com']));

        $response = $this->postJson("/api/v1/events/{$event->id}/register", [
            'name' => 'Claire',
            'email' => 'claire@example.com',
        ])->assertStatus(201);

        $rawToken = $response->json('data.ticket_token');
        $participant = Participant::where('email', 'claire@example.com')->firstOrFail();

        Notification::assertSentTo(
            $participant,
            RegistrationConfirmedNotification::class,
            function (RegistrationConfirmedNotification $notification) use ($participant, $rawToken) {
                $mail = $notification->toMail($participant);

                return str_contains(implode(' ', $mail->introLines), $rawToken);
            }
        );

        $this->assertDatabaseHas('notifications', [
            'organization_id' => $org->id,
            'recipient_id' => $participant->id,
            'type' => 'email',
            'status' => 'sent',
        ]);
    }

    public function test_sensitive_operations_create_audit_logs_without_sensitive_secrets(): void
    {
        $org = Organization::create(['name' => 'Audit Org', 'slug' => 'audit-org', 'status' => 'active']);
        $owner = User::factory()->create();
        Membership::create([
            'organization_id' => $org->id,
            'user_id' => $owner->id,
            'role' => 'owner',
            'status' => 'active',
        ]);

        Sanctum::actingAs($owner);

        $createRes = $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson('/api/v1/events', [
                'title' => 'Audited Event',
                'start_at' => now()->addDay()->toDateTimeString(),
                'end_at' => now()->addDays(2)->toDateTimeString(),
                'status' => 'published',
                'visibility' => true,
            ])->assertStatus(201);

        $eventId = $createRes->json('data.id');

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->putJson("/api/v1/events/{$eventId}", [
                'title' => 'Audited Event v2',
                'start_at' => now()->addDay()->toDateTimeString(),
                'end_at' => now()->addDays(2)->toDateTimeString(),
                'status' => 'published',
                'visibility' => true,
            ])->assertStatus(200);

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/events/{$eventId}/form", [
                'schema_json' => ['fields' => [['name' => 'org', 'type' => 'text', 'required' => true]]],
            ])->assertStatus(201);

        Sanctum::actingAs(User::factory()->create(['email' => 'guest-audit@example.com']));
        $regRes = $this->postJson("/api/v1/events/{$eventId}/register", [
            'name' => 'Guest',
            'email' => 'guest-audit@example.com',
            'answers' => ['org' => 'OpenAI'],
        ])->assertStatus(201);

        $rawToken = $regRes->json('data.ticket_token');

        Sanctum::actingAs($owner);
        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/events/{$eventId}/check-in", [
                'token' => $rawToken,
            ])->assertStatus(200);

        $this->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/events/{$eventId}/check-in", [
                'token' => $rawToken,
            ])->assertStatus(400);

        $this->assertDatabaseHas('audit_logs', ['organization_id' => $org->id, 'action' => 'event.created', 'target_id' => $eventId]);
        $this->assertDatabaseHas('audit_logs', ['organization_id' => $org->id, 'action' => 'event.updated', 'target_id' => $eventId]);
        $this->assertDatabaseHas('audit_logs', ['organization_id' => $org->id, 'action' => 'registration_form.updated']);
        $this->assertDatabaseHas('audit_logs', ['organization_id' => $org->id, 'action' => 'check_in.granted']);
        $this->assertDatabaseHas('audit_logs', ['organization_id' => $org->id, 'action' => 'check_in.denied']);

        // Ensure raw ticket token or guest email never appear in audit logs
        $allLogsJson = AuditLog::withoutGlobalScope('organization')->get()->toJson();
        $this->assertStringNotContainsString($rawToken, $allLogsJson);
        $this->assertStringNotContainsString('guest-audit@example.com', $allLogsJson);
    }
}
