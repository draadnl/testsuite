import { Head, Link, router, usePoll } from "@inertiajs/react";
import { useEffect, useRef, useState } from "react";
import PagesStage from "@/components/pages-stage";
import {
    Kopieer,
    Counter,
    day,
    Dots,
    host,
    label,
    LIGHT,
    longDay,
    path,
    Pijl,
    time,
    TYPE,
    themesLabel,
    type Theme,
} from "@/components/testsuite";

type Sev = "kritiek" | "hoog" | "middel" | "laag";
type Lh = {
    score: number;
    lcp: number;
    cls: number;
    tbt: number;
    fcp: number;
    weight: number;
};
type St = "nieuw" | "open" | "opgelost";
type Finding = {
    theme: string;
    id: string;
    title: string;
    sev: Sev;
    fix: string | null;
    uitleg?: string;
    st: St;
    site?: boolean; // check voor de hele site (https, headers, links)
    pages: { url: string | null; detail: string | null; vink?: Vink }[];
};
// Afgevinkt in de werklijst. oud = afgevinkt vóór deze test, en toch weer gevonden.
type Vink = { door: string | null; op: string; oud: boolean };
const isDone = (p: { vink?: Vink }) => !!p.vink && !p.vink.oud;
type Result = {
    total: number | null;
    capped: boolean;
    blocking: number;
    themes: Record<string, number | null>;
    findings: Finding[];
    checked: number;
    found?: number;
    skipped?: string[];
    design?: { url: string; pairs: number; unpaired: string[] } | null;
    lighthouse: (Lh & { mobile?: Lh; desktop?: Lh }) | null;
};
type Run = {
    id: number;
    url: string;
    voor_url: string | null;
    door: string | null;
    design_url: string | null;
    type: string;
    themes: string[];
    status: "wachtrij" | "bezig" | "klaar" | "mislukt" | "gestopt";
    phase: string | null;
    pages:
        | {
              url: string;
              state?: string;
              title?: string;
              shot?: string;
              browsers?: string[];
              design?: string;
              ontwerp?: number | false;
          }[]
        | null;
    log?: [string, string][] | null;
    score: number | null;
    result: Result | null;
    error: string | null;
    noindex: boolean;
    created_at: string;
    finished_at?: string | null;
    mijn?: boolean; // zelf gestart: alleen dan een melding
};
type Earlier = {
    id: number;
    url: string;
    type: string;
    themes: string[];
    status: string;
    score: number | null;
    created_at: string;
};
type Uitz = {
    id: number;
    theme: string;
    check_id: string;
    title: string;
    path: string | null;
    reden: string | null;
    created_at: string;
};
type Spel = {
    word: string;
    suggest: string[];
    pages: { url: string; zin: string }[];
};
type Voor = {
    url: string;
    score: number | null;
    themes: Record<string, number | null>;
    pages: number;
    shots: Record<string, string>;
};
type Props = {
    run: Run;
    themes: Theme[];
    shotBase: string;
    previous: { id: number; score: number | null; created_at: string } | null;
    voor: Voor | null;
    history: [number | null, string][];
    earlier: Earlier[];
    uitzonderingen: Uitz[];
    spelling: Spel[];
};

const W: Record<Sev, number> = { kritiek: 10, hoog: 5, middel: 2, laag: 1 };
const SEV: Record<Sev, string> = {
    kritiek: "Kritiek",
    hoog: "Hoog",
    middel: "Middel",
    laag: "Laag",
};
const STN: Record<St, string> = {
    nieuw: "Nieuw",
    open: "Nog open",
    opgelost: "Opgelost",
};

export default function RunPage(props: Props) {
    const { run } = props;
    const running = run.status === "wachtrij" || run.status === "bezig";
    // keepAlive: ook doorverversen als het tabblad op de achtergrond staat.
    const { stop } = usePoll(
        1500,
        { only: ["run", "previous", "voor", "history"] },
        { autoStart: running, keepAlive: true },
    );
    const was = useRef(running);
    useEffect(() => {
        if (was.current && !running) {
            // Net klaar: alles opnieuw laden (werklijst, eerdere tests, spelling), en een melding als je ergens anders zit.
            router.reload();
            if (
                run.mijn &&
                "Notification" in window &&
                Notification.permission === "granted" &&
                (document.hidden || !document.hasFocus())
            ) {
                const ok = run.status === "klaar";
                const n = new Notification(
                    ok
                        ? `Test klaar: ${host(run.url)}`
                        : `Test ${run.status}: ${host(run.url)}`,
                    {
                        body: ok
                            ? run.score != null
                                ? `Score ${run.score}. Klik om het rapport te openen.`
                                : "Klik om het rapport te openen."
                            : (run.error ?? ""),
                        icon: "/favicon.svg",
                        tag: `test-${run.id}`,
                    },
                );
                n.onclick = () => {
                    window.focus();
                    n.close();
                };
            }
        }
        if (!running) stop();
        was.current = running;
    }, [running, stop]);

    return (
        <section className="view">
            <Head title={host(run.url)} />
            {running && <Busy {...props} />}
            {(run.status === "mislukt" || run.status === "gestopt") && (
                <div className="doek" style={{ display: "grid", gap: "1rem" }}>
                    <span
                        className="kicker"
                        style={{ color: "var(--on-dark-muted)" }}
                    >
                        {TYPE[run.type]} · {host(run.url)}
                    </span>
                    <h2>
                        De test is{" "}
                        <em className="r">
                            {run.status === "gestopt" ? "gestopt." : "mislukt."}
                        </em>
                    </h2>
                    {run.status === "gestopt" ? (
                        <p style={{ color: "var(--on-dark-muted)" }}>
                            {run.error} Start hem opnieuw, of pas eerst de
                            instellingen aan.
                        </p>
                    ) : (
                        <pre
                            style={{
                                whiteSpace: "pre-wrap",
                                fontSize: ".85rem",
                                margin: 0,
                            }}
                        >
                            {run.error}
                        </pre>
                    )}
                    <div>
                        <button
                            type="button"
                            className="btn btn-accent"
                            onClick={() =>
                                router.post(`/tests/${run.id}/opnieuw`)
                            }
                        >
                            Opnieuw uitvoeren <Pijl />
                        </button>{" "}
                        <Link className="btn btn-line" href={`/?van=${run.id}`}>
                            Instellingen aanpassen
                        </Link>{" "}
                        <Verwijder id={run.id} className="btn btn-line" />
                    </div>
                </div>
            )}
            {run.status === "klaar" && run.result && (
                <Report {...props} result={run.result} />
            )}
        </section>
    );
}

/** Test afbreken, na bevestiging. De runner stopt binnen een paar seconden; daarna kun je hem aangepast opnieuw starten. */
/** Desktopmelding als de test klaar is. Toestemming vragen mag alleen na een klik; werkt zolang dit tabblad open is. */
function Melding() {
    const kan = typeof window !== "undefined" && "Notification" in window;
    const [perm, setPerm] = useState(kan ? Notification.permission : "denied");
    if (!kan) return null;
    if (perm === "granted")
        return (
            <span className="rh-melding">
                Je krijgt een melding als hij klaar is. Laat dit tabblad open.
            </span>
        );
    if (perm === "denied")
        return (
            <span className="rh-melding">
                Meldingen staan uit in je browser.
            </span>
        );
    return (
        <button
            type="button"
            className="rh-stop"
            onClick={() => Notification.requestPermission().then(setPerm)}
        >
            Meld mij als hij klaar is
        </button>
    );
}

function Stoppen({ id, queued }: { id: number; queued: boolean }) {
    const ref = useRef<HTMLDialogElement>(null);
    const [busy, setBusy] = useState(false);

    return (
        <>
            <button
                type="button"
                className="rh-stop"
                onClick={() => ref.current?.showModal()}
            >
                Test stoppen
            </button>
            <dialog
                ref={ref}
                className="modal"
                aria-labelledby={`stop-${id}`}
                onClick={(e) => e.target === ref.current && ref.current.close()}
            >
                <h2 id={`stop-${id}`}>Test stoppen?</h2>
                <p>
                    {queued
                        ? "De test is nog niet begonnen en gaat niet meer van start."
                        : "Wat al gemeten is, gaat verloren. Je kunt daarna dezelfde test opnieuw starten, of de instellingen aanpassen."}
                </p>
                <div className="modal-actions">
                    <button
                        type="button"
                        className="btn btn-line"
                        onClick={() => ref.current?.close()}
                        autoFocus
                    >
                        Doorgaan met de test
                    </button>
                    <button
                        type="button"
                        className="btn btn-accent"
                        disabled={busy}
                        onClick={() => (
                            setBusy(true),
                            router.post(
                                `/tests/${id}/stop`,
                                {},
                                {
                                    onFinish: () => (
                                        setBusy(false),
                                        ref.current?.close()
                                    ),
                                },
                            )
                        )}
                    >
                        {busy ? "Bezig…" : "Ja, stop de test"}
                    </button>
                </div>
            </dialog>
        </>
    );
}

