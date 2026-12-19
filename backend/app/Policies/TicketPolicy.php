<?php

namespace App\Policies;

use App\Models\Ticket;
use App\Models\User;
use App\Support\OrganizationContext;
use App\Support\RoleTranslator;

class TicketPolicy
{
    public function __construct(private readonly OrganizationContext $context) {}

    public function revoke(User $user, Ticket $ticket): bool
    {
        $membership = $this->context->membership();

        return $membership !== null
            && $membership->user_id === $user->id
            && $membership->status === 'active'
            && $ticket->organization_id === $this->context->id()
            && RoleTranslator::isOrganizer($membership->role);
    }
}
