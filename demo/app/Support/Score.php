<?php

namespace App\Support;

class Score
{
    public const THEMES = [
        'ontwerp' => 'Ontwerp',
        'schermen' => 'Schermen en browsers',
        'werking' => 'Werking',
        'snelheid' => 'Snelheid',
        'toegankelijkheid' => 'Toegankelijkheid',
        'veiligheid' => 'Veiligheid en privacy',
        'google' => 'Vindbaar in Google',
        'ai' => 'Vindbaar in AI',
        'agents' => 'Bruikbaar voor AI-agents',
    ];

    // ponytail: in de demo nog niet gebouwd.
    public const NOT_IN_DEMO = ['ontwerp', 'agents'];

    public const WEIGHT = ['kritiek' => 10, 'hoog' => 5, 'middel' => 2, 'laag' => 1];

    public const SEV_ORDER = ['kritiek' => 0, 'hoog' => 1, 'middel' => 2, 'laag' => 3];

    /**
     * Themascore = 100 × gewogen deel geslaagde checks.
     * Totaal = gemiddelde van de thema's, alleen als alle (demo)thema's meedoen.
     * Drie of meer kritieke fouten: totaal maximaal 69.
     */
    public static function calculate(array $checks, array $themes): array
    {
        $scores = [];
        foreach ($themes as $theme) {
            $mine = array_filter($checks, fn ($c) => $c['theme'] === $theme);
            $total = array_sum(array_map(fn ($c) => self::WEIGHT[$c['sev']], $mine));
            $passed = array_sum(array_map(fn ($c) => $c['pass'] ? self::WEIGHT[$c['sev']] : 0, $mine));
            $scores[$theme] = $total ? (int) round(100 * $passed / $total) : null;
        }

        $findings = [];
        foreach ($checks as $c) {
            if ($c['pass']) {
                continue;
            }
            $key = $c['theme'].'|'.$c['id'].'|'.$c['title'];
            $findings[$key] ??= ['theme' => $c['theme'], 'id' => $c['id'], 'title' => $c['title'], 'sev' => $c['sev'], 'fix' => $c['fix'], 'pages' => []];
            $findings[$key]['pages'][] = ['url' => $c['where'], 'detail' => $c['detail']];
        }
        $findings = array_values($findings);
        usort($findings, fn ($a, $b) => [self::SEV_ORDER[$a['sev']], $scores[$a['theme']] ?? 100] <=> [self::SEV_ORDER[$b['sev']], $scores[$b['theme']] ?? 100]);

        $blocking = count(array_filter($findings, fn ($f) => $f['sev'] === 'kritiek'));
        $measured = array_filter($scores, fn ($s) => $s !== null);
        $complete = ! array_diff(array_diff(array_keys(self::THEMES), self::NOT_IN_DEMO), $themes);
        $totalScore = $complete && $measured ? (int) round(array_sum($measured) / count($measured)) : null;
        // Eén thema gekozen: die themascore is de score.
        if (count($themes) === 1) {
            $totalScore = $scores[$themes[0]] ?? null;
        }
        $capped = $totalScore !== null && $blocking >= 3 && $totalScore > 69;

        return [
            'total' => $capped ? 69 : $totalScore,
            'capped' => $capped,
            'blocking' => $blocking,
            'themes' => $scores,
            'findings' => $findings,
            'checked' => count($checks),
        ];
    }
}
