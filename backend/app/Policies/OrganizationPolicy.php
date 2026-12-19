<?php

namespace App\Policies;

use App\Models\Organization;
use App\Models\User;

class OrganizationPolicy
{
    public function view(User $user, Organization $organization): bool
    {
        return $user->activeMembershipFor($organization->id) !== null;
    }

    public function update(User $user, Organization $organization): bool
    {
        $membership = $user->activeMembershipFor($organization->id);

        return $membership !== null && in_array($membership->role, ['owner', 'admin'], true);
    }

    public function delete(User $user, Organization $organization): bool
    {
        $membership = $user->activeMembershipFor($organization->id);

        return $membership !== null && $membership->role === 'owner';
    }
}
