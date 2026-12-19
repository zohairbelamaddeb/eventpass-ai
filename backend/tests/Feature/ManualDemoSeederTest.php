<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Organization;
use App\Models\User;
use Database\Seeders\ManualDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ManualDemoSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_manual_demo_seeder_is_idempotent_and_preserves_existing_records(): void
    {
        $existingOrg = Organization::create([
            'name' => 'Existing Personal Org',
            'slug' => 'existing-personal-org',
            'status' => 'active',
        ]);
        $existingUser = User::create([
            'name' => 'Original Owner Name',
            'email' => 'demo.organizer@eventpass.test',
            'password' => Hash::make('ExistingSecret999!'),
        ]);

        $this->seed(ManualDemoSeeder::class);
        $this->seed(ManualDemoSeeder::class);

        // Existing records must NOT be overwritten
        $existingUser->refresh();
        $this->assertSame('Original Owner Name', $existingUser->name);
        $this->assertTrue(Hash::check('ExistingSecret999!', $existingUser->password));
        $this->assertDatabaseHas('organizations', ['id' => $existingOrg->id, 'slug' => 'existing-personal-org']);

        // Demo records were created exactly once
        $this->assertSame(1, Organization::where('slug', 'atlas-demo-events')->count());
        $this->assertSame(4, Event::withoutGlobalScope('organization')->where('slug', 'like', 'demo-%')->count());
    }

    public function test_all_three_demo_experiences_enforce_roles_isolation_and_qr_flow(): void
    {
        $this->seed(ManualDemoSeeder::class);

        $org = Organization::where('slug', 'atlas-demo-events')->firstOrFail();
        $summit = Event::withoutGlobalScope('organization')->where('slug', 'demo-ai-cloud-summit-2026')->firstOrFail();
        $workshop = Event::withoutGlobalScope('organization')->where('slug', 'demo-workshop-react-laravel-2026')->firstOrFail();

        // 1. Participant experience
        $participantLogin = $this->postJson('/api/v1/auth/login', [
            'email' => 'participant@eventpass.test',
            'password' => ManualDemoSeeder::DEMO_PASSWORD,
        ])->assertStatus(200);
        $participantToken = $participantLogin->json('access_token');
        $this->assertSame([], $participantLogin->json('organizations'));

        $publicEvents = $this->getJson('/api/v1/public/events')->assertStatus(200);
        $publicSlugs = collect($publicEvents->json('data'))->pluck('slug')->all();
        $this->assertContains('demo-ai-cloud-summit-2026', $publicSlugs);
        $this->assertContains('demo-workshop-react-laravel-2026', $publicSlugs);
        $this->assertNotContains('demo-draft-planning-2026', $publicSlugs);
        $this->assertNotContains('demo-archived-edition-2025', $publicSlugs);

        $myTickets = $this->withToken($participantToken)->getJson('/api/v1/me/tickets')->assertStatus(200);
        $this->assertSame(
            ManualDemoSeeder::DEMO_TOKENS['participant_summit_valid'],
            $myTickets->json('data.0.qr_token')
        );

        // Participant registers for the Workshop via API
        $this->withToken($participantToken)
            ->postJson("/api/v1/events/{$workshop->id}/register", [
                'answers' => [
                    'experience_level' => 'Avancé',
                    'bring_laptop' => true,
                ],
            ])->assertStatus(201);

        $this->withToken($participantToken)->getJson('/api/v1/me/registrations')
            ->assertStatus(200)
            ->assertJsonCount(2, 'data');

        // Participant cannot access Organizer endpoints
        $this->withToken($participantToken)
            ->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson('/api/v1/events')
            ->assertStatus(403);

        // 2. Organizer experience
        $this->app['auth']->forgetGuards();
        $organizerLogin = $this->postJson('/api/v1/auth/login', [
            'email' => 'demo.organizer@eventpass.test',
            'password' => ManualDemoSeeder::DEMO_PASSWORD,
        ])->assertStatus(200);
        $organizerToken = $organizerLogin->json('access_token');

        $this->withToken($organizerToken)
            ->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson('/api/v1/events')
            ->assertStatus(200)
            ->assertJsonCount(4, 'data');

        $this->withToken($organizerToken)
            ->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson("/api/v1/events/{$summit->id}/stats")
            ->assertStatus(200);

        $orgTickets = $this->withToken($organizerToken)
            ->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson("/api/v1/events/{$summit->id}/tickets")
            ->assertStatus(200);
        $this->assertArrayNotHasKey('qr_token', $orgTickets->json('data.0'));
        $this->assertArrayNotHasKey('token_encrypted', $orgTickets->json('data.0'));

        // 3. Checker experience
        $this->app['auth']->forgetGuards();
        $checkerLogin = $this->postJson('/api/v1/auth/login', [
            'email' => 'checker@eventpass.test',
            'password' => ManualDemoSeeder::DEMO_PASSWORD,
        ])->assertStatus(200);
        $checkerToken = $checkerLogin->json('access_token');

        $checkerEvents = $this->withToken($checkerToken)
            ->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson('/api/v1/events')
            ->assertStatus(200);
        $this->assertCount(1, $checkerEvents->json('data'));
        $this->assertSame($summit->id, $checkerEvents->json('data.0.id'));

        // Checker blocked from unassigned event & organizer creation
        $this->withToken($checkerToken)
            ->withHeader('X-Organization-Id', (string) $org->id)
            ->getJson("/api/v1/events/{$workshop->id}")
            ->assertStatus(403);

        $this->withToken($checkerToken)
            ->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson('/api/v1/events', [
                'title' => 'Unauthorized',
                'slug' => 'unauthorized',
                'start_at' => now()->addDay()->toIso8601String(),
                'end_at' => now()->addDays(2)->toIso8601String(),
                'capacity' => 10,
            ])->assertStatus(403);

        // Checker scans participant's valid QR ticket on assigned event -> 200, second scan -> 400
        $this->withToken($checkerToken)
            ->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/events/{$summit->id}/check-in", [
                'token' => ManualDemoSeeder::DEMO_TOKENS['participant_summit_valid'],
            ])->assertStatus(200)
            ->assertJsonPath('data.check_in.result', true);

        $this->withToken($checkerToken)
            ->withHeader('X-Organization-Id', (string) $org->id)
            ->postJson("/api/v1/events/{$summit->id}/check-in", [
                'token' => ManualDemoSeeder::DEMO_TOKENS['khadija_summit_used'],
            ])->assertStatus(400);
    }
}
