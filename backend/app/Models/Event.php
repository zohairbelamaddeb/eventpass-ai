<?php

namespace App\Models;

use App\Models\Traits\BelongsToOrganization;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Event extends Model
{
    use BelongsToOrganization, HasFactory;

    protected $fillable = [
        'organization_id',
        'title',
        'slug',
        'description',
        'cover_image',
        'start_at',
        'end_at',
        'capacity',
        'status',
        'visibility',
    ];

    protected $casts = [
        'start_at' => 'datetime',
        'end_at' => 'datetime',
        'visibility' => 'boolean',
    ];

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function registrationForm(): HasOne
    {
        return $this->hasOne(RegistrationForm::class);
    }

    public function registrations(): HasMany
    {
        return $this->hasMany(Registration::class);
    }

    public function gates(): HasMany
    {
        return $this->hasMany(Gate::class);
    }

    public function checkIns(): HasMany
    {
        return $this->hasMany(CheckIn::class);
    }

    public function checkerAssignments(): HasMany
    {
        return $this->hasMany(EventCheckerAssignment::class);
    }

    public function assignedCheckers(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'event_checker_assignments')
            ->withTimestamps();
    }

    public function isPubliclyOpen(): bool
    {
        return $this->status === 'published'
            && (bool) $this->visibility === true
            && ($this->end_at === null || $this->end_at->isFuture());
    }
}
