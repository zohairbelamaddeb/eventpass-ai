<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Services\AiEventInsightsService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

class PublicEventCatalogAssistantController extends Controller
{
    public function __construct(private readonly AiEventInsightsService $assistant) {}

    public function __invoke(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'question' => ['required', 'string', 'max:1000'],
            'history' => ['sometimes', 'array', 'max:8'],
            'history.*.role' => ['required', 'in:user,assistant'],
            'history.*.text' => ['required', 'string', 'max:1000'],
        ]);

        $catalogQuery = Event::withoutGlobalScope('organization')
            ->where('status', 'published')
            ->where('visibility', true)
            ->where(function (Builder $query) {
                $query->whereNull('end_at')->orWhere('end_at', '>', now());
            });
        $catalogCount = (clone $catalogQuery)->count();

        $stopWords = [
            'avec', 'dans', 'pour', 'quels', 'quelles', 'quel', 'quelle', 'quand', 'comment',
            'est-ce', 'sont', 'des', 'les', 'une', 'sur', 'par', 'plus', 'quoi', 'faire',
            'event', 'events', 'événement', 'événements', 'evenement', 'evenements', 'prochain',
            'prochains', 'prochaine', 'prochaines', 'disponible', 'disponibles', 'trouver',
        ];
        $terms = collect(preg_split('/[^\pL\pN]+/u', mb_strtolower($validated['question'])) ?: [])
            ->filter(fn (string $term) => (mb_strlen($term) >= 4 || $term === 'ai') && ! in_array($term, $stopWords, true))
            ->unique()
            ->take(8)
            ->values();

        $candidateQuery = clone $catalogQuery;
        if ($terms->isNotEmpty()) {
            $candidateQuery->where(function (Builder $query) use ($terms) {
                foreach ($terms as $term) {
                    $query->orWhere('title', 'like', '%'.$term.'%')
                        ->orWhere('description', 'like', '%'.$term.'%');
                }
            });
        }

        $candidateEvents = $candidateQuery
            ->withCount(['registrations' => fn (Builder $query) => $query->whereIn('status', ['confirmed', 'attended'])])
            ->orderByRaw('start_at IS NULL')
            ->orderBy('start_at')
            ->limit(100)
            ->get(['id', 'title', 'description', 'start_at', 'end_at', 'capacity']);

        $searchResultsFound = $candidateEvents->isNotEmpty();
        if ($candidateEvents->isEmpty()) {
            $candidateEvents = (clone $catalogQuery)
                ->withCount(['registrations' => fn (Builder $query) => $query->whereIn('status', ['confirmed', 'attended'])])
                ->orderByRaw('start_at IS NULL')
                ->orderBy('start_at')
                ->limit(5)
                ->get(['id', 'title', 'description', 'start_at', 'end_at', 'capacity']);
        }

        $rankedEvents = $candidateEvents->map(function (Event $event) use ($terms) {
            $title = mb_strtolower($event->title);
            $description = mb_strtolower((string) $event->description);
            $score = 0;

            foreach ($terms as $term) {
                if (str_contains($title, $term)) {
                    $score += 3;
                } elseif (str_contains($description, $term)) {
                    $score++;
                }
            }

            return ['event' => $event, 'score' => $score];
        })->sortByDesc('score')->take(5)->values();

        $catalogEvents = $rankedEvents->map(function (array $match) {
            /** @var Event $event */
            $event = $match['event'];

            return [
                'id' => $event->id,
                'title' => $event->title,
                'description' => mb_substr((string) $event->description, 0, 2000),
                'starts_at' => $event->start_at?->toIso8601String(),
                'ends_at' => $event->end_at?->toIso8601String(),
                'capacity' => $event->capacity,
                'remaining_capacity' => $event->capacity !== null
                    ? max(0, $event->capacity - (int) $event->registrations_count)
                    : null,
            ];
        })->all();

        $catalog = [
            'total_upcoming_public_events' => $catalogCount,
            'search_terms' => $terms->all(),
            'search_results_found' => $searchResultsFound,
            'provided_events_are_a_subset' => count($catalogEvents) < $catalogCount,
            'events' => $catalogEvents,
        ];

        try {
            $result = $this->assistant->answerCatalogQuestion(
                $catalog,
                trim($validated['question']),
                $validated['history'] ?? []
            );
        } catch (RuntimeException $exception) {
            if ($exception->getMessage() === 'AI provider is not configured.') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'L’assistant IA n’est pas encore configuré. Réessayez plus tard.',
                ], 503);
            }

            Log::warning('Public event catalogue assistant failed.');

            return response()->json([
                'status' => 'error',
                'message' => 'L’assistant ne peut pas répondre pour le moment. Réessayez dans un instant.',
            ], 502);
        } catch (Throwable) {
            Log::warning('Public event catalogue assistant failed.');

            return response()->json([
                'status' => 'error',
                'message' => 'L’assistant ne peut pas répondre pour le moment. Réessayez dans un instant.',
            ], 502);
        }

        if (! $result['cached']) {
            Log::info('Public event catalogue assistant usage.', [
                'input_tokens' => $result['input_tokens'],
                'output_tokens' => $result['output_tokens'],
            ]);
        }

        return response()->json([
            'status' => 'success',
            'data' => [
                'answer' => $result['insights'],
                'events' => $catalogEvents,
                'cached' => $result['cached'],
            ],
        ]);
    }
}
