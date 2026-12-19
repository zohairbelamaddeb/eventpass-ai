<?php

namespace App\Http\Middleware;

use App\Models\Membership;
use App\Models\Organization;
use App\Support\OrganizationContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureOrganizationContext
{
    public function __construct(private readonly OrganizationContext $context) {}

    public function handle(Request $request, Closure $next): Response
    {
        $this->context->clear($request);

        $user = $request->user();
        if (! $user) {
            return response()->json([
                'status' => 'error',
                'message' => 'Unauthenticated.',
            ], 401);
        }

        $rawOrgId = $request->header('X-Organization-Id');
        if ($rawOrgId === null || $rawOrgId === '') {
            return response()->json([
                'status' => 'error',
                'message' => 'Missing X-Organization-Id header.',
            ], 400);
        }

        if (! ctype_digit((string) $rawOrgId) || (int) $rawOrgId <= 0) {
            return response()->json([
                'status' => 'error',
                'message' => 'Invalid X-Organization-Id header.',
            ], 400);
        }

        $orgId = (int) $rawOrgId;

        $organization = Organization::where('id', $orgId)
            ->where('status', 'active')
            ->first();

        if (! $organization) {
            return response()->json([
                'status' => 'error',
                'message' => 'Access to this organization is denied.',
            ], 403);
        }

        $membership = Membership::where('organization_id', $organization->id)
            ->where('user_id', $user->id)
            ->where('status', 'active')
            ->first();

        if (! $membership) {
            return response()->json([
                'status' => 'error',
                'message' => 'Access to this organization is denied.',
            ], 403);
        }

        $this->context->set($organization, $membership, $request);

        return $next($request);
    }
}
