<?php

use App\Http\Controllers\Api\V1\AiInsightsController;
use App\Http\Controllers\Api\V1\AnalyticsController;
use App\Http\Controllers\Api\V1\AuditLogController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CheckInController;
use App\Http\Controllers\Api\V1\EventAssistantController;
use App\Http\Controllers\Api\V1\EventCheckerAssignmentController;
use App\Http\Controllers\Api\V1\EventController;
use App\Http\Controllers\Api\V1\EventScannerAccessController;
use App\Http\Controllers\Api\V1\GateController;
use App\Http\Controllers\Api\V1\MeController;
use App\Http\Controllers\Api\V1\MembershipController;
use App\Http\Controllers\Api\V1\OrganizationController;
use App\Http\Controllers\Api\V1\ParticipantController;
use App\Http\Controllers\Api\V1\PublicEventCatalogAssistantController;
use App\Http\Controllers\Api\V1\PublicEventController;
use App\Http\Controllers\Api\V1\PublicScannerController;
use App\Http\Controllers\Api\V1\RegistrationController;
use App\Http\Controllers\Api\V1\RegistrationFormController;
use App\Http\Controllers\Api\V1\ScannerDeviceController;
use App\Http\Controllers\Api\V1\TicketController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // Public Auth Routes
    Route::post('/auth/register', [AuthController::class, 'register'])
        ->middleware('throttle:auth-register')
        ->name('api.v1.auth.register');
    Route::post('/auth/login', [AuthController::class, 'login'])
        ->middleware('throttle:auth-login')
        ->name('api.v1.auth.login');

    // Public Events, Forms & Ticket Verification
    Route::get('/public/events', [PublicEventController::class, 'index'])
        ->middleware('throttle:ticket-lookup')
        ->name('api.v1.public.events.index');
    Route::post('/public/assistant', PublicEventCatalogAssistantController::class)
        ->middleware('throttle:ai-event-assistant')
        ->name('api.v1.public.assistant');
    Route::get('/public/events/{event}', [PublicEventController::class, 'show'])
        ->middleware('throttle:ticket-lookup')
        ->name('api.v1.public.events.show');
    Route::post('/public/events/{event}/assistant', EventAssistantController::class)
        ->middleware('throttle:ai-event-assistant')
        ->name('api.v1.public.events.assistant');
    Route::get('/events/{event}/form', [RegistrationFormController::class, 'show'])
        ->middleware('throttle:ticket-lookup')
        ->name('api.v1.events.form.show');
    Route::get('/tickets/{token}', [TicketController::class, 'show'])
        ->middleware('throttle:ticket-lookup')
        ->name('api.v1.tickets.show');
    Route::post('/scanner/activate', [PublicScannerController::class, 'activate'])
        ->middleware('throttle:scanner-activate')
        ->name('api.v1.scanner.activate');
    Route::middleware('event.scanner')->prefix('scanner')->group(function () {
        Route::get('/session', [PublicScannerController::class, 'show'])->name('api.v1.scanner.session');
        Route::delete('/session', [PublicScannerController::class, 'revokeSession'])->name('api.v1.scanner.session.revoke');
        Route::post('/events/{event}/check-in', [CheckInController::class, 'scan'])
            ->middleware('throttle:scanner-checkin')
            ->name('api.v1.scanner.check-in');
    });

    // Protected Routes (Sanctum)
    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/auth/logout', [AuthController::class, 'logout'])
            ->name('api.v1.auth.logout');
        Route::get('/user', [AuthController::class, 'userProfile'])
            ->name('api.v1.user.profile');
        Route::get('/me/registrations', [MeController::class, 'registrations'])
            ->name('api.v1.me.registrations');
        Route::get('/me/tickets', [MeController::class, 'tickets'])
            ->name('api.v1.me.tickets');
        Route::post('/events/{event}/register', [RegistrationController::class, 'store'])
            ->middleware('throttle:public-registration')
            ->name('api.v1.events.register');

        // Organizations Management
        Route::apiResource('organizations', OrganizationController::class);

        // Tenant-Scoped Protected Routes
        Route::middleware('organization.context')->group(function () {
            // Memberships & Roles
            Route::apiResource('memberships', MembershipController::class)
                ->only(['index', 'store', 'update', 'destroy']);

            // Events Management
            Route::apiResource('events', EventController::class);

            // Event Checker Assignments
            Route::get('/events/{event}/checkers', [EventCheckerAssignmentController::class, 'index'])
                ->name('api.v1.events.checkers.index');
            Route::post('/events/{event}/checkers', [EventCheckerAssignmentController::class, 'store'])
                ->name('api.v1.events.checkers.store');
            Route::delete('/events/{event}/checkers/{user}', [EventCheckerAssignmentController::class, 'destroy'])
                ->name('api.v1.events.checkers.destroy');
            Route::get('/events/{event}/scanner-access', [EventScannerAccessController::class, 'show'])
                ->name('api.v1.events.scanner-access.show');
            Route::post('/events/{event}/scanner-access', [EventScannerAccessController::class, 'store'])
                ->name('api.v1.events.scanner-access.store');
            Route::delete('/events/{event}/scanner-access', [EventScannerAccessController::class, 'destroy'])
                ->name('api.v1.events.scanner-access.destroy');

            // Registration Forms Management (including draft preview)
            Route::get('/events/{event}/form/manage', [RegistrationFormController::class, 'manage'])
                ->name('api.v1.events.form.manage');
            Route::post('/events/{event}/form', [RegistrationFormController::class, 'store'])
                ->name('api.v1.events.form.store');

            // Registrations & Participants
            Route::get('/events/{event}/registrations', [RegistrationController::class, 'index'])
                ->name('api.v1.events.registrations.index');
            Route::post('/registrations/{registration}/cancel', [RegistrationController::class, 'cancel'])
                ->name('api.v1.registrations.cancel');
            Route::apiResource('participants', ParticipantController::class)
                ->only(['index', 'show']);

            // Tickets Management
            Route::get('/events/{event}/tickets', [TicketController::class, 'index'])
                ->name('api.v1.events.tickets.index');
            Route::post('/tickets/{ticket}/revoke', [TicketController::class, 'revoke'])
                ->name('api.v1.tickets.revoke');

            // Check-in & Entry History
            Route::get('/events/{event}/check-ins', [CheckInController::class, 'index'])
                ->name('api.v1.events.check-ins.index');
            Route::post('/events/{event}/check-in', [CheckInController::class, 'scan'])
                ->middleware('throttle:checkin')
                ->name('api.v1.events.check-in');

            // Gates & Scanner Devices
            Route::apiResource('gates', GateController::class);
            Route::apiResource('devices', ScannerDeviceController::class);

            // Analytics & Audit Logs
            Route::get('/events/{event}/stats', [AnalyticsController::class, 'eventStats'])
                ->name('api.v1.events.stats');
            Route::post('/events/{event}/ai-insights', [AiInsightsController::class, 'generate'])
                ->middleware('throttle:ai-insights')
                ->name('api.v1.events.ai-insights');
            Route::get('/audit-logs', [AuditLogController::class, 'index'])
                ->name('api.v1.audit-logs.index');
        });
    });
});
