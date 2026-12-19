<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class PublicEventResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $activeCount = $this->registrations_count ?? null;

        return [
            'id' => $this->id,
            'title' => $this->title,
            'slug' => $this->slug,
            'description' => $this->description,
            'cover_image_url' => $this->cover_image ? Storage::disk('public')->url($this->cover_image) : null,
            'start_at' => $this->start_at?->toIso8601String(),
            'end_at' => $this->end_at?->toIso8601String(),
            'capacity' => $this->capacity,
            'remaining_capacity' => $this->when(
                $activeCount !== null && $this->capacity !== null,
                fn () => max(0, $this->capacity - (int) $activeCount)
            ),
            'status' => $this->status,
        ];
    }
}
