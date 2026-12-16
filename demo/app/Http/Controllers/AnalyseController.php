<?php

namespace App\Http\Controllers;

use App\Models\Run;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

/**
 * Analyse voor beheerders (Gate analyse): gebruik van de suite en de MCP, en hoe lang tests duren.
 * ponytail: alles in PHP over alle tests; pas bij tienduizenden tests naar SQL-aggregaties.
 */
class AnalyseController extends Controller
{
    public function __invoke()
    {
        Run::opruimen();
        $runs = Run::with('user:id,name')->get(['id', 'user_id', 'url', 'type', 'status', 'score', 'via', 'log', 'error', 'created_at', 'finished_at']);
        $sinds = now()->subDays(30);
        $recent = $runs->filter(fn ($r) => $r->created_at->isAfter($sinds));
        $calls = DB::table('mcp_aanroepen')->leftJoin('users', 'users.id', '=', 'mcp_aanroepen.user_id')
            ->get(['tool', 'ok', 'ms', 'mcp_aanroepen.created_at', 'mcp_aanroepen.user_id', 'users.name']);
        $callsRecent = $calls->filter(fn ($c) => Carbon::parse($c->created_at)->isAfter($sinds));

        // Duur: van de eerste stap van de runner tot klaar; wachten = in de rij tot de runner begon.
        $start = fn (Run $r) => isset($r->log[0][0]) ? Carbon::parse($r->log[0][0]) : $r->created_at;
        $klaar = $runs->where('status', 'klaar')->filter(fn ($r) => $r->finished_at);
        $duur = collect(['pagina', 'steekproef', 'volledig', 'voorna'])->map(function ($type) use ($klaar, $start) {
            $rs = $klaar->where('type', $type);
            $min = $rs->map(fn ($r) => $start($r)->diffInSeconds($r->finished_at) / 60)->sort()->values();
            $wacht = $rs->map(fn ($r) => $r->created_at->diffInSeconds($start($r)) / 60)->sort()->values();

            return ['type' => $type, 'n' => $min->count(), 'mediaan' => self::pct($min, .5), 'p90' => self::pct($min, .9), 'max' => $min->last(), 'wacht' => self::pct($wacht, .5)];
        })->filter(fn ($d) => $d['n'])->values();

        // Per week, laatste 12 weken, gesplitst naar scherm en MCP.
        $weken = collect(range(11, 0))->map(function ($i) use ($runs) {
            $van = now()->startOfWeek()->subWeeks($i);
            $in = $runs->filter(fn ($r) => $r->created_at->between($van, $van->copy()->endOfWeek()));

            return ['week' => $van->toDateString(), 'scherm' => $in->where('via', '!=', 'mcp')->count(), 'mcp' => $in->where('via', 'mcp')->count()];
        });

        $mensen = User::orderBy('name')->get(['id', 'name'])->map(fn ($u) => [
            'naam' => $u->name,
            'tests' => $runs->where('user_id', $u->id)->count(),
            'viaMcp' => $runs->where('user_id', $u->id)->where('via', 'mcp')->count(),
            'aanroepen' => $calls->where('user_id', $u->id)->count(),
            'laatst' => collect([$runs->where('user_id', $u->id)->max('created_at'), $calls->where('user_id', $u->id)->max('created_at')])->filter()->map(fn ($d) => Carbon::parse($d))->max()?->toIso8601String(),
        ])->filter(fn ($m) => $m['tests'] || $m['aanroepen'])->sortByDesc('tests')->values();

        $tools = $calls->groupBy('tool')->map(fn ($g, $tool) => [
            'tool' => $tool, 'n' => $g->count(), 'fout' => $g->where('ok', false)->count(),
            'ms' => self::pct($g->pluck('ms')->sort()->values(), .5),
        ])->sortByDesc('n')->values();

        $sites = $runs->groupBy(fn ($r) => parse_url($r->url, PHP_URL_HOST))->map(fn ($g, $host) => [
            'site' => $host, 'n' => $g->count(),
            'score' => $g->where('status', 'klaar')->sortByDesc('id')->first()?->score,
        ])->sortByDesc('n')->take(8)->values();

        return Inertia::render('testsuite/analyse', [
            'totaal' => [
                'tests' => $runs->count(), 'recent' => $recent->count(),
                'mcp' => $runs->where('via', 'mcp')->count(), 'mcpRecent' => $recent->where('via', 'mcp')->count(),
                'klaar' => $runs->where('status', 'klaar')->count(), 'mislukt' => $runs->where('status', 'mislukt')->count(), 'gestopt' => $runs->where('status', 'gestopt')->count(),
                'aanroepen' => $calls->count(), 'aanroepenRecent' => $callsRecent->count(),
                'mcpMensen' => $callsRecent->pluck('user_id')->filter()->unique()->count(),
                'gekoppeld' => DB::table('oauth_access_tokens')->distinct()->count('user_id'),
                'score' => ($s = $runs->where('status', 'klaar')->whereNotNull('score')->avg('score')) ? (int) round($s) : null,
            ],
            'duur' => $duur,
            'weken' => $weken,
            'mensen' => $mensen,
            'tools' => $tools,
            'sites' => $sites,
            'fouten' => $runs->where('status', 'mislukt')->sortByDesc('id')->take(5)->map(fn ($r) => [
                'id' => $r->id, 'site' => parse_url($r->url, PHP_URL_HOST), 'fout' => mb_substr((string) $r->error, 0, 160), 'op' => $r->created_at->toIso8601String(),
            ])->values(),
        ]);
    }

    /** Percentiel uit een gesorteerde lijst; null als er niets is. */
    private static function pct(Collection $sorted, float $p): ?float
    {
        return $sorted->isEmpty() ? null : round($sorted[(int) floor(($sorted->count() - 1) * $p)], 1);
    }
}
