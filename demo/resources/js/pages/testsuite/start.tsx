import { useState } from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import { Counter, host, Kopieer, label, Pijl, day, TYPE, themesLabel, type Theme } from '@/components/testsuite';

type Recent = { id: number; url: string; type: string; themes: string[]; status: string; score: number | null; created_at: string };

const TYPES = [
    { v: 'pagina', b: 'Eén pagina', dur: '± 2 min', what: 'Alleen het ingevoerde adres.' },
    { v: 'steekproef', b: 'Steekproef', dur: '± 5 min', what: "10 pagina's: home, vaste pagina's, één per sjabloon." },
    { v: 'volledig', b: 'Volledige scan', dur: 'Hangt af van grootte', what: "Alle pagina's, plus een werklijst." },
    { v: 'voorna', b: 'Voor en na', dur: '± 10 min', what: "Vergelijk de oude en nieuwe versie van een site op dezelfde 10 pagina's." },
];
const NAMES: Record<string, string> = { pagina: 'Test één pagina', steekproef: 'Start de steekproef', volledig: 'Start de volledige scan', voorna: 'Start voor en na' };
const EST: Record<string, string> = {
    pagina: 'Klaar in ongeveer 2 minuten.',
    steekproef: 'Klaar in ongeveer 5 minuten.',
    volledig: "Maximaal 50 pagina's: het menu en uit elk deel van de sitemap een paar. Reken op een kwartier.",
    voorna: 'Klaar in ongeveer 10 minuten.',
};

// Lijkt een testomgeving: *.draad.dev, .test/.local, localhost, of een subdomein als staging., acc., dev.
// Zelfde regel als Run::lijktTest. Bewust niet elke .dev: dat is ook een gewoon domein (web.dev).
const TEST_HOST = /(^|\.)(draad\.dev|localhost)$|\.(test|local|localhost)$|^(staging|stage|acc|acceptatie|dev|test|tst|preview|demo)[.-]|^\d+\.\d+\.\d+\.\d+$/i;
export const lijktTest = (url: string) => {
    try {
        return TEST_HOST.test(new URL(url).hostname);
    } catch {
        return false;
    }
};

type Copy = { url: string; voor_url: string | null; design_url: string | null; type: string; themes: string[]; noindex: boolean; extra: string[] | null } | null;

