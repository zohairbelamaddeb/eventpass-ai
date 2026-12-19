<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class EventResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'slug' => $this->slug,
            'description' => $this->description,
            'cover_image_url' => $this->cover_image ? Storage::disk('public')->url($this->cover_image) : null,
            'start_at' => $this->start_at?->toIso8601String(),
            'end_at' => $this->end_at?->toIso8601String(),
            'capacity' => $this->capacity,
            'status' => $this->status,
            'visibility' => (bool) $this->visibility,
            'registrations_count' => $this->whenCounted('registrations'),
            'check_ins_count' => $this->whenCounted('checkIns'),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
