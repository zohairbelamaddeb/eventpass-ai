<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Membership\StoreMembershipRequest;
use App\Http\Requests\Membership\UpdateMembershipRequest;
use App\Http\Resources\MembershipResource;
use App\Models\Membership;
use App\Models\User;
use App\Services\AuditLogger;
use App\Support\OrganizationContext;
use Illuminate\Http\Request;

class MembershipController extends Controller
{
    public function __construct(
        private readonly OrganizationContext $context,
        private readonly AuditLogger $auditLogger
    ) {}

    public function index(Request $request)
    {
        $this->authorize('viewAny', Membership::class);

        $perPage = min(max((int) $request->integer('per_page', 15), 1), 100);

        $query = Membership::with('user')
            ->where('organization_id', $this->context->id());

        if ($request->filled('role')) {
            $query->where('role', $request->string('role'));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        if ($request->filled('search')) {
            $search = '%'.$request->string('search').'%';
            $query->whereHas('user', function ($q) use ($search) {
                $q->where('name', 'like', $search)
                    ->orWhere('email', 'like', $search);
            });
        }

        return MembershipResource::collection($query->latest()->paginate($perPage));
    }

    public function store(StoreMembershipRequest $request)
    {
        $this->authorize('create', Membership::class);

        $validated = $request->validated();
        $orgId = $this->context->id();
        $targetUser = User::where('email', strtolower(trim($validated['email'])))->firstOrFail();

        $exists = Membership::where('organization_id', $orgId)
            ->where('user_id', $targetUser->id)
            ->exists();

        if ($exists) {
            return response()->json([
                'status' => 'error',
                'message' => 'User is already a member of this organization.',
            ], 422);
        }

        $membership = Membership::create([
            'organization_id' => $orgId,
            'user_id' => $targetUser->id,
            'role' => $validated['role'],
            'status' => $validated['status'] ?? 'active',
        ]);

        $membership->load('user');

        $this->auditLogger->log(
            $orgId,
            $request->user()?->id,
            'membership.created',
            'membership',
            $membership->id,
            [
                'target_user_id' => $targetUser->id,
                'role' => $membership->role,
                'status' => $membership->status,
            ]
        );

        return (new MembershipResource($membership))
            ->response()
            ->setStatusCode(201);
    }

    public function update(UpdateMembershipRequest $request, Membership $membership)
    {
        $this->authorize('update', $membership);

        $validated = $request->validated();
        $actorMembership = $this->context->membership();

        if (isset($validated['role']) && $validated['role'] === 'owner' && $actorMembership?->role !== 'owner') {
            return response()->json([
                'status' => 'error',
                'message' => 'Only an owner can assign the owner role.',
            ], 403);
        }

        $willDemoteOrSuspendOwner = $membership->role === 'owner'
            && $membership->status === 'active'
            && (
                (isset($validated['role']) && $validated['role'] !== 'owner')
                || (isset($validated['status']) && $validated['status'] !== 'active')
            );

        if ($willDemoteOrSuspendOwner && $this->activeOwnersCount($membership->organization_id) <= 1) {
            return response()->json([
                'status' => 'error',
                'message' => 'Cannot demote or suspend the last active owner.',
            ], 422);
        }

        $membership->fill($validated);
        $changedFields = array_keys($membership->getDirty());
        $membership->save();
        $membership->load('user');

        $this->auditLogger->log(
            $membership->organization_id,
            $request->user()?->id,
            'membership.updated',
            'membership',
            $membership->id,
            [
                'changed_fields' => $changedFields,
                'role' => $membership->role,
                'status' => $membership->status,
            ]
        );

        return new MembershipResource($membership);
    }

    public function destroy(Request $request, Membership $membership)
    {
        $this->authorize('delete', $membership);

        if ($membership->role === 'owner'
            && $membership->status === 'active'
            && $this->activeOwnersCount($membership->organization_id) <= 1
        ) {
            return response()->json([
                'status' => 'error',
                'message' => 'Cannot remove the last active owner.',
            ], 422);
        }

        $orgId = $membership->organization_id;
        $membershipId = $membership->id;
        $targetUserId = $membership->user_id;

        $membership->delete();

        $this->auditLogger->log(
            $orgId,
            $request->user()?->id,
            'membership.deleted',
            'membership',
            $membershipId,
            ['target_user_id' => $targetUserId]
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Membership removed successfully',
        ]);
    }

    private function activeOwnersCount(int $organizationId): int
    {
        return Membership::where('organization_id', $organizationId)
            ->where('role', 'owner')
            ->where('status', 'active')
            ->count();
    }
}
