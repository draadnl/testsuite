<?php

use App\Models\Uitzondering;
use App\Support\Score;

$all = array_values(array_diff(array_keys(Score::THEMES), Score::NOT_BUILT));
$c = fn ($theme, $sev, $pass, $id = 'x') => ['theme' => $theme, 'id' => $id, 'title' => $id, 'sev' => $sev, 'pass' => $pass, 'where' => '/', 'detail' => null, 'fix' => null];

it('weegt checks op ernst', function () use ($c) {
    // geslaagd hoog (5) + gezakt middel (2) => 5/7 = 71
    $r = Score::calculate([$c('werking', 'hoog', true), $c('werking', 'middel', false)], ['werking', 'google']);
    expect($r['themes']['werking'])->toBe(71)->and($r['total'])->toBeNull();
});

it('geeft alleen een totaal bij alle thema\'s en kapt af op 69 bij drie kritieke fouten', function () use ($c, $all) {
    $checks = array_map(fn ($t) => $c($t, 'laag', true), $all);
    expect(Score::calculate($checks, $all)['total'])->toBe(100);

    $checks[] = $c('werking', 'kritiek', false, 'a');
    $checks[] = $c('werking', 'kritiek', false, 'b');
    $checks[] = $c('google', 'kritiek', false, 'c');
    $r = Score::calculate($checks, $all);
    expect($r['total'])->toBe(69)->and($r['capped'])->toBeTrue()->and($r['blocking'])->toBe(3);
});

it('rondt naar beneden af: met een open bevinding nooit 100', function () use ($c, $all) {
    // werking: 50× hoog geslaagd + 1× laag gezakt = 250/251 = 99,6; andere thema's 100; totaal ~99,9
    $checks = array_map(fn ($t) => $c($t, 'laag', true), $all);
    $checks = [...$checks, ...array_fill(0, 50, $c('werking', 'hoog', true)), $c('werking', 'laag', false, 'open')];
    $r = Score::calculate($checks, $all);
    expect($r['themes']['werking'])->toBe(99)->and($r['total'])->toBe(99);
});

it('gebruikt de themascore als totaal bij één thema', function () {
    $checks = [
        ['theme' => 'snelheid', 'id' => 'a', 'title' => 'A', 'sev' => 'hoog', 'pass' => true, 'where' => 'https://x.nl', 'detail' => null, 'fix' => null],
        ['theme' => 'snelheid', 'id' => 'b', 'title' => 'B', 'sev' => 'hoog', 'pass' => false, 'where' => 'https://x.nl', 'detail' => null, 'fix' => null],
    ];
    expect(Score::calculate($checks, ['snelheid'])['total'])->toBe(50);
});

it('laat uitgezonderde checks weg, per pagina of voor de hele site', function () use ($c) {
    $login = [...$c('google', 'kritiek', false, 'noindex'), 'where' => 'https://x.nl/login/'];
    $home = [...$c('google', 'kritiek', false, 'noindex'), 'where' => 'https://x.nl/'];
    $hier = new Uitzondering(['theme' => 'google', 'check_id' => 'noindex', 'path' => '/login']);
    $overal = new Uitzondering(['theme' => 'google', 'check_id' => 'noindex', 'path' => null]);

    expect(Uitzondering::filterChecks([$login, $home], collect([$hier])))->toBe([$home])
        ->and(Uitzondering::filterChecks([$login, $home], collect([$overal])))->toBe([]);
});

it('laat ontwerp buiten het totaalcijfer', function () {
    $checks = [
        ['theme' => 'werking', 'id' => 'status', 'title' => 'x', 'sev' => 'hoog', 'pass' => true, 'where' => 'a', 'detail' => null, 'fix' => null],
        ['theme' => 'ontwerp', 'id' => 'h1-size', 'title' => 'y', 'sev' => 'middel', 'pass' => false, 'where' => 'a', 'detail' => null, 'fix' => null],
    ];
    $s = Score::calculate($checks, ['werking', 'ontwerp']);
    expect($s['total'])->toBe(100)->and($s['themes']['ontwerp'])->toBe(0);
});

it('geeft een totaal zonder Google en AI als de site niet vindbaar hoort te zijn', function () {
    $themes = array_values(array_diff(array_keys(Score::THEMES), Score::NOT_BUILT, Score::APART, Score::NOINDEX));
    $checks = array_map(fn ($t) => ['theme' => $t, 'id' => 'x', 'title' => 'x', 'sev' => 'hoog', 'pass' => true, 'where' => 'a', 'detail' => null, 'fix' => null], $themes);
    expect(Score::calculate($checks, $themes)['total'])->toBeNull()
        ->and(Score::calculate($checks, $themes, true)['total'])->toBe(100);
});

it('geeft oude tests een totaal zonder AI-agents, nieuwe niet', function () {
    $themes = ['schermen', 'werking', 'snelheid', 'toegankelijkheid', 'veiligheid', 'google', 'ai'];
    $checks = array_map(fn ($t) => ['theme' => $t, 'id' => 'x', 'title' => 'x', 'sev' => 'hoog', 'pass' => true, 'where' => null, 'detail' => null, 'fix' => null], $themes);
    expect(Score::calculate($checks, $themes, false, new DateTime('2026-12-10'))['total'])->toBe(100)
        ->and(Score::calculate($checks, $themes)['total'])->toBeNull();
});
