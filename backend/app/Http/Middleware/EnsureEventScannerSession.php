<?php

namespace App\Http\Middleware;

use App\Models\Event;
use App\Models\EventScannerSession;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureEventScannerSession
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $plainToken = $request->bearerToken();
        if (! $plainToken) {
            return response()->json(['status' => 'error', 'message' => 'Scanner activation required.'], 401);
        }

        $scannerSession = EventScannerSession::with(['access.event', 'access.gate', 'access.organization'])
            ->where('token_hash', hash('sha256', $plainToken))
            ->whereNull('revoked_at')
            ->where('expires_at', '>', now())
            ->first();
        $access = $scannerSession?->access;

        if (
            ! $scannerSession
            || ! $access
            || $access->revoked_at !== null
            || $access->expires_at->isPast()
            || $access->organization?->status !== 'active'
            || ! $access->event
        ) {
            return response()->json(['status' => 'error', 'message' => 'Scanner access is expired or revoked.'], 401);
        }

        $eventParameter = $request->route('event');
        if ($eventParameter !== null) {
            $eventId = $eventParameter instanceof Event ? $eventParameter->id : (int) $eventParameter;
            if ((int) $access->event_id !== $eventId) {
                return response()->json(['status' => 'error', 'message' => 'This scanner is not authorized for this event.'], 403);
            }
        }

        $scannerSession->forceFill(['last_used_at' => now()])->save();
        $request->attributes->set('event_scanner_session', $scannerSession);

        return $next($request);
    }
}
