<?php

namespace App\Http\Requests\Event;

use Carbon\Carbon;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateEventRequest extends FormRequest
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
            'title' => 'sometimes|required|string|max:255',
            'description' => 'nullable|string',
            'cover_image' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:5120',
            'start_at' => 'sometimes|required|date',
            'end_at' => 'sometimes|required|date',
            'capacity' => 'nullable|integer|min:1',
            'status' => 'sometimes|in:draft,published,archived',
            'visibility' => 'sometimes|boolean',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $event = $this->route('event');
            $startAt = $this->filled('start_at')
                ? Carbon::parse($this->input('start_at'))
                : $event?->start_at;
            $endAt = $this->filled('end_at')
                ? Carbon::parse($this->input('end_at'))
                : $event?->end_at;

            if ($startAt && $endAt && $endAt->lte($startAt)) {
                $validator->errors()->add('end_at', 'The end_at field must be a date after start_at.');
            }
        });
    }
}
