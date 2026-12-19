<?php

namespace App\Policies;

use App\Models\Gate;
use App\Models\User;
use App\Support\OrganizationContext;
use App\Support\RoleTranslator;

class GatePolicy
{
    public function __construct(private readonly OrganizationContext $context) {}

    public function viewAny(User $user): bool
    {
        return $this->hasActiveContextMembership($user);
    }

    public function view(User $user, Gate $gate): bool
    {
        if (! $this->hasActiveContextMembership($user) || $gate->organization_id !== $this->context->id()) {
            return false;
        }

        $membership = $this->context->membership();
        if ($membership !== null && RoleTranslator::isChecker($membership->role)) {
            return $gate->event !== null && $user->isAssignedToEvent($gate->event);
        }

        return true;
    }

    public function create(User $user): bool
    {
        return $this->hasActiveContextMembership($user, true);
    }

    public function update(User $user, Gate $gate): bool
    {
        return $gate->organization_id === $this->context->id()
            && $this->hasActiveContextMembership($user, true);
    }

    public function delete(User $user, Gate $gate): bool
    {
        return $gate->organization_id === $this->context->id()
            && $this->hasActiveContextMembership($user, true);
    }

    private function hasActiveContextMembership(User $user, bool $requireOrganizer = false): bool
    {
        $membership = $this->context->membership();
        $organization = $this->context->organization();

        if (! $membership || ! $organization || $membership->user_id !== $user->id) {
            return false;
        }
        if ($membership->status !== 'active' || $organization->status !== 'active') {
            return false;
        }

        return $requireOrganizer
            ? RoleTranslator::isOrganizer($membership->role)
            : (RoleTranslator::isOrganizer($membership->role) || RoleTranslator::isChecker($membership->role));
    }
}
