<?php

namespace Database\Factories;

use App\Models\EventScannerAccess;
use App\Models\EventScannerSession;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<EventScannerSession>
 */
class EventScannerSessionFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'event_scanner_access_id' => EventScannerAccess::factory(),
            'token_hash' => hash('sha256', bin2hex(random_bytes(32))),
            'expires_at' => now()->addHours(12),
        ];
    }
}
