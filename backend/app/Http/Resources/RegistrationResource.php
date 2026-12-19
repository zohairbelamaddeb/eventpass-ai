<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RegistrationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'event_id' => $this->event_id,
            'status' => $this->status,
            'event' => $this->whenLoaded('event', fn () => new PublicEventResource($this->event)),
            'ticket' => $this->whenLoaded('ticket', fn () => new PublicTicketResource($this->ticket)),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
