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

#[Name('testsuite_hertest')]
#[Description('Start een hertest met precies dezelfde instellingen. Doe dit pas als de aanpassingen live staan. Duurt een paar minuten (volledige scan langer); volg het met testsuite_status.')]
#[IsReadOnly(false)]
class Hertest extends Tool
{
    public function handle(Request $request): Response
    {
        $run = Run::find($request->validate(['test' => ['required', 'integer']])['test']);
        if (! $run) {
            return Response::error('Die test bestaat niet.');
        }
        $new = $run->hertest($request->user(), 'mcp');

        return Response::json(['test' => $new->id, 'status' => 'wachtrij', 'link' => route('runs.show', $new)]);
    }

    public function schema(JsonSchema $schema): array
    {
        return ['test' => $schema->integer()->description('De test die je opnieuw wilt doen')->required()];
    }
}
