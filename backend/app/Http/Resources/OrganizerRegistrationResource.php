<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OrganizerRegistrationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'event_id' => $this->event_id,
            'status' => $this->status,
            'participant' => $this->whenLoaded('participant', fn () => new ParticipantResource($this->participant)),
            'ticket' => $this->whenLoaded('ticket', fn () => new OrganizerTicketResource($this->ticket)),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
