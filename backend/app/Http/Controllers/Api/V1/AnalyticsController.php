<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CheckIn;
use App\Models\Event;
use App\Models\Registration;
use App\Support\OrganizationContext;

class AnalyticsController extends Controller
{
    private const ALLOWED_ROLES = ['owner', 'admin', 'event_manager'];

    public function __construct(private readonly OrganizationContext $context) {}

    public function eventStats(Event $event)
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
        $cancelledCount = (int) ($registrationStats['cancelled'] ?? 0);
        $totalActiveRegistrations = $confirmedCount + (int) ($registrationStats['pending'] ?? 0);

        $checkInStats = CheckIn::where('event_id', $event->id)
            ->selectRaw('result, COUNT(*) as total')
            ->groupBy('result')
            ->pluck('total', 'result');

        $successfulCheckIns = (int) ($checkInStats[1] ?? $checkInStats['1'] ?? 0);
        $failedCheckIns = (int) ($checkInStats[0] ?? $checkInStats['0'] ?? 0);

        $attendanceRate = $totalActiveRegistrations > 0
            ? ($successfulCheckIns / $totalActiveRegistrations) * 100
            : 0;

        $remainingCapacity = $event->capacity !== null
            ? max(0, $event->capacity - $confirmedCount)
            : null;

        return response()->json([
            'status' => 'success',
            'data' => [
                'event_title' => $event->title,
                'total_registrations' => $totalActiveRegistrations,
                'confirmed_registrations' => $confirmedCount,
                'cancelled_registrations' => $cancelledCount,
                'total_check_ins' => $successfulCheckIns,
                'failed_check_ins' => $failedCheckIns,
                'attendance_rate' => round($attendanceRate, 2).'%',
                'capacity' => $event->capacity,
                'remaining_capacity' => $remainingCapacity,
            ],
        ]);
    }
}
