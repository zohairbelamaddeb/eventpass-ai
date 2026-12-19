<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AiUsage extends Model
{
    protected $table = 'ai_usage';

    protected $fillable = [
        'organization_id',
        'feature_used',
        'token_usage',
        'cost',
    ];

    protected function casts(): array
    {
        return [
            'cost' => 'decimal:4',
        ];
    }
}
