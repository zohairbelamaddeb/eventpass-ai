<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = [
        'name',
        'email',
        'password',
        'account_purpose',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_super_admin' => 'boolean',
        ];
    }

    // علاقة العضويات في المؤسسات
    public function memberships(): HasMany
    {
        return $this->hasMany(Membership::class);
    }

    public function participants(): HasMany
    {
        return $this->hasMany(Participant::class);
    }

    public function assignedCheckInEvents(): BelongsToMany
    {
        return $this->belongsToMany(Event::class, 'event_checker_assignments')
            ->withTimestamps();
    }

    public function isAssignedToEvent(Event $event): bool
    {
        return $this->assignedCheckInEvents()
            ->where('events.id', $event->id)
            ->where('event_checker_assignments.organization_id', $event->organization_id)
            ->exists();
    }

    // المؤسسات التي ينتمي إليها المستخدم
    public function organizations(): BelongsToMany
    {
        return $this->belongsToMany(Organization::class, 'memberships')
            ->withPivot('role', 'status')
            ->withTimestamps();
    }

    public function activeMembershipFor(int $organizationId): ?Membership
    {
        return $this->memberships()
            ->where('organization_id', $organizationId)
            ->where('status', 'active')
            ->first();
    }

    public function roleIn(int $organizationId): ?string
    {
        return $this->activeMembershipFor($organizationId)?->role;
    }

    public function belongsToOrganization(int $organizationId): bool
    {
        return $this->activeMembershipFor($organizationId) !== null;
    }
}
