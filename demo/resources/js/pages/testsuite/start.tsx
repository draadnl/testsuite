import { useState } from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import { Counter, host, label, Pijl, day, TYPE, themesLabel, type Theme } from '@/components/testsuite';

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

export default function Start({ themes, recent }: { themes: Theme[]; recent: Recent[] }) {
    const openKeys = themes.filter((t) => t.available).map((t) => t.key);
    const form = useForm({ url: 'https://', url2: 'https://', type: 'steekproef', themes: openKeys, noindex: false, extra: '', design_url: '' });
    const [withDesign, setWithDesign] = useState(false);
    const sel = form.data.themes;
    const all = sel.length === openKeys.length;
    const toggle = (k: string) => form.setData('themes', sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k]);
    const name = (k: string) => themes.find((t) => t.key === k)!.name;
    const summary = all ? "Alle zeven thema's" : !sel.length ? 'Kies minstens één thema' : sel.length === 1 ? 'Alleen ' + name(sel[0]) : sel.length < 4 ? sel.map(name).join(', ') : sel.length + " thema's";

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
                                    {themes.map((t) => (
                                        <label key={t.key} className={t.available ? '' : 'off'}>
                                            <input type="checkbox" disabled={!t.available} checked={sel.includes(t.key)} onChange={() => toggle(t.key)} />
                                            <b className="nm">{t.name}</b>
                                            {!t.available && <span>komt later</span>}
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
                                disabled // ponytail: uit tot de Studio-koppeling werkt; de vergelijking zelf staat klaar.
                                checked={withDesign}
                                onChange={(e) => {
                                    setWithDesign(e.target.checked);
                                    if (!e.target.checked) form.setData('design_url', '');
                                }}
                            />{' '}
                            <span>
                                <b>Vergelijk met het ontwerp</b> <span className="small">· komt later</span>
                                <br />
                                <span className="small">Alleen de stijl: lettertype, kleuren, knoppen en afstanden, op 375, 768 en 1440 pixels. Zonder ontwerp vervalt het thema Ontwerp.</span>
                            </span>
                        </label>
                        {withDesign && (
                            <div className="field" style={{ marginTop: '1rem' }}>
                                <label htmlFor="design_url">Adres van het ontwerp</label>
                                <input type="url" id="design_url" placeholder="https://" value={form.data.design_url} onChange={(e) => form.setData('design_url', e.target.value)} autoComplete="off" />
                                <span className="hint">
                                    Een HTML-pagina van het ontwerp, vergeleken met de eerste pagina van de test. Later haalt de suite dit zelf op uit Studio via het domein; previews achter het Studio-wachtwoord kan de suite nog niet openen.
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
                        <p>De suite zit via een MCP-koppeling in Claude, achter dezelfde Google-login.</p>
                        <code>"Pak de testsuite en doe een steekproef op www.test.nl"</code>
                        <p className="small" style={{ color: 'var(--on-dark-muted)' }}>
                            Komt later.
                        </p>
                    </div>
                </aside>
            </div>
        </section>
    );
}
