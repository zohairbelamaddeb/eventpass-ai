<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ScannerDeviceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'gate_id' => $this->gate_id,
            'device_label' => $this->device_label,
            'status' => $this->status,
            'last_seen_at' => $this->last_seen_at?->toIso8601String(),
            'gate' => $this->whenLoaded('gate', fn () => new GateResource($this->gate)),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
