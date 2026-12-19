<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CheckInResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'event_id' => $this->event_id,
            'ticket_id' => $this->ticket_id,
            'gate_id' => $this->gate_id,
            'device_id' => $this->device_id,
            'agent_id' => $this->agent_id,
            'scanned_at' => $this->scanned_at?->toIso8601String(),
            'result' => (bool) $this->result,
            'participant' => $this->whenLoaded('ticket', fn () => $this->ticket?->registration?->participant
                ? new PublicParticipantResource($this->ticket->registration->participant)
                : null),
            'gate' => $this->whenLoaded('gate', fn () => $this->gate ? new GateResource($this->gate) : null),
            'device' => $this->whenLoaded('device', fn () => $this->device ? new ScannerDeviceResource($this->device) : null),
            'agent' => $this->whenLoaded('agent', fn () => $this->agent ? ['id' => $this->agent->id, 'name' => $this->agent->name] : null),
        ];
    }
}
