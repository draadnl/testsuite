<?php

use App\Models\User;
use Illuminate\Support\Facades\Http;

it('stuurt gasten naar Studio', function () {
    $this->get('/')->assertRedirect('/login');

    $this->get('/login')->assertOk()->assertInertia(fn ($page) => $page->component('testsuite/login'));

    $to = $this->get('/login/studio')->assertRedirect()->headers->get('Location');
    parse_str(parse_url($to, PHP_URL_QUERY), $q);
    expect($to)->toStartWith(config('services.studio.url').'/oauth/authorize')
        ->and($q['scope'])->toBe('cms:login')
        ->and($q['code_challenge_method'])->toBe('S256')
        ->and($q['redirect_uri'])->toBe(route('login.callback'));
});

it('logt in met de medewerker uit Studio', function () {
    Http::fake([
        '*/oauth/token' => Http::response(['access_token' => 'tok']),
        '*/api/cms/medewerker' => Http::response(['id' => 7, 'email' => 'freek@draad.nu', 'name' => 'Freek van der Horst']),
    ]);
    $this->withSession(['studio_login' => ['verifier' => str_repeat('v', 64), 'state' => 'abc']])
        ->get('/auth/studio/callback?code=c&state=abc')
        ->assertRedirect('/');

    $this->assertAuthenticatedAs(User::where('email', 'freek@draad.nu')->firstOrFail());
    $this->get('/')->assertOk();
    Http::assertSent(fn ($r) => str_ends_with($r->url(), '/oauth/token') && $r['code_verifier'] === str_repeat('v', 64));
});

it('weigert een verkeerde state', function () {
    Http::fake();
    $this->withSession(['studio_login' => ['verifier' => 'x', 'state' => 'abc']])
        ->get('/auth/studio/callback?code=c&state=nep')
        ->assertRedirect('/login');
    $this->assertGuest();
    Http::assertNothingSent();
});
