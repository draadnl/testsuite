<?php

namespace App\Mcp\Tools;

use App\Models\Run;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Attributes\Name;
use Laravel\Mcp\Server\Tool;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Name('testsuite_tests')]
#[Description('Recente tests, nieuwste eerst. Filter op site (deel van het adres, bv. draad.nl).')]
#[IsReadOnly]
class Tests extends Tool
{
    public function handle(Request $request): Response
    {
        Run::opruimen();
        $in = $request->validate(['site' => ['nullable', 'string', 'max:255']]);

        return Response::json(Run::with('user:id,name')->latest('id')
            ->when($in['site'] ?? null, fn ($q, $s) => $q->where('url', 'like', '%'.addcslashes($s, '%_').'%'))
            ->limit(20)->get()
            ->map(fn (Run $r) => ['test' => $r->id, 'url' => $r->url, 'soort' => $r->type, 'status' => $r->status, 'score' => $r->score,
                'gestart' => $r->created_at->toIso8601String(), 'door' => $r->user?->name, 'link' => route('runs.show', $r)])->all());
    }

    public function schema(JsonSchema $schema): array
    {
        return ['site' => $schema->string()->description('Deel van het adres, bv. draad.nl')];
    }
}
