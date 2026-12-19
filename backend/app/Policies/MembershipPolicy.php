<?php

namespace App\Policies;

use App\Models\Membership;
use App\Models\User;
use App\Support\OrganizationContext;

class MembershipPolicy
{
    public function __construct(private readonly OrganizationContext $context) {}

    public function viewAny(User $user): bool
    {
        return $this->hasRole($user, ['owner', 'admin', 'event_manager']);
    }

    public function create(User $user): bool
    {
        return $this->hasRole($user, ['owner', 'admin']);
    }

    public function update(User $user, Membership $membership): bool
    {
        $actor = $this->context->membership();
        if (! $actor || $actor->user_id !== $user->id || $actor->status !== 'active') {
            return false;
        }

        if ($membership->organization_id !== $this->context->id()) {
            return false;
        }

        if ($actor->role === 'owner') {
            return true;
        }

        // Admins cannot modify owners
        return $actor->role === 'admin' && $membership->role !== 'owner';
    }

    public function delete(User $user, Membership $membership): bool
    {
        return $this->update($user, $membership);
    }

    private function hasRole(User $user, array $roles): bool
    {
        $membership = $this->context->membership();

        return $membership !== null
            && $membership->user_id === $user->id
            && $membership->status === 'active'
            && in_array($membership->role, $roles, true);
    }
}
