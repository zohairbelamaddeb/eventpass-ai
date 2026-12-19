<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\RegistrationForm\StoreRegistrationFormRequest;
use App\Models\Event;
use App\Models\RegistrationForm;
use App\Services\AuditLogger;
use App\Support\OrganizationContext;

class RegistrationFormController extends Controller
{
    public function __construct(
        private readonly OrganizationContext $context,
        private readonly AuditLogger $auditLogger
    ) {}

    public function show(Event $event)
    {
        if (! $event->isPubliclyOpen()) {
            return response()->json([
                'status' => 'error',
                'message' => 'This event is not open for public registration.',
            ], 403);
        }

        $form = RegistrationForm::withoutGlobalScope('organization')
            ->where('event_id', $event->id)
            ->firstOrFail();

        return response()->json([
            'id' => $form->id,
            'event_id' => $form->event_id,
            'schema_json' => $form->schema_json,
            'version' => $form->version,
            'updated_at' => $form->updated_at?->toIso8601String(),
        ]);
    }

    public function manage(Event $event)
    {
        $this->authorize('view', $event);

        $form = RegistrationForm::where('event_id', $event->id)->first();

        return response()->json([
            'status' => 'success',
            'data' => $form ? [
                'id' => $form->id,
                'event_id' => $form->event_id,
                'schema_json' => $form->schema_json,
                'version' => $form->version,
                'updated_at' => $form->updated_at?->toIso8601String(),
            ] : null,
        ]);
    }

    public function store(StoreRegistrationFormRequest $request, Event $event)
    {
        $this->authorize('update', $event);

        $validated = $request->validated();

        $form = RegistrationForm::updateOrCreate(
            ['event_id' => $event->id],
            [
                'organization_id' => $this->context->id(),
                'schema_json' => $validated['schema_json'],
                'version' => '1.0',
            ]
        );

        $this->auditLogger->log(
            $this->context->id(),
            $request->user()?->id,
            'registration_form.updated',
            'registration_form',
            $form->id,
            [
                'event_id' => $event->id,
                'fields_count' => count($validated['schema_json']['fields']),
                'version' => $form->version,
            ]
        );

        return response()->json($form, 201);
    }
}
