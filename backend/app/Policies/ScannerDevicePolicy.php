<?php

namespace App\Policies;

use App\Models\ScannerDevice;
use App\Models\User;
use App\Support\OrganizationContext;
use App\Support\RoleTranslator;

class ScannerDevicePolicy
{
    public function __construct(private readonly OrganizationContext $context) {}

    public function viewAny(User $user): bool
    {
        return $this->hasActiveContextMembership($user);
    }

    public function view(User $user, ScannerDevice $device): bool
    {
        if (! $this->hasActiveContextMembership($user) || $device->organization_id !== $this->context->id()) {
            return false;
        }

        $membership = $this->context->membership();
        if ($membership !== null && RoleTranslator::isChecker($membership->role)) {
            if ($device->gate_id !== null) {
                $device->loadMissing('gate.event');

                return $device->gate?->event !== null && $user->isAssignedToEvent($device->gate->event);
            }

            return $user->assignedCheckInEvents()
                ->where('event_checker_assignments.organization_id', $this->context->id())
                ->exists();
        }

        return true;
    }

    public function create(User $user): bool
    {
        return $this->hasActiveContextMembership($user, true);
    }

    public function update(User $user, ScannerDevice $device): bool
    {
        return $device->organization_id === $this->context->id()
            && $this->hasActiveContextMembership($user, true);
    }

    public function delete(User $user, ScannerDevice $device): bool
    {
        return $device->organization_id === $this->context->id()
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
