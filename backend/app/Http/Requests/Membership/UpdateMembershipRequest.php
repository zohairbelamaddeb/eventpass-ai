<?php

namespace App\Http\Requests\Membership;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateMembershipRequest extends FormRequest
{
    public function authorize(): bool
    {
        $membership = $this->route('membership');

        return $this->user() !== null
            && $membership !== null
            && $this->user()->can('update', $membership);
    }

    public function rules(): array
    {
        return [
            'role' => ['sometimes', 'required', 'string', Rule::in(['owner', 'admin', 'event_manager', 'checkin_staff', 'participant'])],
            'status' => ['sometimes', 'required', 'string', Rule::in(['active', 'invited', 'suspended'])],
        ];
    }
}
