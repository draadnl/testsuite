<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Voortgang: wanneer de runner aan welke stap of pagina begon (voor "Zojuist" en de schatting).
        Schema::table('runs', fn (Blueprint $t) => $t->json('log')->nullable());
    }

    public function down(): void
    {
        Schema::table('runs', fn (Blueprint $t) => $t->dropColumn('log'));
    }
};
