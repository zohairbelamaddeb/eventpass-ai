<?php

namespace App\Http\Requests\Organization;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateOrganizationRequest extends FormRequest
{
    public function authorize(): bool
    {
        $organization = $this->route('organization');

        return $this->user() !== null
            && $organization !== null
            && $this->user()->can('update', $organization);
    }

    public function rules(): array
    {
        $organization = $this->route('organization');

        return [
            'name' => 'sometimes|required|string|max:255',
            'slug' => [
                'sometimes',
                'required',
                'string',
                'alpha_dash',
                'max:255',
                Rule::unique('organizations', 'slug')->ignore($organization?->id),
            ],
            'branding_settings' => 'nullable|array',
        ];
    }
}
