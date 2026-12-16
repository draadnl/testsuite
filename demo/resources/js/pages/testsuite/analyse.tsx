import { Head, Link } from '@inertiajs/react';
import { day, TYPE, when } from '@/components/testsuite';

type Props = {
    totaal: {
        tests: number;
        recent: number;
        mcp: number;
        mcpRecent: number;
        klaar: number;
        mislukt: number;
        gestopt: number;
        aanroepen: number;
        aanroepenRecent: number;
        mcpMensen: number;
        gekoppeld: number;
        score: number | null;
    };
    duur: { type: string; n: number; mediaan: number | null; p90: number | null; max: number | null; wacht: number | null }[];
    weken: { week: string; scherm: number; mcp: number }[];
    mensen: { naam: string; tests: number; viaMcp: number; aanroepen: number; laatst: string | null }[];
    tools: { tool: string; n: number; fout: number; ms: number | null }[];
    sites: { site: string; n: number; score: number | null }[];
    fouten: { id: number; site: string; fout: string; op: string }[];
};

const min = (m: number | null) => (m == null ? '–' : m < 1 ? `${Math.round(m * 60)} s` : `${m.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} min`);
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '–');

export default function Analyse({ totaal: t, duur, weken, mensen, tools, sites, fouten }: Props) {
    const top = Math.max(1, ...weken.map((w) => w.scherm + w.mcp));
    const maxTool = Math.max(1, ...tools.map((x) => x.n));
    const maxSite = Math.max(1, ...sites.map((x) => x.n));

    return (
        <section className="view">
            <Head title="Analyse" />
            <div className="head">
                <span className="kicker">Alleen voor beheerders</span>
                <h1>Analyse</h1>
            </div>

            <div className="an-tiles">
                <Tile n={t.tests} label="Tests" sub={`${t.recent} in de laatste 30 dagen`} />
                <Tile n={t.mcp} label="Via de MCP" sub={`${pct(t.mcp, t.tests)} van alle tests · ${t.mcpRecent} recent`} />
                <Tile n={t.aanroepen} label="MCP-aanroepen" sub={`${t.aanroepenRecent} recent · ${t.mcpMensen} ${t.mcpMensen === 1 ? 'persoon' : 'mensen'} actief`} />
                <Tile n={t.gekoppeld} label="Gekoppeld" sub="mensen met Claude gekoppeld" />
                <Tile n={pct(t.klaar, t.tests)} label="Gelukt" sub={`${t.mislukt} mislukt · ${t.gestopt} gestopt`} />
                <Tile n={t.score ?? '–'} label="Gemiddelde score" sub="van alle gelukte tests" />
            </div>

            <div className="card">
                <div className="side-h">
                    <h3>Tests per week</h3>
                    <span className="an-legend small">
                        <i className="sw scherm" /> Scherm <i className="sw mcp" /> MCP
                    </span>
                </div>
                <div className="an-weeks" role="img" aria-label="Tests per week, laatste 12 weken">
                    {weken.map((w) => (
                        <div key={w.week} className="an-week" title={`Week van ${day(w.week)}: ${w.scherm} via scherm, ${w.mcp} via MCP`}>
                            <span className="an-val num">{w.scherm + w.mcp || ''}</span>
                            <div className="an-stack" style={{ height: `${((w.scherm + w.mcp) / top) * 100}%` }}>
                                {w.mcp > 0 && <i className="mcp" style={{ flexGrow: w.mcp }} />}
                                {w.scherm > 0 && <i className="scherm" style={{ flexGrow: w.scherm }} />}
                            </div>
                            <span className="an-x small">{day(w.week)}</span>
                        </div>
                    ))}
                </div>
            </div>

            <div className="an-two">
                <div className="card">
                    <div className="side-h">
                        <h3>Hoe lang duurt een test</h3>
                        <span className="small">gelukte tests</span>
                    </div>
                    <table className="an-tbl">
                        <thead>
                            <tr>
                                <th>Soort</th>
                                <th className="r">Aantal</th>
                                <th className="r">Meestal</th>
                                <th className="r">Traag (p90)</th>
                                <th className="r">Langst</th>
                                <th className="r">In de rij</th>
                            </tr>
                        </thead>
                        <tbody>
                            {duur.map((d) => (
                                <tr key={d.type}>
                                    <td>{TYPE[d.type] ?? d.type}</td>
                                    <td className="r num">{d.n}</td>
                                    <td className="r num">{min(d.mediaan)}</td>
                                    <td className="r num">{min(d.p90)}</td>
                                    <td className="r num">{min(d.max)}</td>
                                    <td className="r num">{min(d.wacht)}</td>
                                </tr>
                            ))}
                            {!duur.length && (
                                <tr>
                                    <td colSpan={6} className="small">Nog geen gelukte tests.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                    <p className="small">Meestal = de helft is sneller. Gemeten van de eerste stap tot het rapport; wachten in de rij staat apart.</p>
                </div>

                <div className="card">
                    <div className="side-h">
                        <h3>Wie gebruikt het</h3>
                    </div>
                    <table className="an-tbl">
                        <thead>
                            <tr>
                                <th>Naam</th>
                                <th className="r">Tests</th>
                                <th className="r">Via MCP</th>
                                <th className="r">Aanroepen</th>
                                <th className="r">Laatst</th>
                            </tr>
                        </thead>
                        <tbody>
                            {mensen.map((m) => (
                                <tr key={m.naam}>
                                    <td>{m.naam}</td>
                                    <td className="r num">{m.tests}</td>
                                    <td className="r num">{m.viaMcp}</td>
                                    <td className="r num">{m.aanroepen}</td>
                                    <td className="r small">{m.laatst ? when(m.laatst) : '–'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="card">
                    <div className="side-h">
                        <h3>MCP-tools</h3>
                        <span className="small">alle aanroepen</span>
                    </div>
                    {tools.length ? (
                        <ul className="an-bars">
                            {tools.map((x) => (
                                <li key={x.tool} title={`${x.n} aanroepen, ${x.fout} mislukt, meestal ${x.ms ?? '–'} ms`}>
                                    <span className="an-lbl">{x.tool.replace(/^testsuite_/, '')}</span>
                                    <span className="an-bar">
                                        <i style={{ width: `${(x.n / maxTool) * 100}%` }} />
                                    </span>
                                    <span className="num">
                                        {x.n}
                                        {x.fout > 0 && <span className="an-fout"> · {x.fout} mislukt</span>}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="small">Nog geen aanroepen. Ze worden bijgehouden vanaf deze versie.</p>
                    )}
                </div>

                <div className="card">
                    <div className="side-h">
                        <h3>Meest geteste sites</h3>
                        <span className="small">laatste score</span>
                    </div>
                    <ul className="an-bars">
                        {sites.map((x) => (
                            <li key={x.site} title={`${x.n} tests`}>
                                <span className="an-lbl">{x.site}</span>
                                <span className="an-bar">
                                    <i style={{ width: `${(x.n / maxSite) * 100}%` }} />
                                </span>
                                <span className="num">
                                    {x.n}
                                    {x.score != null && <span className="small"> · {x.score}</span>}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>

            {fouten.length > 0 && (
                <div className="card">
                    <div className="side-h">
                        <h3>Laatst mislukt</h3>
                    </div>
                    <ul className="an-err">
                        {fouten.map((f) => (
                            <li key={f.id}>
                                <Link href={`/tests/${f.id}`}>{f.site}</Link>
                                <span className="small">{when(f.op)}</span>
                                <span className="small">{f.fout}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
}

function Tile({ n, label, sub }: { n: number | string; label: string; sub: string }) {
    return (
        <div className="card an-tile">
            <span className="kicker">{label}</span>
            <b className="num">{n}</b>
            <span className="small">{sub}</span>
        </div>
    );
}
