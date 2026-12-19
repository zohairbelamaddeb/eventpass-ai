<?php

namespace App\Http\Requests\Membership;

use App\Models\Membership;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreMembershipRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Membership::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'email' => 'required|email|exists:users,email',
            'role' => ['required', 'string', Rule::in(['admin', 'event_manager', 'checkin_staff', 'participant'])],
            'status' => ['sometimes', 'string', Rule::in(['active', 'invited'])],
        ];
    }
}
