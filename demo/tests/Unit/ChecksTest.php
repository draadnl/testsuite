<?php

use App\Support\Checks;

it('noemt elke check uit de runner op de pagina Checks', function () {
    $runner = file_get_contents(__DIR__.'/../../runner/cli.mjs');
    preg_match_all("/add\\('(\\w+)', '([\\w-]+)'/", $runner, $m, PREG_SET_ORDER);
    $known = collect(Checks::LIST)->flatMap(fn ($list, $theme) => collect($list)->flatMap(fn ($c) => array_map(fn ($id) => "$theme|$id", $c[0])));

    expect($m)->not->toBeEmpty();
    foreach ($m as [, $theme, $id]) {
        // 'axe-' + regel en 'lcp-' + mobiel/desktop: voorvoegsels, die staan als axe-* en lcp-mobile/desktop in de lijst.
        if (str_ends_with($id, '-')) {
            continue;
        }
        expect($known)->toContain("$theme|$id");
    }
});
