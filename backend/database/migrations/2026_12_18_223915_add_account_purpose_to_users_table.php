<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->string('account_purpose')->default('participant');
        });

        DB::table('audit_logs')
            ->where('action', 'auth.register')
            ->where('target_type', 'user')
            ->select(['id', 'actor_id', 'metadata'])
            ->orderBy('id')
            ->chunk(100, function ($registrations): void {
                foreach ($registrations as $registration) {
                    $metadata = json_decode((string) $registration->metadata, true) ?? [];

                    if (($metadata['account_purpose'] ?? null) === 'organizer') {
                        DB::table('users')
                            ->where('id', $registration->actor_id)
                            ->update(['account_purpose' => 'organizer']);
                    }
                }
            });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('account_purpose');
        });
    }
};
