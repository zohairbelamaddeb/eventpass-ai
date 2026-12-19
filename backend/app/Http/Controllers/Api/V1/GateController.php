<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Gate\StoreGateRequest;
use App\Http\Requests\Gate\UpdateGateRequest;
use App\Http\Resources\GateResource;
use App\Models\Event;
use App\Models\Gate;
use App\Services\AuditLogger;
use App\Support\OrganizationContext;
use App\Support\RoleTranslator;
use Illuminate\Http\Request;

class GateController extends Controller
{
    public function __construct(
        private readonly OrganizationContext $context,
        private readonly AuditLogger $auditLogger
    ) {}

    public function index(Request $request)
    {
        $this->authorize('viewAny', Gate::class);

        $perPage = min(max((int) $request->integer('per_page', 15), 1), 100);

        $query = Gate::where('organization_id', $this->context->id())
            ->withCount('scannerDevices');

        if (RoleTranslator::isChecker($this->context->role())) {
            $user = $request->user();
            if ($request->filled('event_id')) {
                $targetEvent = Event::where('organization_id', $this->context->id())
                    ->whereKey((int) $request->input('event_id'))
                    ->first();

                if ($targetEvent && ! $user->isAssignedToEvent($targetEvent)) {
                    return response()->json([
                        'status' => 'error',
                        'message' => 'Forbidden. You are not assigned to this event.',
                    ], 403);
                }
            }

            $query->whereHas('event.assignedCheckers', function ($q) use ($user) {
                $q->where('users.id', $user->id)
                    ->where('event_checker_assignments.organization_id', $this->context->id());
            });
        }

        if ($request->filled('event_id')) {
            $query->where('event_id', (int) $request->input('event_id'));
        }

        return GateResource::collection($query->latest()->paginate($perPage));
    }

    public function store(StoreGateRequest $request)
    {
        $this->authorize('create', Gate::class);

        $orgId = $this->context->id();
        $validated = $request->validated();
        $validated['organization_id'] = $orgId;

        $gate = Gate::create($validated);

        $this->auditLogger->log(
            $orgId,
            $request->user()?->id,
            'gate.created',
            'gate',
            $gate->id,
            [
                'event_id' => $gate->event_id,
                'name' => $gate->name,
            ]
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Gate created successfully',
            'data' => new GateResource($gate),
        ], 201);
    }

    public function show(Gate $gate)
    {
        $this->authorize('view', $gate);

        $gate->loadCount('scannerDevices');

        return response()->json([
            'status' => 'success',
            'data' => new GateResource($gate),
        ]);
    }

    public function update(UpdateGateRequest $request, Gate $gate)
    {
        $this->authorize('update', $gate);

        $gate->fill($request->validated());
        $changedFields = array_keys($gate->getDirty());
        $gate->save();

        $this->auditLogger->log(
            $gate->organization_id,
            $request->user()?->id,
            'gate.updated',
            'gate',
            $gate->id,
            [
                'changed_fields' => $changedFields,
            ]
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Gate updated successfully',
            'data' => new GateResource($gate),
        ]);
    }

    public function destroy(Request $request, Gate $gate)
    {
        $this->authorize('delete', $gate);

        $orgId = $gate->organization_id;
        $gateId = $gate->id;

        $gate->delete();

        $this->auditLogger->log(
            $orgId,
            $request->user()?->id,
            'gate.deleted',
            'gate',
            $gateId
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Gate deleted successfully',
        ]);
    }
}
