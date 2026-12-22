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

    // Thema's die nog niet gebouwd zijn.
    public const NOT_BUILT = [];

    /** Later toegevoegd: tests van vóór die datum hebben een totaal zonder dit thema. */
    public const ADDED = ['agents' => '2026-12-17'];

    /** Los van de rest: alleen met een ontwerp-adres, en niet in het totaalcijfer. */
    public const APART = ['ontwerp'];

    /** Bij "hoort niet vindbaar te zijn" vallen deze thema's weg; het totaal kan dan zonder. */
    public const NOINDEX = ['google', 'ai'];

    public const WEIGHT = ['kritiek' => 10, 'hoog' => 5, 'middel' => 2, 'laag' => 1];

    public const SEV_ORDER = ['kritiek' => 0, 'hoog' => 1, 'middel' => 2, 'laag' => 3];

    /**
     * Themascore = 100 × gewogen deel geslaagde checks.
     * Totaal = gemiddelde van de thema's, alleen als alle beschikbare thema's meedoen.
     * Naar beneden afgerond: 100 alleen als er niets openstaat (99,5 is geen 100).
     * Drie of meer kritieke fouten: totaal maximaal 69.
     */
    public static function calculate(array $checks, array $themes, bool $noindex = false, ?\DateTimeInterface $at = null): array
    {
        $scores = [];
        foreach ($themes as $theme) {
            $mine = array_filter($checks, fn ($c) => $c['theme'] === $theme);
            $total = array_sum(array_map(fn ($c) => self::WEIGHT[$c['sev']], $mine));
            $passed = array_sum(array_map(fn ($c) => $c['pass'] ? self::WEIGHT[$c['sev']] : 0, $mine));
            $scores[$theme] = $total ? (int) floor(100 * $passed / $total) : null;
        }

        // Checks die /checks als "Eén keer per site" noemt: in het overzicht "hele site" in plaats van de homepage.
        $siteWide = [];
        foreach (Checks::LIST as $theme => $list) {
            foreach ($list as $c) {
                if ($c[3] === 'site') {
                    foreach ($c[0] as $id) {
                        $siteWide["$theme|$id"] = true;
                    }
                }
            }
        }

        $findings = [];
        foreach ($checks as $c) {
            if ($c['pass']) {
                continue;
            }
            $key = $c['theme'].'|'.$c['id'].'|'.$c['title'];
            $findings[$key] ??= ['theme' => $c['theme'], 'id' => $c['id'], 'title' => $c['title'], 'sev' => $c['sev'], 'fix' => $c['fix'], 'site' => isset($siteWide[$c['theme'].'|'.$c['id']]), 'pages' => []];
            $findings[$key]['pages'][] = ['url' => $c['where'], 'detail' => $c['detail']];
        }
        $findings = array_values($findings);
        usort($findings, fn ($a, $b) => [self::SEV_ORDER[$a['sev']], $scores[$a['theme']] ?? 100] <=> [self::SEV_ORDER[$b['sev']], $scores[$b['theme']] ?? 100]);

        $blocking = count(array_filter($findings, fn ($f) => $f['sev'] === 'kritiek'));
        // Ontwerp telt niet mee in het totaal: dat gaat over hoe goed het ontwerp is nagebouwd, niet over de site.
        $measured = array_filter($scores, fn ($s, $k) => $s !== null && ! in_array($k, self::APART), ARRAY_FILTER_USE_BOTH);
        $later = array_keys(array_filter(self::ADDED, fn ($d) => $at && $at->format('Y-m-d') < $d));
        $complete = ! array_diff(array_keys(self::THEMES), self::NOT_BUILT, self::APART, $later, $noindex ? self::NOINDEX : [], $themes);
        $totalScore = $complete && $measured ? (int) floor(array_sum($measured) / count($measured)) : null;
        // Eén thema gekozen: die themascore is de score.
        $own = array_values(array_diff($themes, self::APART));
        if (count($own) === 1) {
            $totalScore = $scores[$own[0]] ?? null;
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
