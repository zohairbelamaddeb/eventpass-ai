<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\PublicEventResource;
use App\Models\Event;
use Illuminate\Http\Request;

class PublicEventController extends Controller
{
    public function index(Request $request)
    {
        $perPage = min(max((int) $request->integer('per_page', 12), 1), 50);

        $query = Event::withoutGlobalScope('organization')
            ->where('status', 'published')
            ->where('visibility', true)
            ->where(function ($q) {
                $q->whereNull('end_at')->orWhere('end_at', '>', now());
            })
            ->withCount(['registrations' => fn ($q) => $q->whereIn('status', ['confirmed', 'attended'])]);

        if ($request->filled('search')) {
            $search = '%'.$request->string('search').'%';
            $query->where('title', 'like', $search);
        }

        return PublicEventResource::collection($query->orderBy('start_at')->paginate($perPage));
    }

    public function show(Event $event)
    {
        if (! $event->isPubliclyOpen()) {
            return response()->json([
                'status' => 'error',
                'message' => 'This event is not open for public access.',
            ], 403);
        }

        $event->loadCount(['registrations' => fn ($q) => $q->whereIn('status', ['confirmed', 'attended'])]);

        return response()->json([
            'status' => 'success',
            'data' => new PublicEventResource($event),
        ]);
    }
}
