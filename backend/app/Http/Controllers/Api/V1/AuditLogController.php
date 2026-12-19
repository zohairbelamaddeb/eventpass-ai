<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\AuditLogResource;
use App\Models\AuditLog;
use App\Support\OrganizationContext;
use Illuminate\Http\Request;

class AuditLogController extends Controller
{
    private const ALLOWED_ROLES = ['owner', 'admin'];

    public function __construct(private readonly OrganizationContext $context) {}

    public function index(Request $request)
    {
        $membership = $this->context->membership();

        if (! $membership || ! in_array($membership->role, self::ALLOWED_ROLES, true)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden.',
            ], 403);
        }

        $perPage = min(max((int) $request->integer('per_page', 20), 1), 100);

        $query = AuditLog::with('actor')
            ->where('organization_id', $this->context->id());

        if ($request->filled('action')) {
            $query->where('action', $request->string('action'));
        }

        if ($request->filled('target_type')) {
            $query->where('target_type', $request->string('target_type'));
        }

        return AuditLogResource::collection($query->latest()->paginate($perPage));
    }
}
