<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\OwnerTicketResource;
use App\Http\Resources\RegistrationResource;
use App\Models\Registration;
use App\Models\Ticket;
use Illuminate\Http\Request;

class MeController extends Controller
{
    public function registrations(Request $request)
    {
        $perPage = min(max((int) $request->integer('per_page', 15), 1), 100);
        $userId = $request->user()->id;

        $query = Registration::withoutGlobalScope('organization')
            ->with(['event', 'participant', 'ticket'])
            ->whereHas('participant', function ($q) use ($userId) {
                $q->where('user_id', $userId);
            })
            ->latest();

        return RegistrationResource::collection($query->paginate($perPage));
    }

    public function tickets(Request $request)
    {
        $perPage = min(max((int) $request->integer('per_page', 15), 1), 100);
        $userId = $request->user()->id;

        $query = Ticket::withoutGlobalScope('organization')
            ->with(['registration.event', 'registration.participant'])
            ->whereHas('registration.participant', function ($q) use ($userId) {
                $q->where('user_id', $userId);
            })
            ->latest('issued_at');

        return OwnerTicketResource::collection($query->paginate($perPage));
    }
}
