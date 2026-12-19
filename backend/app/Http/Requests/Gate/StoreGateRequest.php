<?php

namespace App\Http\Requests\Gate;

use App\Models\Gate;
use App\Support\OrganizationContext;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreGateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Gate::class) ?? false;
    }

    public function rules(): array
    {
        $orgId = app(OrganizationContext::class)->id();

        return [
            'event_id' => [
                'required',
                'integer',
                Rule::exists('events', 'id')->where('organization_id', $orgId),
            ],
            'name' => 'required|string|max:255',
            'access_policy' => 'nullable|array',
        ];
    }
}
