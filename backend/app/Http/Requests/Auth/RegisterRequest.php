<?php

namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users,email',
            'password' => 'required|string|min:8',
            'account_purpose' => ['nullable', 'string', Rule::in(['participant', 'organizer'])],
            'organization_name' => 'required_if:account_purpose,organizer|nullable|string|max:255',
            'organization_slug' => 'nullable|string|alpha_dash|max:255|unique:organizations,slug',
        ];
    }
}
