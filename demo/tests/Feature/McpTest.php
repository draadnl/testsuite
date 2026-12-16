<?php

use App\Mcp\Servers\TestsuiteServer;
use App\Mcp\Tools\Afvinken;
use App\Mcp\Tools\Hertest;
use App\Mcp\Tools\Start;
use App\Mcp\Tools\Tests;
use App\Mcp\Tools\Wacht;
use App\Mcp\Tools\Werklijst;
use App\Models\Run;
use App\Models\User;
use Illuminate\Support\Facades\Queue;

it('leest de werklijst, vinkt af en start een hertest via de MCP', function () {
    Queue::fake();
    $user = User::factory()->create(['name' => 'Freek']);
    $finding = ['theme' => 'werking', 'id' => 'h1', 'title' => 'Eén h1', 'sev' => 'middel', 'fix' => 'Zet er een h1 op.', 'pages' => [['url' => 'https://example.com/a', 'detail' => null]]];
    $run = Run::create(['url' => 'https://example.com', 'type' => 'steekproef', 'themes' => ['werking'], 'status' => 'klaar', 'result' => ['findings' => [$finding], 'themes' => []]]);

    TestsuiteServer::actingAs($user)->tool(Tests::class, ['site' => 'example'])->assertOk()->assertSee('example.com');
    TestsuiteServer::actingAs($user)->tool(Werklijst::class, ['test' => $run->id])->assertOk()->assertSee('Zet er een h1 op.');
    TestsuiteServer::actingAs($user)->tool(Afvinken::class, ['test' => $run->id, 'theme' => 'werking', 'check_id' => 'h1', 'paginas' => ['/a']])->assertOk();
    TestsuiteServer::actingAs($user)->tool(Werklijst::class, ['test' => $run->id])->assertSee('afgevinkt door Freek');
    TestsuiteServer::actingAs($user)->tool(Afvinken::class, ['test' => $run->id, 'theme' => 'werking', 'check_id' => 'bestaat-niet', 'paginas' => ['/a']])->assertHasErrors();
    TestsuiteServer::actingAs($user)->tool(Hertest::class, ['test' => $run->id])->assertOk();

    expect(Run::count())->toBe(2)->and(Run::latest('id')->first()->user_id)->toBe($user->id);
});

it('start een nieuwe test via de MCP, met alle thema\'s als je er geen kiest', function () {
    Queue::fake();
    $user = User::factory()->create();
    TestsuiteServer::actingAs($user)->tool(Start::class, ['url' => 'https://example.com', 'type' => 'steekproef'])->assertOk();
    TestsuiteServer::actingAs($user)->tool(Start::class, ['url' => 'geen-adres', 'type' => 'steekproef'])->assertHasErrors();
    $run = Run::sole();
    expect($run->user_id)->toBe($user->id)->and($run->themes)->toContain('werking')->toContain('agents')->not->toContain('ontwerp')->and($run->noindex)->toBeFalse();

    TestsuiteServer::actingAs($user)->tool(Start::class, ['url' => 'https://klant.draad.dev', 'type' => 'pagina'])->assertOk();
    $dev = Run::latest('id')->first();
    expect($dev->noindex)->toBeTrue()->and($dev->themes)->not->toContain('google');
    expect(Run::lijktTest('https://web.dev'))->toBeFalse()->and(Run::lijktTest('https://staging.klant.nl'))->toBeTrue();
});

it('laat /mcp niet toe zonder sleutel', function () {
    $this->postJson('/mcp', ['jsonrpc' => '2.0', 'id' => 1, 'method' => 'tools/list'])->assertUnauthorized();
});

it('toont de analyse alleen aan beheerders', function () {
    config(['testsuite.beheerders' => ['baas@draad.nu']]);
    $this->actingAs(App\Models\User::factory()->create(['email' => 'ander@draad.nu']))->get('/analyse')->assertForbidden();
    $this->actingAs(App\Models\User::factory()->create(['email' => 'Baas@draad.nu']))->get('/analyse')->assertOk();
});
