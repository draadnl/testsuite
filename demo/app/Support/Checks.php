<?php

namespace App\Support;

/**
 * Overzicht van alle checks voor de pagina "Checks". De runner (runner/cli.mjs) is de bron;
 * tests/Unit/ChecksTest.php faalt als daar een check bijkomt die hier niet staat.
 * waar: site = één keer per site, pagina = op elke geteste pagina, eerste = alleen de eerste pagina.
 */
class Checks
{
    public const SOURCES = [
        'wcag' => ['WCAG 2.2 (W3C)', 'https://www.w3.org/TR/WCAG22/'],
        'axe' => ['axe-core (Deque)', 'https://github.com/dequelabs/axe-core'],
        'cwv' => ['Core Web Vitals (Google)', 'https://web.dev/articles/vitals'],
        'lighthouse' => ['Lighthouse (Google)', 'https://developer.chrome.com/docs/lighthouse'],
        'google' => ['Google Search Central', 'https://developers.google.com/search/docs'],
        'internetnl' => ['Internet.nl / NCSC-richtlijnen', 'https://internet.nl'],
        'owasp' => ['OWASP Secure Headers', 'https://owasp.org/www-project-secure-headers/'],
        'avg' => ['AVG en Telecommunicatiewet (cookieregels)', 'https://www.autoriteitpersoonsgegevens.nl'],
        'schema' => ['schema.org', 'https://schema.org'],
        'llms' => ['llms.txt-voorstel', 'https://llmstxt.org'],
        'whatwg' => ['HTML-standaard: autocomplete (WHATWG)', 'https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill'],
        'webmcp' => ['WebMCP (W3C Web Machine Learning CG)', 'https://webmachinelearning.github.io/webmcp/'],
        'draad' => ['Eigen richtlijn Draad', null],
    ];

