<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\Event;
use App\Models\EventCheckerAssignment;
use App\Models\Membership;
use App\Models\User;
use App\Services\AuditLogger;
use App\Support\OrganizationContext;
use Illuminate\Http\Request;

class EventCheckerAssignmentController extends Controller
{
    public function __construct(
        private readonly OrganizationContext $context,
        private readonly AuditLogger $auditLogger
    ) {}

    public function index(Event $event)
    {
        $this->authorize('update', $event);

        $orgId = $this->context->id();

        $assignedUsers = $event->assignedCheckers()
            ->whereHas('memberships', function ($q) use ($orgId) {
                $q->where('organization_id', $orgId)
                    ->where('role', 'checkin_staff')
                    ->where('status', 'active');
            })
            ->orderBy('users.name')
            ->get();

        $availableCheckers = User::whereHas('memberships', function ($q) use ($orgId) {
            $q->where('organization_id', $orgId)
                ->where('role', 'checkin_staff')
                ->where('status', 'active');
        })->orderBy('name')->get();

        return response()->json([
            'status' => 'success',
            'data' => UserResource::collection($assignedUsers),
            'available_checkers' => UserResource::collection($availableCheckers),
        ]);
    }

    public function store(Request $request, Event $event)
    {
        $this->authorize('update', $event);

        $validated = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
        ]);

        $orgId = $this->context->id();
        $targetUserId = (int) $validated['user_id'];

        $targetMembership = Membership::where('organization_id', $orgId)
            ->where('user_id', $targetUserId)
            ->where('role', 'checkin_staff')
            ->where('status', 'active')
            ->first();

        if (! $targetMembership) {
            return response()->json([
                'status' => 'error',
                'message' => 'Selected user must be an active checkin_staff member of this organization.',
                'errors' => [
                    'user_id' => ['Selected user must be an active checkin_staff member of this organization.'],
                ],
            ], 422);
        }

        $assignment = EventCheckerAssignment::withoutGlobalScope('organization')->firstOrCreate([
            'organization_id' => $orgId,
            'event_id' => $event->id,
            'user_id' => $targetUserId,
        ]);

        $this->auditLogger->log(
            $orgId,
            $request->user()?->id,
            'event_checker.assigned',
            'event',
            $event->id,
            ['checker_user_id' => $targetUserId]
        );

        $checker = User::findOrFail($targetUserId);

        return response()->json([
            'status' => 'success',
            'message' => 'Checker assigned to event successfully.',
            'data' => new UserResource($checker),
            'assignment_id' => $assignment->id,
        ], 201);
    }

    public function destroy(Request $request, Event $event, User $user)
    {
        $this->authorize('update', $event);

        $orgId = $this->context->id();

        $deleted = EventCheckerAssignment::withoutGlobalScope('organization')
            ->where('organization_id', $orgId)
            ->where('event_id', $event->id)
            ->where('user_id', $user->id)
            ->delete();

        if ($deleted === 0) {
            return response()->json([
                'status' => 'error',
                'message' => 'Checker assignment not found for this event.',
            ], 404);
        }

        $this->auditLogger->log(
            $orgId,
            $request->user()?->id,
            'event_checker.unassigned',
            'event',
            $event->id,
            ['checker_user_id' => $user->id]
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Checker removed from event successfully.',
        ]);
    }
}
