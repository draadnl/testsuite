<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Run extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'themes' => 'array',
            'pages' => 'array',
            'extra' => 'array',
            'noindex' => 'boolean',
            'result' => 'array',
            'finished_at' => 'datetime',
        ];
    }

    /** Score opnieuw berekenen met de uitzonderingen van deze site. Kan alleen als de ruwe checks bewaard zijn. */
    public function rescore(): bool
    {
        if ($this->status !== 'klaar' || ! isset($this->result['checks'])) {
            return false;
        }
        $score = \App\Support\Score::calculate(Uitzondering::filterChecks($this->result['checks'], Uitzondering::voor($this->url)), $this->themes);
        $this->update(['score' => $score['total'], 'result' => [...$this->result, ...$score]]);

        return true;
    }
}
