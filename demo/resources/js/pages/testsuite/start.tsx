import { Head, Link, useForm } from '@inertiajs/react';
import { Counter, host, label, Pijl, day, TYPE, themesLabel, type Theme } from '@/components/testsuite';

type Recent = { id: number; url: string; type: string; themes: string[]; status: string; score: number | null; created_at: string };

const TYPES = [
    { v: 'pagina', b: 'Eén pagina', dur: '± 2 min', what: 'Alleen het ingevoerde adres.' },
    { v: 'steekproef', b: 'Steekproef', dur: '± 5 min', what: "10 pagina's: home, vaste pagina's, één per sjabloon." },
    { v: 'volledig', b: 'Volledige scan', dur: 'Nog niet in demo', what: "Alle pagina's, plus een werklijst.", off: true },
    { v: 'voorna', b: 'Voor en na', dur: 'Nog niet in demo', what: "Twee adressen, dezelfde 10 pagina's.", off: true },
];
const NAMES: Record<string, string> = { pagina: 'Test één pagina', steekproef: 'Start de steekproef' };
const EST: Record<string, string> = { pagina: 'Klaar in ongeveer 2 minuten.', steekproef: 'Klaar in ongeveer 5 minuten.' };

export default function Start({ themes, recent }: { themes: Theme[]; recent: Recent[] }) {
    const demoKeys = themes.filter((t) => t.demo).map((t) => t.key);
    const form = useForm({ url: 'https://', type: 'steekproef', themes: demoKeys, noindex: false, extra: '' });
    const sel = form.data.themes;
    const all = sel.length === demoKeys.length;
    const toggle = (k: string) => form.setData('themes', sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k]);
    const name = (k: string) => themes.find((t) => t.key === k)!.name;
    const summary = all ? "Alle zeven thema's" : !sel.length ? 'Kies minstens één thema' : sel.length === 1 ? 'Alleen ' + name(sel[0]) : sel.length < 4 ? sel.map(name).join(', ') : sel.length + " thema's";

    return (
        <section className="view">
            <Head title="Test starten" />
            <div className="head">
                <span className="kicker">testsuite.test · demo</span>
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
                        <label htmlFor="url">Adres van de site</label>
                        <input className="url-big" type="url" id="url" value={form.data.url} onChange={(e) => form.setData('url', e.target.value)} autoComplete="url" />
                        {form.errors.url && <span className="err">{form.errors.url}</span>}
                        <label className="check" htmlFor="noindex">
                            <input type="checkbox" id="noindex" checked={form.data.noindex} onChange={(e) => form.setData('noindex', e.target.checked)} />{' '}
                            <span>
                                Hoort niet vindbaar te zijn <span className="small">(bijvoorbeeld een testomgeving). Dan tellen "onvindbaar voor Google" en "AI-bots geweerd" niet mee.</span>
                            </span>
                        </label>
                    </div>

                    <fieldset>
                        <legend className="legend">Welke test?</legend>
                        <div className="types">
                            {TYPES.map((t) => (
                                <label key={t.v} className={'type' + (t.off ? ' off' : '')}>
                                    <input type="radio" name="type" value={t.v} disabled={t.off} checked={form.data.type === t.v} onChange={() => form.setData('type', t.v)} />
                                    <b>{t.b}</b>
                                    <span className="dur">{t.dur}</span>
                                    <span className="what">{t.what}</span>
                                </label>
                            ))}
                        </div>
                    </fieldset>

                    <div className="two">
                        <div className="field">
                            <label id="themeLbl">Thema's</label>
                            <details className="msel big">
                                <summary aria-labelledby="themeLbl">{summary}</summary>
                                <div className="msel-pop" role="group" aria-labelledby="themeLbl">
                                    {themes.map((t) => (
                                        <label key={t.key} className={t.demo ? '' : 'off'}>
                                            <input type="checkbox" disabled={!t.demo} checked={sel.includes(t.key)} onChange={() => toggle(t.key)} />
                                            <b className="nm">{t.name}</b>
                                            {!t.demo && <span>nog niet in demo</span>}
                                        </label>
                                    ))}
                                    <label className="msel-all">
                                        <button type="button" className="linkbtn" onClick={() => form.setData('themes', all ? [] : demoKeys)}>
                                            {all ? 'Alles uit' : 'Alles aan'}
                                        </button>
                                    </label>
                                </div>
                            </details>
                            <span className="hint">{all ? "Alleen bij alle thema's krijg je een totaalcijfer." : !sel.length ? 'Zonder thema valt er niets te testen.' : 'Geen totaalcijfer, wel een cijfer per gekozen thema.'}</span>
                            {form.errors.themes && <span className="err">{form.errors.themes}</span>}
                        </div>
                        <div className="field">
                            <label htmlFor="extra">Extra pagina's in de steekproef</label>
                            <input type="text" id="extra" placeholder="/contact, /vacatures" value={form.data.extra} onChange={(e) => form.setData('extra', e.target.value)} autoComplete="off" />
                            <span className="hint">Maximaal vijf, gescheiden door komma's.</span>
                        </div>
                    </div>

                    <div className="design-box">
                        <label className="check" htmlFor="withDesign">
                            <input type="checkbox" id="withDesign" disabled />{' '}
                            <span>
                                <b>Vergelijk met het ontwerp in Studio</b>
                                <br />
                                <span className="small">Nog niet in de demo. Hier komt de koppeling met Studio: project en versie worden opgehaald via het domein.</span>
                            </span>
                        </label>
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
                                                {r.themes.length < demoKeys.length ? themesLabel(r.themes, themes) : TYPE[r.type]} · {day(r.created_at)} · {r.status === 'klaar' ? label(r.score) : r.status}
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
                        <p>De suite zit via een MCP-koppeling in Claude, achter dezelfde Google-login.</p>
                        <code>"Pak de testsuite en doe een steekproef op www.test.nl"</code>
                        <p className="small" style={{ color: 'var(--on-dark-muted)' }}>
                            Nog niet in de demo.
                        </p>
                    </div>
                </aside>
            </div>
        </section>
    );
}
