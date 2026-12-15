<!DOCTYPE html>
{{-- Printpagina van een rapport; runner/pdf.mjs maakt er een pdf van. $klant = klantversie zonder interne velden. --}}
<html lang="nl">
<head>
<meta charset="utf-8">
<title>Rapport {{ $host }}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400..800&display=swap">
<style>
  :root{--canvas:#faf4ef;--surface:#f2e8df;--line:#e2d3c8;--fg:#141210;--muted:#5a4f48;--accent:#e9513a;--accent-ink:#a9291e;--gold:#b8901f;--ok:#2f7a4f}
  *{box-sizing:border-box}
  body{margin:0;font:10pt/1.45 "Hanken Grotesk",system-ui,sans-serif;color:var(--fg);-webkit-print-color-adjust:exact;print-color-adjust:exact}
  h1,h2,h3{margin:0;line-height:1.1}
  h1{font-size:26pt;font-weight:800;text-transform:uppercase;letter-spacing:-.01em}
  h2{font-size:13pt;font-weight:800;text-transform:uppercase;margin:0 0 3mm}
  h3{font-size:10.5pt;font-weight:700}
  .kicker{font-size:7.5pt;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
  .small{font-size:8.5pt;color:var(--muted)}
  .top{display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px solid var(--fg);padding-bottom:3mm;margin-bottom:6mm}
  .top svg{height:9mm;width:auto}
  .meta{display:flex;flex-wrap:wrap;gap:1mm 4mm;margin:2mm 0 6mm}
  .meta span{font-size:8.5pt;color:var(--muted)}
  .hero{display:grid;grid-template-columns:62mm 1fr;gap:6mm;margin-bottom:7mm}
  .score{background:#141210;color:#faf4ef;border-radius:4mm;padding:6mm;display:grid;align-content:space-between;gap:4mm}
  .score .num{font-size:48pt;font-weight:800;line-height:1;letter-spacing:-.02em}
  .score .lab{font-size:13pt;font-weight:700}
  .score .small{color:#cbbfb6}
  .shot{border-radius:4mm;overflow:hidden;height:62mm;background:var(--surface)}
  .shot img{width:100%;height:100%;object-fit:cover;object-position:top}
  table{width:100%;border-collapse:collapse}
  .themes td{padding:2mm 0;border-bottom:1px solid var(--line);vertical-align:middle}
  .themes td.n{width:58mm;font-weight:600}
  .themes td.s{width:12mm;text-align:right;font-weight:800;font-variant-numeric:tabular-nums}
  .themes td.l{width:30mm;padding-left:4mm;font-size:8.5pt;color:var(--muted)}
  .themes td.c{width:28mm;text-align:right;font-size:8.5pt;color:var(--muted)}
  .bar{height:2mm;background:var(--line);border-radius:1mm;margin-left:4mm}
  .bar i{display:block;height:100%;border-radius:1mm;background:var(--fg)}
  .off td{color:var(--muted);font-weight:400!important}
  section{margin-top:8mm}
  .f{border-left:2.5px solid var(--line);padding:1.5mm 0 1.5mm 4mm;margin:0 0 3.5mm;break-inside:avoid}
  .f.kritiek,.f.hoog{border-color:var(--accent-ink)} .f.middel{border-color:var(--gold)}
  .f .head{display:flex;justify-content:space-between;gap:4mm}
  .sev{font-size:7pt;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:var(--accent-ink);white-space:nowrap}
  .sev.middel{color:var(--gold)} .sev.laag{color:var(--muted)}
  .f p{margin:1mm 0 0}
  .fix{font-size:9pt}
  .where{font-size:8pt;color:var(--muted);word-break:break-all}
  .note{background:var(--surface);border-radius:3mm;padding:4mm 5mm;break-inside:avoid}
  .note ul{margin:1mm 0 0;padding-left:4mm}
  .note li{margin:1mm 0}
  .chips span{display:inline-block;border:1px solid var(--line);border-radius:3mm;padding:.3mm 2mm;margin:0 1mm 1mm 0;font-size:8.5pt}
</style>
</head>
<body>
  <div class="top">
    {!! $logo !!}
    <span class="kicker">{{ $klant ? 'Rapport' : 'Rapport · intern' }}</span>
  </div>

  <span class="kicker">{{ $type }}</span>
  <h1>{{ $voor ? $voor['host'].' → '.$host : $host }}</h1>
  <div class="meta">
    <span>{{ $date }}</span>
    <span>{{ $pages }} pagina{{ $pages === 1 ? '' : "'s" }} getest</span>
    <span>{{ $themesLabel }}</span>
    @unless ($klant)
      @if ($door)<span>gestart door {{ $door }}</span>@endif
      <span>test #{{ $run->id }}</span>
    @endunless
  </div>

  <div class="hero">
    <div class="score">
      <span class="kicker" style="color:#cbbfb6">Score</span>
      <div>
        <div class="num">{{ $total ?? '–' }}</div>
        <div class="lab">{{ $total === null ? 'Geen totaalcijfer' : $label }}</div>
      </div>
      <span class="small">
        @if ($voor && $total !== null && $voor['score'] !== null)
          Voor {{ $voor['score'] }} → na {{ $total }} ({{ $total - $voor['score'] >= 0 ? '+' : '−' }}{{ abs($total - $voor['score']) }}).
        @endif
        @if ($total === null)
          Alleen bij alle thema's is er een totaalcijfer.
        @else
          Van 100, topsite vanaf 90. Gemiddelde van de thema's, die even zwaar wegen.
        @endif
        @if ($capped) {{ $blocking }} blokkerende fouten, daarom maximaal 69. @endif
      </span>
    </div>
    <div class="shot">@if ($shot)<img src="{{ $shot }}" alt="">@endif</div>
  </div>

  <h2>Per thema</h2>
  <table class="themes">
    @foreach ($themes as $t)
      <tr class="{{ $t['score'] === null ? 'off' : '' }}">
        <td class="n">{{ $t['name'] }}</td>
        <td class="s">{{ $t['score'] ?? '–' }}</td>
        <td>@if ($t['score'] !== null)<div class="bar"><i style="width:{{ $t['score'] }}%"></i></div>@endif</td>
        <td class="l">{{ $t['note'] }}</td>
        <td class="c">{{ $t['count'] ? $t['count'].' bevinding'.($t['count'] > 1 ? 'en' : '') : '' }}</td>
      </tr>
    @endforeach
  </table>

  <section>
    <h2>Wat er beter kan</h2>
    <p class="small" style="margin:0 0 4mm">{{ count($findings) }} bevinding{{ count($findings) === 1 ? '' : 'en' }}, belangrijkste eerst.</p>
    @forelse ($findings as $f)
      <div class="f {{ $f['sev'] }}">
        <div class="head">
          <h3>{{ $f['title'] }}</h3>
          <span class="sev {{ $f['sev'] }}">{{ $f['sev'] }}</span>
        </div>
        <p class="small">{{ $f['themeName'] }} · {{ count($f['pages']) }} pagina{{ count($f['pages']) === 1 ? '' : "'s" }}@unless ($klant) · {{ $f['id'] }}@endunless</p>
        @if ($f['fix'])<p class="fix"><b>{{ str_starts_with($f['fix'], 'http') ? 'Meer uitleg:' : 'Zo los je het op:' }}</b> {{ $f['fix'] }}</p>@endif
        <p class="where">
          @foreach (array_slice($f['pages'], 0, $klant ? 5 : 50) as $p)
            {{ $p['path'] }}@if (! $klant && $p['detail']) ({{ $p['detail'] }})@endif{{ $loop->last ? '' : ', ' }}
          @endforeach
          @if (count($f['pages']) > ($klant ? 5 : 50)) en {{ count($f['pages']) - ($klant ? 5 : 50) }} meer @endif
        </p>
      </div>
    @empty
      <p>Geen bevindingen. Netjes.</p>
    @endforelse
  </section>

  @unless ($klant)
    @if (count($uitzonderingen))
      <section>
        <h2>Bewuste keuzes</h2>
        <p class="small" style="margin:0 0 3mm">Telt niet mee in de score.</p>
        @foreach ($uitzonderingen as $u)
          <div class="f laag"><h3>{{ $u['title'] }}</h3><p class="small">{{ $u['path'] ?? "Alle pagina's" }}@if ($u['reden']) · {{ $u['reden'] }}@endif</p></div>
        @endforeach
      </section>
    @endif
    @if (count($spelling))
      <section>
        <h2>Mogelijke spelfouten</h2>
        <p class="small" style="margin:0 0 3mm">Telt niet mee in de score.</p>
        <div class="chips">@foreach ($spelling as $w)<span>{{ $w }}</span>@endforeach</div>
      </section>
    @endif
  @endunless

  <section class="note">
    <h3>Goed om te weten</h3>
    <ul>
      <li>Snelheid is gemeten in één test, met een gesimuleerde trage telefoon. Echte bezoekers kunnen sneller of trager zijn.</li>
      <li>Toegankelijkheid is automatisch getest. Dat vindt veel, maar is geen officiële keuring volgens WCAG.</li>
      <li>Nog niet getest: Ontwerp, Bruikbaar voor AI-agents, Firefox en WebKit.</li>
    </ul>
  </section>
</body>
</html>
