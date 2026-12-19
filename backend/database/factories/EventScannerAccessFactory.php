<?php

namespace Database\Factories;

use App\Models\Event;
use App\Models\EventScannerAccess;
use App\Models\Organization;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<EventScannerAccess>
 */
class EventScannerAccessFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $organization = Organization::query()->first() ?? Organization::create([
            'name' => 'Scanner Factory Organization',
            'slug' => 'scanner-factory-'.fake()->unique()->numerify('######'),
            'status' => 'active',
        ]);
        $event = Event::where('organization_id', $organization->id)->first() ?? Event::create([
            'organization_id' => $organization->id,
            'title' => 'Scanner Factory Event',
            'slug' => 'scanner-factory-event-'.fake()->unique()->numerify('######'),
            'start_at' => now()->addHour(),
            'end_at' => now()->addHours(4),
            'status' => 'published',
            'visibility' => true,
        ]);

        return [
            'organization_id' => $organization->id,
            'event_id' => $event->id,
            'created_by' => null,
            'code_hash' => hash('sha256', bin2hex(random_bytes(24))),
            'expires_at' => now()->addDay(),
        ];
    }
}
