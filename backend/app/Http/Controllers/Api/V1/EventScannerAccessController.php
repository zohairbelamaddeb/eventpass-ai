<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\EventScannerAccess;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class EventScannerAccessController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger) {}

    public function show(Event $event): array
    {
        $this->authorize('update', $event);

        $access = EventScannerAccess::where('event_id', $event->id)
            ->whereNull('revoked_at')
            ->where('expires_at', '>', now())
            ->latest('id')
            ->first();

        return [
            'status' => 'success',
            'data' => $access ? [
                'active' => true,
                'expires_at' => $access->expires_at->toIso8601String(),
                'gate_id' => $access->gate_id,
            ] : ['active' => false],
        ];
    }

    public function store(Request $request, Event $event): array
    {
        $this->authorize('update', $event);
        $validated = $request->validate([
            'gate_id' => [
                'nullable',
                'integer',
                Rule::exists('gates', 'id')->where('organization_id', $event->organization_id)->where('event_id', $event->id),
            ],
        ]);

        $expiresAt = $event->end_at?->copy()->addHours(6) ?? now()->addDay();
        if ($expiresAt->isPast()) {
            throw ValidationException::withMessages(['event' => ['Scanner access cannot be created after this event has ended.']]);
        }

        $plainCode = strtoupper(bin2hex(random_bytes(24)));
        $access = DB::transaction(function () use ($event, $request, $validated, $plainCode, $expiresAt) {
            $activeAccesses = EventScannerAccess::where('event_id', $event->id)->whereNull('revoked_at')->get();
            foreach ($activeAccesses as $activeAccess) {
                $activeAccess->forceFill(['revoked_at' => now()])->save();
            }

            return EventScannerAccess::create([
                'organization_id' => $event->organization_id,
                'event_id' => $event->id,
                'gate_id' => $validated['gate_id'] ?? null,
                'created_by' => $request->user()?->id,
                'code_hash' => hash('sha256', $plainCode),
                'expires_at' => $expiresAt,
            ]);
        });

        $this->auditLogger->log(
            $event->organization_id,
            $request->user()?->id,
            'event_scanner_access.created',
            'event',
            $event->id,
            ['scanner_access_id' => $access->id, 'gate_id' => $access->gate_id, 'expires_at' => $expiresAt->toIso8601String()]
        );

        return [
            'status' => 'success',
            'message' => 'Scanner activation code generated. Previous codes have been revoked.',
            'data' => [
                'activation_code' => $plainCode,
                'expires_at' => $expiresAt->toIso8601String(),
                'event' => ['id' => $event->id, 'title' => $event->title],
                'gate' => $access->gate_id ? ['id' => $access->gate_id, 'name' => $access->gate?->name] : null,
            ],
        ];
    }

    public function destroy(Request $request, Event $event): array
    {
        $this->authorize('update', $event);
        $activeAccesses = EventScannerAccess::where('event_id', $event->id)->whereNull('revoked_at')->get();
        foreach ($activeAccesses as $access) {
            $access->forceFill(['revoked_at' => now()])->save();
        }

        $this->auditLogger->log(
            $event->organization_id,
            $request->user()?->id,
            'event_scanner_access.revoked',
            'event',
            $event->id,
            ['revoked_count' => $activeAccesses->count()]
        );

        return ['status' => 'success', 'message' => 'Scanner access revoked.'];
    }
}
