<?php

namespace App\Http\Requests\Gate;

use Illuminate\Foundation\Http\FormRequest;

class UpdateGateRequest extends FormRequest
{
    public function authorize(): bool
    {
        $gate = $this->route('gate');

        return $this->user() !== null
            && $gate !== null
            && $this->user()->can('update', $gate);
    }

    public function rules(): array
    {
        return [
            'name' => 'sometimes|required|string|max:255',
            'access_policy' => 'nullable|array',
        ];
    }
}
