<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\CheckIn\ScanCheckInRequest;
use App\Http\Resources\CheckInResource;
use App\Http\Resources\PublicParticipantResource;
use App\Models\CheckIn;
use App\Models\Event;
use App\Models\EventScannerAccess;
use App\Models\EventScannerSession;
use App\Models\ScannerDevice;
use App\Models\Ticket;
use App\Services\AuditLogger;
use App\Support\OrganizationContext;
use App\Support\RoleTranslator;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CheckInController extends Controller
{
    private const ALLOWED_ROLES = ['owner', 'admin', 'event_manager', 'checkin_staff'];

    public function __construct(
        private readonly OrganizationContext $context,
        private readonly AuditLogger $auditLogger
    ) {}

    public function index(Request $request, Event $event)
    {
        $membership = $this->context->membership();

        if (
            ! $membership
            || $event->organization_id !== $this->context->id()
            || ! in_array($membership->role, self::ALLOWED_ROLES, true)
        ) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden.',
            ], 403);
        }

        if (RoleTranslator::isChecker($membership->role) && ! $request->user()->isAssignedToEvent($event)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden. You are not assigned to this event.',
            ], 403);
        }

        $perPage = min(max((int) $request->integer('per_page', 15), 1), 100);

        $query = CheckIn::with(['ticket.registration.participant', 'gate', 'device', 'agent'])
            ->where('organization_id', $this->context->id())
            ->where('event_id', $event->id);

        if ($request->has('result') && $request->input('result') !== '') {
            $query->where('result', filter_var($request->input('result'), FILTER_VALIDATE_BOOLEAN));
        }

        if ($request->filled('gate_id')) {
            $query->where('gate_id', (int) $request->input('gate_id'));
        }

        return CheckInResource::collection($query->latest('scanned_at')->paginate($perPage));
    }

    public function scan(ScanCheckInRequest $request, Event $event)
    {
        $scannerSession = $request->attributes->get('event_scanner_session');
        $membership = $this->context->membership();
        $scannerAccess = $scannerSession?->access;

        if ($scannerSession !== null) {
            if (! $scannerAccess || (int) $scannerAccess->event_id !== (int) $event->id || (int) $scannerAccess->organization_id !== (int) $event->organization_id) {
                return response()->json(['status' => 'error', 'message' => 'This scanner is not authorized for this event.'], 403);
            }
        } else {
            if (! $membership || $event->organization_id !== $this->context->id() || ! in_array($membership->role, self::ALLOWED_ROLES, true)) {
                return response()->json(['status' => 'error', 'message' => 'Forbidden.'], 403);
            }

            if (RoleTranslator::isChecker($membership->role) && ! $request->user()->isAssignedToEvent($event)) {
                return response()->json(['status' => 'error', 'message' => 'Forbidden. You are not assigned to this event.'], 403);
            }
        }

        $validated = $request->validated();
        $rawToken = (string) ($validated['token'] ?? $validated['token_hash']);
        $tokenHash = Ticket::hashToken($rawToken);
        $gateId = $scannerAccess?->gate_id ?? ($validated['gate_id'] ?? null);
        $deviceId = $validated['device_id'] ?? null;
        $organizationId = $scannerAccess?->organization_id ?? $this->context->id();
        $agentId = $request->user()?->id;

        return DB::transaction(function () use ($event, $tokenHash, $gateId, $deviceId, $scannerSession, $organizationId, $agentId) {
            if ($scannerSession !== null) {
                $lockedSession = EventScannerSession::whereKey($scannerSession->id)->lockForUpdate()->first();
                $lockedAccess = $lockedSession
                    ? EventScannerAccess::whereKey($lockedSession->event_scanner_access_id)->lockForUpdate()->first()
                    : null;

                if (
                    ! $lockedSession
                    || ! $lockedAccess
                    || $lockedSession->revoked_at !== null
                    || $lockedSession->expires_at->isPast()
                    || $lockedAccess->revoked_at !== null
                    || $lockedAccess->expires_at->isPast()
                    || (int) $lockedAccess->event_id !== (int) $event->id
                ) {
                    return response()->json(['status' => 'error', 'message' => 'Scanner access is expired or revoked.'], 401);
                }
            }

            if ($deviceId !== null) {
                ScannerDevice::where('id', $deviceId)
                    ->where('organization_id', $organizationId)
                    ->update(['last_seen_at' => now()]);
            }

            $ticket = Ticket::with(['registration.participant'])
                ->where('token_hash', $tokenHash)
                ->where('organization_id', $organizationId)
                ->whereHas('registration', function ($query) use ($event) {
                    $query->where('event_id', $event->id);
                })
                ->lockForUpdate()
                ->first();

            if (! $ticket) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Invalid ticket or ticket does not belong to this event.',
                ], 404);
            }

            if ($ticket->status === 'used') {
                CheckIn::create([
                    'organization_id' => $organizationId,
                    'event_id' => $event->id,
                    'ticket_id' => $ticket->id,
                    'gate_id' => $gateId,
                    'device_id' => $deviceId,
                    'agent_id' => $agentId,
                    'scanned_at' => now(),
                    'result' => false,
                ]);

                $this->auditLogger->log(
                    $organizationId,
                    $agentId,
                    'check_in.denied',
                    'ticket',
                    $ticket->id,
                    [
                        'event_id' => $event->id,
                        'gate_id' => $gateId,
                        'device_id' => $deviceId,
                        'reason' => 'already_used',
                    ]
                );

                return response()->json([
                    'status' => 'error',
                    'message' => 'Ticket has already been used (Double check-in prevented).',
                ], 400);
            }

            if ($ticket->status === 'revoked') {
                $this->auditLogger->log(
                    $organizationId,
                    $agentId,
                    'check_in.denied',
                    'ticket',
                    $ticket->id,
                    [
                        'event_id' => $event->id,
                        'gate_id' => $gateId,
                        'device_id' => $deviceId,
                        'reason' => 'revoked',
                    ]
                );

                return response()->json([
                    'status' => 'error',
                    'message' => 'Ticket has been revoked.',
                ], 400);
            }

            if ($ticket->status !== 'valid') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Ticket is not valid for check-in.',
                ], 400);
            }

            $ticket->update([
                'status' => 'used',
            ]);

            $checkIn = CheckIn::create([
                'organization_id' => $organizationId,
                'event_id' => $event->id,
                'ticket_id' => $ticket->id,
                'gate_id' => $gateId,
                'device_id' => $deviceId,
                'agent_id' => $agentId,
                'scanned_at' => now(),
                'result' => true,
            ]);

            $this->auditLogger->log(
                $organizationId,
                $agentId,
                'check_in.granted',
                'check_in',
                $checkIn->id,
                [
                    'event_id' => $event->id,
                    'ticket_id' => $ticket->id,
                    'gate_id' => $gateId,
                    'device_id' => $deviceId,
                ]
            );

            $participant = $ticket->registration?->participant;

            return response()->json([
                'status' => 'success',
                'message' => 'Access granted. Check-in recorded successfully.',
                'data' => [
                    'check_in' => new CheckInResource($checkIn),
                    'participant' => $participant ? new PublicParticipantResource($participant) : null,
                ],
            ], 200);
        });
    }
}
