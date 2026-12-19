<?php

namespace App\Http\Requests\RegistrationForm;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreRegistrationFormRequest extends FormRequest
{
    public function authorize(): bool
    {
        $event = $this->route('event');

        return $this->user() !== null
            && $event !== null
            && $this->user()->can('update', $event);
    }

    public function rules(): array
    {
        return [
            'schema_json' => 'required|array',
            'schema_json.fields' => 'present|array',
            'schema_json.fields.*.name' => 'required|string|alpha_dash|max:100',
            'schema_json.fields.*.type' => 'required|string|in:text,textarea,string,email,integer,number,boolean,checkbox,select,radio,multiselect',
            'schema_json.fields.*.label' => 'sometimes|string|max:255',
            'schema_json.fields.*.required' => 'sometimes|boolean',
            'schema_json.fields.*.min' => 'sometimes|integer|min:0',
            'schema_json.fields.*.max' => 'sometimes|integer|min:1',
            'schema_json.fields.*.options' => 'sometimes|array',
            'schema_json.fields.*.options.*' => 'string|max:255',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $fields = $this->input('schema_json.fields', []);
            if (! is_array($fields)) {
                return;
            }

            $seenNames = [];
            foreach ($fields as $index => $field) {
                if (! is_array($field)) {
                    continue;
                }

                $name = $field['name'] ?? null;
                if ($name !== null) {
                    if (in_array($name, $seenNames, true)) {
                        $validator->errors()->add("schema_json.fields.{$index}.name", "Duplicate field name '{$name}'.");
                    }
                    $seenNames[] = $name;
                }

                if (isset($field['min'], $field['max']) && (int) $field['max'] < (int) $field['min']) {
                    $validator->errors()->add("schema_json.fields.{$index}.max", 'The max value must be greater than or equal to min.');
                }

                if (in_array($field['type'] ?? '', ['select', 'radio', 'multiselect'], true)) {
                    if (empty($field['options']) || ! is_array($field['options'])) {
                        $validator->errors()->add("schema_json.fields.{$index}.options", 'Options are required for choice fields.');
                    }
                }
            }
        });
    }
}
