import { Head } from '@inertiajs/react';

type Check = [string[], string, string, 'site' | 'pagina' | 'eerste', string, string];
type T = { key: string; name: string; available: boolean; checks: Check[] };

const WAAR = { site: 'Eén keer per site', pagina: 'Op elke pagina', eerste: 'Eerste pagina' };

export default function Checks({ themes, sources, weights }: { themes: T[]; sources: Record<string, [string, string | null]>; weights: Record<string, number> }) {
    const total = themes.reduce((n, t) => n + t.checks.length, 0);

    return (
        <section className="view">
            <Head title="Checks" />
            <div className="head">
                <span className="kicker">Wat we testen</span>
                <h1>Checks</h1>
            </div>

            <div className="ck-intro">
                <div className="card">
                    <h3>Zo telt het</h3>
                    <ul className="note-list">
                        <li>
                            Elke check heeft een ernst die meeweegt:{' '}
                            {Object.entries(weights)
                                .map(([k, v]) => `${k} ${v}×`)
                                .join(', ')}
                            .
                        </li>
                        <li>Een themascore is het gewogen deel van de checks dat slaagt, van 0 tot 100.</li>
                        <li>Het totaal is het gemiddelde van de thema's. Alleen als alle thema's meedoen.</li>
                        <li>Drie of meer kritieke fouten: het totaal is maximaal 69.</li>
                        <li>Topsite vanaf 90, goed vanaf 75, aandacht nodig vanaf 50.</li>
                        <li>Bewuste keuzes en spelfouten tellen niet mee.</li>
                    </ul>
                </div>
                <div className="card">
                    <h3>Richtlijnen</h3>
                    <ul className="note-list">
                        {Object.entries(sources).map(([k, [n, url]]) => (
                            <li key={k}>
                                {url ? (
                                    <a href={url} target="_blank" rel="noreferrer">
                                        {n}
                                    </a>
                                ) : (
                                    n
                                )}
                            </li>
                        ))}
                    </ul>
                    <p className="small">Toegankelijkheid is automatisch getest. Dat vindt veel, maar is geen officiële WCAG-keuring.</p>
                </div>
            </div>

            <p className="small">
                {total} checks in {themes.filter((t) => t.checks.length).length} thema's. Toegankelijkheid telt alle regels van axe als één regel hier.
            </p>

            {themes.map((t) => (
                <div key={t.key} className={'card ck-theme' + (t.available ? '' : ' off')}>
                    <div className="side-h">
                        <h2>{t.name}</h2>
                        <span className="small">{t.available ? `${t.checks.length} check${t.checks.length === 1 ? '' : 's'}` : 'Komt later'}</span>
                    </div>
                    {t.checks.length > 0 && (
                        <table className="ck-table">
                            <thead>
                                <tr>
                                    <th>Check</th>
                                    <th>Ernst</th>
                                    <th>Waar</th>
                                    <th>Bron</th>
                                </tr>
                            </thead>
                            <tbody>
                                {t.checks.map(([ids, title, sev, waar, norm, src]) => (
                                    <tr key={ids.join()}>
                                        <td>
                                            <b>{title}</b>
                                            <span className="small">{norm}</span>
                                        </td>
                                        <td>
                                            <span className={'ck-sev ' + sev.replace(' ', '-')}>
                                                <i className={'sev ' + sev} aria-hidden="true" />
                                                {sev}
                                            </span>
                                        </td>
                                        <td className="small">{WAAR[waar]}</td>
                                        <td className="small">
                                            {sources[src]?.[1] ? (
                                                <a href={sources[src][1]!} target="_blank" rel="noreferrer">
                                                    {sources[src][0]}
                                                </a>
                                            ) : (
                                                sources[src]?.[0]
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            ))}
            <p className="small">Spelling is een extra: mogelijke spelfouten op Nederlandse pagina's, met een Nederlands en een Engels woordenboek. Telt niet mee.</p>
        </section>
    );
}
