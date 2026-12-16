<?php

namespace App\Models;

use App\Jobs\RunTest;
use App\Support\Score;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class Run extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'themes' => 'array',
            'pages' => 'array',
            'log' => 'array',
            'extra' => 'array',
            'noindex' => 'boolean',
            'result' => 'array',
            'finished_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Tests die al een kwartier niets meer melden, zijn onderbroken: de worker werd gestopt of de server
     * herstartte midden in de test. Zonder dit blijven ze voor altijd op "bezig" staan.
     * ponytail: bij het openen van een scherm in plaats van een cron; de langste stap (Lighthouse, één pagina) duurt minuten, niet een kwartier.
     */
    public static function opruimen(): void
    {
        foreach (self::where('status', 'bezig')->get() as $run) {
            $laatst = collect($run->log)->last()[0] ?? $run->updated_at;
            if (now()->subMinutes(15)->isAfter($laatst)) {
                $run->update(['status' => 'mislukt', 'phase' => null, 'error' => 'De test is onderbroken, waarschijnlijk doordat de server herstartte. Start hem opnieuw.']);
            }
        }
    }

    /**
     * Alleen sites op internet: geen localhost, 10.x, 192.168.x of 169.254.x (metadata van de server).
     * Anders laat de testsuite zien wat er binnen de server of het netwerk draait. Lokaal mag het wel.
     * ponytail: een doorverwijzing van een openbare site naar een intern adres vangt dit niet af.
     */
    public static function openbaar(string $attr, mixed $url, \Closure $fail): void
    {
        $host = trim((string) parse_url((string) $url, PHP_URL_HOST), '[]');
        if (app()->isLocal() || $host === '') {
            return;
        }
        $ips = filter_var($host, FILTER_VALIDATE_IP) ? [$host] : (gethostbynamel($host) ?: []);
        if (! $ips) {
            $fail('Dit adres bestaat niet (geen DNS).');
        } elseif (array_filter($ips, fn ($ip) => ! filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE))) {
            $fail('Alleen sites op internet; interne adressen test de suite niet.');
        }
    }

    /** Regels voor een nieuwe test (startformulier en MCP). */
    public static function rules(): array
    {
        return [
            'url' => ['required', 'url:http,https', 'max:500', self::openbaar(...)],
            'type' => ['required', Rule::in(['pagina', 'steekproef', 'volledig', 'voorna'])],
            'design_url' => ['nullable', 'url:http,https', 'max:500', self::openbaar(...)],
            'url2' => ['exclude_unless:type,voorna', 'required', 'url:http,https', 'max:500', 'different:url', self::openbaar(...)],
            'themes' => ['required', 'array', 'min:1'],
            'themes.*' => [Rule::in(array_diff(array_keys(Score::THEMES), Score::NOT_BUILT, Score::APART))],
            'noindex' => ['boolean'],
            'extra' => ['nullable', 'string', 'max:500'],
        ];
    }

    /** Lijkt een testomgeving (zelfde regel als lijktTest in start.tsx). Niet elke .dev: dat is ook een gewoon domein. */
    public static function lijktTest(string $url): bool
    {
        return (bool) preg_match('/(^|\.)(draad\.dev|localhost)$|\.(test|local|localhost)$|^(staging|stage|acc|acceptatie|dev|test|tst|preview|demo)[.-]|^\d+\.\d+\.\d+\.\d+$/i', (string) parse_url($url, PHP_URL_HOST));
    }

    /** Nieuwe test aanmaken en in de wachtrij zetten; $data zoals gevalideerd met rules(). */
    public static function start(array $data, User $door, string $via = 'scherm'): self
    {
        // Voor en na: het na-adres (url2) is de test, het eerste adres de vergelijking.
        if ($data['type'] === 'voorna') {
            [$data['url'], $data['voor_url']] = [$data['url2'], $data['url']];
        }
        unset($data['url2']);
        // Hoort niet vindbaar te zijn: Google en AI hoeven niet getest.
        if ($data['noindex'] ?? false) {
            $data['themes'] = array_values(array_diff($data['themes'], Score::NOINDEX));
            abort_if(! $data['themes'], 422, 'Kies minstens één ander thema.');
        }
        // Zonder ontwerp vervalt het thema Ontwerp; met ontwerp telt het mee.
        if ($data['design_url'] ?? null) {
            $data['themes'][] = 'ontwerp';
        }
        $data['extra'] = array_slice(array_values(array_filter(array_map('trim', explode(',', $data['extra'] ?? '')))), 0, 5);
        $run = self::create([...$data, 'user_id' => $door->id, 'via' => $via]);
        RunTest::dispatch($run);

        return $run;
    }

    /** Zelfde test opnieuw, met dezelfde instellingen (scherm en MCP). */
    public function hertest(User $door, string $via = 'scherm'): self
    {
        $new = self::create([...$this->only(['url', 'voor_url', 'design_url', 'type', 'themes', 'noindex', 'extra']), 'user_id' => $door->id, 'via' => $via]);
        RunTest::dispatch($new);

        return $new;
    }

    /** Werklijst: pagina's van een bevinding afvinken of weer openzetten, per site. */
    public function vink(string $theme, string $checkId, array $urls, bool $aan, ?int $userId): void
    {
        $keys = ['site' => Uitzondering::site($this->url), 'theme' => $theme, 'check_id' => $checkId];
        foreach ($urls as $url) {
            $row = [...$keys, 'path' => Uitzondering::pad($url)];
            DB::table('afgevinkt')->where($row)->delete();
            if ($aan) {
                DB::table('afgevinkt')->insert([...$row, 'user_id' => $userId, 'created_at' => now(), 'updated_at' => now()]);
            }
        }
    }

    /** Zet per pagina het vinkje erbij. oud = afgevinkt vóór deze test en toch weer gevonden: niet opgelost. */
    public function metVinkjes(array $findings): array
    {
        $vink = DB::table('afgevinkt')->leftJoin('users', 'users.id', '=', 'afgevinkt.user_id')
            ->where('site', Uitzondering::site($this->url))->get(['theme', 'check_id', 'path', 'afgevinkt.created_at', 'users.name'])
            ->keyBy(fn ($v) => $v->theme.'|'.$v->check_id.'|'.$v->path);

        return array_map(fn ($f) => [...$f, 'pages' => array_map(function ($p) use ($f, $vink) {
            $v = $vink->get($f['theme'].'|'.$f['id'].'|'.Uitzondering::pad($p['url']));

            return $v ? [...$p, 'vink' => ['door' => $v->name, 'op' => $v->created_at, 'oud' => $v->created_at < $this->created_at->toDateTimeString()]] : $p;
        }, $f['pages'])], $findings);
    }

    /** Score opnieuw berekenen met de uitzonderingen van deze site. Kan alleen als de ruwe checks bewaard zijn. */
    public function rescore(): bool
    {
        if ($this->status !== 'klaar' || ! isset($this->result['checks'])) {
            return false;
        }
        $uitz = Uitzondering::voor($this->url);
        $score = Score::calculate(Uitzondering::filterChecks($this->result['checks'], $uitz), $this->themes, (bool) $this->noindex, $this->created_at);
        $result = [...$this->result, ...$score];
        // Voor en na: het voor-adres telt met de uitzonderingen van het na-adres (zelfde paden), anders lijkt een uitzondering "opgelost".
        if (isset($result['voor']['checks'])) {
            $v = Score::calculate(Uitzondering::filterChecks($result['voor']['checks'], $uitz), $this->themes, (bool) $this->noindex, $this->created_at);
            $result['voor'] = [...$result['voor'], 'score' => $v['total'], 'themes' => $v['themes'], 'findings' => $v['findings']];
        }
        $this->update(['score' => $score['total'], 'result' => $result]);

        return true;
    }
}
