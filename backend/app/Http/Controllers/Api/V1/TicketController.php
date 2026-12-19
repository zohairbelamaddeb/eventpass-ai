<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\OrganizerTicketResource;
use App\Http\Resources\PublicTicketResource;
use App\Models\Event;
use App\Models\Ticket;
use App\Services\AuditLogger;
use App\Support\OrganizationContext;
use Illuminate\Http\Request;

class TicketController extends Controller
{
    private const MANAGE_ROLES = ['owner', 'admin', 'event_manager'];

    public function __construct(
        private readonly OrganizationContext $context,
        private readonly AuditLogger $auditLogger
    ) {}

    public function index(Request $request, Event $event)
    {
        $this->authorize('view', $event);

        $membership = $this->context->membership();
        if (! $membership || ! in_array($membership->role, self::MANAGE_ROLES, true)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden.',
            ], 403);
        }

        $perPage = min(max((int) $request->integer('per_page', 15), 1), 100);

        $query = Ticket::with(['registration.participant'])
            ->where('organization_id', $this->context->id())
            ->whereHas('registration', fn ($q) => $q->where('event_id', $event->id));

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        return OrganizerTicketResource::collection($query->latest()->paginate($perPage));
    }

    public function show(string $token)
    {
        $tokenHash = Ticket::hashToken($token);

        $ticket = Ticket::withoutGlobalScope('organization')
            ->with(['registration.event', 'registration.participant'])
            ->where('token_hash', $tokenHash)
            ->first();

        if (! $ticket) {
            return response()->json([
                'status' => 'error',
                'message' => 'Ticket not found or invalid.',
            ], 404);
        }

        return response()->json([
            'status' => 'success',
            'data' => new PublicTicketResource($ticket),
        ]);
    }

    public function revoke(Request $request, Ticket $ticket)
    {
        $this->authorize('revoke', $ticket);

        if ($ticket->status === 'revoked') {
            return response()->json([
                'status' => 'error',
                'message' => 'Ticket is already revoked.',
            ], 400);
        }

        if ($ticket->status === 'used') {
            return response()->json([
                'status' => 'error',
                'message' => 'Cannot revoke a ticket that has already been used.',
            ], 422);
        }

        $ticket->revoke();
        $ticket->loadMissing(['registration.event', 'registration.participant']);

        $this->auditLogger->log(
            $ticket->organization_id,
            $request->user()?->id,
            'ticket.revoked',
            'ticket',
            $ticket->id,
            [
                'registration_id' => $ticket->registration_id,
                'event_id' => $ticket->registration?->event_id,
            ]
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Ticket revoked successfully.',
            'data' => new PublicTicketResource($ticket),
        ]);
    }
}
