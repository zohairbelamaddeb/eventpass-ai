<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OwnerTicketResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'ticket_id' => $this->id,
            'status' => $this->status,
            'issued_at' => $this->issued_at?->toIso8601String(),
            'revoked_at' => $this->revoked_at?->toIso8601String(),
            'qr_token' => $this->ownerRawToken(),
            'event' => $this->whenLoaded('registration', fn () => $this->registration?->event
                ? new PublicEventResource($this->registration->event)
                : null),
            'participant' => $this->whenLoaded('registration', fn () => $this->registration?->participant
                ? new PublicParticipantResource($this->registration->participant)
                : null),
        ];
    }
}
