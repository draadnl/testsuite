<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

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

    /** Score opnieuw berekenen met de uitzonderingen van deze site. Kan alleen als de ruwe checks bewaard zijn. */
    public function rescore(): bool
    {
        if ($this->status !== 'klaar' || ! isset($this->result['checks'])) {
            return false;
        }
        $uitz = Uitzondering::voor($this->url);
        $score = \App\Support\Score::calculate(Uitzondering::filterChecks($this->result['checks'], $uitz), $this->themes, (bool) $this->noindex);
        $result = [...$this->result, ...$score];
        // Voor en na: het voor-adres telt met de uitzonderingen van het na-adres (zelfde paden), anders lijkt een uitzondering "opgelost".
        if (isset($result['voor']['checks'])) {
            $v = \App\Support\Score::calculate(Uitzondering::filterChecks($result['voor']['checks'], $uitz), $this->themes, (bool) $this->noindex);
            $result['voor'] = [...$result['voor'], 'score' => $v['total'], 'themes' => $v['themes'], 'findings' => $v['findings']];
        }
        $this->update(['score' => $score['total'], 'result' => $result]);

        return true;
    }
}
