<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\ScannerDevice\StoreScannerDeviceRequest;
use App\Http\Requests\ScannerDevice\UpdateScannerDeviceRequest;
use App\Http\Resources\ScannerDeviceResource;
use App\Models\Gate;
use App\Models\ScannerDevice;
use App\Services\AuditLogger;
use App\Support\OrganizationContext;
use App\Support\RoleTranslator;
use Illuminate\Http\Request;

class ScannerDeviceController extends Controller
{
    public function __construct(
        private readonly OrganizationContext $context,
        private readonly AuditLogger $auditLogger
    ) {}

    public function index(Request $request)
    {
        $this->authorize('viewAny', ScannerDevice::class);

        $perPage = min(max((int) $request->integer('per_page', 15), 1), 100);

        $query = ScannerDevice::with('gate')
            ->where('organization_id', $this->context->id());

        if (RoleTranslator::isChecker($this->context->role())) {
            $user = $request->user();

            if ($request->filled('gate_id')) {
                $gate = Gate::with('event')
                    ->where('organization_id', $this->context->id())
                    ->whereKey((int) $request->input('gate_id'))
                    ->first();

                if ($gate && (! $gate->event || ! $user->isAssignedToEvent($gate->event))) {
                    return response()->json([
                        'status' => 'error',
                        'message' => 'Forbidden. You are not assigned to this gate event.',
                    ], 403);
                }
            }

            $hasAssignments = $user->assignedCheckInEvents()
                ->where('event_checker_assignments.organization_id', $this->context->id())
                ->exists();

            if (! $hasAssignments) {
                $query->whereRaw('1 = 0');
            } else {
                $query->where(function ($q) use ($user) {
                    $q->whereNull('gate_id')
                        ->orWhereHas('gate.event.assignedCheckers', function ($sub) use ($user) {
                            $sub->where('users.id', $user->id)
                                ->where('event_checker_assignments.organization_id', $this->context->id());
                        });
                });
            }
        }

        if ($request->filled('gate_id')) {
            $query->where('gate_id', (int) $request->input('gate_id'));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        return ScannerDeviceResource::collection($query->latest()->paginate($perPage));
    }

    public function store(StoreScannerDeviceRequest $request)
    {
        $this->authorize('create', ScannerDevice::class);

        $orgId = $this->context->id();
        $validated = $request->validated();
        $validated['organization_id'] = $orgId;
        $validated['status'] = 'active';

        $device = ScannerDevice::create($validated);
        $device->load('gate');

        $this->auditLogger->log(
            $orgId,
            $request->user()?->id,
            'scanner_device.created',
            'scanner_device',
            $device->id,
            [
                'gate_id' => $device->gate_id,
                'device_label' => $device->device_label,
            ]
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Scanner device registered successfully',
            'data' => new ScannerDeviceResource($device),
        ], 201);
    }

    public function show(ScannerDevice $device)
    {
        $this->authorize('view', $device);

        $device->load('gate');

        return response()->json([
            'status' => 'success',
            'data' => new ScannerDeviceResource($device),
        ]);
    }

    public function update(UpdateScannerDeviceRequest $request, ScannerDevice $device)
    {
        $this->authorize('update', $device);

        $device->fill($request->validated());
        $changedFields = array_keys($device->getDirty());
        $device->save();
        $device->load('gate');

        $this->auditLogger->log(
            $device->organization_id,
            $request->user()?->id,
            'scanner_device.updated',
            'scanner_device',
            $device->id,
            [
                'changed_fields' => $changedFields,
                'status' => $device->status,
            ]
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Scanner device updated successfully',
            'data' => new ScannerDeviceResource($device),
        ]);
    }

    public function destroy(Request $request, ScannerDevice $device)
    {
        $this->authorize('delete', $device);

        $orgId = $device->organization_id;
        $deviceId = $device->id;

        $device->delete();

        $this->auditLogger->log(
            $orgId,
            $request->user()?->id,
            'scanner_device.deleted',
            'scanner_device',
            $deviceId
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Scanner device deleted successfully',
        ]);
    }
}