/** Verwijderen via een eigen dialoog (native <dialog>: focus blijft erin, Esc sluit). */
function Verwijder({
    id,
    className = "btn btn-line btn-sm",
}: {
    id: number;
    className?: string;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    const [busy, setBusy] = useState(false);

    return (
        <>
            <button
                type="button"
                className={className}
                onClick={() => ref.current?.showModal()}
            >
                Verwijderen
            </button>
            <dialog
                ref={ref}
                className="modal"
                aria-labelledby={`del-${id}`}
                onClick={(e) => e.target === ref.current && ref.current.close()}
            >
                <h2 id={`del-${id}`}>Test verwijderen?</h2>
                <p>
                    De test, het rapport en alle screenshots worden verwijderd.
                    Dit kun je niet ongedaan maken.
                </p>
                <div className="modal-actions">
                    <button
                        type="button"
                        className="btn btn-line"
                        onClick={() => ref.current?.close()}
                        autoFocus
                    >
                        Annuleren
                    </button>
                    <button
                        type="button"
                        className="btn btn-accent"
                        disabled={busy}
                        onClick={() => (
                            setBusy(true),
                            router.delete(`/tests/${id}`, {
                                onFinish: () => setBusy(false),
                            })
                        )}
                    >
                        {busy ? "Bezig…" : "Ja, verwijder"}
                    </button>
                </div>
            </dialog>
        </>
    );
}

/* ---------- BEZIG ---------- */
function Busy({ run, themes }: Props) {
    const pages = run.pages ?? [];
    const N = pages.length;
    const queued = run.status === "wachtrij";
    const withBr = run.themes.includes("schermen");
    const withLh = run.themes.includes("snelheid");
    const withDesign = !!run.design_url;
    // Fase-sleutels van de runner: "meten", "browsers:Safari 3/10:13/20", "ontwerp:pagina 2 van 9".
    const [phase, label] = (run.phase ?? "kiezen").split(":");
    const [brName, brRow] = [
        label?.split(" ")[0],
        Number(label?.split(" ")[1]?.split("/")[0] ?? 0) - 1,
    ];
    const [dAt, dOf] =
        phase === "ontwerp" && label
            ? label.match(/\d+/g)!.map(Number)
            : [0, 0];
    const chromeDone = pages.filter((p) => p.state === "klaar").length;

    // Stappen in de balk, elk zo breed als hij ongeveer duurt. Niet gekozen = niet in de balk.
    const STEPS = [
        {
            k: "prep",
            n: "Voorbereiden",
            w: 2,
            on: true,
            ph: ["kiezen", "site"],
        },
        {
            k: "chrome",
            n: "Chrome",
            w: 3 * Math.max(N, 1),
            on: true,
            ph: ["meten"],
        },
        // Firefox en Safari: korte controle per pagina, elk ongeveer half zo lang als Chrome.
        {
            k: "ff",
            n: "Firefox",
            w: 1.5 * Math.max(N, 1),
            on: withBr,
            ph: ["browsers:Firefox", "browsers"],
        },
        {
            k: "wk",
            n: "Safari",
            w: 1.5 * Math.max(N, 1),
            on: withBr,
            ph: ["browsers:Safari"],
        },
        {
            k: "ontwerp",
            n: "Ontwerp",
            w: 2 * Math.min(Math.max(N, 1), 12),
            on: withDesign,
            ph: ["ontwerp"],
        },
        { k: "lh", n: "Lighthouse", w: 8, on: withLh, ph: ["lighthouse"] },
        { k: "rapport", n: "Rapport", w: 1, on: true, ph: ["score"] },
    ];
    const steps = STEPS.filter((s) => s.on);
    const skipped = STEPS.filter((s) => !s.on).map((s) => s.n);
    const phKey = phase === "browsers" && brName ? `browsers:${brName}` : phase;
    const cur = queued ? -1 : steps.findIndex((s) => s.ph.includes(phKey));
    // Hoe ver de huidige stap is, van 0 tot 1.
    const within =
        phase === "site"
            ? 0.5
            : phase === "meten"
              ? chromeDone / Math.max(N, 1)
              : phase === "browsers" && brName
                ? brRow / Math.max(N, 1)
                : phase === "ontwerp" && dOf
                  ? (dAt - 1) / dOf
                  : 0;
    const total = steps.reduce((a, s) => a + s.w, 0);
    const fillOf = (i: number) =>
        cur < 0 || i > cur ? 0 : i < cur ? 1 : within;
    const pct = Math.min(
        99,
        Math.floor(
            (100 * steps.reduce((a, s, i) => a + s.w * fillOf(i), 0)) / total,
        ),
    );

    // Tijd: start = eerste logregel (niet het moment van in de rij zetten). Schatting zodra er genoeg gemeten is.
    const log = run.log ?? [];
    const start = new Date(log[0]?.[0] ?? run.created_at).getTime();
    const mins = Math.max(0, Math.round((Date.now() - start) / 60000));
    const left =
        pct >= 8 && mins >= 1
            ? Math.max(1, Math.round((mins * (100 - pct)) / pct))
            : null;

    // Per pagina een kolom per browser (en ontwerp): klaar, bezig, wacht of n.v.t.
    type Cell = "d" | "b" | "" | "na";
    const stepAt = (k: string) => steps.findIndex((s) => s.k === k);
    const cellsOf = (p: (typeof pages)[number], i: number): Cell[] => {
        const after = (k: string) => cur > stepAt(k);
        const now = (k: string) => cur === stepAt(k);
        const row = (n: number, at: number): Cell =>
            n < at ? "d" : n === at ? "b" : "";
        const c: Cell[] = [
            after("chrome")
                ? "d"
                : now("chrome")
                  ? p.state === "klaar"
                      ? "d"
                      : p.state === "bezig"
                        ? "b"
                        : ""
                  : "",
        ];
        if (withBr) {
            c.push(
                after("ff") ? "d" : now("ff") && brName ? row(i, brRow) : "",
            );
            c.push(
                after("wk") ? "d" : now("wk") && brName ? row(i, brRow) : "",
            );
        }
        if (withDesign)
            c.push(
                p.ontwerp === false
                    ? "na"
                    : after("ontwerp")
                      ? "d"
                      : now("ontwerp") && typeof p.ontwerp === "number"
                        ? row(p.ontwerp, dAt - 1)
                        : "",
            );
        return c;
    };
    const rows = pages.map(cellsOf);
    const full = rows.filter((r) =>
        r.every((x) => x === "d" || x === "na"),
    ).length;

    // De kop: wat de suite op dit moment doet.
    const busyRow = pages.findIndex((p) => p.state === "bezig");
    const designRow = pages.findIndex((p) => p.ontwerp === dAt - 1);
    const [head, sub] = queued
        ? ["In de rij", ""]
        : phase === "kiezen"
          ? [
                "Pagina's zoeken op de site",
                run.type === "volledig"
                    ? "Menu en sitemap lezen"
                    : "Links op de homepage",
            ]
          : phase === "site"
            ? ["Site-checks", "HTTPS, headers, robots.txt en sitemap"]
            : phase === "meten" && busyRow >= 0
              ? [
                    `Chrome meet pagina ${busyRow + 1} van ${N}`,
                    `${path(pages[busyRow].url)} · ${run.themes.length === 1 ? "1 thema" : `alle ${run.themes.filter((t) => t !== "ontwerp").length} thema's`}`,
                ]
              : phase === "browsers" && brName && pages[brRow]
                ? [
                      `${brName} meet pagina ${brRow + 1} van ${N}`,
                      `${path(pages[brRow].url)} · laadt hij, past hij op 375 pixels, geen fouten`,
                  ]
                : phase === "ontwerp" && dOf
                  ? [
                        `Ontwerp vergelijken, pagina ${dAt} van ${dOf}`,
                        designRow >= 0
                            ? `${path(pages[designRow].url)} naast het ontwerp`
                            : "",
                    ]
                  : phase === "lighthouse"
                    ? [
                          "Lighthouse meet de snelheid",
                          "Eerste pagina, mobiel en desktop",
                      ]
                    : phase === "score"
                      ? ["Score optellen en rapport maken", ""]
                      : ["De suite meet", ""];

    // "Zojuist": een logregel is klaar zodra de volgende begint.
    const what = (k: string) => {
        const [ph, l] = k.split(":");
        if (ph === "kiezen") return "Pagina's gekozen";
        if (ph === "site") return "Site-checks klaar";
        if (ph === "meten" && l != null && pages[+l])
            return `${path(pages[+l].url)} klaar in Chrome`;
        if (ph === "browsers" && l) {
            const [b, r] = l.split(" ");
            const p = pages[Number(r.split("/")[0]) - 1];
            return p ? `${path(p.url)} klaar in ${b}` : null;
        }
        if (ph === "ontwerp" && l) {
            const n = Number(l.match(/\d+/)![0]) - 1;
            const p = pages.find((x) => x.ontwerp === n);
            return p ? `${path(p.url)} naast het ontwerp gelegd` : null;
        }
        if (ph === "lighthouse") return "Lighthouse klaar";
        return null;
    };
    const recent = log
        .slice(0, -1)
        .map(([, k], i) => [log[i + 1][0], what(k)] as const)
        .filter((x): x is readonly [string, string] => !!x[1])
        .reverse()
        .slice(0, 5);
    const cols = [
        "Chrome",
        ...(withBr ? ["Firefox", "Safari"] : []),
        ...(withDesign ? ["Ontwerp"] : []),
    ];
    const CELL: Record<Cell, string> = {
        d: "klaar",
        b: "bezig",
        "": "wacht",
        na: "geen ontwerppagina",
    };

    return (
        <>
            <div className="doek run-hero">
                <div className="rh-top">
                    <div className="rh-now">
                        <span
                            className="kicker"
                            style={{ color: "var(--on-dark-muted)" }}
                        >
                            {TYPE[run.type]} ·{" "}
                            {run.voor_url
                                ? `${host(run.voor_url)} → ${host(run.url)}`
                                : host(run.url)}{" "}
                            · {themesLabel(run.themes, themes).toLowerCase()}
                            {run.voor_url &&
                                run.status === "bezig" &&
                                (pages[0] &&
                                host(pages[0].url) === host(run.url)
                                    ? " · ronde 2 van 2: na-adres"
                                    : " · ronde 1 van 2: voor-adres")}
                        </span>
                        <h2>{head}</h2>
                        <p className="rh-sub">{sub}</p>
                        <p className="small rh-meta">
                            {queued ? (
                                "Start zodra de vorige test klaar is. Blijft dit staan? Dan draait de wachtrij niet: php artisan queue:work"
                            ) : (
                                <>
                                    Stap{" "}
                                    <b>
                                        {cur + 1} van {steps.length}
                                    </b>{" "}
                                    · gestart om{" "}
                                    {time(new Date(start).toISOString())} (
                                    {mins} min geleden) ·{" "}
                                    {left ? (
                                        <b>nog ongeveer {left} min</b>
                                    ) : (
                                        "schatting volgt"
                                    )}
                                </>
                            )}
                        </p>
                    </div>
                    <div
                        className="pct"
                        role="progressbar"
                        aria-label="Voortgang"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={pct}
                    >
                        <Dots value={pct} px={9} />
                        <span
                            className="small"
                            style={{ color: "var(--on-dark-muted)" }}
                        >
                            procent klaar
                        </span>
                    </div>
                </div>
                <div className="rh-steps">
                    {steps.map((s, i) => {
                        const f = fillOf(i);
                        const st =
                            cur < 0
                                ? "wait"
                                : i < cur
                                  ? "done"
                                  : i === cur
                                    ? "busy"
                                    : "wait";
                        return (
                            <div
                                key={s.k}
                                className={"rh-step " + st}
                                style={{ flexGrow: s.w }}
                            >
                                <span className="rh-bar">
                                    <i
                                        style={{
                                            width: `${st === "busy" ? Math.max(f * 100, 4) : f * 100}%`,
                                        }}
                                    />
                                </span>
                                <span className="lbl">
                                    {s.n}
                                    <small>
                                        {st === "done"
                                            ? "Klaar"
                                            : st === "busy"
                                              ? "Nu"
                                              : "Wacht"}
                                    </small>
                                </span>
                            </div>
                        );
                    })}
                </div>
                <div className="rh-foot small">
                    <span>
                        Je kunt dit scherm sluiten. Het rapport verschijnt hier
                        vanzelf.{" "}
                        {skipped.length
                            ? `Overgeslagen: ${skipped.join(", ")}.`
                            : ""}
                    </span>
                    {run.mijn && <Melding />}
                    <Stoppen id={run.id} queued={queued} />
                </div>
            </div>

            <div className="rh-below">
                <div className="card rh-card">
                    <h3>
                        Pagina's{" "}
                        <span>
                            {N
                                ? `${full} van ${N} helemaal klaar`
                                : "worden gezocht"}
                        </span>
                    </h3>
                    <div className="tbl-wrap">
                        <table className="rh-tbl">
                            <thead>
                                <tr>
                                    <th>Pagina</th>
                                    {cols.map((c) => (
                                        <th key={c}>{c}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {pages.map((p, i) => (
                                    <tr
                                        key={p.url}
                                        className={
                                            rows[i].includes("b") ? "cur" : ""
                                        }
                                    >
                                        <td className="pg-url" title={p.url}>
                                            {path(p.url)}
                                        </td>
                                        {rows[i].map((x, j) => (
                                            <td key={j}>
                                                <i
                                                    className={"mk " + x}
                                                    role="img"
                                                    aria-label={`${cols[j]}: ${CELL[x]}`}
                                                />
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                                {!N && (
                                    <tr>
                                        <td
                                            colSpan={cols.length + 1}
                                            className="empty"
                                        >
                                            Pagina's worden gezocht…
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                    <div className="rh-legend">
                        <span>
                            <i className="mk d" />
                            Klaar
                        </span>
                        <span>
                            <i className="mk b" />
                            Bezig
                        </span>
                        <span>
                            <i className="mk" />
                            Wacht
                        </span>
                        {withDesign && (
                            <span>
                                <i className="mk na" />
                                Geen ontwerppagina
                            </span>
                        )}
                    </div>
                </div>
                <div className="card rh-card">
                    <h3>Zojuist</h3>
                    <ul className="rh-log">
                        {recent.map(([t, txt], i) => (
                            <li key={i}>
                                <time>{time(t)}</time>
                                <span>{txt}</span>
                            </li>
                        ))}
                        {!recent.length && (
                            <li className="empty">
                                Nog niets. De eerste regel verschijnt zodra een
                                stap klaar is.
                            </li>
                        )}
                    </ul>
                </div>
            </div>
        </>
    );
}

/* ---------- RAPPORT ---------- */
function Spark({ hist }: { hist: [number | null, string][] }) {
    const w = 300,
        h = 70,
        pad = 10,
        min = Math.min(60, ...hist.map((p) => p[0] ?? 100)),
        max = 100;
    const x = (i: number) => pad + (i * (w - 2 * pad)) / (hist.length - 1);
    const y = (v: number) =>
        h - pad - ((v - min) / (max - min)) * (h - 2 * pad - 12);
    const d = hist
        .map((p, i) => (i ? "L" : "M") + x(i) + " " + y(p[0] ?? 0))
        .join(" ");

    return (
        <svg className="spark" viewBox="0 0 300 70" aria-hidden="true">
            <line
                x1="0"
                x2={w}
                y1={y(90)}
                y2={y(90)}
                stroke="#faf4ef"
                strokeOpacity=".25"
                strokeDasharray="3 4"
            />
            <text
                x="0"
                y={y(90) - 4}
                fontSize="10"
                fill="#cbbfb6"
                fontFamily="Hanken Grotesk,sans-serif"
            >
                90
            </text>
            <path
                d={`${d} L${x(hist.length - 1)} ${h} L${x(0)} ${h} Z`}
                fill="#faf4ef"
                fillOpacity=".08"
            />
            <path
                d={d}
                fill="none"
                stroke="#faf4ef"
                strokeWidth="2.5"
                strokeLinejoin="round"
            />
            {hist.map((p, i) => {
                const last = i === hist.length - 1;

                return (
                    <g key={i}>
                        <circle
                            cx={x(i)}
                            cy={y(p[0] ?? 0)}
                            r={last ? 5 : 3}
                            fill={last ? "#e9bd3a" : "#faf4ef"}
                        />
                        <text
                            x={x(i)}
                            y={y(p[0] ?? 0) - 9}
                            textAnchor={
                                i === 0 ? "start" : last ? "end" : "middle"
                            }
                            fontSize="11"
                            fontWeight="700"
                            fill="#faf4ef"
                            fontFamily="Hanken Grotesk,sans-serif"
                        >
                            {p[0]}
                        </text>
                    </g>
                );
            })}
        </svg>
    );
}

function Report({
    run,
    result,
    themes,
    shotBase,
    previous,
    voor,
    history,
    earlier,
    uitzonderingen: alleUitz,
    spelling,
}: Props & { result: Result }) {
    // Woordenlijst (inhoud|spel:…) staat los van de uitgezonderde bevindingen.
    const woorden = alleUitz.filter((u) => u.theme === "inhoud");
    const uitzonderingen = alleUitz.filter((u) => u.theme !== "inhoud");
    const [q, setQ] = useState("");
    const [ti, setTi] = useState<string[]>([]);
    const [st, setSt] = useState<St | "">("");
    const [sev, setSev] = useState<Sev[]>([]);
    const [claude, setClaude] = useState(false);
    const [again, setAgain] = useState(false);
    // Uitzonderingen per bevinding gebundeld (één uitzondering op 3 pagina's = 3 rijen).
    // Links naar "Uitgezonderd" klappen de lijst eerst open.
    const openEx = () =>
        document
            .querySelector<HTMLDetailsElement>("#uitgezonderd")
            ?.setAttribute("open", "");
    const exGroups = Object.values(
        uitzonderingen.reduce<
            Record<
                string,
                {
                    key: string;
                    title: string;
                    theme: string;
                    paths: (string | null)[];
                    reden: string | null;
                    ids: number[];
                }
            >
        >((acc, u) => {
            const k = u.theme + "|" + u.check_id;
            acc[k] ??= {
                key: k,
                title: u.title,
                theme: u.theme,
                paths: [],
                reden: u.reden,
                ids: [],
            };
            acc[k].paths.push(u.path);
            acc[k].ids.push(u.id);

            return acc;
        }, {}),
    );
    // Score 100: één keer confetti per test per browser.
    useEffect(() => {
        if (
            run.score !== 100 ||
            matchMedia("(prefers-reduced-motion: reduce)").matches
        )
            return;
        const key = `confetti-${run.id}`;
        try {
            if (localStorage.getItem(key)) return;
            localStorage.setItem(key, "1");
        } catch {
            return;
        }
        confetti();
    }, [run.id, run.score]);
    const undo = (ids: number[]) =>
        router.delete(`/tests/${run.id}/uitzonderingen/${ids.join(",")}`, {
            preserveScroll: true,
        });
    const [toast, setToast] = useState<{
        title: string;
        key: string;
        after: number;
        msg?: string;
    } | null>(null);
    useEffect(() => {
        if (!toast) return;
        const t = setTimeout(() => setToast(null), 10000);

        return () => clearTimeout(t);
    }, [toast]);
    const maxId = Math.max(0, ...alleUitz.map((u) => u.id));
    const opLijst = (word: string) =>
        router.post(
            `/tests/${run.id}/uitzonderingen`,
            {
                theme: "inhoud",
                check_id: "spel:" + word,
                title: word,
                paths: [],
            },
            {
                preserveScroll: true,
                onSuccess: () =>
                    setToast({
                        title: word,
                        key: "inhoud|spel:" + word,
                        after: maxId,
                        msg: "staat op de woordenlijst.",
                    }),
            },
        );
    const toggle = <T,>(arr: T[], v: T) =>
        arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
    const clearAll = () => {
        setQ("");
        setTi([]);
        setSt("");
        setSev([]);
    };

    const name = (k: string) => themes.find((t) => t.key === k)?.name ?? k;
    const score = (k: string) => result.themes[k];
    const measured = themes.filter((t) => score(t.key) != null);
    // Ontwerp staat los naast het cijfer: geen "grootste winst", niet in het gemiddelde.
    const counted = measured.filter((t) => t.key !== "ontwerp");
    const low = [...counted].sort((a, b) => score(a.key)! - score(b.key)!)[0];
    const all = [...result.findings].sort(
        (a, b) =>
            +(a.st === "opgelost") - +(b.st === "opgelost") ||
            W[b.sev] - W[a.sev] ||
            (score(a.theme) ?? 100) - (score(b.theme) ?? 100),
    );
    const openF = (f: Finding) => f.st !== "opgelost";
    const list = all.filter(
        (f) =>
            (!ti.length || ti.includes(f.theme)) &&
            (!st || f.st === st) &&
            (!sev.length || sev.includes(f.sev)) &&
            (!q ||
                (
                    f.title +
                    " " +
                    (f.fix ?? "") +
                    " " +
                    f.pages.map((p) => p.url + " " + (p.detail ?? "")).join(" ")
                )
                    .toLowerCase()
                    .includes(q.toLowerCase())),
    );
    const open = list.filter(openF).length;
    const cnt = (s: St) => all.filter((f) => f.st === s).length;
    const total = result.total;
    const complete = total != null;
    const sevs = (["kritiek", "hoog", "middel", "laag"] as Sev[]).filter(
        (s) =>
            s !== "kritiek" || all.some((f) => f.sev === "kritiek" && openF(f)),
    );
    const active: [string, string, () => void][] = [
        ...ti.map((k): [string, string, () => void] => [
            "th:" + k,
            name(k),
            () => setTi(ti.filter((x) => x !== k)),
        ]),
        ...(st
            ? [["st", STN[st], () => setSt("")] as [string, string, () => void]]
            : []),
        ...sev.map((s): [string, string, () => void] => [
            "sev:" + s,
            SEV[s],
            () => setSev(sev.filter((x) => x !== s)),
        ]),
        ...(q
            ? [["q", `"${q}"`, () => setQ("")] as [string, string, () => void]]
            : []),
    ];
    const pageCount = run.pages?.length ?? 0;
    const lh = result.lighthouse;

    return (
        <>
            <div className="rhead">
                <div className="rmeta">
                    <p className="rh-kicker">
                        <b>{TYPE[run.type]}</b>
                        <span>{longDay(run.created_at)}</span>
                    </p>
                    {voor ? (
                        <>
                            <h1 className="vn-h1">
                                <span className="vn-side">
                                    <small>Voor</small>
                                    {host(voor.url)}
                                </span>
                                <span className="vn-arrow" aria-label="naar">
                                    →
                                </span>
                                <span className="vn-side">
                                    <small>Na</small>
                                    {host(run.url)}
                                </span>
                            </h1>
                            <p className="small">
                                Twee versies van dezelfde site, getest op
                                dezelfde {voor.pages} pagina's. Alles hieronder
                                gaat over de na-versie, met het verschil met
                                voor erbij.
                            </p>
                        </>
                    ) : (
                        <h1>{host(run.url)}</h1>
                    )}
                </div>
                <div className="actions">
                    <span className="seg-links">
                        <a
                            href={`/tests/${run.id}/rapport.pdf`}
                            title="Volledig rapport, met interne velden"
                        >
                            Pdf
                        </a>
                        <a
                            href={`/tests/${run.id}/rapport.pdf?klant=1`}
                            title="Zonder interne velden, om naar de klant te mailen"
                        >
                            Klant-pdf
                        </a>
                    </span>
                    <button
                        className="btn btn-line btn-sm"
                        type="button"
                        aria-expanded={claude}
                        onClick={() => setClaude(!claude)}
                    >
                        Loop door met Claude
                    </button>
                    {/* Hertest: zelfde adres, soort test, thema's en ontwerp. Het nieuwe rapport vergelijkt vanzelf met dit. */}
                    <button
                        className="btn btn-accent btn-sm"
                        type="button"
                        disabled={again}
                        onClick={() => (
                            setAgain(true),
                            router.post(
                                `/tests/${run.id}/opnieuw`,
                                {},
                                { onFinish: () => setAgain(false) },
                            )
                        )}
                    >
                        {again ? "Bezig…" : "Hertest"} <Pijl />
                    </button>
                </div>
                <div className="rp-foot">
                    <dl className="rh-facts">
                        <div>
                            <dt>Pagina's</dt>
                            <dd className="num">{pageCount}</dd>
                        </div>
                        <div>
                            <dt>Thema's</dt>
                            <dd>{themesLabel(run.themes, themes)}</dd>
                        </div>
                        <div>
                            <dt>Gestart</dt>
                            <dd className="num">
                                {time(run.created_at)}
                                {run.finished_at &&
                                    ` · ${Math.max(1, Math.round((+new Date(run.finished_at) - +new Date(run.created_at)) / 60000))} min`}
                            </dd>
                        </div>
                        {run.door && (
                            <div>
                                <dt>Door</dt>
                                <dd>{run.door}</dd>
                            </div>
                        )}
                        {run.design_url && (
                            <div>
                                <dt>Ontwerp</dt>
                                <dd>
                                    {/* Alleen het pad: "studio-plopbol/website/v2", de rest staat in de tooltip. */}
                                    <a
                                        href={run.design_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        title={run.design_url}
                                    >
                                        {path(run.design_url)
                                            .replace(/\/(index\.html?)?$/, "")
                                            .replace(/^\//, "") ||
                                            host(run.design_url)}{" "}
                                        ↗
                                    </a>
                                </dd>
                            </div>
                        )}
                    </dl>
                    <span className="rp-links">
                        <Link className="rh-del" href={`/?van=${run.id}`}>
                            Hertest met andere instellingen
                        </Link>
                        <Verwijder id={run.id} className="rh-del" />
                    </span>
                </div>
            </div>

            {claude && (
                <div className="claude-panel">
                    <b>Los de werklijst op met Claude</b>
                    <p className="small">
                        Open Claude Code in de code van deze site en plak dit.
                        Claude leest de werklijst, past de code aan en vinkt per
                        pagina af wat hij oploste. Na de deploy start hij een
                        hertest; die bepaalt wat echt is opgelost. Het cijfer
                        verandert Claude nooit.
                    </p>
                    <Kopieer
                        text={`Haal met de testsuite de werklijst van test ${run.id} (${host(run.url)}) op, los de bevindingen op in deze code en vink af wat je hebt opgelost. Start een hertest als ik zeg dat het live staat.`}
                    />
                    <p className="small">
                        Nog niet gekoppeld? Op de{" "}
                        <Link href="/">startpagina</Link> staat hoe.
                    </p>
                </div>
            )}

            <div className="a-grid">
                <div className="doek a-score">
                    <span
                        className="kicker"
                        style={{ color: "var(--on-dark-muted)" }}
                    >
                        Score
                    </span>
                    <div className="a-big">
                        <span
                            role="img"
                            aria-label={
                                complete
                                    ? `Score ${total} van 100`
                                    : "Geen totaalscore"
                            }
                        >
                            <Counter
                                value={complete ? total : null}
                                px={8}
                                tone="glass"
                            />
                        </span>
                        <div className="score-label">
                            <strong>
                                {complete ? label(total) : "Themascore"}
                            </strong>
                            <span>
                                {!complete
                                    ? "Kies alle thema's voor een totaal"
                                    : run.themes.length === 1
                                      ? `Alleen ${name(run.themes[0])} · van 100`
                                      : "van 100 · topsite vanaf 90"}
                            </span>
                        </div>
                    </div>
                    {voor ? (
                        <div className="vn-scores">
                            <div>
                                <span>Voor · {host(voor.url)}</span>
                                <Counter
                                    value={voor.score}
                                    px={4}
                                    tone="glass"
                                />
                            </div>
                            <span className="vn-arrow" aria-hidden>
                                →
                            </span>
                            <div>
                                <span>Na · {host(run.url)}</span>
                                <Counter
                                    value={complete ? total : null}
                                    px={4}
                                    tone="glass"
                                />
                            </div>
                            {complete && voor.score != null && (
                                <b
                                    className={
                                        total! > voor.score
                                            ? "up"
                                            : total! < voor.score
                                              ? "down"
                                              : ""
                                    }
                                >
                                    {total! > voor.score
                                        ? `+${total! - voor.score}`
                                        : total! < voor.score
                                          ? `−${voor.score - total!}`
                                          : "gelijk"}
                                </b>
                            )}
                        </div>
                    ) : complete && history.length > 1 ? (
                        <div className="a-trend">
                            <div className="a-trend-h">
                                <span>Laatste {history.length} tests</span>
                                {previous?.score != null && (
                                    <span>
                                        <b>
                                            {total! - previous.score >= 0
                                                ? "+"
                                                : ""}
                                            {total! - previous.score}
                                        </b>{" "}
                                        t.o.v. {day(previous.created_at)}
                                    </span>
                                )}
                            </div>
                            <Spark hist={history} />
                        </div>
                    ) : (
                        <p className="a-note">
                            Eerste {TYPE[run.type].toLowerCase()} op dit adres.
                            Bij een hertest zie je hier de trend.
                        </p>
                    )}
                    <p className="a-note">
                        {!complete
                            ? ""
                            : counted.length === 1
                              ? `Alleen ${counted[0].name} getest. `
                              : `Gemiddelde van ${counted.length} thema's, die allemaal even zwaar wegen. `}
                        {score("ontwerp") != null &&
                            "Ontwerp staat er los naast en telt niet mee. "}
                        {result.capped
                            ? `${result.blocking} blokkerende fouten, daarom maximaal 69.`
                            : result.blocking
                              ? `${result.blocking} blokkerende fout${result.blocking > 1 ? "en" : ""}.`
                              : "Geen blokkerende fouten."}
                    </p>
                </div>

                <div className={"a-themes" + (ti.length ? " has-sel" : "")}>
                    {themes.map((t) => {
                        const s = score(t.key);
                        const isLow =
                            t === low && counted.length > 1 && s! < 100; // bij allemaal 100 is er niets te winnen
                        const apart = t.key === "ontwerp";
                        const fs = all.filter(
                            (f) => f.theme === t.key && openF(f),
                        );
                        if (s == null)
                            return (
                                <button
                                    key={t.key}
                                    className="ttile"
                                    type="button"
                                    disabled
                                    style={{ opacity: 0.5, cursor: "default" }}
                                >
                                    <span className="nm">{t.name}</span>
                                    <span className="row">
                                        <Counter
                                            value={null}
                                            px={3}
                                            tone="light"
                                            on={LIGHT.off}
                                        />
                                        <span className="pips">
                                            {t.key === "ontwerp"
                                                ? "Zonder ontwerp"
                                                : t.available
                                                  ? "Niet gekozen"
                                                  : "Komt later"}
                                        </span>
                                    </span>
                                    <span className="meter">
                                        <i style={{ width: 0 }} />
                                    </span>
                                </button>
                            );

                        return (
                            <button
                                key={t.key}
                                className={
                                    "ttile" +
                                    (isLow ? " low" : "") +
                                    (apart ? " apart" : "")
                                }
                                type="button"
                                aria-pressed={ti.includes(t.key)}
                                onClick={() => setTi(toggle(ti, t.key))}
                            >
                                {isLow && (
                                    <span className="win">Grootste winst</span>
                                )}
                                {apart && (
                                    <span className="win">Telt niet mee</span>
                                )}
                                <span className="nm">{t.name}</span>
                                <span className="row">
                                    <Counter
                                        value={s}
                                        px={3}
                                        tone={isLow ? "glass" : "light"}
                                    />
                                    <span className="pips">
                                        {fs.length
                                            ? fs.map((f, i) => (
                                                  <i
                                                      key={i}
                                                      className={"sev " + f.sev}
                                                  />
                                              ))
                                            : apart
                                              ? "Gelijk aan ontwerp"
                                              : "In orde"}
                                    </span>
                                </span>
                                <span className="meter">
                                    <i style={{ width: s + "%" }} />
                                </span>
                                {voor && (
                                    <VoorDelta
                                        was={voor.themes[t.key]}
                                        nu={s}
                                    />
                                )}
                            </button>
                        );
                    })}
                </div>

                <div className={"card a-work" + (all.length ? "" : " leeg")}>
                    <div className="work-h">
                        <h2>Werklijst</h2>
                        {!all.length ? (
                            <span className="small">
                                Niets te doen
                                {exGroups.length > 0 && (
                                    <>
                                        {" · "}
                                        <a
                                            href="#uitgezonderd"
                                            onClick={openEx}
                                        >
                                            {exGroups.length} uitgezonderd
                                        </a>
                                    </>
                                )}
                            </span>
                        ) : (
                            <span className="small">
                                {list.length} bevinding
                                {list.length === 1 ? "" : "en"}
                                {open !== list.length
                                    ? ` · ${open} nog te doen`
                                    : ""}
                                {(() => {
                                    const ps = list
                                        .filter(openF)
                                        .flatMap((f) => f.pages);
                                    const d = ps.filter(isDone).length;
                                    return d
                                        ? ` · ${d} van ${ps.length} pagina's afgevinkt`
                                        : "";
                                })()}
                                {exGroups.length > 0 && (
                                    <>
                                        {" · "}
                                        <a
                                            href="#uitgezonderd"
                                            onClick={openEx}
                                        >
                                            {exGroups.length} uitgezonderd
                                        </a>
                                    </>
                                )}
                                {list.length > 0 && (
                                    <>
                                        {" · "}
                                        <a
                                            href={`/tests/${run.id}/werklijst.csv`}
                                            download
                                        >
                                            Download als CSV
                                        </a>
                                    </>
                                )}
                            </span>
                        )}
                    </div>
                    {!all.length ? (
                        <p className="wl-leeg">
                            <span aria-hidden="true">✓</span> Geen bevindingen:
                            alles wat we testten is in orde.
                        </p>
                    ) : (
                        <>
                            <div className="wfilters">
                                <input
                                    type="search"
                                    placeholder="Zoek in bevindingen"
                                    aria-label="Zoek in bevindingen"
                                    autoComplete="off"
                                    value={q}
                                    onChange={(e) => setQ(e.target.value)}
                                />
                                <details className="msel">
                                    <summary>
                                        {!ti.length
                                            ? "Alle thema's"
                                            : ti.length === 1
                                              ? name(ti[0])
                                              : ti.length + " thema's"}
                                    </summary>
                                    <div
                                        className="msel-pop"
                                        role="group"
                                        aria-label="Thema's"
                                    >
                                        {measured.map((t) => (
                                            <label key={t.key}>
                                                <input
                                                    type="checkbox"
                                                    checked={ti.includes(t.key)}
                                                    onChange={() =>
                                                        setTi(toggle(ti, t.key))
                                                    }
                                                />
                                                <b className="nm">{t.name}</b>
                                                <span>
                                                    {all.filter(
                                                        (f) =>
                                                            f.theme === t.key &&
                                                            openF(f),
                                                    ).length || ""}
                                                </span>
                                            </label>
                                        ))}
                                        <label className="msel-all">
                                            <button
                                                type="button"
                                                className="linkbtn"
                                                onClick={() => setTi([])}
                                            >
                                                Alle thema's tonen
                                            </button>
                                        </label>
                                    </div>
                                </details>
                                <div
                                    className="seg"
                                    role="group"
                                    aria-label="Status"
                                >
                                    {(
                                        [
                                            "",
                                            "nieuw",
                                            "open",
                                            "opgelost",
                                        ] as const
                                    ).map((v) => (
                                        <button
                                            key={v}
                                            type="button"
                                            aria-pressed={st === v}
                                            onClick={() => setSt(v)}
                                        >
                                            {v ? STN[v] : "Alle"}
                                        </button>
                                    ))}
                                </div>
                                <div
                                    className="sevf"
                                    role="group"
                                    aria-label="Ernst"
                                >
                                    {sevs.map((s) => (
                                        <button
                                            key={s}
                                            type="button"
                                            aria-pressed={sev.includes(s)}
                                            onClick={() =>
                                                setSev(toggle(sev, s))
                                            }
                                        >
                                            <i className={"sev " + s} />
                                            {SEV[s]}{" "}
                                            <span>
                                                {
                                                    all.filter(
                                                        (f) =>
                                                            f.sev === s &&
                                                            openF(f),
                                                    ).length
                                                }
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="active-f">
                                {active.length ? (
                                    <>
                                        {active.map(([k, l, rm]) => (
                                            <button
                                                key={k}
                                                type="button"
                                                className="chip-x"
                                                onClick={rm}
                                            >
                                                {l}{" "}
                                                <span aria-hidden="true">
                                                    ×
                                                </span>
                                            </button>
                                        ))}
                                        <button
                                            type="button"
                                            className="linkbtn"
                                            onClick={clearAll}
                                        >
                                            Wis alles
                                        </button>
                                    </>
                                ) : (
                                    <span className="small">
                                        Gesorteerd op ernst. Klik een thema of
                                        een getal om te filteren.
                                    </span>
                                )}
                            </div>
                            <div>
                                {list.map((f) => (
                                    <FRow
                                        key={f.theme + f.id + f.title + f.st}
                                        f={f}
                                        theme={name(f.theme)}
                                        runId={run.id}
                                        site={host(run.url)}
                                        onExcluded={() =>
                                            setToast({
                                                title: f.title,
                                                key: f.theme + "|" + f.id,
                                                after: maxId,
                                            })
                                        }
                                    />
                                ))}
                                {!list.length && (
                                    <p className="empty-w">
                                        Geen bevindingen met deze filters.{" "}
                                        <button
                                            type="button"
                                            className="linkbtn"
                                            onClick={clearAll}
                                        >
                                            Wis filters
                                        </button>
                                    </p>
                                )}
                            </div>
                        </>
                    )}
                    {exGroups.length > 0 && (
                        <details className="wl-ex" id="uitgezonderd">
                            <summary>
                                <h3>
                                    Uitgezonderd <span>{exGroups.length}</span>
                                </h3>
                                <p className="small">
                                    Klopt zo op {host(run.url)}. Telt niet mee
                                    in de score, ook niet bij volgende tests.
                                </p>
                            </summary>
                            {exGroups.map((g) => (
                                <div key={g.key} className="frow ex">
                                    <span className="stripe" />
                                    <div className="fbody">
                                        <b>{g.title}</b>
                                        <span className="fwhere">
                                            {name(g.theme)} ·{" "}
                                            {g.paths.includes(null)
                                                ? "alle pagina's"
                                                : g.paths.length > 6
                                                  ? `${g.paths.slice(0, 6).join(", ")} en ${g.paths.length - 6} meer`
                                                  : g.paths.join(", ")}
                                        </span>
                                        {g.reden && (
                                            <span className="ex-reden">
                                                "{g.reden}"
                                            </span>
                                        )}
                                    </div>
                                    <div className="fside">
                                        <span className="tag ex">Klopt zo</span>
                                        <button
                                            type="button"
                                            className="linkbtn"
                                            onClick={() => undo(g.ids)}
                                        >
                                            Toch meetellen
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </details>
                    )}
                </div>

                <div className="a-side">
                    <div className="card">
                        <div className="side-h">
                            <h3>{voor ? "Voor en na" : "Sinds vorige test"}</h3>
                            {voor ? (
                                <span className="small">
                                    {host(voor.url)} · {voor.score ?? "–"}
                                </span>
                            ) : previous ? (
                                <Link
                                    className="more"
                                    href={`/tests/${previous.id}`}
                                >
                                    {day(previous.created_at)} ·{" "}
                                    {previous.score ?? "–"} <Pijl />
                                </Link>
                            ) : (
                                <span className="small">Eerste test</span>
                            )}
                        </div>
                        {previous || voor ? (
                            <div className="diff3">
                                {(
                                    [
                                        ["opgelost", "Opgelost", "#2f7a4f"],
                                        ["nieuw", "Nieuw", "#141210"],
                                        ["open", "Nog open", "#a9291e"],
                                    ] as [St, string, string][]
                                ).map(([k, l, c]) => (
                                    <button
                                        key={k}
                                        type="button"
                                        aria-pressed={st === k}
                                        onClick={() => setSt(st === k ? "" : k)}
                                    >
                                        <Dots
                                            value={cnt(k)}
                                            px={4}
                                            on={c}
                                            off="#e2d3c8"
                                        />
                                        <span>{l}</span>
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <p className="small">
                                Test dit adres later opnieuw met dezelfde soort
                                test. Dan zie je hier wat is opgelost, wat nieuw
                                is en wat nog open staat.
                            </p>
                        )}
                        <History
                            earlier={earlier}
                            previousId={previous?.id}
                            themes={themes}
                        />
                    </div>
                    {lh && (
                        <Speed
                            mobile={lh.mobile ?? lh}
                            desktop={lh.desktop}
                            page={path(run.pages?.[0]?.url ?? run.url)}
                        />
                    )}
                    <div className="card">
                        <div className="side-h">
                            <h3>Goed om te weten</h3>
                        </div>
                        <ul className="note-list">
                            <li>
                                <b>Toegankelijkheid</b> is geen officiële
                                keuring. De computer vindt maar een deel van de
                                fouten.
                            </li>
                            <li>
                                <b>{result.checked} checks</b> op {pageCount}{" "}
                                pagina{pageCount === 1 ? "" : "'s"}.
                            </li>
                        </ul>
                    </div>
                    {(run.noindex || exGroups.length > 0) && (
                        <div className="card">
                            <div className="side-h">
                                <h3>Telt niet mee</h3>
                            </div>
                            {run.noindex && (
                                <ul className="note-list">
                                    {
                                        <li>
                                            <b>Vindbaar in Google:</b> noindex
                                            telt niet mee, want deze site hoort
                                            niet vindbaar te zijn.
                                        </li>
                                    }
                                </ul>
                            )}
                            {exGroups.length > 0 && (
                                <p className="small uitz-link">
                                    <b>Uitgezonderd:</b> {exGroups.length}{" "}
                                    bevinding
                                    {exGroups.length === 1 ? "" : "en"} op{" "}
                                    {host(run.url)} klopt zo.{" "}
                                    <a href="#uitgezonderd" onClick={openEx}>
                                        Bekijk in de werklijst
                                    </a>
                                </p>
                            )}
                        </div>
                    )}
                    <Spelling
                        list={spelling}
                        woorden={woorden}
                        onOk={opLijst}
                        onUndo={undo}
                    />
                </div>
            </div>

            {toast && (
                <div className="toast" role="status">
                    <span>
                        <b>{toast.title}</b>{" "}
                        {toast.msg ?? "telt niet meer mee."}
                    </span>
                    <button
                        type="button"
                        onClick={() => {
                            const ids = alleUitz
                                .filter(
                                    (u) =>
                                        u.id > toast.after &&
                                        u.theme + "|" + u.check_id ===
                                            toast.key,
                                )
                                .map((u) => u.id);
                            if (ids.length) undo(ids);
                            setToast(null);
                        }}
                    >
                        Ongedaan maken
                    </button>
                    <button
                        type="button"
                        className="toast-x"
                        aria-label="Sluiten"
                        onClick={() => setToast(null)}
                    >
                        <svg
                            viewBox="0 0 14 14"
                            width="12"
                            height="12"
                            aria-hidden="true"
                        >
                            <path
                                d="M2 2l10 10M12 2 2 12"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                            />
                        </svg>
                    </button>
                </div>
            )}
            {run.result?.design && (
                <p className="skip small">
                    <b>
                        {run.result.design.pairs} pagina
                        {run.result.design.pairs === 1 ? "" : "'s"} gekoppeld
                        aan het{" "}
                        <a
                            href={run.result.design.url}
                            target="_blank"
                            rel="noreferrer"
                        >
                            ontwerp
                        </a>
                        .
                    </b>{" "}
                    {run.result.design.unpaired.length
                        ? `Niet gevonden tussen de geteste pagina's: ${run.result.design.unpaired.join(", ")}. Voeg ze toe via "Extra pagina's" om ze ook te vergelijken.`
                        : "Alle pagina's uit het ontwerp zijn vergeleken."}{" "}
                    Wissel bij Geteste pagina's tussen Ontwerp en Site.
                </p>
            )}
            {!!run.result?.skipped?.length && (
                <details className="wl-ex skip">
                    <summary>
                        <b>
                            {run.pages?.length} van {run.result.found} pagina's
                            getest.
                        </b>{" "}
                        De keuze is gespreid: eerst het menu, dan uit elk deel
                        van de sitemap een paar. Een fout in een sjabloon zie je
                        op één pagina al.
                    </summary>
                    <ul className="skip-list">
                        {run.result.skipped.map((u) => (
                            <li key={u}>
                                <a href={u} target="_blank" rel="noreferrer">
                                    {new URL(u).pathname}
                                </a>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
            <PagesStage
                pages={run.pages ?? []}
                findings={all}
                names={Object.fromEntries(themes.map((t) => [t.key, t.name]))}
                shotBase={shotBase}
                withShots
                voor={
                    voor
                        ? {
                              host: host(voor.url),
                              base: shotBase + "/voor",
                              shots: voor.shots,
                          }
                        : undefined
                }
            />
        </>
    );
}

/** Op een themavak bij voor en na: "voor 70 · +7". */
function VoorDelta({
    was,
    nu,
}: {
    was: number | null | undefined;
    nu: number;
}) {
    if (was == null) return <span className="vdelta">voor: niet gemeten</span>;
    const d = nu - was;

    return (
        <span className="vdelta">
            voor {was} ·{" "}
            <b className={d > 0 ? "up" : d < 0 ? "down" : ""}>
                {d > 0 ? `+${d}` : d < 0 ? `−${-d}` : "gelijk"}
            </b>
        </span>
    );
}

const SPEED: {
    k: keyof Lh;
    name: string;
    what: string;
    norm: number;
    fmt: (v: number) => string;
    normTxt: string;
}[] = [
    {
        k: "lcp",
        name: "LCP",
        what: "Grootste element in beeld",
        norm: 2500,
        fmt: (v) => (v / 1000).toFixed(1).replace(".", ",") + " s",
        normTxt: "2,5 s",
    },
    {
        k: "cls",
        name: "CLS",
        what: "Verspringen tijdens laden",
        norm: 0.1,
        fmt: (v) => v.toFixed(2).replace(".", ","),
        normTxt: "0,1",
    },
    {
        k: "tbt",
        name: "TBT",
        what: "Pagina reageert niet",
        norm: 200,
        fmt: (v) => Math.round(v) + " ms",
        normTxt: "200 ms",
    },
    {
        k: "fcp",
        name: "FCP",
        what: "Eerste inhoud in beeld",
        norm: 1800,
        fmt: (v) => (v / 1000).toFixed(1).replace(".", ",") + " s",
        normTxt: "1,8 s",
    },
];
const band = (s: number) => (s >= 90 ? "ok" : s >= 50 ? "mid" : "bad");

/** Snelheid: Lighthouse-score per apparaat en per meting een normlijn (norm in het midden). */
function Speed({
    mobile,
    desktop,
    page,
}: {
    mobile: Lh;
    desktop?: Lh;
    page: string;
}) {
    // Schaal 0 .. 2× de norm; de norm staat dus precies in het midden. Verder dan 2× plakt tegen de rand.
    const pos = (v: number, norm: number) =>
        Math.max(3, Math.min(97, (v / (norm * 2)) * 100));

    return (
        <div className="card speed">
            <div className="side-h">
                <h3>Snelheid</h3>
                <span className="small">Lighthouse · {page}</span>
            </div>
            <div className="sp-devs">
                {(
                    [
                        ["Mobiel", mobile, "Trage telefoon, 4G"],
                        ["Desktop", desktop, "Snelle computer"],
                    ] as [string, Lh | undefined, string][]
                ).map(([n, x, sub]) => (
                    <div
                        key={n}
                        className={"sp-dev " + (x ? band(x.score) : "na")}
                    >
                        <span className="sp-lbl">
                            <i
                                className={"sp-key " + n.toLowerCase()}
                                aria-hidden="true"
                            />
                            {n}
                        </span>
                        {x ? (
                            <Counter
                                value={x.score}
                                px={3}
                                tone="light"
                                on="currentColor"
                            />
                        ) : (
                            <span className="small">Niet gemeten</span>
                        )}
                        <span className="sp-sub">{sub}</span>
                    </div>
                ))}
            </div>
            <ul className="sp-rows">
                {SPEED.map((m) => {
                    const mv = mobile[m.k];
                    const dv = desktop?.[m.k];

                    return (
                        <li key={m.k}>
                            <div className="sp-row-h">
                                <span>
                                    <b>{m.name}</b> {m.what}
                                </span>
                                <span className="sp-vals">
                                    <span
                                        className={mv <= m.norm ? "ok" : "bad"}
                                    >
                                        {m.fmt(mv)}
                                    </span>
                                    {dv != null && (
                                        <span
                                            className={
                                                dv <= m.norm ? "ok" : "bad"
                                            }
                                        >
                                            {m.fmt(dv)}
                                        </span>
                                    )}
                                </span>
                            </div>
                            <div
                                className="sp-track"
                                role="img"
                                aria-label={`${m.name}: mobiel ${m.fmt(mv)}${dv != null ? `, desktop ${m.fmt(dv)}` : ""}, norm ${m.normTxt}`}
                            >
                                <span className="sp-norm">
                                    <em>{m.normTxt}</em>
                                </span>
                                {dv != null && (
                                    <i
                                        className="sp-dot desktop"
                                        style={
                                            {
                                                "--x": pos(dv, m.norm) + "%",
                                            } as React.CSSProperties
                                        }
                                    />
                                )}
                                <i
                                    className="sp-dot mobiel"
                                    style={
                                        {
                                            "--x": pos(mv, m.norm) + "%",
                                        } as React.CSSProperties
                                    }
                                />
                            </div>
                        </li>
                    );
                })}
            </ul>
            <p className="sp-foot">
                <span>
                    <i className="sp-key mobiel" /> mobiel
                </span>
                <span>
                    <i className="sp-key desktop" /> desktop
                </span>
                <span>
                    Links van de streep haalt de norm van Google. Gemeten in een
                    test, niet bij echte bezoekers.
                </span>
            </p>
        </div>
    );
}

const HIST_MAX = 5;

/** Eerdere tests op deze site: de nieuwste vijf, de rest in een venster. */
function History({
    earlier,
    previousId,
    themes,
}: {
    earlier: Earlier[];
    previousId?: number;
    themes: Theme[];
}) {
    const dlg = useRef<HTMLDialogElement>(null);
    const list = (items: Earlier[]) => (
        <ol>
            {items.map((e) => (
                <li key={e.id}>
                    <Link
                        href={`/tests/${e.id}`}
                        className={e.id === previousId ? "is-prev" : ""}
                    >
                        <span className="h-score">
                            {e.status === "klaar" ? (
                                <Counter value={e.score} px={2} tone="light" />
                            ) : (
                                <em>{e.status}</em>
                            )}
                        </span>
                        <span className="h-meta">
                            <b>
                                {longDay(e.created_at)} · {time(e.created_at)}
                            </b>
                            <span>
                                {TYPE[e.type]} · {themesLabel(e.themes, themes)}
                                {e.id === previousId ? " · vergeleken" : ""}
                            </span>
                        </span>
                        <Pijl />
                    </Link>
                </li>
            ))}
        </ol>
    );

    return (
        <div className="hist">
            <span className="kicker">Eerdere tests op deze site</span>
            {earlier.length ? (
                list(earlier.slice(0, HIST_MAX))
            ) : (
                <p className="small">Nog geen eerdere tests.</p>
            )}
            {earlier.length > HIST_MAX && (
                <>
                    <button
                        type="button"
                        className="hist-more"
                        onClick={() => dlg.current?.showModal()}
                    >
                        Alle {earlier.length} eerdere tests <Pijl />
                    </button>
                    <dialog
                        ref={dlg}
                        className="hist-dlg"
                        aria-labelledby="hist-dlg-h"
                        onClick={(e) =>
                            e.target === dlg.current && dlg.current.close()
                        }
                    >
                        <div className="hist-dlg-h">
                            <h2 id="hist-dlg-h">Eerdere tests op deze site</h2>
                            <span className="small">
                                {earlier.length} tests, nieuwste eerst
                            </span>
                            <button
                                type="button"
                                className="lb-x"
                                aria-label="Sluiten"
                                onClick={() => dlg.current?.close()}
                            >
                                <svg
                                    viewBox="0 0 14 14"
                                    width="14"
                                    height="14"
                                    aria-hidden="true"
                                >
                                    <path
                                        d="M2 2l10 10M12 2 2 12"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                        strokeLinecap="round"
                                    />
                                </svg>
                            </button>
                        </div>
                        <div className="hist">{list(earlier)}</div>
                    </dialog>
                </>
            )}
        </div>
    );
}

function FRow({
    f,
    theme,
    runId,
    site,
    onExcluded,
}: {
    f: Finding;
    theme: string;
    runId: number;
    site: string;
    onExcluded: () => void;
}) {
    const paths = f.pages.map((p) => path(p.url));
    const where = f.site
        ? "hele site"
        : f.pages.length > 3
          ? `${f.pages.length} pagina's`
          : paths.join(", ");
    const first = f.pages.find((p) => p.detail)?.detail;
    const done = f.pages.filter(isDone).length;
    const notFixed = f.pages.filter((p) => p.vink?.oud).length;
    // Lijst in de uitleg (bijv. kapotte links): de eerste regels meteen tonen, niet pas na een klik.
    const list =
        f.pages.length === 1 && first?.includes("\n")
            ? first.split("\n")
            : null;
    const [ex, setEx] = useState(false);
    const [scope, setScope] = useState<"hier" | "alles">("hier");
    const [reden, setReden] = useState("");
    const [busy, setBusy] = useState(false);
    const save = () =>
        router.post(
            `/tests/${runId}/uitzonderingen`,
            {
                theme: f.theme,
                check_id: f.id,
                title: f.title,
                paths: scope === "alles" || f.site ? [] : paths,
                reden,
            },
            {
                preserveScroll: true,
                onStart: () => setBusy(true),
                onFinish: () => setBusy(false),
                onSuccess: onExcluded,
            },
        );

    return (
        <div
            className={
                "frow " +
                f.st +
                (done === f.pages.length && f.st !== "opgelost" ? " done" : "")
            }
        >
            <span className={"stripe " + f.sev} />
            <div className="fbody">
                <b>{f.title}</b>
                <span className="fwhere">
                    {theme} · {where}
                    {first && f.pages.length === 1
                        ? ` · ${first.split("\n")[0].slice(0, 90)}`
                        : ""}
                    {done > 0 && f.st !== "opgelost" && (
                        <span className="f-done">
                            {" "}
                            ·{" "}
                            {done === f.pages.length
                                ? "Afgevinkt"
                                : `${done} van ${f.pages.length} afgevinkt`}
                        </span>
                    )}
                    {notFixed > 0 && f.st !== "opgelost" && (
                        <span className="f-notfixed">
                            {" "}
                            · {notFixed} afgevinkt maar nog niet opgelost
                        </span>
                    )}
                </span>
                {list && (
                    <code className="f-list">
                        {list.slice(1, 6).join("\n")}
                        {list.length > 6 &&
                            `\n… en nog ${list.length - 6}, zie "Zo los je het op"`}
                    </code>
                )}
                {f.st !== "opgelost" && (
                    <div className="f-acts">
                        <details>
                            <summary>Zo los je het op</summary>
                            <FixPanel f={f} runId={runId} />
                        </details>
                        {!ex && (
                            <button
                                type="button"
                                className="f-ex-btn"
                                onClick={() => setEx(true)}
                            >
                                Klopt zo
                            </button>
                        )}
                    </div>
                )}
                {ex && (
                    <form
                        className="f-ex"
                        onSubmit={(e) => {
                            e.preventDefault();
                            save();
                        }}
                    >
                        <b>Dit is op {site} geen fout</b>
                        <span className="small">
                            Telt dan niet meer mee in de score en staat niet
                            meer in de werklijst, ook niet bij volgende tests.
                        </span>
                        {!f.site && (
                            <div
                                className="f-ex-scope"
                                role="radiogroup"
                                aria-label="Waar geldt dit?"
                            >
                                <label>
                                    <input
                                        type="radio"
                                        name={`sc-${f.theme}-${f.id}`}
                                        checked={scope === "hier"}
                                        onChange={() => setScope("hier")}
                                    />
                                    <span>
                                        {paths.length === 1
                                            ? `Alleen op ${paths[0]}`
                                            : `Op deze ${paths.length} pagina's`}
                                    </span>
                                </label>
                                <label>
                                    <input
                                        type="radio"
                                        name={`sc-${f.theme}-${f.id}`}
                                        checked={scope === "alles"}
                                        onChange={() => setScope("alles")}
                                    />
                                    <span>Op alle pagina's van {site}</span>
                                </label>
                            </div>
                        )}
                        <input
                            type="text"
                            maxLength={300}
                            placeholder="Waarom? Bijvoorbeeld: inlogpagina hoort niet in Google"
                            aria-label="Reden"
                            value={reden}
                            onChange={(e) => setReden(e.target.value)}
                        />
                        <div className="f-ex-btns">
                            <button
                                type="submit"
                                className="btn btn-sm btn-dark"
                                disabled={busy}
                            >
                                Telt niet meer mee
                            </button>
                            <button
                                type="button"
                                className="linkbtn"
                                onClick={() => setEx(false)}
                            >
                                Annuleren
                            </button>
                        </div>
                    </form>
                )}
            </div>
            <div className="fside">
                <span className={"tag " + f.sev}>{SEV[f.sev]}</span>
                {f.st === "nieuw" && <span className="tag nieuw">Nieuw</span>}
                {f.st === "opgelost" && (
                    <span className="tag ok">Opgelost</span>
                )}
            </div>
        </div>
    );
}

/** Uitklapblok bij een bevinding: eerst wat je doet, dan per pagina wat de suite zag. */
function FixPanel({ f, runId }: { f: Finding; runId: number }) {
    const [all, setAll] = useState(false);
    const vink = (urls: (string | null)[], aan: boolean) =>
        router.post(
            `/tests/${runId}/afvinken`,
            { theme: f.theme, check_id: f.id, paths: urls, aan },
            { preserveScroll: true, preserveState: true },
        );
    const allDone = f.pages.every(isDone);
    const MAX = 6;
    const shown = all ? f.pages : f.pages.slice(0, MAX);
    return (
        <div className="fix">
            {f.fix && (
                <div className="fix-how">
                    <span className="fix-lbl">Oplossing</span>
                    {f.fix.startsWith("http") ? (
                        <a
                            className="fix-ext"
                            href={f.fix}
                            target="_blank"
                            rel="noreferrer"
                        >
                            Uitleg en oplossing bij Deque (axe){" "}
                            <span aria-hidden="true">↗</span>
                        </a>
                    ) : (
                        <p>{f.fix}</p>
                    )}
                    {f.uitleg && (
                        <a
                            className="fix-ext"
                            href={f.uitleg}
                            target="_blank"
                            rel="noreferrer"
                        >
                            Meer uitleg bij Deque (axe, Engels){" "}
                            <span aria-hidden="true">↗</span>
                        </a>
                    )}
                </div>
            )}
            <div className="fix-where">
                <div className="fix-where-h">
                    <span className="fix-lbl">
                        {f.site
                            ? "Op de hele site"
                            : f.pages.length === 1
                              ? "Op deze pagina"
                              : `Op deze ${f.pages.length} pagina's`}
                    </span>
                    {f.pages.length > 1 && (
                        <button
                            type="button"
                            className="linkbtn"
                            onClick={() =>
                                vink(
                                    f.pages.map((p) => p.url),
                                    !allDone,
                                )
                            }
                        >
                            {allDone
                                ? "Alles weer openzetten"
                                : "Alles afvinken"}
                        </button>
                    )}
                </div>
                <ul className="fix-pages">
                    {shown.map((p, i) => (
                        <li key={i} className={isDone(p) ? "is-done" : ""}>
                            <label
                                className="fix-tick"
                                title={
                                    p.vink && !p.vink.oud
                                        ? `Afgevinkt${p.vink.door ? " door " + p.vink.door : ""} op ${longDay(p.vink.op)}`
                                        : "Afvinken als gedaan"
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={isDone(p)}
                                    onChange={(e) =>
                                        vink([p.url], e.target.checked)
                                    }
                                    aria-label={`${p.url ? path(p.url) : "Hele site"} afgevinkt`}
                                />
                            </label>
                            {p.url ? (
                                <a
                                    className="fix-path"
                                    href={p.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    title={p.url}
                                >
                                    {path(p.url)}
                                </a>
                            ) : (
                                <span className="fix-path">Hele site</span>
                            )}
                            <div className="fix-what">
                                {p.detail && <Detail text={p.detail} />}
                                {p.vink?.oud && (
                                    <span className="fix-notfixed">
                                        Afgevinkt
                                        {p.vink.door
                                            ? ` door ${p.vink.door}`
                                            : ""}{" "}
                                        op {longDay(p.vink.op)}, maar deze test
                                        vond het nog. Vink opnieuw af als het nu
                                        echt is opgelost.
                                    </span>
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
                {f.pages.length > MAX && (
                    <button
                        type="button"
                        className="linkbtn fix-more"
                        onClick={() => setAll(!all)}
                    >
                        {all
                            ? "Minder tonen"
                            : `Toon alle ${f.pages.length} pagina's`}
                    </button>
                )}
            </div>
        </div>
    );
}

/** Wat de suite zag. '6 ontbreken: "a", "b"' wordt een telling met losse labels, meerdere regels een lijst, de rest gewone tekst. */
function Detail({ text }: { text: string }) {
    // Ontwerp tegen site per schermbreedte: "375: ontwerp 500, site 700".
    const cmp = text
        .split("\n")
        .map((l) => l.match(/^(\d+): ontwerp (.+), site (.+)$/));
    if (cmp.every(Boolean))
        return (
            <div className="fix-detail fix-cmp">
                {cmp.map((c) => (
                    <span key={c![1]}>
                        <i>{c![1]} px</i>{" "}
                        <span>
                            Ontwerp <b>{c![2]}</b>
                        </span>{" "}
                        <span>
                            Site <b>{c![3]}</b>
                        </span>
                    </span>
                ))}
            </div>
        );
    const m = text.match(/^([^"\n]*?):\s*(".*")\s*$/s);
    const items = m ? [...m[2].matchAll(/"([^"]*)"/g)].map((x) => x[1]) : [];
    const more = m ? Number(m[1].match(/^\d+/)?.[0] ?? 0) - items.length : 0; // de runner noemt er maximaal vijf
    if (m && items.length)
        return (
            <div className="fix-detail">
                <span className="fix-count">{m[1]}</span>
                <span className="fix-chips">
                    {items.map((t, i) => (
                        <span key={i} className="fix-chip">
                            {t}
                        </span>
                    ))}
                    {more > 0 && (
                        <span className="fix-chip more">+ nog {more}</span>
                    )}
                </span>
            </div>
        );
    if (text.includes("\n"))
        return (
            <ul className="fix-detail fix-lines">
                {text
                    .split("\n")
                    .filter(Boolean)
                    .map((l, i) => (
                        <li key={i}>{l}</li>
                    ))}
            </ul>
        );
    return <span className="fix-detail">{text}</span>;
}

// Mogelijke spelfouten: telt niet mee, wel om op te lossen. "Klopt" zet het woord op de woordenlijst van de site.
function Spelling({
    list,
    woorden,
    onOk,
    onUndo,
}: {
    list: Spel[];
    woorden: Uitz[];
    onOk: (w: string) => void;
    onUndo: (ids: number[]) => void;
}) {
    const [all, setAll] = useState(false);
    if (!list.length && !woorden.length) return null;
    const shown = all ? list : list.slice(0, 5);
    const mark = (zin: string, w: string) => {
        const i = zin.indexOf(w);

        return i < 0 ? (
            zin
        ) : (
            <>
                {zin.slice(0, i)}
                <mark>{w}</mark>
                {zin.slice(i + w.length)}
            </>
        );
    };

    return (
        <div className="card spel">
            <div className="side-h">
                <h3>Mogelijke spelfouten</h3>
                <span className="small">telt niet mee</span>
            </div>
            {list.length ? (
                <ul className="spel-list">
                    {shown.map((s) => (
                        <li key={s.word}>
                            <div className="spel-w">
                                <b>{s.word}</b>
                                {s.suggest[0] && (
                                    <span className="small">
                                        bedoel je <i>{s.suggest[0]}</i>?
                                    </span>
                                )}
                                <button
                                    type="button"
                                    className="linkbtn"
                                    onClick={() => onOk(s.word)}
                                    title="Op de woordenlijst van deze site"
                                >
                                    Klopt
                                </button>
                            </div>
                            <p className="spel-zin">
                                "{mark(s.pages[0].zin, s.word)}"
                            </p>
                            <span className="fwhere">
                                {/* #:~:text= laat de browser naar het woord scrollen en het markeren. */}
                                {[...new Set(s.pages.map((p) => p.url))].map(
                                    (u, i) => (
                                        <span key={u}>
                                            {i > 0 && ", "}
                                            <a
                                                href={`${u}#:~:text=${encodeURIComponent(s.word)}`}
                                                target="_blank"
                                                rel="noreferrer"
                                            >
                                                {path(u)}
                                            </a>
                                        </span>
                                    ),
                                )}
                            </span>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="small">Geen mogelijke spelfouten gevonden.</p>
            )}
            {list.length > 5 && (
                <button
                    type="button"
                    className="hist-more"
                    onClick={() => setAll(!all)}
                >
                    {all ? "Minder tonen" : `Alle ${list.length} woorden`}
                </button>
            )}
            {woorden.length > 0 && (
                <details className="spel-wl">
                    <summary>
                        Woordenlijst van deze site ({woorden.length})
                    </summary>
                    <div className="spel-chips">
                        {woorden.map((u) => (
                            <button
                                key={u.id}
                                type="button"
                                className="chip-x"
                                onClick={() => onUndo([u.id])}
                                aria-label={`${u.title} van de woordenlijst halen`}
                            >
                                {u.title} <span aria-hidden="true">×</span>
                            </button>
                        ))}
                    </div>
                </details>
            )}
        </div>
    );
}

/** ponytail: eigen confetti (canvas, ±3 s) in plaats van een pakket. */
function confetti() {
    const c = document.createElement("canvas");
    c.setAttribute("aria-hidden", "true");
    c.style.cssText =
        "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:50";
    document.body.append(c);
    const x = c.getContext("2d")!;
    const w = (c.width = innerWidth),
        h = (c.height = innerHeight);
    const kleur = ["#e9513a", "#141210", "#f2e8df", "#c9a227", "#2f7a4f"];
    const p = Array.from({ length: 160 }, () => ({
        x: w / 2 + (Math.random() - 0.5) * w * 0.3,
        y: h * 0.35,
        vx: (Math.random() - 0.5) * 18,
        vy: -Math.random() * 16 - 4,
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        s: 6 + Math.random() * 6,
        k: kleur[(Math.random() * kleur.length) | 0],
    }));
    const t0 = performance.now();
    const stap = (t: number) => {
        x.clearRect(0, 0, w, h);
        for (const d of p) {
            d.vy += 0.45;
            d.vx *= 0.99;
            d.x += d.vx;
            d.y += d.vy;
            d.r += d.vr;
            x.save();
            x.translate(d.x, d.y);
            x.rotate(d.r);
            x.fillStyle = d.k;
            x.fillRect(-d.s / 2, -d.s / 4, d.s, d.s / 2);
            x.restore();
        }
        if (t - t0 < 3500) requestAnimationFrame(stap);
        else c.remove();
    };
    requestAnimationFrame(stap);
}
