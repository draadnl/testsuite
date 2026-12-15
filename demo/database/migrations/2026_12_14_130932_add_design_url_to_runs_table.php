<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Adres van de ontwerppagina; met ontwerp telt het thema Ontwerp mee. */
    public function up(): void
    {
        Schema::table('runs', function (Blueprint $table) {
            $table->string('design_url', 500)->nullable()->after('voor_url');
        });
    }

    public function down(): void
    {
        Schema::table('runs', function (Blueprint $table) {
            $table->dropColumn('design_url');
        });
    }
};
