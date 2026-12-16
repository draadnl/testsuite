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

    // Steekproef en losse pagina's: 10 pagina's in Chrome, Firefox en Safari plus Lighthouse, ±10 min op de server.
    public int $timeout = 1200;

    public int $tries = 1;

    public function __construct(public Run $run)
    {
        // Volledige scan: tot 50 pagina's à ±45 s (drie browsers). DB_QUEUE_RETRY_AFTER (3700) moet hierboven liggen.
        if ($run->type === 'volledig') {
            $this->timeout = 3600;
        }
        if ($run->type === 'voorna') {
            $this->timeout = 2400; // twee steekproeven achter elkaar
        }
    }

    public function handle(): void
    {
        $run = $this->run;
        $run->update(['status' => 'bezig', 'phase' => 'kiezen']);
        $input = [
            'type' => $run->type,
            'themes' => $run->themes,
            'maxPages' => $run->type === 'volledig' ? 50 : 10,
            'extra' => $run->extra ?? [],
            'noindex' => $run->noindex,
            'design' => $run->design_url,
            // Opent previews achter het klantwachtwoord van Studio; de runner stuurt hem alleen naar Studio.
            'designToken' => config('services.studio.preview_token'),
            'outDir' => Storage::disk('local')->path("runs/{$run->id}"),
        ];

        $voor = null;
        if ($run->type === 'voorna') {
            // Eerst een steekproef op het voor-adres, dan precies dezelfde paden op het na-adres.
            $voor = $this->runner([...$input, 'url' => $run->voor_url, 'type' => 'steekproef', 'design' => null, 'outDir' => $input['outDir'].'/voor']);
            $paths = array_map(fn ($p) => (parse_url($p['url'], PHP_URL_PATH) ?: '/').(($q = parse_url($p['url'], PHP_URL_QUERY)) ? "?$q" : ''), $voor['pages']);
            $input = [...$input, 'type' => 'pagina', 'extra' => $paths];
        }
        $done = $this->runner([...$input, 'url' => $run->url]);

        $score = Score::calculate(Uitzondering::filterChecks($done['checks'], Uitzondering::voor($run->url)), $run->themes, $run->noindex);
        $run->update([
            'status' => 'klaar',
            'phase' => null,
            'pages' => $done['pages'],
            'score' => $score['total'],
            // Ruwe checks bewaren, zodat de score opnieuw kan na een nieuwe uitzondering.
            'result' => [
                ...$score, 'lighthouse' => $done['lighthouse'], 'checks' => $done['checks'], 'spelling' => $done['spelling'] ?? [],
                // Volledige scan: hoeveel pagina's de site heeft en welke niet getest zijn.
                'found' => $done['found'] ?? 0, 'skipped' => $done['skipped'] ?? [], 'design' => $done['design'] ?? null,
                ...($voor ? ['voor' => ['pages' => $voor['pages'], 'checks' => $voor['checks'], 'lighthouse' => $voor['lighthouse']]] : []),
            ],
            'finished_at' => now(),
        ]);
        $voor && $run->rescore(); // rekent ook de voor-score uit
    }

    /** Draait runner/cli.mjs en geeft het done-event terug; tussendoor voortgang naar de run. */
    private function runner(array $input): array
    {
        $run = $this->run;
        $buffer = '';
        $done = null;
        $error = null;
        // Logregel: [tijd, stap]. De eerste blijft staan (starttijd), verder de laatste tien.
        $log = fn (string $k) => ['log' => [...array_slice($run->log ?? [], 0, 1), ...array_slice(array_slice($run->log ?? [], 1), -10), [now()->toIso8601String(), $k]]];
        $handle = function (array $e) use ($run, &$done, &$error, $log) {
            match ($e['ev']) {
                'phase' => $run->update(['phase' => $e['key'], ...$log($e['key'])]),
                // Welke pagina's een ontwerppagina hebben, en in welke volgorde ze vergeleken worden.
                'design' => $run->update(['pages' => collect($run->pages)->map(fn ($p, $i) => [...$p, 'ontwerp' => ($n = array_search($i, $e['rows'], true)) === false ? false : $n])->all()]),
                'pages' => $run->update(['pages' => array_map(fn ($u) => ['url' => $u, 'state' => 'wacht'], $e['pages'])]),
                'page' => $run->update([
                    ...$log('meten:'.$e['i']),
                    'pages' => collect($run->pages)->map(fn ($p, $i) => [...$p, 'state' => $i < $e['i'] ? 'klaar' : ($i === $e['i'] ? 'bezig' : 'wacht')])->all(),
                ]),
                'done' => $done = $e,
                'error' => $error = $e['message'],
                default => null,
            };
        };

        $result = Process::timeout($this->timeout - 20)
            ->path(base_path('runner'))
            ->input(json_encode($input))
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

        return $done;
    }

    public function failed(?Throwable $e): void
    {
        // Time-out in gewone taal; andere fouten zoals ze zijn (handig om te debuggen).
        $msg = $e instanceof \Illuminate\Process\Exceptions\ProcessTimedOutException || $e instanceof \Illuminate\Queue\TimeoutExceededException
            ? 'De test duurde langer dan '.round($this->timeout / 60).' minuten en is afgebroken. Probeer het opnieuw, of kies minder thema\'s.'
            : ($e?->getMessage() ?? 'Onbekende fout');
        $this->run->update(['status' => 'mislukt', 'phase' => null, 'error' => mb_substr($msg, 0, 1000)]);
    }
}
