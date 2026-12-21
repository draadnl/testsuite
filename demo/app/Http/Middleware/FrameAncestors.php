<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class FrameAncestors
{
    /**
     * Alleen de app zelf en Studio mogen deze pagina's in een iframe tonen.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        // Het toestemmingsscherm van de Claude-koppeling houdt zijn eigen, strengere 'none'.
        if (! $response->headers->has('Content-Security-Policy')) {
            $response->headers->set('Content-Security-Policy', "frame-ancestors 'self' https://studio.draad.nl https://studio.draad.dev");
        }

        return $response;
    }
}
