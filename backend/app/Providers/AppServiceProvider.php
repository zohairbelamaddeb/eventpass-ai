<?php

namespace App\Providers;

use App\Support\OrganizationContext;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(OrganizationContext::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        RateLimiter::for('auth-login', function (Request $request) {
            $email = strtolower((string) $request->input('email', ''));

            return Limit::perMinute(10)->by($request->ip().'|'.$email);
        });

        RateLimiter::for('auth-register', function (Request $request) {
            return Limit::perMinute(5)->by($request->ip());
        });

        RateLimiter::for('public-registration', function (Request $request) {
            $eventParam = $request->route('event');
            $eventId = is_object($eventParam) ? $eventParam->id : (string) $eventParam;

            return Limit::perMinute(15)->by($request->ip().'|'.$eventId);
        });

        RateLimiter::for('ticket-lookup', function (Request $request) {
            return Limit::perMinute(60)->by($request->ip());
        });

        RateLimiter::for('checkin', function (Request $request) {
            $key = $request->user()?->id ? 'user:'.$request->user()->id : 'ip:'.$request->ip();

            return Limit::perMinute(120)->by($key);
        });

        RateLimiter::for('scanner-activate', function (Request $request) {
            return Limit::perMinute(5)->by('scanner-activate:'.$request->ip());
        });

        RateLimiter::for('scanner-checkin', function (Request $request) {
            $scannerSession = $request->attributes->get('event_scanner_session');
            $tokenHash = $request->bearerToken() ? hash('sha256', $request->bearerToken()) : null;
            $key = $scannerSession?->id ? 'session:'.$scannerSession->id : ($tokenHash ? 'token:'.$tokenHash : 'ip:'.$request->ip());

            return Limit::perMinute(180)->by('scanner-checkin:'.$key);
        });

        RateLimiter::for('ai-insights', function (Request $request) {
            $userId = $request->user()?->id ?? $request->ip();
            $organizationId = $request->header('X-Organization-Id', 'none');

            return Limit::perMinute(3)->by('ai:'.$userId.':'.$organizationId);
        });

        RateLimiter::for('ai-event-assistant', function (Request $request) {
            $eventParam = $request->route('event');
            $eventId = is_object($eventParam) ? $eventParam->id : (string) $eventParam;

            return Limit::perMinute(5)->by($request->ip().':'.$eventId);
        });
    }
}
