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

#[Name('testsuite_status')]
#[Description('Stand van een test: status, huidige stap, score per thema en hoeveel bevindingen er zijn.')]
#[IsReadOnly]
class Status extends Tool
{
    public function handle(Request $request): Response
    {
        Run::opruimen();
        $run = Run::find($request->validate(['test' => ['required', 'integer']])['test']);
        if (! $run) {
            return Response::error('Die test bestaat niet.');
        }

        return Response::json([
            'test' => $run->id, 'url' => $run->url, 'status' => $run->status, 'stap' => $run->phase, 'fout' => $run->error,
            'score' => $run->score, 'themas' => $run->result['themes'] ?? null,
            'bevindingen' => isset($run->result['findings']) ? count($run->result['findings']) : null, 'link' => route('runs.show', $run),
        ]);
    }

    public function schema(JsonSchema $schema): array
    {
        return ['test' => $schema->integer()->required()];
    }
}
