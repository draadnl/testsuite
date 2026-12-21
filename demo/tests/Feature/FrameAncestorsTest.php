<?php

use Illuminate\Support\Facades\Route;

it('laat alleen de app zelf en Studio de pagina in een iframe tonen', function () {
    $this->get('/login')->assertHeader('Content-Security-Policy', "frame-ancestors 'self' https://studio.draad.nl https://studio.draad.dev");
});

it('overschrijft een strengere CSP niet', function () {
    Route::middleware('web')->get('/_csp-test', fn () => response('ok')->header('Content-Security-Policy', "frame-ancestors 'none'"));

    $this->get('/_csp-test')->assertHeader('Content-Security-Policy', "frame-ancestors 'none'");
});
