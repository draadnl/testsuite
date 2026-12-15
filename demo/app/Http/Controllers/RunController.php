<?php

namespace App\Http\Controllers;

use App\Jobs\RunTest;
use App\Models\Run;
use App\Models\Uitzondering;
use App\Support\Score;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class RunController extends Controller
{
    public function create()
    {
        return Inertia::render('testsuite/start', [
            'themes' => self::themeList(),
            'recent' => Run::latest('id')->limit(4)->get(['id', 'url', 'type', 'themes', 'status', 'score', 'created_at']),
        ]);
    }

    public function index()
    {
        $runs = Run::latest('id')->get(['id', 'url', 'voor_url', 'type', 'themes', 'status', 'score', 'pages', 'result', 'created_at', 'finished_at']);

        return Inertia::render('testsuite/tests', [
            'runs' => $runs->map(function (Run $r) use ($runs) {
                $site = fn ($u) => parse_url($u, PHP_URL_HOST).rtrim(parse_url($u, PHP_URL_PATH) ?? '', '/');
                $prev = $runs->first(fn ($p) => $p->id < $r->id && $site($p->url) === $site($r->url) && $p->type === $r->type && $p->status === 'klaar');

                return [
                    'id' => $r->id, 'url' => $r->url, 'type' => $r->type, 'themes' => $r->themes, 'status' => $r->status,
                    'score' => $r->score, 'capped' => $r->result['capped'] ?? false, 'pages' => count($r->pages ?? []),
                    'created_at' => $r->created_at, 'duur' => $r->finished_at ? (int) $r->created_at->diffInSeconds($r->finished_at) : null, 'prev' => $r->voor_url ? ['score' => $r->result['voor']['score'] ?? null, 'created_at' => $r->created_at, 'voor' => $r->voor_url] : ($prev ? ['score' => $prev->score, 'created_at' => $prev->created_at] : null),
                ];
            }),
            'queued' => Run::where('status', 'wachtrij')->count(),
            'themes' => self::themeList(),
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'url' => ['required', 'url:http,https', 'max:500'],
            'type' => ['required', Rule::in(['pagina', 'steekproef', 'volledig', 'voorna'])],
            'design_url' => ['nullable', 'url:http,https', 'max:500'],
            'url2' => ['exclude_unless:type,voorna', 'required', 'url:http,https', 'max:500', 'different:url'],
            'themes' => ['required', 'array', 'min:1'],
            'themes.*' => [Rule::in(array_diff(array_keys(Score::THEMES), Score::NOT_BUILT))],
            'noindex' => ['boolean'],
            'extra' => ['nullable', 'string', 'max:500'],
        ], [
            'url.url' => 'Vul een volledig adres in, met https://.',
            'themes.required' => 'Kies minstens één thema.',
            'url2.required' => 'Vul het tweede adres in.',
            'design_url.url' => 'Vul het volledige adres van het ontwerp in, met https://.',
            'url2.url' => 'Vul een volledig adres in, met https://.',
            'url2.different' => 'Het tweede adres moet anders zijn dan het eerste.',
        ]);
        // Voor en na: het na-adres (url2) is de test, het eerste adres de vergelijking.
        if ($data['type'] === 'voorna') {
            [$data['url'], $data['voor_url']] = [$data['url2'], $data['url']];
        }
        unset($data['url2']);
        // Zonder ontwerp vervalt het thema Ontwerp; met ontwerp telt het mee.
        if ($data['design_url'] ?? null) {
            $data['themes'][] = 'ontwerp';
        }

        $data['extra'] = array_slice(array_values(array_filter(array_map('trim', explode(',', $data['extra'] ?? '')))), 0, 5);
        $run = Run::create($data);
        RunTest::dispatch($run);

        return to_route('runs.show', $run);
    }

    /** Zelfde test nog een keer, als nieuwe run (de mislukte blijft in de lijst staan). */
    public function retry(Run $run)
    {
        $new = Run::create($run->only(['url', 'voor_url', 'design_url', 'type', 'themes', 'noindex', 'extra']));
        RunTest::dispatch($new);

        return to_route('runs.show', $new);
    }

    /** Werklijst als CSV: één regel per bevinding per pagina, zonder uitzonderingen. Opent in Excel/Numbers. */
    public function csv(Run $run)
    {
        $findings = Uitzondering::filterFindings($run->result['findings'] ?? [], Uitzondering::voor($run->url));
        $themes = Score::THEMES;
        $name = 'werklijst-'.parse_url($run->url, PHP_URL_HOST).'-'.$run->created_at->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($findings, $themes) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // BOM, anders toont Excel de é verkeerd
            fputcsv($out, ['Ernst', 'Thema', 'Bevinding', 'Pagina', 'Details', 'Oplossing', 'Klaar'], ';');
            foreach ($findings as $f) {
                foreach ($f['pages'] ?: [['url' => null, 'detail' => null]] as $p) {
                    fputcsv($out, [$f['sev'], $themes[$f['theme']] ?? $f['theme'], $f['title'], $p['url'] ?? '', $p['detail'] ?? '', $f['fix'] ?? '', ''], ';');
                }
            }
            fclose($out);
        }, $name, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function show(Run $run)
    {
        $site = fn ($u) => parse_url($u, PHP_URL_HOST).rtrim(parse_url($u, PHP_URL_PATH) ?? '', '/');
        $earlier = Run::where('type', $run->type)->where('status', 'klaar')->where('id', '<', $run->id)->latest('id')->get(['id', 'url', 'score', 'result', 'created_at'])
            ->filter(fn ($r) => $site($r->url) === $site($run->url))->take(3)->values();
        $previous = $earlier->first();

        // Hertest: vergelijk bevindingen op thema + check + titel.
        $key = fn ($f) => $f['theme'].'|'.$f['id'].'|'.$f['title'];
        $uitz = Uitzondering::voor($run->url);
        $findings = Uitzondering::filterFindings($run->result['findings'] ?? [], $uitz);
        $solved = [];
        // Voor en na vergelijkt met het voor-adres in dezelfde test, niet met een eerdere test.
        $voor = $run->voor_url ? $run->result['voor'] ?? null : null;
        if ($run->voor_url) {
            $previous = null;
        }
        if (($previous || $voor) && $run->result) {
            $before = collect(Uitzondering::filterFindings($voor ? $voor['findings'] ?? [] : $previous->result['findings'] ?? [], $uitz))->keyBy($key);
            $now = collect($findings)->keyBy($key);
            $findings = array_map(fn ($f) => [...$f, 'st' => $before->has($key($f)) ? 'open' : 'nieuw'], $findings);
            $solved = $before->reject(fn ($f, $k) => $now->has($k) || ! in_array($f['theme'], $run->themes))->map(fn ($f) => [...$f, 'st' => 'opgelost'])->values()->all();
        } else {
            $findings = array_map(fn ($f) => [...$f, 'st' => 'open'], $findings);
        }

        return Inertia::render('testsuite/run', [
            'run' => $run->only(['id', 'url', 'voor_url', 'design_url', 'type', 'themes', 'status', 'phase', 'pages', 'score', 'error', 'noindex', 'created_at']) + [
                'result' => $run->result ? [...collect($run->result)->except(['checks', 'voor'])->all(), 'findings' => [...$findings, ...$solved]] : null,
            ],
            'themes' => self::themeList(),
            'shotBase' => Storage::disk('public')->url("runs/{$run->id}"),
            'previous' => $previous?->only(['id', 'score', 'created_at']),
            'voor' => $voor ? ['url' => $run->voor_url, 'score' => $voor['score'] ?? null, 'themes' => $voor['themes'] ?? [], 'pages' => count($voor['pages'] ?? []),
                // Screenshots van het voor-adres per pad, om in "Geteste pagina's" te wisselen tussen voor en na.
                'shots' => collect($voor['pages'] ?? [])->filter(fn ($p) => $p['shot'] ?? null)->mapWithKeys(fn ($p) => [Uitzondering::pad($p['url']) => $p['shot']])->all()] : null,
            // Alle eerdere tests op dezelfde site (host), ongeacht soort, nieuwste eerst.
            'earlier' => Run::where('id', '<', $run->id)->latest('id')->get(['id', 'url', 'type', 'themes', 'status', 'score', 'created_at'])
                ->filter(fn ($r) => parse_url($r->url, PHP_URL_HOST) === parse_url($run->url, PHP_URL_HOST))->values(),
            'uitzonderingen' => $uitz->sortByDesc('id')->values()->map->only(['id', 'theme', 'check_id', 'title', 'path', 'reden', 'created_at']),
            // Mogelijke spelfouten per woord; woorden op de woordenlijst van de site (uitzondering inhoud|spel:woord) vallen weg.
            'spelling' => collect($run->result['spelling'] ?? [])
                ->reject(fn ($s) => $uitz->contains(fn ($u) => $u->theme === 'inhoud' && $u->check_id === 'spel:'.$s['word']))
                ->groupBy('word')
                ->map(fn ($g, $w) => ['word' => $w, 'suggest' => $g[0]['suggest'], 'pages' => $g->map(fn ($s) => ['url' => $s['url'], 'zin' => $s['zin']])->values()])
                ->values(),
            'history' => $earlier->reverse()->map(fn ($r) => [$r->score, $r->created_at])->values()->push([$run->score, $run->created_at])->all(),
        ]);
    }

    public function except(Request $request, Run $run)
    {
        $data = $request->validate([
            'theme' => ['required', 'string', 'max:40'],
            'check_id' => ['required', 'string', 'max:120'],
            'title' => ['required', 'string', 'max:255'],
            'paths' => ['nullable', 'array', 'max:50'], // leeg = alle pagina's
            'paths.*' => ['string', 'max:255'],
            'reden' => ['nullable', 'string', 'max:300'],
        ]);
        $site = Uitzondering::site($run->url);
        foreach ($data['paths'] ?: [null] as $path) {
            Uitzondering::firstOrCreate(
                ['site' => $site, 'theme' => $data['theme'], 'check_id' => $data['check_id'], 'path' => $path === null ? null : Uitzondering::pad($path)],
                ['title' => $data['title'], 'reden' => $data['reden'] ?? null],
            );
        }
        $this->rescoreSite($site);

        return back();
    }

    /** $ids: één of meer ids, komma-gescheiden (een uitzondering op 3 pagina's is 3 rijen). */
    public function unexcept(Run $run, string $ids)
    {
        $site = Uitzondering::site($run->url);
        Uitzondering::where('site', $site)->whereIn('id', array_map('intval', explode(',', $ids)))->delete();
        $this->rescoreSite($site);

        return back();
    }

    private function rescoreSite(string $site): void
    {
        // Geen ->each->rescore(): each() stopt bij de eerste false (oude test zonder bewaarde checks).
        foreach (Run::where('status', 'klaar')->get() as $r) {
            if (Uitzondering::site($r->url) === $site) {
                $r->rescore();
            }
        }
    }

    private static function themeList(): array
    {
        return collect(Score::THEMES)->map(fn ($name, $key) => ['key' => $key, 'name' => $name, 'available' => ! in_array($key, Score::NOT_BUILT)])->values()->all();
    }
}
