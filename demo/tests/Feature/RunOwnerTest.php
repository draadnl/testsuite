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

// Aikido "file inclusion" op runner/cli.mjs writeFile: het pad (outDir) moet uit runs/{id} komen, nooit uit het request.
it('laat het request het opslagpad van de screenshots niet bepalen', function () {
    Queue::fake();
    $this->actingAs(User::factory()->create())->post('/tests', [
        'url' => 'https://example.com', 'type' => 'pagina', 'themes' => ['werking'],
        'id' => '../../../etc', 'outDir' => '/tmp/evil', 'extra' => '../../.env',
    ])->assertRedirect();

    $run = Run::sole();
    expect($run->id)->toBeInt()
        ->and($run->getAttributes())->not->toHaveKey('outDir')
        ->and($run->getAttributes())->not->toHaveKey('outdir');
    Queue::assertPushed(RunTest::class, fn ($job) => $job->run->id === $run->id);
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
