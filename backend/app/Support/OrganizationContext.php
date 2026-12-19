<?php

namespace App\Support;

use App\Models\Membership;
use App\Models\Organization;
use Illuminate\Http\Request;

class OrganizationContext
{
    private const ATTRIBUTE_ORGANIZATION = '_tenant_organization';

    private const ATTRIBUTE_MEMBERSHIP = '_tenant_membership';

    public function set(Organization $organization, Membership $membership, ?Request $request = null): void
    {
        $targetRequest = $request ?? $this->currentRequest();

        if ($targetRequest !== null) {
            $targetRequest->attributes->set(self::ATTRIBUTE_ORGANIZATION, $organization);
            $targetRequest->attributes->set(self::ATTRIBUTE_MEMBERSHIP, $membership);
        }
    }

    public function clear(?Request $request = null): void
    {
        $targetRequest = $request ?? $this->currentRequest();

        if ($targetRequest !== null) {
            $targetRequest->attributes->remove(self::ATTRIBUTE_ORGANIZATION);
            $targetRequest->attributes->remove(self::ATTRIBUTE_MEMBERSHIP);
        }
    }

    public function organization(): ?Organization
    {
        $organization = $this->currentRequest()?->attributes->get(self::ATTRIBUTE_ORGANIZATION);

        return $organization instanceof Organization ? $organization : null;
    }

    public function membership(): ?Membership
    {
        $membership = $this->currentRequest()?->attributes->get(self::ATTRIBUTE_MEMBERSHIP);

        return $membership instanceof Membership ? $membership : null;
    }

    public function id(): ?int
    {
        return $this->organization()?->id;
    }

    public function role(): ?string
    {
        return $this->membership()?->role;
    }

    public function hasOrganization(): bool
    {
        return $this->organization() !== null;
    }

    private function currentRequest(): ?Request
    {
        if (! app()->bound('request')) {
            return null;
        }

        $request = app('request');

        return $request instanceof Request ? $request : null;
    }
}
