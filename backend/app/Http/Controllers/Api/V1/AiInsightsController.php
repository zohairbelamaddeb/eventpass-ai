<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AiUsage;
use App\Models\CheckIn;
use App\Models\Event;
use App\Models\Registration;
use App\Services\AiEventInsightsService;
use App\Support\OrganizationContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

class AiInsightsController extends Controller
{
    private const ALLOWED_ROLES = ['owner', 'admin', 'event_manager'];

    public function __construct(
        private readonly OrganizationContext $context,
        private readonly AiEventInsightsService $insightsService
    ) {}

    public function generate(Event $event): JsonResponse
    {
        $membership = $this->context->membership();

        if (
            ! $membership
            || $event->organization_id !== $this->context->id()
            || ! in_array($membership->role, self::ALLOWED_ROLES, true)
        ) {
            return response()->json([
                'status' => 'error',
                'message' => 'Forbidden.',
            ], 403);
        }

        $registrationStats = Registration::where('event_id', $event->id)
            ->selectRaw('status, COUNT(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');
        $confirmedCount = (int) ($registrationStats['confirmed'] ?? 0) + (int) ($registrationStats['attended'] ?? 0);
        $activeRegistrationCount = $confirmedCount + (int) ($registrationStats['pending'] ?? 0);

        $checkInStats = CheckIn::where('event_id', $event->id)
            ->selectRaw('result, COUNT(*) as total')
            ->groupBy('result')
            ->pluck('total', 'result');
        $successfulCheckIns = (int) ($checkInStats[1] ?? $checkInStats['1'] ?? 0);
        $failedCheckIns = (int) ($checkInStats[0] ?? $checkInStats['0'] ?? 0);
        $attendanceRate = $activeRegistrationCount > 0
            ? round(($successfulCheckIns / $activeRegistrationCount) * 100, 1)
            : 0;

        $snapshot = [
            'event' => [
                'title' => $event->title,
                'status' => $event->status,
                'starts_at' => $event->start_at?->toIso8601String(),
                'ends_at' => $event->end_at?->toIso8601String(),
                'capacity' => $event->capacity,
            ],
            'performance' => [
                'active_registrations' => $activeRegistrationCount,
                'confirmed_registrations' => $confirmedCount,
                'cancelled_registrations' => (int) ($registrationStats['cancelled'] ?? 0),
                'successful_check_ins' => $successfulCheckIns,
                'failed_check_ins' => $failedCheckIns,
                'attendance_rate_percent' => $attendanceRate,
                'remaining_capacity' => $event->capacity !== null ? max(0, $event->capacity - $confirmedCount) : null,
            ],
        ];

        try {
            $result = $this->insightsService->generate($snapshot);
        } catch (RuntimeException $exception) {
            if ($exception->getMessage() === 'AI provider is not configured.') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'L’analyse IA n’est pas encore configurée. Contactez votre administrateur.',
                ], 503);
            }

            Log::warning('Event AI insights failed.', [
                'organization_id' => $event->organization_id,
                'event_id' => $event->id,
            ]);

            return response()->json([
                'status' => 'error',
                'message' => 'Impossible de générer l’analyse IA pour le moment. Réessayez plus tard.',
            ], 502);
        } catch (Throwable) {
            Log::warning('Event AI insights failed.', [
                'organization_id' => $event->organization_id,
                'event_id' => $event->id,
            ]);

            return response()->json([
                'status' => 'error',
                'message' => 'Impossible de générer l’analyse IA pour le moment. Réessayez plus tard.',
            ], 502);
        }

        if (! $result['cached']) {
            $inputCost = (int) $result['input_tokens'] * (float) config('services.openai.input_cost_per_million', 0) / 1_000_000;
            $outputCost = (int) $result['output_tokens'] * (float) config('services.openai.output_cost_per_million', 0) / 1_000_000;

            AiUsage::create([
                'organization_id' => $event->organization_id,
                'feature_used' => 'event_insights',
                'token_usage' => $result['input_tokens'] + $result['output_tokens'],
                'cost' => $inputCost + $outputCost,
            ]);
        }

        return response()->json([
            'status' => 'success',
            'data' => [
                'insights' => $result['insights'],
                'cached' => $result['cached'],
            ],
        ]);
    }
}
