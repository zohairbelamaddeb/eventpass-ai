<?php

namespace App\Http\Requests\ScannerDevice;

use App\Models\ScannerDevice;
use App\Support\OrganizationContext;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreScannerDeviceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', ScannerDevice::class) ?? false;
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
            'device_label' => 'required|string|max:255',
        ];
    }
}
