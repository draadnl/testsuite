import { Head } from '@inertiajs/react';
import { useEffect, useRef } from 'react';
import { beweeg, streep } from '../../lib/lichtjes';

// Eén op één het inlogscherm van Studio (api/resources/js/Components/portaal/InlogPaneel.jsx, develop):
// drie draden in de maat van het paneel (640×880), lichtjes die voor de muis vluchten, drie sterren.
const DRADEN = ['M-40 322 C 160 332, 420 292, 680 196', 'M-40 562 C 200 568, 440 540, 680 478', 'M-40 802 C 200 804, 440 784, 680 722'];
const LICHTJES = [
    { draad: 1, duur: 2, wacht: 1.8, lengte: 2.4 },
    { draad: 2, duur: 3, wacht: 2.6, lengte: 4, accent: true },
    { draad: 0, duur: 2.5, wacht: 3.4, lengte: 3 },
];
const LIJST = ['Werking en snelheid', 'Toegankelijkheid', 'Veiligheid', 'Vindbaar in Google en AI'];

type Lichtje = { el: SVGUseElement; pad: SVGPathElement; padLengte: number; voortgang: number; snelheid: number; duur: number; wacht: number; [k: string]: unknown };

function jager({ pad, padLengte: lengte, voortgang }: Lichtje, muis: DOMPoint) {
    const op = voortgang * lengte;
    const hier = pad.getPointAtLength(op);
    const voor = pad.getPointAtLength(Math.min(lengte, op + 1));
    const achter = pad.getPointAtLength(Math.max(0, op - 1));
    const vooruit = (voor.x - achter.x) * (hier.x - muis.x) + (voor.y - achter.y) * (hier.y - muis.y);
    return { afstand: Math.hypot(hier.x - muis.x, hier.y - muis.y), richting: vooruit >= 0 ? 1 : -1 };
}

function useLichtjes(ref: React.RefObject<SVGSVGElement | null>) {
    useEffect(() => {
        const svg = ref.current;
        if (!svg || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const paneel = svg.parentElement!;
        const strepen = svg.querySelectorAll<SVGUseElement>('.pi-licht');
        const lichtjes: Lichtje[] = LICHTJES.map(({ draad, duur, wacht, lengte }, i) => {
            const pad = svg.querySelector<SVGPathElement>(`#pi-draad-${draad}`)!;
            return { el: strepen[i], pad, padLengte: pad.getTotalLength(), lengte, duur, wacht, voortgang: 0, snelheid: 1, tempo: 1, wissel: Math.random() * 4 };
        });
        let muis: DOMPoint | null = null;
        const opBeweeg = (e: PointerEvent) => (muis = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse()));
        const opWeg = () => (muis = null);
        paneel.addEventListener('pointermove', opBeweeg);
        paneel.addEventListener('pointerleave', opWeg);
        let vorige = performance.now();
        let frame = requestAnimationFrame(function stap(nu) {
            const dt = Math.min((nu - vorige) / 1000, 0.1);
            vorige = nu;
            for (const l of lichtjes) {
                Object.assign(l, beweeg(l, dt, muis && !l.wacht ? jager(l, muis) : null));
                const { dasharray, offset, opacity } = streep(l);
                l.el.style.strokeDasharray = dasharray;
                l.el.style.strokeDashoffset = String(offset);
                l.el.style.opacity = String(opacity);
            }
            frame = requestAnimationFrame(stap);
        });
        return () => {
            cancelAnimationFrame(frame);
            paneel.removeEventListener('pointermove', opBeweeg);
            paneel.removeEventListener('pointerleave', opWeg);
        };
    }, [ref]);
}

const v = (o: Record<string, string | number>) => o as React.CSSProperties;

export default function Login({ error }: { error?: string | null }) {
    const svgRef = useRef<SVGSVGElement>(null);
    useLichtjes(svgRef);

    return (
        <div className="pi">
            <Head title="Inloggen" />
            <aside className="pi-paneel">
                <svg ref={svgRef} className="pi-draden" viewBox="0 0 640 880" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                    <defs>
                        {DRADEN.map((d, i) => (
                            <path key={d} id={`pi-draad-${i}`} d={d} pathLength={100} />
                        ))}
                    </defs>
                    {DRADEN.map((d, i) => (
                        <use key={d} href={`#pi-draad-${i}`} className={'pi-draad' + (i === 2 ? ' accent' : '')} style={v({ '--i': i })} />
                    ))}
                    {LICHTJES.map(({ draad, accent }) => (
                        <use key={draad} href={`#pi-draad-${draad}`} className={'pi-licht' + (accent ? ' accent' : '')} />
                    ))}
                </svg>
                <span className="pi-ster" aria-hidden="true" style={{ top: '18%', left: '76%' }} />
                <span className="pi-ster accent" aria-hidden="true" style={v({ top: '82%', left: '4%', '--wacht': '.9s' })} />
                <span className="pi-ster klein" aria-hidden="true" style={v({ top: '78%', left: '88%', '--wacht': '1.7s' })} />
                <p className="pi-merk">
                    <img src="/draad-logo-licht.svg" alt="Draad" />
                    <span>Testsuite</span>
                </p>
                <div>
                    <p className="pi-display">
                        {(
                            [
                                ['Is', 0],
                                ['het', 1],
                                ['een', 2],
                                ['topsite?', 3.5, true],
                            ] as [string, number, boolean?][]
                        ).map(([w, i, rood]) => (
                            <span key={w}>
                                <span className="pi-woord" style={v({ '--i': i })}>
                                    {rood ? <strong>{w}</strong> : w}
                                </span>{' '}
                            </span>
                        ))}
                    </p>
                    <ul className="pi-lijst">
                        {LIJST.map((t, i) => (
                            <li key={t} style={v({ '--i': i })}>
                                {t}
                            </li>
                        ))}
                    </ul>
                </div>
                <p className="pi-voet">Draad Internetprojecten · Testsuite</p>
            </aside>

            <main className="pi-rechts">
                <section className="pi-staat">
                    <h1 className="pi-kop">
                        <strong>Inloggen</strong> bij de Testsuite
                    </h1>
                    <p>Met je Draad-account, via Studio.</p>
                    {error && (
                        <p className="pi-alert" role="alert">
                            {error}
                        </p>
                    )}
                    {/* Gewone link, geen Inertia: Studio is een andere site. */}
                    <a className="pi-knop" href="/login/studio">
                        Doorgaan met Studio
                        <svg className="pi-pijl" viewBox="0 0 22 14" aria-hidden="true">
                            <path d="M1 7h19M14 1l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    </a>
                    <p className="pi-hint">Je logt in op studio.draad.nl en komt daarna vanzelf hier terug.</p>
                </section>
                <p className="pi-hulp">
                    Lukt het niet? Mail <a href="mailto:support@draad.nu">support@draad.nu</a>
                </p>
            </main>
        </div>
    );
}
