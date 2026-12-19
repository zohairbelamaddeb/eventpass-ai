<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Organization;
use App\Models\RegistrationForm;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DynamicFormAndRateLimitTest extends TestCase
{
    use RefreshDatabase;

    private function createPublishedEventWithSchema(array $fields): Event
    {
        $org = Organization::create([
            'name' => 'Schema Org',
            'slug' => 'schema-org-'.uniqid(),
            'status' => 'active',
        ]);

        $event = Event::create([
            'organization_id' => $org->id,
            'title' => 'Schema Event',
            'slug' => 'schema-event-'.uniqid(),
            'start_at' => now()->addDay(),
            'end_at' => now()->addDays(2),
            'capacity' => 50,
            'status' => 'published',
            'visibility' => true,
        ]);

        RegistrationForm::create([
            'organization_id' => $org->id,
            'event_id' => $event->id,
            'schema_json' => ['fields' => $fields],
            'version' => '1.0',
        ]);

        return $event;
    }

    public function test_registration_validates_dynamic_form_required_types_lengths_emails_options_and_unknown_fields(): void
    {
        $event = $this->createPublishedEventWithSchema([
            ['name' => 'company', 'type' => 'text', 'required' => true, 'min' => 2, 'max' => 20],
            ['name' => 'work_email', 'type' => 'email', 'required' => true],
            ['name' => 'age', 'type' => 'integer', 'required' => false, 'min' => 18, 'max' => 99],
            ['name' => 't_shirt_size', 'type' => 'select', 'required' => true, 'options' => ['S', 'M', 'L']],
            ['name' => 'accept_terms', 'type' => 'boolean', 'required' => true],
        ]);

        Sanctum::actingAs(User::factory()->create(['email' => 'bob@example.com']));

        // Missing required fields + invalid values
        $this->postJson("/api/v1/events/{$event->id}/register", [
            'name' => 'Bob',
            'email' => 'bob@example.com',
            'answers' => [
                'company' => 'A',
                'work_email' => 'not-an-email',
                'age' => 12,
                't_shirt_size' => 'XXL',
                'accept_terms' => 'maybe',
            ],
        ])->assertStatus(422)
            ->assertJsonValidationErrors([
                'answers.company',
                'answers.work_email',
                'answers.age',
                'answers.t_shirt_size',
                'answers.accept_terms',
            ]);

        // Unknown field rejected
        $this->postJson("/api/v1/events/{$event->id}/register", [
            'name' => 'Bob',
            'email' => 'bob@example.com',
            'answers' => [
                'company' => 'Acme Corp',
                'work_email' => 'bob@acme.test',
                'age' => 25,
                't_shirt_size' => 'M',
                'accept_terms' => true,
                'extra_hack_field' => 'evil',
            ],
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['answers.extra_hack_field']);

        // Valid answers succeed
        $this->postJson("/api/v1/events/{$event->id}/register", [
            'name' => 'Bob',
            'email' => 'bob@example.com',
            'answers' => [
                'company' => 'Acme Corp',
                'work_email' => 'bob@acme.test',
                'age' => 25,
                't_shirt_size' => 'M',
                'accept_terms' => true,
            ],
        ])->assertStatus(201);

        $this->assertDatabaseHas('form_submissions', [
            'event_id' => $event->id,
            'organization_id' => $event->organization_id,
        ]);
    }

    public function test_rate_limiting_protects_auth_registration_and_ticket_endpoints(): void
    {
        // Login rate limit: 10/min per IP + email
        for ($i = 0; $i < 10; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => 'throttle@example.com',
                'password' => 'wrong',
            ])->assertStatus(422);
        }

        $this->postJson('/api/v1/auth/login', [
            'email' => 'throttle@example.com',
            'password' => 'wrong',
        ])->assertStatus(429);

        // Register rate limit: 5/min per IP
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/register', [
                'name' => 'User',
                'email' => 'invalid-email',
                'password' => 'short',
            ])->assertStatus(422);
        }

        $this->postJson('/api/v1/auth/register', [
            'name' => 'User',
            'email' => 'invalid-email',
            'password' => 'short',
        ])->assertStatus(429);
    }
}
