<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Event\UpdateEventRequest;
use App\Http\Requests\StoreEventRequest;
use App\Http\Resources\EventResource;
use App\Models\Event;
use App\Services\AuditLogger;
use App\Support\OrganizationContext;
use App\Support\RoleTranslator;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class EventController extends Controller
{
    public function __construct(
        private readonly OrganizationContext $context,
        private readonly AuditLogger $auditLogger
    ) {}

    public function index(Request $request)
    {
        $this->authorize('viewAny', Event::class);

        $perPage = min(max((int) $request->integer('per_page', 10), 1), 100);

        $query = Event::where('organization_id', $this->context->id())
            ->withCount(['registrations', 'checkIns']);

        if (RoleTranslator::isChecker($this->context->role())) {
            $userId = $request->user()->id;
            $query->whereHas('assignedCheckers', function ($q) use ($userId) {
                $q->where('users.id', $userId)
                    ->where('event_checker_assignments.organization_id', $this->context->id());
            });
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        if ($request->has('visibility') && $request->input('visibility') !== '') {
            $query->where('visibility', filter_var($request->input('visibility'), FILTER_VALIDATE_BOOLEAN));
        }

        if ($request->filled('search')) {
            $search = '%'.$request->string('search').'%';
            $query->where(function ($q) use ($search) {
                $q->where('title', 'like', $search)
                    ->orWhere('slug', 'like', $search);
            });
        }

        return EventResource::collection($query->latest()->paginate($perPage));
    }

    public function store(StoreEventRequest $request)
    {
        $this->authorize('create', Event::class);

        $validated = $request->validated();
        if ($request->hasFile('cover_image')) {
            $validated['cover_image'] = $request->file('cover_image')->store('events', 'public');
        }
        $validated['organization_id'] = $this->context->id();
        $validated['slug'] = Str::slug($request->title).'-'.Str::random(5);
        $validated['status'] = $validated['status'] ?? 'draft';
        $validated['visibility'] = $validated['visibility'] ?? true;

        $event = Event::create($validated);

        $this->auditLogger->log(
            $event->organization_id,
            $request->user()?->id,
            'event.created',
            'event',
            $event->id,
            [
                'title' => $event->title,
                'status' => $event->status,
                'visibility' => (bool) $event->visibility,
                'capacity' => $event->capacity,
            ]
        );

        return new EventResource($event);
    }

    public function show(Event $event)
    {
        $this->authorize('view', $event);

        $event->loadCount(['registrations', 'checkIns']);

        return new EventResource($event);
    }

    public function update(UpdateEventRequest $request, Event $event)
    {
        $this->authorize('update', $event);

        $previousCoverImage = $event->cover_image;
        $event->fill($request->validated());
        $newCoverImage = null;
        if ($request->hasFile('cover_image')) {
            $newCoverImage = $request->file('cover_image')->store('events', 'public');
            $event->cover_image = $newCoverImage;
        }
        $changedFields = array_keys($event->getDirty());
        $event->save();

        if ($newCoverImage && $previousCoverImage && $previousCoverImage !== $newCoverImage) {
            Storage::disk('public')->delete($previousCoverImage);
        }

        $this->auditLogger->log(
            $event->organization_id,
            $request->user()?->id,
            'event.updated',
            'event',
            $event->id,
            [
                'changed_fields' => $changedFields,
                'status' => $event->status,
                'visibility' => (bool) $event->visibility,
                'capacity' => $event->capacity,
            ]
        );

        return new EventResource($event);
    }

    public function destroy(Request $request, Event $event)
    {
        $this->authorize('delete', $event);

        $orgId = $event->organization_id;
        $eventId = $event->id;
        $title = $event->title;
        $coverImage = $event->cover_image;

        $event->delete();
        if ($coverImage) {
            Storage::disk('public')->delete($coverImage);
        }

        $this->auditLogger->log(
            $orgId,
            $request->user()?->id,
            'event.deleted',
            'event',
            $eventId,
            [
                'title' => $title,
            ]
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Event deleted successfully',
        ]);
    }
}
