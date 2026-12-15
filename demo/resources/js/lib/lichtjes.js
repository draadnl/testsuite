// Overgenomen uit Studio (api/resources/js/lib/lichtjes.js, develop), zodat het inlogscherm gelijk beweegt.
// De lichtjes op het inlogscherm (DRA-442): ze stromen over de draden en vluchten voor de
// muis. Komt hij van achteren, dan versnellen ze; komt hij van voren, dan draaien ze om en
// houden die nieuwe koers ook na het vluchten (anders stuiteren ze tegen een stilstaande muis).
// Pure rekenregels; InlogPaneel meet de muis en doet de DOM.

/** Binnen deze afstand (SVG-eenheden, ±px) reageert een lichtje op de muis. */
export const BEREIK = 110;

/** Snelheid als de muis er bovenop zit, als veelvoud van het eigen tempo. */
export const MAX_SNELHEID = 8;

/** Uit zichzelf varieert het tempo binnen deze grenzen (× basistempo), om de paar seconden een nieuw doel. */
export const TEMPO_MIN = 0.6;
export const TEMPO_MAX = 1.7;
const TEMPO_WISSEL = [2, 6]; // seconden tot het volgende tempo

/** Langer dan dit (pathLength-eenheden, de draad is 100 lang) wordt een streepje nooit, ook niet opgejaagd. */
export const MAX_STREEP = 5;

const binnenBereik = (jager) => jager != null && jager.afstand < BEREIK;

/**
 * Gewenste snelheid (met teken: negatief = terug over de draad).
 * koers = de richting waarin het lichtje uit zichzelf loopt (+1 of -1).
 * jager = null (geen muis) of { afstand, richting }: richting +1 als weg-van-de-muis
 * vooruit is, -1 als dat achteruit is. Kwadratisch: pas vlakbij echt hard.
 */
export function doelSnelheid(jager, koers = 1, tempo = 1) {
    if (!binnenBereik(jager)) return koers * tempo;
    return jager.richting * (1 + (MAX_SNELHEID - 1) * (1 - jager.afstand / BEREIK) ** 2);
}

/**
 * Eén frame verder: opgejaagd = snel bijsturen en de vluchtrichting wordt de koers;
 * losgelaten = rustig uitlopen op die koers, met een tempo dat af en toe willekeurig wisselt.
 * rand is injecteerbaar voor tests.
 */
export function beweeg({ voortgang, snelheid, duur, wacht, koers = 1, tempo = 1, wissel = 0 }, dt, jager, rand = Math.random) {
    if (wacht > 0) return { voortgang, snelheid, koers, tempo, wissel, wacht: Math.max(0, wacht - dt) };

    let nieuwTempo = tempo;
    let nieuweWissel = wissel - dt;
    if (nieuweWissel <= 0) {
        nieuwTempo = TEMPO_MIN + rand() * (TEMPO_MAX - TEMPO_MIN);
        nieuweWissel = TEMPO_WISSEL[0] + rand() * (TEMPO_WISSEL[1] - TEMPO_WISSEL[0]);
    }

    const opgejaagd = binnenBereik(jager);
    const nieuweKoers = opgejaagd ? jager.richting : koers;
    const doel = doelSnelheid(jager, nieuweKoers, nieuwTempo);
    // Opgejaagd: kordaat (12). Uit zichzelf: traag bijsturen (0,8), zodat een tempowissel als aanzwellen voelt.
    const nieuweSnelheid = snelheid + (doel - snelheid) * Math.min(1, dt * (opgejaagd ? 12 : 0.8));
    const nieuw = voortgang + (dt / duur) * nieuweSnelheid;

    return { voortgang: ((nieuw % 1) + 1) % 1, snelheid: nieuweSnelheid, koers: nieuweKoers, tempo: nieuwTempo, wissel: nieuweWissel, wacht: 0 };
}

/**
 * dasharray, dashoffset en opacity voor het streepje. Elk lichtje heeft een eigen basislengte
 * en rekt uit naarmate het harder gaat (een veeg), tot MAX_STREEP. Aan de uiteinden fadet het.
 */
export function streep({ voortgang, wacht, snelheid = 1, lengte = 1.4 }) {
    const streepje = Math.min(MAX_STREEP, lengte * (0.75 + 0.25 * Math.abs(snelheid)));

    return {
        dasharray: `${streepje} 100`,
        // Streepje gecentreerd op voortgang × 100: patroon is 100 + streepje lang.
        offset: 100 + streepje * 1.5 - voortgang * 100,
        opacity: wacht > 0 ? 0 : Math.max(0, Math.min(1, voortgang / 0.06, (1 - voortgang) / 0.08)),
    };
}
