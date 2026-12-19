<?php

namespace App\Http\Requests\CheckIn;

use App\Support\OrganizationContext;
use App\Support\RoleTranslator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ScanCheckInRequest extends FormRequest
{
    public function authorize(): bool
    {
        $event = $this->route('event');
        $scannerSession = $this->attributes->get('event_scanner_session');
        if ($scannerSession !== null) {
            $access = $scannerSession->access;

            return $event !== null
                && $access !== null
                && (int) $access->event_id === (int) $event->id
                && $access->revoked_at === null
                && $access->expires_at->isFuture()
                && $scannerSession->revoked_at === null
                && $scannerSession->expires_at->isFuture();
        }

        $context = app(OrganizationContext::class);
        $membership = $context->membership();

        if (
            $membership === null
            || $event === null
            || $event->organization_id !== $context->id()
            || ! in_array($membership->role, ['owner', 'admin', 'event_manager', 'checkin_staff'], true)
        ) {
            return false;
        }

        if (RoleTranslator::isChecker($membership->role) && ! $this->user()?->isAssignedToEvent($event)) {
            return false;
        }

        return true;
    }

    public function rules(): array
    {
        $event = $this->route('event');
        $scannerSession = $this->attributes->get('event_scanner_session');
        $orgId = $scannerSession?->access?->organization_id ?? app(OrganizationContext::class)->id();

        return [
            'token' => 'required_without:token_hash|string',
            'token_hash' => 'required_without:token|string',
            'gate_id' => [
                'nullable',
                'integer',
                Rule::exists('gates', 'id')
                    ->where('organization_id', $orgId)
                    ->where('event_id', $event?->id),
            ],
            'device_id' => [
                'nullable',
                'integer',
                Rule::exists('scanner_devices', 'id')
                    ->where('organization_id', $orgId)
                    ->where('status', 'active'),
            ],
        ];
    }
}
