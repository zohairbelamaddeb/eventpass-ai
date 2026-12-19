<?php

namespace App\Models;

use App\Models\Traits\BelongsToOrganization;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Ticket extends Model
{
    use BelongsToOrganization, HasFactory;

    protected $fillable = [
        'organization_id',
        'registration_id',
        'token_hash',
        'token_encrypted',
        'status',
        'issued_at',
        'revoked_at',
    ];

    protected $hidden = [
        'token_hash',
        'token_encrypted',
    ];

    protected function casts(): array
    {
        return [
            'token_encrypted' => 'encrypted',
            'issued_at' => 'datetime',
            'revoked_at' => 'datetime',
        ];
    }

    public function ownerRawToken(): ?string
    {
        try {
            return $this->token_encrypted ?: null;
        } catch (DecryptException) {
            return null;
        }
    }

    public static function generateRawToken(): string
    {
        return bin2hex(random_bytes(32));
    }

    public static function hashToken(string $rawToken): string
    {
        return hash('sha256', $rawToken);
    }

    public function revoke(): bool
    {
        if ($this->status === 'revoked') {
            return false;
        }

        return $this->update([
            'status' => 'revoked',
            'revoked_at' => now(),
        ]);
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function registration(): BelongsTo
    {
        return $this->belongsTo(Registration::class);
    }

    public function checkIns(): HasMany
    {
        return $this->hasMany(CheckIn::class);
    }
}
