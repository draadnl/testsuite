<?php

use App\Mcp\Servers\TestsuiteServer;
use Illuminate\Support\Facades\Route;
use Laravel\Mcp\Facades\Mcp;
use Laravel\Passport\Http\Middleware\CheckToken;

// OAuth-ontdekking (.well-known) en het aanmelden van Claude als app (/oauth/register).
// Inloggen en toestemming lopen via Passport (/oauth/authorize), en inloggen dus via Studio.
Route::middleware('throttle:mcp-oauth')->group(fn () => Mcp::oauthRoutes());

// De koppeling met Claude: een OAuth-sleutel van een medewerker, uitgegeven voor de koppeling (scope mcp:use).
Mcp::web('/mcp', TestsuiteServer::class)->middleware(['auth:api', CheckToken::using('mcp:use'), 'throttle:mcp', \App\Http\Middleware\LogMcp::class]);
