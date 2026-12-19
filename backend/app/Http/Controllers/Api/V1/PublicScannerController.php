<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\EventScannerAccess;
use App\Models\EventScannerSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicScannerController extends Controller
{
    public function activate(Request $request): JsonResponse
    {
        $validated = $request->validate(['code' => ['required', 'string', 'size:48']]);
        $access = EventScannerAccess::with(['event', 'gate', 'organization'])
            ->where('code_hash', hash('sha256', strtoupper(trim($validated['code']))))
            ->whereNull('revoked_at')
            ->where('expires_at', '>', now())
            ->first();

        if (! $access || $access->organization?->status !== 'active' || ! $access->event) {
            return response()->json(['status' => 'error', 'message' => 'Code invalide, expiré ou désactivé.'], 422);
        }

        $plainToken = bin2hex(random_bytes(32));
        $expiresAt = min($access->expires_at, now()->addHours(12));
        EventScannerSession::create([
            'event_scanner_access_id' => $access->id,
            'token_hash' => hash('sha256', $plainToken),
            'expires_at' => $expiresAt,
        ]);

        return response()->json([
            'status' => 'success',
            'data' => [
                'session_token' => $plainToken,
                'expires_at' => $expiresAt->toIso8601String(),
                'event' => [
                    'id' => $access->event->id,
                    'title' => $access->event->title,
                    'start_at' => $access->event->start_at?->toIso8601String(),
                    'end_at' => $access->event->end_at?->toIso8601String(),
                ],
                'gate' => $access->gate ? ['id' => $access->gate->id, 'name' => $access->gate->name] : null,
            ],
        ]);
    }

    public function show(Request $request): array
    {
        $scannerSession = $request->attributes->get('event_scanner_session');
        $access = $scannerSession->access;

        return [
            'status' => 'success',
            'data' => [
                'expires_at' => $scannerSession->expires_at->toIso8601String(),
                'event' => [
                    'id' => $access->event->id,
                    'title' => $access->event->title,
                    'start_at' => $access->event->start_at?->toIso8601String(),
                    'end_at' => $access->event->end_at?->toIso8601String(),
                ],
                'gate' => $access->gate ? ['id' => $access->gate->id, 'name' => $access->gate->name] : null,
            ],
        ];
    }

    public function revokeSession(Request $request): array
    {
        $scannerSession = $request->attributes->get('event_scanner_session');
        $scannerSession->forceFill(['revoked_at' => now()])->save();

        return ['status' => 'success', 'message' => 'Scanner session ended.'];
    }
}
