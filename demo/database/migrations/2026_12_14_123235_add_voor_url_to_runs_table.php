<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Voor en na: url is het na-adres (dat krijgt de score), voor_url het adres om mee te vergelijken. */
    public function up(): void
    {
        Schema::table('runs', function (Blueprint $table) {
            $table->string('voor_url', 500)->nullable()->after('url');
        });
    }

    public function down(): void
    {
        Schema::table('runs', function (Blueprint $table) {
            $table->dropColumn('voor_url');
        });
    }
};
