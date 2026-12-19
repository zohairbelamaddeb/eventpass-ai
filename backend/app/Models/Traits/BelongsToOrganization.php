<?php

namespace App\Models\Traits;

use App\Support\OrganizationContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

trait BelongsToOrganization
{
    protected static function bootBelongsToOrganization(): void
    {
        static::addGlobalScope('organization', function (Builder $builder) {
            $context = app(OrganizationContext::class);

            if ($context->hasOrganization()) {
                $builder->where(
                    $builder->qualifyColumn('organization_id'),
                    $context->id()
                );
            }
        });

        static::creating(function (Model $model) {
            $context = app(OrganizationContext::class);

            if (empty($model->organization_id) && $context->hasOrganization()) {
                $model->organization_id = $context->id();
            }
        });
    }
}
