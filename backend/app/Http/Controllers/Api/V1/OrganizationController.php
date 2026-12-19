<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Organization\StoreOrganizationRequest;
use App\Http\Requests\Organization\UpdateOrganizationRequest;
use App\Http\Resources\OrganizationResource;
use App\Models\Membership;
use App\Models\Organization;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class OrganizationController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger) {}

    public function index(Request $request)
    {
        $organizations = $request->user()
            ->organizations()
            ->where('organizations.status', 'active')
            ->wherePivot('status', 'active')
            ->latest('organizations.created_at')
            ->get();

        return OrganizationResource::collection($organizations);
    }

    public function store(StoreOrganizationRequest $request)
    {
        $validated = $request->validated();

        $organization = DB::transaction(function () use ($validated, $request) {
            $organization = Organization::create([
                'name' => $validated['name'],
                'slug' => $validated['slug'],
                'status' => 'active',
                'branding_settings' => $validated['branding_settings'] ?? null,
            ]);

            Membership::create([
                'organization_id' => $organization->id,
                'user_id' => $request->user()->id,
                'role' => 'owner',
                'status' => 'active',
            ]);

            return $organization;
        });

        $this->auditLogger->log(
            $organization->id,
            $request->user()?->id,
            'organization.created',
            'organization',
            $organization->id,
            [
                'name' => $organization->name,
                'slug' => $organization->slug,
            ]
        );

        $organizationWithPivot = $request->user()
            ->organizations()
            ->where('organizations.id', $organization->id)
            ->first();

        return (new OrganizationResource($organizationWithPivot ?? $organization))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Organization $organization)
    {
        $this->authorize('view', $organization);

        return new OrganizationResource($organization);
    }

    public function update(UpdateOrganizationRequest $request, Organization $organization)
    {
        $this->authorize('update', $organization);

        $organization->fill($request->validated());
        $changedFields = array_keys($organization->getDirty());
        $organization->save();

        $this->auditLogger->log(
            $organization->id,
            $request->user()?->id,
            'organization.updated',
            'organization',
            $organization->id,
            [
                'changed_fields' => $changedFields,
            ]
        );

        return new OrganizationResource($organization);
    }

    public function destroy(Request $request, Organization $organization)
    {
        $this->authorize('delete', $organization);

        $orgId = $organization->id;
        $slug = $organization->slug;

        $this->auditLogger->log(
            $orgId,
            $request->user()?->id,
            'organization.deleted',
            'organization',
            $orgId,
            [
                'slug' => $slug,
            ]
        );

        $organization->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'Organization deleted successfully',
        ]);
    }
}
