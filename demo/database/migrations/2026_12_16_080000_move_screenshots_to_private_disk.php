<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\File;

// Screenshots stonden in de openbare map (storage/app/public/runs, via /storage te raden).
// Ze gaan naar de afgeschermde map; RunController@shot toont ze alleen aan wie is ingelogd.
return new class extends Migration
{
    public function up(): void
    {
        $from = storage_path('app/public/runs');
        $to = storage_path('app/private/runs');
        if (! File::isDirectory($from)) {
            return;
        }
        File::ensureDirectoryExists($to);
        foreach (File::directories($from) as $dir) {
            File::moveDirectory($dir, $to.'/'.basename($dir), true);
        }
        File::deleteDirectory($from);
    }
};
