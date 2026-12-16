<?php

namespace App\Models;

use App\Jobs\RunTest;
use App\Support\Score;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;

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
