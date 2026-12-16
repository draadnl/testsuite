<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Elke tool-aanroep op /mcp vastleggen voor de analysepagina: wie, welke tool, gelukt, hoe lang. */
class LogMcp
{
    public function handle(Request $request, Closure $next)
    {
        $start = microtime(true);
        $response = $next($request);
        if ($request->json('method') === 'tools/call') {
            DB::table('mcp_aanroepen')->insert([
                'user_id' => $request->user()?->id,
                'tool' => mb_substr((string) $request->json('params.name'), 0, 60),
                'ok' => $response->getStatusCode() < 400 && ! str_contains((string) $response->getContent(), '"isError":true'),
                'ms' => (int) round((microtime(true) - $start) * 1000),
                'created_at' => now(),
            ]);
        }

        return $response;
    }
}
