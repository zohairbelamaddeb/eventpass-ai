<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Registration\StoreRegistrationRequest;
use App\Http\Resources\OrganizerRegistrationResource;
use App\Http\Resources\RegistrationResource;
use App\Models\Event;
use App\Models\FormSubmission;
use App\Models\NotificationLog;
use App\Models\Participant;
use App\Models\Registration;
use App\Models\RegistrationForm;
use App\Models\Ticket;
use App\Notifications\RegistrationConfirmedNotification;
use App\Services\AuditLogger;
use App\Services\DynamicFormValidator;
use App\Support\OrganizationContext;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class RegistrationController extends Controller
{
    private const MANAGE_ROLES = ['owner', 'admin', 'event_manager'];

    public function __construct(
        private readonly DynamicFormValidator $formValidator,
        private readonly OrganizationContext $context,
        private readonly AuditLogger $auditLogger
    ) {}

    public function index(Request $request, Event $event)
    {
        $this->authorize('view', $event);

        $perPage = min(max((int) $request->integer('per_page', 15), 1), 100);

        $query = Registration::with(['participant', 'ticket'])
            ->where('organization_id', $this->context->id())
            ->where('event_id', $event->id);

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        if ($request->filled('search')) {
            $search = '%'.$request->string('search').'%';
            $query->whereHas('participant', function ($q) use ($search) {
                $q->where('name', 'like', $search)
                    ->orWhere('email', 'like', $search);
            });
        }

        return OrganizerRegistrationResource::collection($query->latest()->paginate($perPage));
    }

    public function store(StoreRegistrationRequest $request, Event $event)
    {
        $validated = $request->validated();
        $user = $request->user();
        $participantName = trim((string) ($validated['name'] ?? $user->name));
        $normalizedEmail = strtolower(trim((string) ($validated['email'] ?? $user->email)));

        return DB::transaction(function () use ($request, $validated, $event, $user, $participantName, $normalizedEmail) {
            $lockedEvent = Event::withoutGlobalScope('organization')
                ->whereKey($event->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $lockedEvent->isPubliclyOpen()) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'This event is not open for public registration.',
                ], 403);
            }

            $form = RegistrationForm::withoutGlobalScope('organization')
                ->where('event_id', $lockedEvent->id)
                ->first();

            $validatedAnswers = null;
            if ($form !== null) {
                $validatedAnswers = $this->formValidator->validate(
                    $form,
                    $validated['answers'] ?? []
                );
            } elseif ($request->has('answers')) {
                $validatedAnswers = $validated['answers'];
            }

            if ($lockedEvent->capacity !== null) {
                $currentRegistrationsCount = Registration::withoutGlobalScope('organization')
                    ->where('event_id', $lockedEvent->id)
                    ->whereIn('status', ['confirmed', 'attended'])
                    ->count();

                if ($currentRegistrationsCount >= $lockedEvent->capacity) {
                    return response()->json([
                        'status' => 'error',
                        'message' => 'Event has reached its maximum capacity.',
                    ], 422);
                }
            }

            $participant = Participant::withoutGlobalScope('organization')
                ->where('organization_id', $lockedEvent->organization_id)
                ->where('user_id', $user->id)
                ->first();

            if (! $participant) {
                $existingByEmail = Participant::withoutGlobalScope('organization')
                    ->where('organization_id', $lockedEvent->organization_id)
                    ->where('email', $normalizedEmail)
                    ->first();

                if ($existingByEmail) {
                    if ($existingByEmail->user_id !== null && $existingByEmail->user_id !== $user->id) {
                        return response()->json([
                            'status' => 'error',
                            'message' => 'This email address is already linked to another registered participant.',
                        ], 422);
                    }

                    // Do not associate unowned historical participants without a verified, unambiguous email match.
                    if ($existingByEmail->user_id === null) {
                        if (! $user->hasVerifiedEmail() || strtolower($user->email) !== $normalizedEmail) {
                            return response()->json([
                                'status' => 'error',
                                'message' => 'A historical participant with this email requires a verified matching account.',
                            ], 422);
                        }

                        $existingByEmail->update(['user_id' => $user->id]);
                    }

                    $participant = $existingByEmail;
                } else {
                    $participant = Participant::withoutGlobalScope('organization')->create([
                        'organization_id' => $lockedEvent->organization_id,
                        'user_id' => $user->id,
                        'name' => $participantName,
                        'email' => $normalizedEmail,
                        'phone' => $validated['phone'] ?? null,
                        'external_reference' => $validated['external_reference'] ?? null,
                    ]);
                }
            }

            $existingRegistration = Registration::withoutGlobalScope('organization')
                ->where('event_id', $lockedEvent->id)
                ->where('participant_id', $participant->id)
                ->where('status', '!=', 'cancelled')
                ->first();

            if ($existingRegistration) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Participant is already registered for this event.',
                ], 422);
            }

            if ($validatedAnswers !== null && ($form !== null || $request->has('answers'))) {
                FormSubmission::withoutGlobalScope('organization')->create([
                    'organization_id' => $lockedEvent->organization_id,
                    'event_id' => $lockedEvent->id,
                    'participant_id' => $participant->id,
                    'answers_json' => $validatedAnswers,
                    'status' => 'approved',
                ]);
            }

            $registration = Registration::withoutGlobalScope('organization')->create([
                'organization_id' => $lockedEvent->organization_id,
                'event_id' => $lockedEvent->id,
                'participant_id' => $participant->id,
                'status' => 'confirmed',
            ]);

            $rawToken = Ticket::generateRawToken();

            Ticket::withoutGlobalScope('organization')->create([
                'organization_id' => $lockedEvent->organization_id,
                'registration_id' => $registration->id,
                'token_hash' => Ticket::hashToken($rawToken),
                'token_encrypted' => $rawToken,
                'status' => 'valid',
                'issued_at' => now(),
            ]);

            DB::afterCommit(function () use ($participant, $registration, $rawToken, $lockedEvent) {
                $registration->setRelation('event', $lockedEvent);
                $participant->notify(new RegistrationConfirmedNotification($registration, $rawToken));

                NotificationLog::withoutGlobalScope('organization')->create([
                    'organization_id' => $lockedEvent->organization_id,
                    'recipient_id' => $participant->id,
                    'type' => 'email',
                    'status' => 'sent',
                    'sent_at' => now(),
                ]);
            });

            return response()->json([
                'status' => 'success',
                'message' => 'Registration successful and ticket generated.',
                'data' => [
                    'registration' => new RegistrationResource($registration),
                    'ticket_token' => $rawToken,
                ],
            ], 201);
        });
    }

    public function cancel(Request $request, Registration $registration)
    {
        $membership = $this->context->membership();

        if (
            ! $membership
            || $registration->organization_id !== $this->context->id()
            || ! in_array($membership->role, self::MANAGE_ROLES, true)
        ) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden.',
            ], 403);
        }

        if ($registration->status === 'cancelled') {
            return response()->json([
                'status' => 'error',
                'message' => 'Registration is already cancelled.',
            ], 400);
        }

        DB::transaction(function () use ($registration) {
            $registration->update(['status' => 'cancelled']);

            $ticket = $registration->ticket()->lockForUpdate()->first();
            if ($ticket && $ticket->status === 'valid') {
                $ticket->revoke();
            }
        });

        $registration->load(['participant', 'ticket']);

        $this->auditLogger->log(
            $registration->organization_id,
            $request->user()?->id,
            'registration.cancelled',
            'registration',
            $registration->id,
            ['event_id' => $registration->event_id]
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Registration cancelled successfully.',
            'data' => new OrganizerRegistrationResource($registration),
        ]);
    }
}
