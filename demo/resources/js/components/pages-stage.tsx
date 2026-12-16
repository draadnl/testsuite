import { useCallback, useEffect, useRef, useState } from 'react';
import { path } from '@/components/testsuite';

const pad = (u: string) => path(u).replace(/(.)\/$/, '$1');

type Sev = 'kritiek' | 'hoog' | 'middel' | 'laag';
type Page = { url: string; title?: string; status?: number; shot?: string; browsers?: string[]; design?: string };
const BROWSERS = [['chrome', 'Chrome'], ['ff', 'Firefox'], ['wk', 'Safari']] as const;
type F = { sev: Sev; st: string; title?: string; theme?: string; fix?: string | null; pages: { url: string | null; detail?: string | null }[] };

const ORDER: Sev[] = ['kritiek', 'hoog', 'middel', 'laag'];
const two = (n: number) => String(n).padStart(2, '0');

/** Geteste pagina's: lijst links, lichtbak rechts, groot bekijken in een dialoog. */
type Voor = { host: string; base: string; shots: Record<string, string> };

export default function PagesStage({ pages, findings, shotBase, withShots, voor, names = {} }: { pages: Page[]; findings: F[]; shotBase: string; withShots: boolean; voor?: Voor; names?: Record<string, string> }) {
    const [side, setSide] = useState<'na' | 'voor' | 'ontwerp'>('na');
    const [br, setBr] = useState<string>('chrome');
    const [cur, setCur] = useState(0);
    const [w, setW] = useState<375 | 1440>(1440);
    const dlg = useRef<HTMLDialogElement>(null);
    const body = useRef<HTMLDivElement>(null);
    const page = pages[cur];
    const voorShot = (p: Page) => voor?.shots[pad(p.url)];
    const isVoor = side === 'voor' && !!page && !!voorShot(page);
    const isDesign = side === 'ontwerp' && !!page?.design;
    const src = (p: Page, width: number) =>
        side === 'voor' && voorShot(p)
            ? `${voor!.base}/${voorShot(p)}-${width}.jpg`
            : side === 'ontwerp' && p.design
            ? `${shotBase}/${p.shot}-ontwerp-${width}.jpg`
            : `${shotBase}/${p.shot}${br !== 'chrome' && p.browsers?.includes(br) ? '-' + br : ''}-${width}.jpg`;
    // Chrome, Firefox of Safari (WebKit): alleen als de runner die screenshots heeft gemaakt.
    const brToggle = !!page?.browsers?.length && !isVoor && !isDesign && (
        <div className="seg" role="group" aria-label="Browser">
            {BROWSERS.map(([k, n]) => (
                <button key={k} type="button" aria-pressed={br === k} onClick={() => setBr(k)} disabled={k !== 'chrome' && !page.browsers!.includes(k)}>
                    {n}
                </button>
            ))}
        </div>
    );
    // Wisselen tussen voor en na; zelfde pagina, zelfde scrollpositie, dus verschillen springen eruit.
    // Voor/Na bij een voor-en-na-test, Ontwerp/Site als er een ontwerp is vergeleken.
    const hasDesign = pages.some((p) => p.design);
    const sides = [...(voor ? [['voor', 'Voor']] : []), ...(hasDesign ? [['ontwerp', 'Ontwerp']] : []), ['na', voor ? 'Na' : 'Site']] as ['voor' | 'ontwerp' | 'na', string][];
    const toggle = sides.length > 1 && (
        <div className="seg" role="group" aria-label={hasDesign ? 'Ontwerp of site' : 'Voor of na'}>
            {sides.map(([x, n]) => (
                <button key={x} type="button" aria-pressed={side === x} onClick={() => setSide(x)} disabled={!!page && ((x === 'voor' && !voorShot(page)) || (x === 'ontwerp' && !page.design))}>
                    {n}
                </button>
            ))}
        </div>
    );
    const onPage = (u: string) => findings.filter((f) => f.st !== 'opgelost' && f.pages.some((p) => p.url === u)).sort((a, b) => ORDER.indexOf(a.sev) - ORDER.indexOf(b.sev));

    const go = useCallback((d: number) => setCur((c) => (c + d + pages.length) % pages.length), [pages.length]);
    const open = (i: number, width: 375 | 1440 = 1440) => {
        setCur(i);
        setW(width);
        dlg.current?.showModal();
    };

    useEffect(() => {
        body.current?.scrollTo({ top: 0 });
    }, [cur, w]);

    useEffect(() => {
        const d = dlg.current;
        const key = (e: KeyboardEvent) => {
            if (!d?.open) return;
            if (e.key === 'ArrowRight') go(1);
            if (e.key === 'ArrowLeft') go(-1);
        };
        window.addEventListener('keydown', key);

        return () => window.removeEventListener('keydown', key);
    }, [go]);

    if (!page) return null;
    const fs = onPage(page.url);

    return (
        <section className="pg-sec">
            <div className="pg-head">
                <div>
                    <span className="kicker">Geteste pagina's</span>
                    <h2>
                        {pages.length} pagina{pages.length === 1 ? '' : "'s"} <em className="r">in beeld</em>
                    </h2>
                </div>
                {withShots && <p className="small">Kies een pagina. {voor && <>Met Voor en Na rechtsboven wissel je tussen {voor.host} en de nieuwe versie. </>}{hasDesign && <>Met Ontwerp en Site rechtsboven leg je het ontwerp naast de gebouwde pagina. </>}Klik op het scherm om hem over de volle hoogte te bekijken. Pijltjestoetsen bladeren.</p>}
            </div>

            <div className={'pg-split' + (withShots ? '' : ' no-shots')}>
                <ol className="pg-list">
                    {pages.map((p, i) => {
                        const f = onPage(p.url);

                        return (
                            <li key={p.url}>
                                <button type="button" aria-current={i === cur} onClick={() => setCur(i)} onDoubleClick={() => withShots && open(i)}>
                                    <span className="pg-n">{two(i + 1)}</span>
                                    <span className="pg-meta">
                                        <b>{path(p.url)}</b>
                                        <span>{p.title || p.url}</span>
                                    </span>
                                    <span className="pg-f" aria-label={f.length ? `${f.length} bevindingen` : 'Geen bevindingen'}>
                                        {f.length ? f.slice(0, 6).map((x, j) => <i key={j} className={'sev ' + x.sev} />) : <em>In orde</em>}
                                        {f.length > 6 && <small>+{f.length - 6}</small>}
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ol>

                {withShots && (
                    <div className="stage">
                        <div className="stage-top">
                            <span className="stage-n">{two(cur + 1)}</span>
                            <a href={isDesign ? page.design : isVoor ? `https://${voor!.host}${pad(page.url)}` : page.url} target="_blank" rel="noreferrer" className="stage-url">
                                {isDesign ? 'Ontwerp: ' + page.design!.replace(/^https?:\/\//, '') : isVoor ? `${voor!.host}${pad(page.url)}` : page.url} <span aria-hidden="true">↗</span>
                            </a>
                            {brToggle}
                            {toggle}
                        </div>
                        <div className={'stage-devices' + (isVoor || isDesign ? ' is-voor' : '')} key={page.url + side + br}>
                            <button type="button" className="dev desk" onClick={() => open(cur, 1440)} aria-label={`${path(page.url)} op 1440 pixels groot bekijken`}>
                                <span className="chrome" aria-hidden="true">
                                    <i />
                                    <i />
                                    <i />
                                    <span>{path(page.url)}</span>
                                </span>
                                <span className="shot">
                                    <img src={src(page, 1440)} alt="" />
                                </span>
                                <span className="dev-lbl">1440</span>
                            </button>
                            <button type="button" className="dev phone" onClick={() => open(cur, 375)} aria-label={`${path(page.url)} op 375 pixels groot bekijken`}>
                                <span className="shot">
                                    <img src={src(page, 375)} alt="" />
                                </span>
                                <span className="dev-lbl">375</span>
                            </button>
                        </div>
                        <div className="stage-foot">
                            <span className="stage-f">
                                {fs.length ? (
                                    <>
                                        {fs.length} bevinding{fs.length === 1 ? '' : 'en'} op deze pagina
                                    </>
                                ) : (
                                    'Geen bevindingen op deze pagina'
                                )}
                            </span>
                            <span className="stage-nav">
                                <button type="button" onClick={() => go(-1)} aria-label="Vorige pagina">
                                    ←
                                </button>
                                <button type="button" onClick={() => go(1)} aria-label="Volgende pagina">
                                    →
                                </button>
                                <button type="button" className="stage-big" onClick={() => open(cur, w)}>
                                    Bekijk groot
                                </button>
                            </span>
                        </div>
                        {fs.length > 0 && (
                            <ul className="stage-list" aria-label={`Bevindingen op ${path(page.url)}`}>
                                {fs.map((f, i) => {
                                    const detail = f.pages.find((p) => p.url === page.url)?.detail;

                                    return (
                                        <li key={i}>
                                            <i className={'sev ' + f.sev} aria-hidden="true" />
                                            <span>
                                                <b>{f.title}</b>
                                                <small>
                                                    {[names[f.theme ?? ''] ?? f.theme, f.sev, detail].filter(Boolean).join(' · ')}
                                                </small>
                                                {f.fix && !f.fix.startsWith('http') && <small className="stage-fix">{f.fix}</small>}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                )}
            </div>

            <dialog ref={dlg} className="lb" aria-label={`${path(page.url)} groot`} onClick={(e) => e.target === dlg.current && dlg.current.close()}>
                <div className="lb-bar">
                    <span className="lb-n">
                        {two(cur + 1)}
                        <small>/{two(pages.length)}</small>
                    </span>
                    <span className="lb-title">
                        <b>{path(page.url)}</b>
                        <span>{page.title}</span>
                    </span>
                    {brToggle}
                    {toggle}
                    <div className="seg" role="group" aria-label="Breedte">
                        {([375, 1440] as const).map((x) => (
                            <button key={x} type="button" aria-pressed={w === x} onClick={() => setW(x)}>
                                {x} px
                            </button>
                        ))}
                    </div>
                    <span className="stage-nav">
                        <button type="button" onClick={() => go(-1)} aria-label="Vorige pagina">
                            ←
                        </button>
                        <button type="button" onClick={() => go(1)} aria-label="Volgende pagina">
                            →
                        </button>
                    </span>
                    <button type="button" className="lb-x" onClick={() => dlg.current?.close()} aria-label="Sluiten">
                        <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><path d="M2 2l10 10M12 2 2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                    </button>
                </div>
                <div className="lb-body" ref={body}>
                    <img key={page.url + w + side + br} className={'lb-img w' + w} src={src(page, w)} alt={`${path(page.url)} op ${w} pixels, volledige pagina`} />
                </div>
            </dialog>
        </section>
    );
}
