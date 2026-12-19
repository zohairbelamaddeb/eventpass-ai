<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Resources\OrganizationResource;
use App\Http\Resources\UserResource;
use App\Models\Membership;
use App\Models\Organization;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger) {}

    public function register(RegisterRequest $request)
    {
        $validated = $request->validated();
        $hasOrganization = ! empty($validated['organization_name']);
        $accountPurpose = $validated['account_purpose'] ?? ($hasOrganization ? 'organizer' : 'participant');

        try {
            [$user, $organization] = DB::transaction(function () use ($validated, $hasOrganization, $accountPurpose) {
                $user = User::create([
                    'name' => $validated['name'],
                    'email' => strtolower(trim($validated['email'])),
                    'password' => Hash::make($validated['password']),
                    'account_purpose' => $accountPurpose,
                ]);

                $organization = null;
                if ($hasOrganization) {
                    $organization = Organization::create([
                        'name' => $validated['organization_name'],
                        'slug' => $validated['organization_slug'] ?? $this->organizationSlug($validated['organization_name'], $user->id),
                        'status' => 'active',
                    ]);

                    $this->createOrganizerMembership($organization, $user);
                }

                return [$user, $organization];
            });

            $this->auditLogger->log(
                $organization?->id,
                $user->id,
                'auth.register',
                'user',
                $user->id,
                array_filter([
                    'account_purpose' => $validated['account_purpose'] ?? ($hasOrganization ? 'organizer' : 'participant'),
                    'organization_slug' => $organization?->slug,
                ])
            );

            $token = $user->createToken('auth_token')->plainTextToken;
            $organizations = $this->activeOrganizationsFor($user);

            return response()->json([
                'status' => 'success',
                'message' => 'Registration successful',
                'access_token' => $token,
                'token_type' => 'Bearer',
                'user' => new UserResource($user),
                'organization' => $organization ? new OrganizationResource($organizations->first() ?? $organization) : null,
                'organizations' => OrganizationResource::collection($organizations),
            ], 201);
        } catch (\Throwable) {
            return response()->json([
                'status' => 'error',
                'message' => 'Registration failed',
            ], 500);
        }
    }

    public function login(LoginRequest $request)
    {
        $validated = $request->validated();
        $email = strtolower(trim($validated['email']));

        $user = User::where('email', $email)->first();

        if (! $user || ! Hash::check($validated['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        $organizations = $this->activeOrganizationsFor($user);

        $token = $user->createToken('auth_token')->plainTextToken;

        $this->auditLogger->log(
            null,
            $user->id,
            'auth.login',
            'user',
            $user->id
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Login successful',
            'access_token' => $token,
            'token_type' => 'Bearer',
            'user' => new UserResource($user),
            'organizations' => OrganizationResource::collection($organizations),
        ]);
    }

    public function logout(Request $request)
    {
        $user = $request->user();
        $user?->currentAccessToken()?->delete();

        $this->auditLogger->log(
            null,
            $user?->id,
            'auth.logout',
            'user',
            $user?->id
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Logged out successfully',
        ]);
    }

    public function userProfile(Request $request)
    {
        $user = $request->user();
        $organizations = $this->activeOrganizationsFor($user);

        return response()->json([
            'status' => 'success',
            'user' => new UserResource($user),
            'organizations' => OrganizationResource::collection($organizations),
        ]);
    }

    private function activeOrganizationsFor(User $user)
    {
        return $user->organizations()
            ->where('organizations.status', 'active')
            ->wherePivot('status', 'active')
            ->get();
    }

    private function organizationSlug(string $organizationName, int $userId): string
    {
        $slugPrefix = Str::slug($organizationName) ?: 'organisation';

        return Str::limit($slugPrefix, 220, '').'-'.$userId;
    }

    private function createOrganizerMembership(Organization $organization, User $user): void
    {
        Membership::create([
            'organization_id' => $organization->id,
            'user_id' => $user->id,
            'role' => 'owner',
            'status' => 'active',
        ]);
    }
}
