<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Werklijst: "gedaan" per bevinding per pagina, per site. De volgende hertest bepaalt of het echt is opgelost.
        Schema::create('afgevinkt', function (Blueprint $t) {
            $t->id();
            $t->string('site')->index();
            $t->string('theme');
            $t->string('check_id');
            $t->string('path');
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamps();
            $t->unique(['site', 'theme', 'check_id', 'path']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('afgevinkt');
    }
};
