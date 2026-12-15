import { Head, Link, router } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';
import { Counter, day, host, initials, label, Pijl, TYPE, when, type Theme } from '@/components/testsuite';

type Row = {
    id: number;
    door: string | null;
    url: string;
    type: string;
    themes: string[];
    status: string;
    score: number | null;
    capped: boolean;
    pages: number;
    created_at: string;
    duur: number | null;
    prev: { score: number | null; created_at: string; voor?: string } | null;
};

// Scorebanden, dezelfde grenzen als label().
const BANDS = [
    { k: 'onv', n: 'Onvoldoende', from: 0, to: 49 },
    { k: 'aan', n: 'Aandacht nodig', from: 50, to: 74 },
    { k: 'goed', n: 'Goed', from: 75, to: 89 },
    { k: 'top', n: 'Topsite', from: 90, to: 100 },
] as const;
type Band = (typeof BANDS)[number]['k'] | 'geen';
const bandOf = (r: Row): Band | null => (r.status !== 'klaar' ? null : r.score == null ? 'geen' : BANDS.find((b) => r.score! <= b.to)!.k);

const PERIODS = [
    { k: '', n: 'Altijd' },
    { k: 'vandaag', n: 'Vandaag' },
    { k: '7', n: '7 dagen' },
    { k: '30', n: '30 dagen' },
    { k: 'periode', n: 'Periode' },
] as const;
const STATUS = [
    { k: '', n: 'Alle' },
    { k: 'klaar', n: 'Klaar' },
    { k: 'loopt', n: 'Loopt' },
    { k: 'mislukt', n: 'Mislukt' },
] as const;
type SortKey = 'datum' | 'score' | 'site' | 'duur';