    /** Per thema: [id(s), titel, ernst, waar, norm, bron]. */
    public const LIST = [
        'werking' => [
            [['load'], 'Pagina laadt', 'kritiek', 'pagina', 'De pagina opent binnen de time-out.', 'draad'],
            [['status'], 'Pagina geeft status 200', 'kritiek', 'pagina', 'Geen 404, 500 of andere foutcode.', 'draad'],
            [['requests'], 'Alle bestanden laden', 'hoog', 'pagina', 'Afbeeldingen, scripts en stylesheets geven geen fout.', 'draad'],
            [['links'], 'Interne links werken', 'hoog', 'site', 'Alle links naar de eigen site op de geteste pagina\'s, elke unieke link één keer (tot 1000). Stuk is: een foutcode (404, 410, 500 enz.), geen antwoord binnen 15 s, of meer dan 5 doorverwijzingen achter elkaar. Per kapotte link staat erbij op welke pagina\'s hij staat. Externe links tellen nog niet mee.', 'draad'],
            [['links-redirect'], 'Links wijzen direct naar het juiste adres', 'laag', 'site', 'Een interne link die werkt, maar eerst via een doorverwijzing (301, 302) gaat, bijvoorbeeld een oud adres of http in plaats van https. Ketens van meer stappen staan erbij.', 'google'],
            [['console'], 'Geen JavaScript-fouten', 'middel', 'pagina', 'Geen fouten in de browserconsole.', 'draad'],
        ],
        'schermen' => [
            [['viewport'], 'Viewport-instelling voor mobiel', 'hoog', 'pagina', 'Een meta viewport met width=device-width.', 'google'],
            [['overflow-375', 'overflow-768'], 'Geen horizontaal scrollen', 'hoog', 'pagina', 'Op 375 en 768 pixels breed past alles in het scherm.', 'draad'],
            [['ff', 'wk'], 'Werkt in Firefox en Safari (WebKit)', 'hoog', 'pagina', 'De pagina laadt, zonder JavaScript-fouten of horizontaal scrollen die Chrome niet heeft.', 'draad'],
        ],
        'snelheid' => [
            [['lcp-mobile', 'lcp-desktop'], 'Grootste element binnen 2,5 s (LCP)', 'hoog', 'eerste', 'Largest Contentful Paint ≤ 2,5 s, mobiel en desktop.', 'cwv'],
            [['cls-mobile', 'cls-desktop'], 'Pagina verspringt niet (CLS)', 'hoog', 'eerste', 'Cumulative Layout Shift ≤ 0,1.', 'cwv'],
            [['tbt-mobile', 'tbt-desktop'], 'Blokkeertijd (TBT)', 'middel', 'eerste', 'Total Blocking Time ≤ 200 ms.', 'lighthouse'],
            [['fcp-mobile', 'fcp-desktop'], 'Eerste inhoud (FCP)', 'middel', 'eerste', 'First Contentful Paint ≤ 1,8 s.', 'lighthouse'],
            [['weight'], 'Pagina kleiner dan 3 MB', 'middel', 'eerste', 'Alles wat de pagina laadt bij elkaar.', 'draad'],
        ],
        'toegankelijkheid' => [
            [['axe-*'], 'Alle automatische WCAG-regels van axe', 'per regel', 'pagina', 'WCAG 2.0, 2.1 en 2.2, niveau A en AA. Ernst volgt axe: critical = kritiek, serious = hoog, moderate = middel, minor = laag.', 'axe'],
            [['lang'], 'Taal van de pagina is ingesteld', 'hoog', 'pagina', 'html lang is gezet (WCAG 3.1.1).', 'wcag'],
            [['motion'], 'Beweging stopt bij "verminder beweging"', 'middel', 'pagina', 'Met prefers-reduced-motion staan animaties stil (WCAG 2.3.3).', 'wcag'],
        ],
        'veiligheid' => [
            [['https'], 'Site draait op https', 'kritiek', 'site', 'De site opent via https.', 'internetnl'],
            [['cert'], 'Certificaat is geldig', 'kritiek', 'site', 'Vertrouwd certificaat, nog minstens 14 dagen geldig.', 'internetnl'],
            [['https-redirect'], 'http stuurt door naar https', 'hoog', 'site', 'Een http-adres stuurt direct door naar https.', 'internetnl'],
            [['tls-modern'], 'Alleen TLS 1.2 en 1.3', 'hoog', 'site', 'TLS 1.0 en 1.1 staan uit.', 'internetnl'],
            [['hsts'], 'Strict-Transport-Security staat aan', 'hoog', 'site', 'De HSTS-header is gezet.', 'internetnl'],
            [['trackers'], 'Geen trackers vóór toestemming', 'hoog', 'eerste', 'Geen analytics of advertentiescripts voordat de bezoeker toestemming geeft.', 'avg'],
            [['cookies'], 'Geen cookies van derden vóór toestemming', 'hoog', 'eerste', 'Geen cookies van andere domeinen voordat de bezoeker toestemming geeft.', 'avg'],
            [['csp'], 'Content-Security-Policy is ingesteld', 'middel', 'site', 'De CSP-header is gezet.', 'owasp'],
            [['spf'], 'SPF-record voor mail', 'middel', 'site', 'Het domein heeft een SPF-record.', 'internetnl'],
            [['dmarc'], 'DMARC-beleid voor mail', 'middel', 'site', 'Het domein heeft een DMARC-record.', 'internetnl'],
            [['nosniff'], 'X-Content-Type-Options: nosniff', 'laag', 'site', 'De header is gezet.', 'owasp'],
            [['referrer'], 'Referrer-Policy is ingesteld', 'laag', 'site', 'De header is gezet.', 'owasp'],
        ],
        'google' => [
            [['noindex'], 'Pagina mag in Google', 'kritiek', 'pagina', 'Geen noindex, tenzij bij de test "hoort niet vindbaar te zijn" aanstaat.', 'google'],
            [['title'], 'Paginatitel tussen 10 en 70 tekens', 'hoog', 'pagina', 'Richtlijn van Draad: maximaal 70 tekens.', 'draad'],
            [['title-65'], 'Paginatitel liefst niet langer dan 65 tekens', 'laag', 'pagina', 'Tussen 66 en 70 tekens kapt Google soms al af.', 'google'],
            [['desc'], 'Meta-omschrijving aanwezig', 'middel', 'pagina', 'Minstens 50 tekens.', 'google'],
            [['h1'], 'Precies één h1', 'middel', 'pagina', 'Eén hoofdtitel per pagina.', 'draad'],
            [['robots'], 'robots.txt bestaat', 'middel', 'site', '/robots.txt is bereikbaar.', 'google'],
            [['sitemap'], 'Er is een sitemap', 'middel', 'site', 'Een XML-sitemap op /sitemap.xml of genoemd in robots.txt.', 'google'],
            [['canonical'], 'Canonical-link aanwezig', 'laag', 'pagina', 'Een link rel=canonical.', 'google'],
        ],
        'ai' => [
            [['ssr'], 'Tekst staat in de HTML', 'hoog', 'pagina', 'Minstens de helft van de tekst staat er al zonder JavaScript; AI-crawlers draaien vaak geen JavaScript.', 'draad'],
            [['ai-bots'], 'AI-zoekmachines mogen de site lezen', 'middel', 'site', 'robots.txt blokkeert GPTBot, ClaudeBot, PerplexityBot, Google-Extended en CCBot niet.', 'draad'],
            [['jsonld'], 'Gestructureerde gegevens', 'middel', 'pagina', 'JSON-LD volgens schema.org.', 'schema'],
            [['llms'], 'llms.txt bestaat', 'laag', 'site', '/llms.txt is bereikbaar.', 'llms'],
        ],
        'agents' => [
            [['bot-toegang'], 'AI-agents worden niet geweerd', 'hoog', 'site', 'De homepage opent voor ChatGPT-User, Claude-User en Perplexity-User: geen 401, 403, 429 of 503 en geen uitdagingspagina van een botbescherming.', 'draad'],
            [['robots-agents'], 'robots.txt laat AI-agents toe', 'middel', 'site', 'robots.txt blokkeert de agents die namens een mens de site bezoeken niet (ChatGPT-User, Claude-User, Perplexity-User).', 'draad'],
            [['klikbaar'], 'Klikbare elementen zijn echte knoppen of links', 'hoog', 'pagina', 'Geen div of span met onclick of een eigen cursor: pointer. Agents lezen de toegankelijkheidsboom; daarin bestaat zo\'n element niet als knop.', 'wcag'],
            [['velden'], 'Invoervelden hebben een naam', 'hoog', 'pagina', 'Elk zichtbaar veld heeft een label, aria-label of title. Een placeholder telt niet.', 'wcag'],
            [['formulier'], 'Velden staan in een formulier met een verzendknop', 'middel', 'pagina', 'Velden (behalve zoekvelden) staan in een form, en elk formulier heeft een verzendknop.', 'draad'],
            [['autocomplete'], 'Velden zeggen wat erin hoort', 'middel', 'pagina', 'Velden voor naam, e-mail, telefoon en postcode hebben het juiste type en een autocomplete-waarde.', 'whatwg'],
            [['captcha'], 'Geen CAPTCHA op de pagina', 'middel', 'pagina', 'Geen reCAPTCHA, hCaptcha, Turnstile of Friendly Captcha. Die houden ook agents tegen die namens een klant iets doen.', 'draad'],
            [['linkteksten'], 'Linkteksten zeggen waar ze heen gaan', 'laag', 'pagina', 'Geen links met alleen "lees meer", "klik hier" en dergelijke, tenzij ze een aria-label hebben.', 'wcag'],
            [['contact'], 'Contactgegevens zijn machineleesbaar', 'middel', 'site', 'Op minstens één geteste pagina een tel:- of mailto:-link, of telefoon of e-mail in JSON-LD.', 'schema'],
            [['webmcp'], 'De site biedt acties aan voor agents (WebMCP)', 'laag', 'site', 'Een formulier met toolname of een script dat navigator.modelContext gebruikt. Nieuwe standaard; nog weinig sites hebben het.', 'webmcp'],
        ],
        'ontwerp' => [
            [['laden', 'koppeling'], "Ontwerp is te openen en de pagina's zijn gekoppeld", 'kritiek', 'site', "De suite opent het ontwerp in Studio en vindt dezelfde pagina's op de site.", 'draad'],
            [['*-*', 'rollen'], 'Stijl gelijk aan het ontwerp', 'per eigenschap', 'pagina', 'Lettertype, grootte, dikte, kleuren, afronding en ruimte van koppen, tekst, links, knoppen en velden, op 375 en 1440 pixels.', 'draad'],
            [['koppen'], 'Alle koppen uit het ontwerp staan op de site', 'middel', 'pagina', 'Koppen (h1 tot h3) uit het ontwerp die op de site ontbreken: een weggevallen sectie of andere tekst.', 'draad'],
        ],
    ];
}
