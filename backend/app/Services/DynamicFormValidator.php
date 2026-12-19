<?php

namespace App\Services;

use App\Models\RegistrationForm;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class DynamicFormValidator
{
    /**
     * Validate participant answers against the event's registration form schema_json.
     *
     * @throws ValidationException
     */
    public function validate(RegistrationForm $form, array $answers): array
    {
        $fields = $form->schema_json['fields'] ?? [];

        if (! is_array($fields)) {
            throw ValidationException::withMessages([
                'answers' => ['Registration form schema is invalid.'],
            ]);
        }

        $allowedNames = [];
        $rules = [];
        $attributes = [];

        foreach ($fields as $field) {
            if (! is_array($field) || empty($field['name']) || empty($field['type'])) {
                continue;
            }

            $name = (string) $field['name'];
            $allowedNames[] = $name;
            $key = "answers.{$name}";
            $attributes[$key] = $field['label'] ?? $name;

            $fieldRules = [! empty($field['required']) ? 'required' : 'nullable'];
            $min = isset($field['min']) ? (int) $field['min'] : null;
            $max = isset($field['max']) ? (int) $field['max'] : null;
            $options = is_array($field['options'] ?? null) ? $field['options'] : [];

            switch ($field['type']) {
                case 'text':
                case 'textarea':
                case 'string':
                    $fieldRules[] = 'string';
                    $this->appendBounds($fieldRules, $min, $max);
                    break;

                case 'email':
                    $fieldRules[] = 'email';
                    $this->appendBounds($fieldRules, $min, $max);
                    break;

                case 'integer':
                    $fieldRules[] = 'integer';
                    $this->appendBounds($fieldRules, $min, $max);
                    break;

                case 'number':
                    $fieldRules[] = 'numeric';
                    $this->appendBounds($fieldRules, $min, $max);
                    break;

                case 'boolean':
                case 'checkbox':
                    $fieldRules[] = 'boolean';
                    break;

                case 'select':
                case 'radio':
                    $fieldRules[] = 'string';
                    if ($options !== []) {
                        $fieldRules[] = Rule::in($options);
                    }
                    $this->appendBounds($fieldRules, $min, $max);
                    break;

                case 'multiselect':
                    $fieldRules[] = 'array';
                    $this->appendBounds($fieldRules, $min, $max);
                    $itemRules = ['string'];
                    if ($options !== []) {
                        $itemRules[] = Rule::in($options);
                    }
                    $rules["{$key}.*"] = $itemRules;
                    break;

                default:
                    $fieldRules[] = 'string';
                    break;
            }

            $rules[$key] = $fieldRules;
        }

        $unknownFields = array_diff(array_keys($answers), $allowedNames);
        if ($unknownFields !== []) {
            $errors = [];
            foreach ($unknownFields as $unknown) {
                $errors["answers.{$unknown}"] = ["The field '{$unknown}' is not allowed in this registration form."];
            }
            throw ValidationException::withMessages($errors);
        }

        $validator = Validator::make(
            ['answers' => $answers],
            $rules,
            [],
            $attributes
        );

        $validated = $validator->validate();

        return $validated['answers'] ?? [];
    }

    private function appendBounds(array &$fieldRules, ?int $min, ?int $max): void
    {
        if ($min !== null) {
            $fieldRules[] = "min:{$min}";
        }
        if ($max !== null) {
            $fieldRules[] = "max:{$max}";
        }
    }
}
