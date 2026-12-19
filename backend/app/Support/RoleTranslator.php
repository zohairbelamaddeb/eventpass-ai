<?php

namespace App\Support;

class RoleTranslator
{
    private const ORGANIZER_ROLES = ['owner', 'admin', 'event_manager'];

    private const CHECKER_ROLES = ['checkin_staff'];

    private const PARTICIPANT_ROLES = ['participant'];

    public static function isOrganizer(?string $role): bool
    {
        return $role !== null && in_array($role, self::ORGANIZER_ROLES, true);
    }

    public static function isChecker(?string $role): bool
    {
        return $role !== null && in_array($role, self::CHECKER_ROLES, true);
    }

    public static function isParticipant(?string $role): bool
    {
        return $role === null || in_array($role, self::PARTICIPANT_ROLES, true);
    }

    public static function normalize(?string $role): string
    {
        if (self::isOrganizer($role)) {
            return 'organizer';
        }
        if (self::isChecker($role)) {
            return 'checker';
        }

        return 'participant';
    }
}
