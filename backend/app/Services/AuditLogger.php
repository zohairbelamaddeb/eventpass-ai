<?php

namespace App\Services;

use App\Models\AuditLog;
use Illuminate\Support\Arr;

class AuditLogger
{
    private const SENSITIVE_KEYS = [
        'password',
        'token',
        'token_hash',
        'ticket_token',
        'access_token',
        'email',
        'phone',
    ];

    public function log(
        ?int $organizationId,
        ?int $actorId,
        string $action,
        string $targetType,
        ?int $targetId = null,
        array $metadata = []
    ): AuditLog {
        return AuditLog::withoutGlobalScope('organization')->create([
            'organization_id' => $organizationId,
            'actor_id' => $actorId,
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'metadata' => $this->sanitizeMetadata($metadata),
        ]);
    }

    private function sanitizeMetadata(array $metadata): array
    {
        return Arr::except($metadata, self::SENSITIVE_KEYS);
    }
}
