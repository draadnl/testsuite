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

    /** Regels voor een nieuwe test (startformulier en MCP). */
    public static function rules(): array
    {
        return [
            'url' => ['required', 'url:http,https', 'max:500'],
            'type' => ['required', Rule::in(['pagina', 'steekproef', 'volledig', 'voorna'])],
            'design_url' => ['nullable', 'url:http,https', 'max:500'],
            'url2' => ['exclude_unless:type,voorna', 'required', 'url:http,https', 'max:500', 'different:url'],
            'themes' => ['required', 'array', 'min:1'],
            'themes.*' => [Rule::in(array_diff(array_keys(Score::THEMES), Score::NOT_BUILT, Score::APART))],
            'noindex' => ['boolean'],
            'extra' => ['nullable', 'string', 'max:500'],
        ];
    }

    /** Nieuwe test aanmaken en in de wachtrij zetten; $data zoals gevalideerd met rules(). */
    public static function start(array $data, User $door): self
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
        $run = self::create([...$data, 'user_id' => $door->id]);
        RunTest::dispatch($run);

        return $run;
    }

    /** Zelfde test opnieuw, met dezelfde instellingen (scherm en MCP). */
    public function hertest(User $door): self
    {
        $new = self::create([...$this->only(['url', 'voor_url', 'design_url', 'type', 'themes', 'noindex', 'extra']), 'user_id' => $door->id]);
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
        $score = Score::calculate(Uitzondering::filterChecks($this->result['checks'], $uitz), $this->themes, (bool) $this->noindex);
        $result = [...$this->result, ...$score];
        // Voor en na: het voor-adres telt met de uitzonderingen van het na-adres (zelfde paden), anders lijkt een uitzondering "opgelost".
        if (isset($result['voor']['checks'])) {
            $v = Score::calculate(Uitzondering::filterChecks($result['voor']['checks'], $uitz), $this->themes, (bool) $this->noindex);
            $result['voor'] = [...$result['voor'], 'score' => $v['total'], 'themes' => $v['themes'], 'findings' => $v['findings']];
        }
        $this->update(['score' => $score['total'], 'result' => $result]);

        return true;
    }
}
