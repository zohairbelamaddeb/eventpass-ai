<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\ParticipantResource;
use App\Models\Participant;
use App\Support\OrganizationContext;
use App\Support\RoleTranslator;
use Illuminate\Http\Request;

class ParticipantController extends Controller
{
    private const VIEW_ROLES = ['owner', 'admin', 'event_manager', 'checkin_staff'];

    public function __construct(private readonly OrganizationContext $context) {}

    public function index(Request $request)
    {
        $membership = $this->context->membership();
        if (! $membership || ! in_array($membership->role, self::VIEW_ROLES, true)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden.',
            ], 403);
        }

        $perPage = min(max((int) $request->integer('per_page', 15), 1), 100);

        $query = Participant::where('organization_id', $this->context->id())
            ->withCount('registrations');

        if (RoleTranslator::isChecker($membership->role)) {
            $userId = $request->user()->id;
            $query->whereHas('registrations.event.assignedCheckers', function ($q) use ($userId) {
                $q->where('users.id', $userId)
                    ->where('event_checker_assignments.organization_id', $this->context->id());
            });
        }

        if ($request->filled('search')) {
            $search = '%'.$request->string('search').'%';
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', $search)
                    ->orWhere('email', 'like', $search)
                    ->orWhere('external_reference', 'like', $search);
            });
        }

        return ParticipantResource::collection($query->latest()->paginate($perPage));
    }

    public function show(Request $request, Participant $participant)
    {
        $membership = $this->context->membership();
        if (
            ! $membership
            || $participant->organization_id !== $this->context->id()
            || ! in_array($membership->role, self::VIEW_ROLES, true)
        ) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden.',
            ], 403);
        }

        if (RoleTranslator::isChecker($membership->role)) {
            $userId = $request->user()->id;
            $allowed = $participant->registrations()
                ->whereHas('event.assignedCheckers', function ($q) use ($userId) {
                    $q->where('users.id', $userId)
                        ->where('event_checker_assignments.organization_id', $this->context->id());
                })
                ->exists();

            if (! $allowed) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Forbidden. Participant does not belong to an assigned event.',
                ], 403);
            }
        }

        $participant->loadCount('registrations');

        return new ParticipantResource($participant);
    }
}
