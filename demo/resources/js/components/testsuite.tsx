import { useState } from 'react';
// Gedeelde stukjes voor de testsuite-schermen (zelfde als de mockup).

const G: Record<string, string[]> = {
    '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
    '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
    '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
    '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
    '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
    '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
    '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
    '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
    '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
    '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
    '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
};

/** Cijfers in 5×7-stippen, zoals op draad.nl. */
export function Dots({ value, px = 6, on = '#faf4ef', off = '#ffffff1c' }: { value: number | string | null; px?: number; on?: string; off?: string }) {
    const ch = String(value ?? '--').split('');
    const w = (ch.length * 6 - 1) * px;
    const h = 7 * px;
    const small = px < 5;
    const s = small ? Math.max(1, Math.round(px * 0.78)) : px * 0.78; // hele pixels op klein formaat: scherp

    return (
        <svg className="dots" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" shapeRendering={small ? 'crispEdges' : undefined}>
            {ch.flatMap((c, i) =>
                (G[c] ?? G['-']).flatMap((row, y) =>
                    row.split('').map((bit, x) => (bit === '1' || off !== 'none' ? <rect key={`${i}-${x}-${y}`} x={(i * 6 + x) * px} y={y * px} width={s} height={s} rx={small ? 0 : px * 0.12} fill={bit === '1' ? on : off} /> : null)),
                ),
            )}
        </svg>
    );
}

export const LIGHT = { on: '#141210', off: '#e2d3c8' };

const TONES = {
    dark: { on: '#faf4ef', off: '#ffffff17' }, // donkere vakjes, lichte stippen
    light: { on: '#141210', off: '#e2d3c8' }, // lichte vakjes op een lichte kaart
    glass: { on: '#faf4ef', off: '#ffffff17' }, // doorschijnende vakjes op een donkere achtergrond
};

/**
 * Score als teller: altijd drie vakjes, 91 wordt [0][9][1]. Voorloopnullen zijn gedimd.
 * Geen score: [-][-][-]. Telt niet op; het is een vaste stand.
 * Klein (px < 5): hele pixels, geen uit-stippen en geen naad, anders wordt het rommelig.
 */
export function Counter({ value, px = 3, tone = 'dark', on, off }: { value: number | null | undefined; px?: number; tone?: keyof typeof TONES; on?: string; off?: string }) {
    const big = px >= 5;
    const p = big ? px : Math.round(px);
    const s = value == null ? '---' : String(Math.max(0, Math.min(999, Math.round(value)))).padStart(3, '0');
    const lead = value == null ? 0 : Math.min(2, s.match(/^0*/)![0].length);
    const c = { on: on ?? TONES[tone].on, off: off ?? (big ? TONES[tone].off : 'none') };
    // Groot: zoals het was. Klein: overal evenveel ruimte rond het cijfer, in hele pixels.
    const box = big ? { padding: `${p * 1.2}px ${p * 1.05}px`, borderRadius: p * 1.1 } : { padding: p, borderRadius: p };

    return (
        <span className={'ctr ctr-' + tone + (big ? ' ctr-big' : '')} role="img" aria-label={value == null ? 'Geen score' : `Score ${value}`} style={{ gap: big ? p * 0.7 : Math.max(2, Math.round(p * 0.6)) }}>
            {s.split('').map((ch, i) => (
                <span key={i} className={'ctr-d' + (i < lead ? ' lead' : '')} style={box}>
                    <Dots value={ch} px={p} on={c.on} off={c.off} />
                </span>
            ))}
        </span>
    );
}


export const Pijl = () => <span className="pijl" aria-hidden="true" />;

export const label = (s: number | null | undefined) => (s == null ? 'Themascore' : s >= 90 ? 'Topsite' : s >= 75 ? 'Goed' : s >= 50 ? 'Aandacht nodig' : 'Onvoldoende');

export const day = (d: string) => new Date(d).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }).replace('.', '');
export const longDay = (d: string) => new Date(d).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
export const time = (d: string) => new Date(d).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
export const when = (d: string) => (new Date(d).toDateString() === new Date().toDateString() ? 'Vandaag ' + time(d) : day(d));

export const TYPE: Record<string, string> = { pagina: 'Eén pagina', steekproef: 'Steekproef', volledig: 'Volledige scan', voorna: 'Voor en na' };

export const host = (u: string) => {
    try {
        return new URL(u).host;
    } catch {
        return u;
    }
};

export const path = (u: string | null) => {
    try {
        return new URL(u ?? '').pathname;
    } catch {
        return u ?? '';
    }
};

export type Theme = { key: string; name: string; available: boolean };

export const themesLabel = (keys: string[], themes: Theme[]) => {
    const open = themes.filter((t) => t.available);
    if (open.every((t) => keys.includes(t.key))) return "Alle thema's" + (keys.includes('ontwerp') ? ', met ontwerp' : '');
    if (keys.length === 1) return 'Alleen ' + themes.find((t) => t.key === keys[0])?.name;
    return keys.length + " thema's";
};

/** "Freek van der Horst" -> "FH": eerste en laatste woord. */
export const initials = (name: string | null | undefined) => {
    const w = (name ?? '').split(/\s+/).filter(Boolean);

    return w.length ? (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() : '–';
};

/** Tekst met een kopieerknop (installatieregel, voorbeeldvraag voor Claude). */
export function Kopieer({ text, mono = false }: { text: string; mono?: boolean }) {
    const [ok, setOk] = useState(false);
    return (
        <div className={'kopieer' + (mono ? ' mono' : '')}>
            <code>{text}</code>
            <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(text).then(() => (setOk(true), setTimeout(() => setOk(false), 1500)))}
            >
                {ok ? 'Gekopieerd' : 'Kopieer'}
            </button>
        </div>
    );
}
