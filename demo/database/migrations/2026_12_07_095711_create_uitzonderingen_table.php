<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('uitzonderingen', function (Blueprint $table) {
            $table->id();
            $table->string('site')->index(); // host, bijv. draad.nl
            $table->string('theme');
            $table->string('check_id');
            $table->string('title');
            $table->string('path')->nullable(); // null = alle pagina's, ook toekomstige
            $table->string('reden', 300)->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('uitzonderingen');
    }
};
