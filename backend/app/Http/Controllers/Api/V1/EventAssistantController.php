<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AiUsage;
use App\Models\Event;
use App\Services\AiEventInsightsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

class EventAssistantController extends Controller
{
    public function __construct(private readonly AiEventInsightsService $assistant) {}

    public function __invoke(Request $request, Event $event): JsonResponse
    {
        $validated = $request->validate([
            'question' => ['required', 'string', 'max:1000'],
        ]);

        if (! $event->isPubliclyOpen()) {
            return response()->json([
                'status' => 'error',
                'message' => 'Cet événement n’est pas disponible publiquement.',
            ], 404);
        }

        $event->loadCount([
            'registrations' => fn ($query) => $query->whereIn('status', ['confirmed', 'attended']),
        ]);
        $eventContext = [
            'title' => $event->title,
            'description' => mb_substr((string) $event->description, 0, 4000),
            'starts_at' => $event->start_at?->toIso8601String(),
            'ends_at' => $event->end_at?->toIso8601String(),
            'capacity' => $event->capacity,
            'remaining_capacity' => $event->capacity !== null
                ? max(0, $event->capacity - (int) $event->registrations_count)
                : null,
        ];

        try {
            $result = $this->assistant->answerQuestion($eventContext, trim($validated['question']));
        } catch (RuntimeException $exception) {
            if ($exception->getMessage() === 'AI provider is not configured.') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'L’assistant IA n’est pas encore configuré. Réessayez plus tard ou contactez l’organisateur.',
                ], 503);
            }

            Log::warning('Public event assistant failed.', [
                'organization_id' => $event->organization_id,
                'event_id' => $event->id,
            ]);

            return response()->json([
                'status' => 'error',
                'message' => 'L’assistant ne peut pas répondre pour le moment. Réessayez dans un instant.',
            ], 502);
        } catch (Throwable) {
            Log::warning('Public event assistant failed.', [
                'organization_id' => $event->organization_id,
                'event_id' => $event->id,
            ]);

            return response()->json([
                'status' => 'error',
                'message' => 'L’assistant ne peut pas répondre pour le moment. Réessayez dans un instant.',
            ], 502);
        }

        if (! $result['cached']) {
            $inputCost = (int) $result['input_tokens'] * (float) config('services.openai.input_cost_per_million', 0) / 1_000_000;
            $outputCost = (int) $result['output_tokens'] * (float) config('services.openai.output_cost_per_million', 0) / 1_000_000;

            AiUsage::create([
                'organization_id' => $event->organization_id,
                'feature_used' => 'event_assistant',
                'token_usage' => $result['input_tokens'] + $result['output_tokens'],
                'cost' => $inputCost + $outputCost,
            ]);
        }

        return response()->json([
            'status' => 'success',
            'data' => [
                'answer' => $result['insights'],
                'cached' => $result['cached'],
            ],
        ]);
    }
}
