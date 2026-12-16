@php
    // Waar de sleutel naartoe gaat; daaraan herken je een nep-app.
    $terug = parse_url((string) ($request->redirect_uri ?: ($client->redirect_uris[0] ?? '')));
    $host = ($terug['host'] ?? '?').(isset($terug['port']) ? ':'.$terug['port'] : '');
@endphp
<!DOCTYPE html>
<html lang="nl">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Koppelen met Claude · Draad Testsuite</title>
    <style>
        :root{--canvas:#faf4ef;--surface:#f2e8df;--line:#e2d3c8;--fg:#141210;--muted:#3f3631;--accent:#e9513a;--accent-ink:#a9291e}
        *{box-sizing:border-box}
        body{margin:0;min-height:100vh;display:grid;place-items:center;padding:1rem;background:var(--canvas);color:var(--fg);font:16px/1.5 "Hanken Grotesk",system-ui,-apple-system,"Segoe UI",sans-serif}
        main{width:100%;max-width:27rem;background:var(--surface);border:1px solid var(--line);border-radius:1.25rem;padding:2rem}
        .kicker{margin:0 0 .4rem;font-size:.72rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--accent-ink)}
        h1{margin:0 0 1rem;font-size:1.6rem;line-height:1.15}
        p{margin:0 0 1rem;color:var(--muted)}
        dl{margin:0 0 1.5rem;display:grid;grid-template-columns:auto 1fr;gap:.35rem 1rem;font-size:.92rem}
        dt{color:var(--muted)} dd{margin:0;font-weight:600;overflow-wrap:anywhere}
        .acts{display:flex;gap:.6rem}
        .acts form{flex:1}
        button{width:100%;font:inherit;font-weight:600;padding:.7rem 1rem;border-radius:999px;cursor:pointer;border:1px solid var(--fg);background:transparent;color:var(--fg)}
        button.yes{background:var(--accent);border-color:var(--accent);color:#fff}
        button:focus-visible{outline:3px solid var(--fg);outline-offset:2px}
    </style>
</head>
<body>
<main>
    <p class="kicker">Draad Testsuite</p>
    <h1>{{ $client->name }} koppelen?</h1>
    <p>Claude kan dan namens jou tests en werklijsten lezen, pagina's afvinken en hertests starten. Er gaat niets naar klanten.</p>
    <dl>
        <dt>Jij</dt><dd>{{ $user->name }} ({{ $user->email }})</dd>
        <dt>Sleutel gaat naar</dt><dd>{{ $host }}</dd>
    </dl>
    <p>Herken je dat adres niet als Claude (claude.ai, claude.com of localhost)? Klik dan op Niet toestaan.</p>
    <div class="acts">
        <form method="POST" action="{{ route('passport.authorizations.deny') }}">
            @csrf @method('DELETE')
            <input type="hidden" name="state" value="">
            <input type="hidden" name="client_id" value="{{ $client->id }}">
            <input type="hidden" name="auth_token" value="{{ $authToken }}">
            <button type="submit">Niet toestaan</button>
        </form>
        <form method="POST" action="{{ route('passport.authorizations.approve') }}">
            @csrf
            <input type="hidden" name="state" value="">
            <input type="hidden" name="client_id" value="{{ $client->id }}">
            <input type="hidden" name="auth_token" value="{{ $authToken }}">
            <button type="submit" class="yes">Toestaan</button>
        </form>
    </div>
</main>
</body>
</html>