export default function Start({ themes, recent, copy }: { themes: Theme[]; recent: Recent[]; copy?: Copy }) {
    const NOINDEX = ['google', 'ai']; // vallen weg bij "hoort niet vindbaar te zijn"
    const allKeys = themes.filter((t) => t.available).map((t) => t.key);
    // Vanuit een gestopte of mislukte test: zelfde instellingen, om aan te passen. Bij voor en na is url het na-adres.
    const form = useForm(
        copy
            ? {
                  url: copy.type === 'voorna' ? copy.voor_url ?? 'https://' : copy.url,
                  url2: copy.type === 'voorna' ? copy.url : 'https://',
                  type: copy.type,
                  themes: copy.themes.filter((k) => allKeys.includes(k)),
                  noindex: copy.noindex,
                  extra: (copy.extra ?? []).join(', '),
                  design_url: copy.design_url ?? '',
              }
            : { url: 'https://', url2: 'https://', type: 'steekproef', themes: allKeys, noindex: false, extra: '', design_url: '' },
    );
    const [withDesign, setWithDesign] = useState(!!copy?.design_url);
    // Aan: Google en AI eruit. Uit: weer aan, als de rest ook aan stond.
    const noindexOn = <D extends { noindex: boolean; themes: string[] }>(d: D, on: boolean): D => ({
        ...d,
        noindex: on,
        themes: on ? d.themes.filter((k) => !NOINDEX.includes(k)) : d.themes.length === allKeys.length - NOINDEX.length ? allKeys : d.themes,
    });
    const openKeys = form.data.noindex ? allKeys.filter((k) => !NOINDEX.includes(k)) : allKeys;
    const sel = form.data.themes;
    const all = openKeys.every((k) => sel.includes(k));
    const toggle = (k: string) => form.setData('themes', sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k]);
    const name = (k: string) => themes.find((t) => t.key === k)!.name;
    const summary = all ? (form.data.noindex ? "Alle thema's, zonder vindbaarheid" : "Alle thema's") : !sel.length ? 'Kies minstens één thema' : sel.length === 1 ? 'Alleen ' + name(sel[0]) : sel.length < 4 ? sel.map(name).join(', ') : sel.length + " thema's";

    return (
        <section className="view">
            <Head title="Test starten" />
            <div className="head">
                <span className="kicker">Draad Testsuite · versie 1</span>
                <h1>
                    Is het een <em className="r">topsite?</em>
                </h1>
                <p className="lead">Vul een adres in, kies een test en start. Je krijgt één score van 0 tot 100 en een rapport dat zo naar de klant kan.</p>
            </div>

            <div className="start-grid">
                <form
                    className="start card"
                    noValidate
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post('/tests');
                    }}
                >
                    <div className="field">
                        <label htmlFor="url">{form.data.type === 'voorna' ? 'Eerste adres (voor)' : 'Adres van de site'}</label>
                        <input
                            className="url-big"
                            type="url"
                            id="url"
                            value={form.data.url}
                            onChange={(e) => {
                                const url = e.target.value;
                                // Alleen omzetten als het adres van soort wisselt; zelf aan- of uitzetten blijft staan.
                                const flip = lijktTest(url) !== lijktTest(form.data.url);
                                form.setData((d) => (flip ? noindexOn({ ...d, url }, lijktTest(url)) : { ...d, url }));
                            }}
                            autoComplete="url"
                        />
                        {form.errors.url && <span className="err">{form.errors.url}</span>}
                        <label className="check" htmlFor="noindex">
                            <input
                                type="checkbox"
                                id="noindex"
                                checked={form.data.noindex}
                                onChange={(e) => form.setData((d) => noindexOn(d, e.target.checked))}
                            />{' '}
                            <span>
                                Hoort niet vindbaar te zijn <span className="small">(bijvoorbeeld een testomgeving). Dan vallen Vindbaar in Google en Vindbaar in AI weg.</span>
                                {form.data.noindex && lijktTest(form.data.url) && <span className="small auto-hint"> Vanzelf aangezet: dit adres lijkt een testomgeving.</span>}
                            </span>
                        </label>
                    </div>

                    <fieldset>
                        <legend className="legend">Welke test?</legend>
                        <div className="types">
                            {TYPES.map((t) => (
                                <label key={t.v} className="type">
                                    <input type="radio" name="type" value={t.v} checked={form.data.type === t.v} onChange={() => form.setData('type', t.v)} />
                                    <b>{t.b}</b>
                                    <span className="dur">{t.dur}</span>
                                    <span className="what">{t.what}</span>
                                </label>
                            ))}
                        </div>
                    </fieldset>

                    {form.data.type === 'voorna' && (
                        <div className="field">
                            <label htmlFor="url2">Tweede adres (na)</label>
                            <input type="url" id="url2" value={form.data.url2} onChange={(e) => form.setData('url2', e.target.value)} autoComplete="off" />
                            <span className="hint">Beide adressen moeten dezelfde inhoud hebben, anders ziet de suite ook die verschillen. De score gaat over het na-adres.</span>
                            {form.errors.url2 && <span className="err">{form.errors.url2}</span>}
                        </div>
                    )}

                    <div className="two">
                        <div className="field">
                            <label id="themeLbl">Thema's</label>
                            <details className="msel big">
                                <summary aria-labelledby="themeLbl">{summary}</summary>
                                <div className="msel-pop" role="group" aria-labelledby="themeLbl">
                                    {/* Ontwerp gaat via "Vergelijk met het ontwerp" hieronder, niet als thema. */}
                                    {themes.filter((t) => t.key !== 'ontwerp').map((t) => (
                                        <label key={t.key} className={t.available && openKeys.includes(t.key) ? '' : 'off'}>
                                            <input type="checkbox" disabled={!openKeys.includes(t.key)} checked={sel.includes(t.key)} onChange={() => toggle(t.key)} />
                                            <b className="nm">{t.name}</b>
                                            {!t.available ? <span>komt later</span> : !openKeys.includes(t.key) && <span>hoort niet vindbaar</span>}
                                        </label>
                                    ))}
                                    <label className="msel-all">
                                        <button type="button" className="linkbtn" onClick={() => form.setData('themes', all ? [] : openKeys)}>
                                            {all ? 'Alles uit' : 'Alles aan'}
                                        </button>
                                    </label>
                                </div>
                            </details>
                            <span className="hint">{all ? "Alleen bij alle thema's krijg je een totaalcijfer." : !sel.length ? 'Zonder thema valt er niets te testen.' : 'Geen totaalcijfer, wel een cijfer per gekozen thema.'}</span>
                            {form.errors.themes && <span className="err">{form.errors.themes}</span>}
                        </div>
                        <div className="field">
                            <label htmlFor="extra">Extra pagina's{form.data.type === 'volledig' ? ' (buiten de sitemap)' : ' in de steekproef'}</label>
                            <input type="text" id="extra" placeholder="/contact, /vacatures" value={form.data.extra} onChange={(e) => form.setData('extra', e.target.value)} autoComplete="off" />
                            <span className="hint">Maximaal vijf, gescheiden door komma's.</span>
                        </div>
                    </div>

                    <div className="design-box">
                        <label className="check" htmlFor="withDesign">
                            <input
                                type="checkbox"
                                id="withDesign"
                                checked={withDesign}
                                onChange={(e) => {
                                    setWithDesign(e.target.checked);
                                    if (!e.target.checked) form.setData('design_url', '');
                                }}
                            />{' '}
                            <span>
                                <b>Vergelijk met het ontwerp</b>
                                <br />
                                <span className="small">Het HTML-ontwerp uit Studio naast de site: screenshots per pagina, stijl (lettertype, kleuren, knoppen, afstanden) en ontbrekende koppen. Telt niet mee in het totaalcijfer.</span>
                            </span>
                        </label>
                        {withDesign && (
                            <div className="field" style={{ marginTop: '1rem' }}>
                                <label htmlFor="design_url">Adres van het ontwerp</label>
                                <input type="url" id="design_url" placeholder="https://" value={form.data.design_url} onChange={(e) => form.setData('design_url', e.target.value)} autoComplete="off" />
                                <span className="hint">
                                    Bijvoorbeeld https://studio.draad.nl/klant/website/v2/index.html. De suite zoekt de pagina's van het ontwerp op en koppelt ze aan dezelfde pagina's van de site.
                                </span>
                                {form.errors.design_url && <span className="err">{form.errors.design_url}</span>}
                            </div>
                        )}
                    </div>

                    <div className="submit-row">
                        <button className="btn btn-accent" type="submit" disabled={form.processing || !sel.length}>
                            <span>{NAMES[form.data.type]}</span> <Pijl />
                        </button>
                        <span className="small">{EST[form.data.type]}</span>
                    </div>
                </form>

                <aside style={{ display: 'grid', gap: '1rem' }}>
                    <div className="card recent">
                        <span className="kicker">Recente tests</span>
                        <ul>
                            {recent.map((r) => (
                                <li key={r.id}>
                                    <Link className="r-item" href={`/tests/${r.id}`}>
                                        <Counter value={r.status === 'klaar' ? r.score : null} px={3} />
                                        <span className="r-meta">
                                            <b>{host(r.url)}</b>
                                            <span>
                                                {r.themes.length < openKeys.length ? themesLabel(r.themes, themes) : TYPE[r.type]} · {day(r.created_at)} · {r.status === 'klaar' ? label(r.score) : r.status}
                                            </span>
                                        </span>
                                    </Link>
                                </li>
                            ))}
                            {!recent.length && <li className="small">Nog geen tests.</li>}
                        </ul>
                        <Link className="more" href="/tests">
                            Alle tests <Pijl />
                        </Link>
                    </div>
                    <div className="dark mcp-card">
                        <span className="kicker" style={{ color: 'var(--on-dark-muted)' }}>
                            Of via je eigen Claude
                        </span>
                        <p>Koppel de testsuite één keer aan Claude. Daarna start, leest en hertest Claude tests voor je, en vinkt af wat hij oplost.</p>
                        <ol className="mcp-steps">
                            <li>
                                <b>Claude Code</b>: plak dit in je terminal.
                                <Kopieer mono text={`claude mcp add --transport http -s user testsuite ${location.origin}/mcp`} />
                                Typ daarna <code className="inl">/mcp</code>, kies <i>testsuite</i> en dan <i>Authenticate</i>.
                            </li>
                            <li>
                                <b>Claude-app of claude.ai</b>: Instellingen → Connectors → <i>Draad Testsuite</i> → Verbinden.
                            </li>
                            <li>Je logt in via Studio. Klik daarna op <i>Toestaan</i>.</li>
                        </ol>
                    </div>
                </aside>
            </div>
        </section>
    );
}
