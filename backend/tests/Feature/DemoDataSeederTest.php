<?php

namespace Tests\Feature;

use Database\Seeders\DemoDataSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DemoDataSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_demo_seeder_is_idempotent_and_provides_working_accounts_and_tickets(): void
    {
        $this->seed(DemoDataSeeder::class);
        $this->seed(DemoDataSeeder::class);

        $this->assertDatabaseHas('users', ['email' => 'owner@eventpass.test']);
        $this->assertDatabaseHas('organizations', ['slug' => 'atlas-tech-events']);
        $this->assertDatabaseHas('organizations', ['slug' => 'morocco-dev-summit']);

        // Owner login works
        $login = $this->postJson('/api/v1/auth/login', [
            'email' => 'owner@eventpass.test',
            'password' => DemoDataSeeder::DEMO_PASSWORD,
        ])->assertStatus(200);

        $token = $login->json('access_token');
        $orgId = $login->json('organizations.0.id');

        $this->withToken($token)
            ->withHeader('X-Organization-Id', (string) $orgId)
            ->getJson('/api/v1/events')
            ->assertStatus(200);

        // Public verification of demo valid, used, and revoked tickets
        $this->getJson('/api/v1/tickets/'.DemoDataSeeder::DEMO_TICKET_TOKENS['valid_1'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'valid');

        $this->getJson('/api/v1/tickets/'.DemoDataSeeder::DEMO_TICKET_TOKENS['used'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'used');

        $this->getJson('/api/v1/tickets/'.DemoDataSeeder::DEMO_TICKET_TOKENS['revoked'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'revoked');
    }
}
