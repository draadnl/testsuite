<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Analyse: via het scherm of via de MCP gestart, en elke MCP-aanroep.
        Schema::table('runs', fn (Blueprint $t) => $t->string('via', 10)->default('scherm'));
        Schema::create('mcp_aanroepen', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->string('tool', 60);
            $t->boolean('ok');
            $t->unsignedInteger('ms');
            $t->timestamp('created_at')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('mcp_aanroepen');
        Schema::table('runs', fn (Blueprint $t) => $t->dropColumn('via'));
    }
};