const duur = (s: number | null) => (s == null ? '–' : s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`);
const toggle = <T,>(a: T[], v: T) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]);
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

// Filters staan in de URL, zodat je een gefilterde lijst kunt delen of terugvinden.
type F = { q: string; types: string[]; themes: string[]; people: string[]; status: string; period: string; from: string; to: string; bands: Band[]; sort: SortKey; dir: 'asc' | 'desc' };
const EMPTY: F = { q: '', types: [], themes: [], people: [], status: '', period: '', from: '', to: '', bands: [], sort: 'datum', dir: 'desc' };
const readUrl = (): F => {
    const u = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
    const list = (k: string) => (u.get(k) ? u.get(k)!.split(',') : []);

    return {
        ...EMPTY,
        q: u.get('q') ?? '',
        types: list('soort'),
        themes: list('thema'),
        people: list('door'),
        status: u.get('status') ?? '',
        period: u.get('periode') ?? '',
        from: u.get('van') ?? '',
        to: u.get('tot') ?? '',
        bands: list('score') as Band[],
        sort: (u.get('sort') as SortKey) ?? 'datum',
        dir: u.get('dir') === 'asc' ? 'asc' : 'desc',
    };
};
const writeUrl = (f: F) => {
    const u = new URLSearchParams();
    const set = (k: string, v: string | string[]) => (Array.isArray(v) ? v.length && u.set(k, v.join(',')) : v && u.set(k, v));
    set('q', f.q);
    set('soort', f.types);
    set('thema', f.themes);
    set('door', f.people);
    set('status', f.status);
    set('periode', f.period);
    if (f.period === 'periode') {
        set('van', f.from);
        set('tot', f.to);
    }
    set('score', f.bands);
    if (f.sort !== 'datum' || f.dir !== 'desc') {
        set('sort', f.sort);
        set('dir', f.dir);
    }
    const qs = u.toString();
    window.history.replaceState(window.history.state, '', location.pathname + (qs ? '?' + qs : ''));
};

export default function Tests({ runs, themes }: { runs: Row[]; themes: Theme[] }) {
    const [f, setF] = useState<F>(readUrl);
    const up = (p: Partial<F>) => setF((o) => ({ ...o, ...p }));
    useEffect(() => writeUrl(f), [f]);

    const queue = runs.filter((r) => r.status === 'wachtrij').reverse();
    const openThemes = themes.filter((t) => t.available);
    // Wie tests startte, met aantal; '' = van vóór de login.
    const people = useMemo(() => Object.entries(runs.reduce<Record<string, number>>((a, r) => ({ ...a, [r.door ?? '']: (a[r.door ?? ''] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]), [runs]);
    const tname = (k: string) => themes.find((t) => t.key === k)?.name ?? k;

    // Alle filters behalve de scoreband; de band toont zo de verdeling binnen de rest van je selectie.
    const base = useMemo(() => {
        const now = new Date();
        const lo =
            f.period === 'vandaag' ? startOfDay(now) : f.period === '7' ? startOfDay(now) - 6 * 864e5 : f.period === '30' ? startOfDay(now) - 29 * 864e5 : f.period === 'periode' && f.from ? new Date(f.from).getTime() : -Infinity;
        const hi = f.period === 'periode' && f.to ? new Date(f.to).getTime() + 864e5 : Infinity;

        return runs.filter((r) => {
            const t = new Date(r.created_at).getTime();
            const st = r.status === 'bezig' || r.status === 'wachtrij' ? 'loopt' : r.status;

            return (
                (!f.q || r.url.toLowerCase().includes(f.q.toLowerCase())) &&
                (!f.types.length || f.types.includes(r.type)) &&
                (!f.themes.length || f.themes.some((k) => r.themes.includes(k))) &&
                (!f.people.length || f.people.includes(r.door ?? '')) &&
                (!f.status || st === f.status) &&
                t >= lo &&
                t < hi
            );
        });
    }, [runs, f]);

    const rows = useMemo(() => {
        const out = f.bands.length ? base.filter((r) => f.bands.includes(bandOf(r)!)) : base;
        const val = (r: Row) => (f.sort === 'score' ? (r.score ?? -1) : f.sort === 'site' ? host(r.url) : f.sort === 'duur' ? (r.duur ?? -1) : r.id);

        return [...out].sort((a, b) => {
            const x = val(a),
                y = val(b);
            const c = typeof x === 'string' ? x.localeCompare(y as string) : (x as number) - (y as number);

            return f.dir === 'asc' ? c : -c;
        });
    }, [base, f.bands, f.sort, f.dir]);

    const active: [string, string, () => void][] = [
        ...(f.q ? [['q', `"${f.q}"`, () => up({ q: '' })] as [string, string, () => void]] : []),
        ...f.types.map((k): [string, string, () => void] => ['t' + k, TYPE[k], () => up({ types: f.types.filter((x) => x !== k) })]),
        ...f.themes.map((k): [string, string, () => void] => ['th' + k, tname(k), () => up({ themes: f.themes.filter((x) => x !== k) })]),
        ...(f.status ? [['st', STATUS.find((s) => s.k === f.status)!.n, () => up({ status: '' })] as [string, string, () => void]] : []),
        ...(f.period
            ? [
                  [
                      'p',
                      f.period === 'periode' ? `${f.from ? day(f.from) : '…'} – ${f.to ? day(f.to) : 'nu'}` : PERIODS.find((p) => p.k === f.period)!.n,
                      () => up({ period: '', from: '', to: '' }),
                  ] as [string, string, () => void],
              ]
            : []),
        ...f.bands.map((k): [string, string, () => void] => ['b' + k, k === 'geen' ? 'Zonder totaal' : BANDS.find((b) => b.k === k)!.n, () => up({ bands: f.bands.filter((x) => x !== k) })]),
    ];

    const sortBtn = (k: SortKey, n: string) => (
        <th aria-sort={f.sort === k ? (f.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
            <button type="button" className={'th-sort' + (f.sort === k ? ' on ' + f.dir : '')} onClick={() => up(f.sort === k ? { dir: f.dir === 'asc' ? 'desc' : 'asc' } : { sort: k, dir: k === 'site' ? 'asc' : 'desc' })}>
                {n}
                <i aria-hidden="true" />
            </button>
        </th>
    );

    return (
        <section className="view">
            <Head title="Alle tests" />
            <div className="list-head">
                <div className="head">
                    <span className="kicker">Overzicht</span>
                    <h1>Alle tests</h1>
                </div>
                <Link className="btn btn-accent" href="/">
                    Nieuwe test <Pijl />
                </Link>
            </div>

            <div className="lf" role="search">
                <div className="lf-row">
                    <input type="search" placeholder="Zoek op site of adres" aria-label="Zoek op site of adres" autoComplete="off" value={f.q} onChange={(e) => up({ q: e.target.value })} />
                    <details className="msel">
                        <summary>{!f.types.length ? 'Alle soorten' : f.types.length === 1 ? TYPE[f.types[0]] : f.types.length + ' soorten'}</summary>
                        <div className="msel-pop" role="group" aria-label="Soort test">
                            {['pagina', 'steekproef', 'volledig', 'voorna'].map((k) => {
                                const n = runs.filter((r) => r.type === k).length;

                                return (
                                    <label key={k} className={n ? '' : 'off'}>
                                        <input type="checkbox" disabled={!n} checked={f.types.includes(k)} onChange={() => up({ types: toggle(f.types, k) })} />
                                        <b className="nm">{TYPE[k]}</b>
                                        <span>{n || ''}</span>
                                    </label>
                                );
                            })}
                        </div>
                    </details>
                    <details className="msel">
                        <summary>{!f.themes.length ? "Alle thema's" : f.themes.length === 1 ? tname(f.themes[0]) : f.themes.length + " thema's"}</summary>
                        <div className="msel-pop" role="group" aria-label="Getest op thema">
                            {openThemes.map((t) => (
                                <label key={t.key}>
                                    <input type="checkbox" checked={f.themes.includes(t.key)} onChange={() => up({ themes: toggle(f.themes, t.key) })} />
                                    <b className="nm">{t.name}</b>
                                    <span>{runs.filter((r) => r.themes.includes(t.key)).length}</span>
                                </label>
                            ))}
                            <label className="msel-all">
                                <button type="button" className="linkbtn" onClick={() => up({ themes: [] })}>
                                    Alle thema's tonen
                                </button>
                            </label>
                        </div>
                    </details>
                    <details className="msel">
                        <summary>{!f.people.length ? 'Iedereen' : f.people.length === 1 ? f.people[0] || 'Onbekend' : `${f.people.length} personen`}</summary>
                        <div className="msel-pop" role="group" aria-label="Gestart door">
                            {people.map(([p, n]) => (
                                <label key={p}>
                                    <input type="checkbox" checked={f.people.includes(p)} onChange={() => up({ people: toggle(f.people, p) })} />
                                    <b className="nm">{p || 'Onbekend'}</b>
                                    <span>{n}</span>
                                </label>
                            ))}
                        </div>
                    </details>
                </div>
                <div className="lf-row">
                    <div className="seg" role="group" aria-label="Periode">
                        {PERIODS.map((p) => (
                            <button key={p.k} type="button" aria-pressed={f.period === p.k} onClick={() => up({ period: p.k })}>
                                {p.n}
                            </button>
                        ))}
                    </div>
                    {f.period === 'periode' && (
                        <div className="lf-dates">
                            <label>
                                <span>Van</span>
                                <input type="date" value={f.from} max={f.to || undefined} onChange={(e) => up({ from: e.target.value })} />
                            </label>
                            <label>
                                <span>Tot en met</span>
                                <input type="date" value={f.to} min={f.from || undefined} onChange={(e) => up({ to: e.target.value })} />
                            </label>
                        </div>
                    )}
                    <ScoreFilter rows={base} bands={f.bands} onToggle={(b) => up({ bands: toggle(f.bands, b) })} />
                    <div className="seg lf-status" role="group" aria-label="Status">
                        {STATUS.map((s) => (
                            <button key={s.k} type="button" aria-pressed={f.status === s.k} onClick={() => up({ status: s.k })}>
                                {s.n}
                            </button>
                        ))}
                    </div>
                </div>


                <div className="active-f">
                    <span className="lf-count">
                        <b>{rows.length}</b> van {runs.length} tests
                    </span>
                    {active.map(([k, l, rm]) => (
                        <button key={k} type="button" className="chip-x" onClick={rm}>
                            {l} <span aria-hidden="true">×</span>
                        </button>
                    ))}
                    {active.length > 0 && (
                        <button type="button" className="linkbtn" onClick={() => setF({ ...EMPTY, sort: f.sort, dir: f.dir })}>
                            Wis alles
                        </button>
                    )}
                </div>
            </div>

            <div className="tbl-wrap">
                <table className="tests">
                    <thead>
                        <tr>
                            {sortBtn('score', 'Score')}
                            {sortBtn('site', 'Site')}
                            <th>Test</th>
                            <th>Sinds vorige</th>
                            <th>Door</th>
                            {sortBtn('duur', 'Duur')}
                            {sortBtn('datum', 'Datum')}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((t) => {
                            const all = t.themes.length >= openThemes.length;
                            const d = t.prev?.score != null && t.score != null ? t.score - t.prev.score : null;

                            return (
                                <tr key={t.id} onClick={(e) => !(e.target as HTMLElement).closest('a, button') && router.visit(`/tests/${t.id}`)}>
                                    <td>
                                        {t.status === 'klaar' ? (
                                            <span className="bscore">
                                                <i className={'bmark b-' + bandOf(t)} title={t.score == null ? 'Zonder totaal' : label(t.score)} />
                                                <Counter value={t.score} px={3} />
                                            </span>
                                        ) : t.status === 'bezig' || t.status === 'wachtrij' ? (
                                            <span className={'bscore busy' + (t.status === 'bezig' ? ' on' : '')} title={t.status === 'bezig' ? 'Bezig' : `${queue.findIndex((x) => x.id === t.id) + 1}e in de rij`}>
                                                <i className="bmark" />
                                                <Counter value={null} px={3} />
                                                {t.status === 'wachtrij' && <span className="small">{queue.findIndex((x) => x.id === t.id) + 1}e in de rij</span>}
                                            </span>
                                        ) : (
                                            <span className="t-fail">
                                                <span className="state" style={{ color: 'var(--accent-ink)' }}>
                                                    Mislukt
                                                </span>
                                                <button type="button" className="linkbtn" onClick={() => router.post(`/tests/${t.id}/opnieuw`)}>
                                                    Opnieuw
                                                </button>
                                            </span>
                                        )}
                                    </td>
                                    <td className="t-site">
                                        <Link href={`/tests/${t.id}`}>
                                            <b>{host(t.url)}</b>
                                        </Link>
                                        <span>{t.status === 'klaar' ? (t.score != null ? label(t.score) : 'Themascore') : t.url}</span>
                                        {t.capped && <span className="cap">Max. 69: drie of meer blokkerende fouten</span>}
                                    </td>
                                    <td>
                                        <b>{TYPE[t.type]}</b>
                                        <span className="small" style={{ display: 'block' }}>
                                            {all ? "Alle thema's" : t.themes.length === 1 ? tname(t.themes[0]) : t.themes.length + " thema's"}
                                            {t.pages ? `, ${t.pages} pagina${t.pages === 1 ? '' : "'s"}` : ''}
                                        </span>
                                    </td>
                                    <td>
                                        {t.status !== 'klaar' ? (
                                            <span className="delta none">–</span>
                                        ) : t.prev?.voor ? (
                                            <>
                                                <span className={'delta ' + ((d ?? 0) >= 0 ? 'up' : 'down')}>
                                                    {t.prev.score ?? '–'} → {t.score ?? '–'}
                                                </span>
                                                <span className="small" style={{ display: 'block' }}>
                                                    voor en na
                                                </span>
                                            </>
                                        ) : d == null ? (
                                            <span className="delta none">Eerste test</span>
                                        ) : (
                                            <>
                                                <span className={'delta ' + (d >= 0 ? 'up' : 'down')}>
                                                    {d >= 0 ? '+' : '−'}
                                                    {Math.abs(d)}
                                                </span>
                                                <span className="small" style={{ display: 'block' }}>
                                                    t.o.v. {day(t.prev!.created_at)}
                                                </span>
                                            </>
                                        )}
                                    </td>
                                    <td>
                                        <span className="ini" title={t.door ?? 'Onbekend'}>
                                            {initials(t.door)}
                                        </span>
                                    </td>
                                    <td className="t-num">{duur(t.duur)}</td>
                                    <td style={{ whiteSpace: 'nowrap' }}>{when(t.created_at)}</td>
                                </tr>
                            );
                        })}
                        {!rows.length && (
                            <tr>
                                <td colSpan={7} className="empty">
                                    Geen tests met deze filters.{' '}
                                    <button type="button" className="linkbtn" onClick={() => setF(EMPTY)}>
                                        Wis de filters
                                    </button>
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            <div className="list-foot small">
                <span>Duur is van starten tot klaar, inclusief wachten in de rij.</span>
                <span>Vergelijken kan alleen met een test van dezelfde soort op hetzelfde adres.</span>
            </div>
        </section>
    );
}

/** Score als filterknoppen, hoog naar laag. Het getal telt binnen de overige filters. */
function ScoreFilter({ rows, bands, onToggle }: { rows: Row[]; bands: Band[]; onToggle: (b: Band) => void }) {
    const count = (k: Band) => rows.filter((r) => bandOf(r) === k).length;
    const items: [Band, string][] = [...[...BANDS].reverse().map((b): [Band, string] => [b.k, b.n]), ['geen', 'Zonder totaal']];

    return (
        <div className="sevf lf-score" role="group" aria-label="Score">
            {items.map(([k, n]) => {
                const c = count(k);

                return (
                    <button key={k} type="button" className={'b-' + k} aria-pressed={bands.includes(k)} disabled={!c && !bands.includes(k)} onClick={() => onToggle(k)}>
                        <i aria-hidden="true" />
                        {n} <span>{c}</span>
                    </button>
                );
            })}
        </div>
    );
}
