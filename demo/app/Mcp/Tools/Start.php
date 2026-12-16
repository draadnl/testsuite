<?php

namespace App\Mcp\Tools;

use App\Models\Run;
use App\Support\Score;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Support\Facades\Validator;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Attributes\Name;
use Laravel\Mcp\Server\Tool;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Name('testsuite_start')]
#[Description('Start een nieuwe test. Soorten: pagina (alleen de opgegeven adressen), steekproef (10 pagina\'s, een paar minuten), volledig (tot 50 pagina\'s, tot een uur), voorna (vergelijkt url met url2, bv. oude en nieuwe site). Zonder themes: alle thema\'s. Volg het met testsuite_status.')]
#[IsReadOnly(false)]
class Start extends Tool
{
    public function handle(Request $request): Response
    {
        $alle = array_values(array_diff(array_keys(Score::THEMES), Score::NOT_BUILT, Score::APART));
        // noindex niet opgegeven: een testomgeving (bv. *.draad.dev) hoort niet vindbaar te zijn.
        $noindex = $request->get('noindex') ?? Run::lijktTest((string) ($request->get('type') === 'voorna' ? $request->get('url2') : $request->get('url')));
        $v = Validator::make([...$request->all(), 'noindex' => $noindex, 'themes' => $request->get('themes') ?: $alle], Run::rules());
        if ($v->fails()) {
            return Response::error(implode(' ', $v->errors()->all()));
        }
        $data = $v->validated();
        if (($data['noindex'] ?? false) && ! array_diff($data['themes'], Score::NOINDEX)) {
            return Response::error('Met noindex vallen Google en AI weg; kies minstens één ander thema.');
        }
        $run = Run::start($data, $request->user(), 'mcp');

        return Response::json(['test' => $run->id, 'status' => 'wachtrij', 'themas' => $run->themes, 'link' => route('runs.show', $run)]);
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'url' => $schema->string()->description('Volledig adres met https://. Bij voorna: het oude adres (voor)')->required(),
            'type' => $schema->string()->enum(['pagina', 'steekproef', 'volledig', 'voorna'])->default('steekproef')->required(),
            'url2' => $schema->string()->description('Alleen bij voorna: het nieuwe adres (na)'),
            'themes' => $schema->array()->items($schema->string()->enum(array_values(array_diff(array_keys(Score::THEMES), Score::NOT_BUILT, Score::APART))))->description('Leeg = alle thema\'s'),
            'design_url' => $schema->string()->description('Optioneel: Studio-ontwerp om mee te vergelijken'),
            'extra' => $schema->string()->description('Optioneel: extra paden, komma-gescheiden, max 5 (bv. /contact,/over)'),
            'noindex' => $schema->boolean()->description('true als de site niet vindbaar hoort te zijn; Google en AI vallen dan weg. Weglaten: vanzelf aan bij een testomgeving zoals *.draad.dev of staging.'),
        ];
    }
}
