<?php

use App\Jobs\RunTest;
use App\Models\Run;
use App\Models\User;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;

it('onthoudt wie een test start', function () {
    Queue::fake();
    $user = User::factory()->create();
    $this->actingAs($user)->post('/tests', ['url' => 'https://example.com', 'type' => 'pagina', 'themes' => ['werking']])->assertRedirect();

    expect(Run::sole()->user_id)->toBe($user->id);
    Queue::assertPushed(RunTest::class);
});

it('verwijdert een test met zijn screenshots, maar niet terwijl hij loopt', function () {
    Storage::fake('local');
    $this->actingAs(User::factory()->create());
    $run = Run::create(['url' => 'https://example.com', 'type' => 'pagina', 'themes' => ['werking'], 'status' => 'klaar']);
    Storage::disk('local')->put("runs/{$run->id}/shot.png", 'x');

    $this->delete("/tests/{$run->id}")->assertRedirect('/tests');
    expect(Run::count())->toBe(0);
    Storage::disk('local')->assertMissing("runs/{$run->id}/shot.png");

    $bezig = Run::create(['url' => 'https://example.com', 'type' => 'pagina', 'themes' => ['werking'], 'status' => 'bezig']);
    $this->delete("/tests/{$bezig->id}")->assertStatus(409);
    expect(Run::count())->toBe(1);
});

it('toont screenshots alleen aan wie is ingelogd', function () {
    Storage::fake('local');
    $run = Run::create(['url' => 'https://example.com', 'type' => 'pagina', 'themes' => ['werking'], 'status' => 'klaar']);
    Storage::disk('local')->put("runs/{$run->id}/p0-1440.jpg", 'x');

    $this->get("/tests/{$run->id}/shots/p0-1440.jpg")->assertRedirect('/login');
    $this->actingAs(User::factory()->create())->get("/tests/{$run->id}/shots/p0-1440.jpg")->assertOk();
    $this->get("/tests/{$run->id}/shots/..%2F..%2F.env")->assertNotFound();
});

it('stopt een test, en een gestopte test start niet meer', function () {
    $this->actingAs(User::factory()->create(['name' => 'Freek']));
    $run = Run::create(['url' => 'https://example.com', 'type' => 'pagina', 'themes' => ['werking'], 'status' => 'wachtrij']);

    $this->post("/tests/{$run->id}/stop")->assertRedirect();
    expect($run->fresh()->status)->toBe('gestopt')->and($run->fresh()->error)->toBe('Gestopt door Freek.');

    (new RunTest($run->fresh()))->handle(); // de job pakt hem toch op: moet direct stoppen
    expect($run->fresh()->status)->toBe('gestopt');

    $this->post("/tests/{$run->id}/stop")->assertStatus(409);
});

it('vinkt een pagina af, en een hertest die het nog vindt zet hem terug op niet opgelost', function () {
    $this->actingAs(User::factory()->create(['name' => 'Freek']));
    $finding = ['theme' => 'werking', 'id' => 'h1', 'title' => 'Eén h1', 'sev' => 'middel', 'fix' => null, 'pages' => [['url' => 'https://example.com/a', 'detail' => null], ['url' => 'https://example.com/b', 'detail' => null]]];
    $run = Run::create(['url' => 'https://example.com', 'type' => 'steekproef', 'themes' => ['werking'], 'status' => 'klaar', 'result' => ['findings' => [$finding], 'themes' => []]]);

    $this->post("/tests/{$run->id}/afvinken", ['theme' => 'werking', 'check_id' => 'h1', 'paths' => ['https://example.com/a'], 'aan' => true])->assertRedirect();
    $pages = fn ($r) => $this->get("/tests/{$r->id}")->viewData('page')['props']['run']['result']['findings'][0]['pages'];
    expect($pages($run)[0]['vink']['door'])->toBe('Freek')->and($pages($run)[0]['vink']['oud'])->toBeFalse()->and($pages($run)[1])->not->toHaveKey('vink');

    $this->travel(1)->minutes();
    $hertest = Run::create(['url' => 'https://example.com', 'type' => 'steekproef', 'themes' => ['werking'], 'status' => 'klaar', 'result' => ['findings' => [$finding], 'themes' => []]]);
    expect($pages($hertest)[0]['vink']['oud'])->toBeTrue();

    $this->post("/tests/{$run->id}/afvinken", ['theme' => 'werking', 'check_id' => 'h1', 'paths' => ['https://example.com/a'], 'aan' => false]);
    expect($pages($run)[0])->not->toHaveKey('vink');
});

it('zet een test die een kwartier niets meldt op mislukt', function () {
    $this->actingAs(User::factory()->create());
    $run = Run::create(['url' => 'https://example.com', 'type' => 'pagina', 'themes' => ['werking'], 'status' => 'bezig', 'log' => [[now()->subMinutes(20)->toIso8601String(), 'browsers']]]);
    $vers = Run::create(['url' => 'https://example.com', 'type' => 'pagina', 'themes' => ['werking'], 'status' => 'bezig', 'log' => [[now()->subMinutes(2)->toIso8601String(), 'meten:0']]]);

    $this->get("/tests/{$run->id}")->assertOk();

    expect($run->fresh()->status)->toBe('mislukt')->and($run->fresh()->error)->toContain('onderbroken')
        ->and($vers->fresh()->status)->toBe('bezig');
});

it('test geen interne adressen en laat niemand binnen met een wachtwoord', function () {
    $user = User::factory()->create(['password' => 'geheim-wachtwoord-123']);
    $this->post('/login', ['email' => $user->email, 'password' => 'geheim-wachtwoord-123']);
    $this->assertGuest();

    $this->actingAs($user);
    foreach (['http://127.0.0.1:8080', 'http://169.254.169.254/latest/meta-data', 'http://10.0.0.5', 'http://localhost'] as $url) {
        $this->post('/tests', ['url' => $url, 'type' => 'pagina', 'themes' => ['werking']])->assertSessionHasErrors('url');
    }
    expect(Run::count())->toBe(0);
});
