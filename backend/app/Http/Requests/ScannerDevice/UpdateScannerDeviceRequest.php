<?php

namespace App\Http\Requests\ScannerDevice;

use App\Support\OrganizationContext;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateScannerDeviceRequest extends FormRequest
{
    public function authorize(): bool
    {
        $device = $this->route('device');

        return $this->user() !== null
            && $device !== null
            && $this->user()->can('update', $device);
    }

    public function rules(): array
    {
        $orgId = app(OrganizationContext::class)->id();

        return [
            'gate_id' => [
                'nullable',
                'integer',
                Rule::exists('gates', 'id')->where('organization_id', $orgId),
            ],
            'device_label' => 'sometimes|required|string|max:255',
            'status' => ['sometimes', 'required', 'string', Rule::in(['active', 'disabled'])],
        ];
    }
}
