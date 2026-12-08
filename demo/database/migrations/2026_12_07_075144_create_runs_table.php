<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('runs', function (Blueprint $table) {
            $table->id();
            $table->string('url');
            $table->string('type'); // pagina | steekproef
            $table->json('themes');
            $table->boolean('noindex')->default(false);
            $table->json('extra')->nullable();
            $table->string('status')->default('wachtrij'); // wachtrij | bezig | klaar | mislukt
            $table->string('phase')->nullable();
            $table->json('pages')->nullable();
            $table->unsignedTinyInteger('score')->nullable();
            $table->json('result')->nullable();
            $table->text('error')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('runs');
    }
};
