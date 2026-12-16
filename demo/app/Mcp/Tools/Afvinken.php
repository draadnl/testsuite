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

#[Name('testsuite_afvinken')]
#[Description('Vink pagina\'s van een bevinding af als opgelost, of zet ze weer open (aan: false). Alleen afvinken wat echt is aangepast; de volgende hertest controleert het. Geldt voor de hele site, ook in latere tests.')]
#[IsReadOnly(false)]
class Afvinken extends Tool
{
    public function handle(Request $request): Response
    {
        $in = $request->validate([
            'test' => ['required', 'integer'],
            'theme' => ['required', 'string', 'max:40'],
            'check_id' => ['required', 'string', 'max:120'],
            'paginas' => ['required', 'array', 'min:1', 'max:200'],
            'paginas.*' => ['nullable', 'string', 'max:500'],
            'aan' => ['nullable', 'boolean'],
        ]);
        $run = Run::find($in['test']);
        if (! $run) {
            return Response::error('Die test bestaat niet.');
        }
        $f = collect($run->result['findings'] ?? [])->first(fn ($f) => $f['theme'] === $in['theme'] && $f['id'] === $in['check_id']);
        if (! $f) {
            return Response::error('Die bevinding staat niet in deze test. Gebruik theme en check_id uit testsuite_werklijst.');
        }
        $aan = $in['aan'] ?? true;
        $run->vink($in['theme'], $in['check_id'], $in['paginas'], $aan, $request->user()->id);

        return Response::text(($aan ? 'Afgevinkt' : 'Weer open').": {$f['title']} op ".count($in['paginas']).' pagina(\'s).');
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'test' => $schema->integer()->required(),
            'theme' => $schema->string()->description('theme uit de werklijst')->required(),
            'check_id' => $schema->string()->description('check_id uit de werklijst')->required(),
            'paginas' => $schema->array()->items($schema->string())->description('Url\'s of paden van de pagina\'s, zoals in de werklijst')->required(),
            'aan' => $schema->boolean()->description('false = weer openzetten')->default(true),
        ];
    }
}
