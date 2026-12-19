<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EventScannerSession extends Model
{
    use HasFactory;

    protected $fillable = ['event_scanner_access_id', 'token_hash', 'expires_at', 'revoked_at', 'last_used_at'];

    protected function casts(): array
    {
        return ['expires_at' => 'datetime', 'revoked_at' => 'datetime', 'last_used_at' => 'datetime'];
    }

    public function access(): BelongsTo
    {
        return $this->belongsTo(EventScannerAccess::class, 'event_scanner_access_id');
    }
}
