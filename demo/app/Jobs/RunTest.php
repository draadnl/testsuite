<?php

namespace App\Jobs;

use App\Models\Run;
use App\Models\Uitzondering;
use App\Support\Score;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Throwable;

class RunTest implements ShouldQueue
{
    use Queueable;

    public int $timeout = 600;

    public int $tries = 1;

    public function __construct(public Run $run) {}

    public function handle(): void
    {
        $run = $this->run;
        $run->update(['status' => 'bezig', 'phase' => 'kiezen']);

        $buffer = '';
        $done = null;
        $error = null;
        $handle = function (array $e) use ($run, &$done, &$error) {
            match ($e['ev']) {
                'phase' => $run->update(['phase' => $e['key']]),
                'pages' => $run->update(['pages' => array_map(fn ($u) => ['url' => $u, 'state' => 'wacht'], $e['pages'])]),
                'page' => $run->update([
                    'pages' => collect($run->pages)->map(fn ($p, $i) => [...$p, 'state' => $i < $e['i'] ? 'klaar' : ($i === $e['i'] ? 'bezig' : 'wacht')])->all(),
                ]),
                'done' => $done = $e,
                'error' => $error = $e['message'],
                default => null,
            };
        };

        $result = Process::timeout(580)
            ->path(base_path('runner'))
            ->input(json_encode([
                'url' => $run->url,
                'type' => $run->type,
                'themes' => $run->themes,
                'maxPages' => 10,
                'extra' => $run->extra ?? [],
                'noindex' => $run->noindex,
                'outDir' => Storage::disk('public')->path("runs/{$run->id}"),
            ]))
            ->run([config('testsuite.node'), 'cli.mjs'], function (string $type, string $out) use (&$buffer, $handle) {
                if ($type !== 'out') {
                    return;
                }
                $buffer .= $out;
                while (($n = strpos($buffer, "\n")) !== false) {
                    $line = substr($buffer, 0, $n);
                    $buffer = substr($buffer, $n + 1);
                    if ($e = json_decode($line, true)) {
                        $handle($e);
                    }
                }
            });

        if (! $done) {
            throw new \RuntimeException($error ?? trim($result->errorOutput()) ?: 'De runner stopte zonder resultaat.');
        }

        $score = Score::calculate(Uitzondering::filterChecks($done['checks'], Uitzondering::voor($run->url)), $run->themes);
        $run->update([
            'status' => 'klaar',
            'phase' => null,
            'pages' => $done['pages'],
            'score' => $score['total'],
            // Ruwe checks bewaren, zodat de score opnieuw kan na een nieuwe uitzondering.
            'result' => [...$score, 'lighthouse' => $done['lighthouse'], 'checks' => $done['checks'], 'spelling' => $done['spelling'] ?? []],
            'finished_at' => now(),
        ]);
    }

    public function failed(?Throwable $e): void
    {
        $this->run->update(['status' => 'mislukt', 'phase' => null, 'error' => mb_substr($e?->getMessage() ?? 'Onbekende fout', 0, 1000)]);
    }
}
