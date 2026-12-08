# Draad Testsuite · technisch plan

Versie 1 · 4 december 2026 · hoort bij het algemene plan van 26 november 2026

Dit plan beschrijft hoe we test.draad.nl bouwen. Het volgt het algemene plan: één invoerscherm, één score, één rapport, negen thema's, vier tests, geen AI in de suite zelf.

---

## 1. Stack: dezelfde als Studio

Studio draait op Laravel met Inertia en React, gebouwd met Vite, met Google-login en een MCP-koppeling op `/mcp`. De testsuite krijgt precies dezelfde opzet, zodat iedereen die aan Studio werkt ook hier verder kan.

| Laag | Keuze |
|---|---|
| App | Laravel 13, PHP 8.4 |
| Frontend | Inertia 2 + React, Vite 8, Tailwind 4, in de huisstijl van Draad (Hanken Grotesk, dot-matrix cijfers) |
| Login | Socialite met Google, alleen `@draad.nl` |
| Database | MySQL 8.4, net als Studio. Ruwe meetdata in JSON-kolommen |
| Wachtrij | Redis + Horizon |
| Metingen | Eén Node-runner in dezelfde repo (`runner/`): Playwright, axe-core, Lighthouse |
| MCP | `laravel/mcp` op `test.draad.nl/mcp`, OAuth met dezelfde Google-login |
| PDF | Playwright `page.pdf()` vanuit de runner, op een aparte printpagina |
| Hosting | Zelfde aanpak als Studio (nginx), met een aparte worker-server voor de browsers |

Er komt bewust **geen** aparte microservice, geen websockets en geen beheerscherm voor teksten. Dat kan later als het nodig blijkt.

## 2. Hoe het in elkaar zit

```
Medewerker ──► test.draad.nl (Laravel + Inertia/React)
Claude     ──► test.draad.nl/mcp  (zelfde Google-login)
                    │
                    ▼
            Redis + Horizon
     ┌──────────┬───────────┬──────────┐
  browser    lighthouse    http      default
     │           │           │
     └─► node runner/cli.mjs ◄┘        (Playwright · axe · Lighthouse)
                    │
                    ▼
             geteste website           internet.nl Batch API · Studio (ontwerp)
                    │
                    ▼
     ScoreRun (PHP, zonder AI) ──► rapport · PDF · klant-PDF
```

**De runner.** Laravel-jobs starten `node runner/cli.mjs <taak>` met Symfony Process. De invoer gaat als JSON via stdin, de uitvoer komt als JSON via stdout. Geen extra service om te deployen of te beveiligen, Horizon bepaalt hoeveel er tegelijk draaien, en een crash neemt de worker niet mee.

**Browsers.** Playwright met Chromium, Firefox, WebKit en echte Edge (`channel: 'msedge'`). Echte Safari draait niet op Linux. In het rapport heet het daarom **"WebKit (Safari-engine)"**, met een vaste uitlegregel. iOS-specifieke fouten vangen we in v1 niet.

## 3. Van URL tot score

```
StartRun ─► Pagina's vinden ─► per pagina meten ─► site-checks ─► ScoreRun ─► rapport
```

1. **Pagina's vinden**
   - *Eén pagina*: de ingevoerde URL.
   - *Steekproef*: homepage, vaste pagina's en één per sjabloon. Het sjabloon herkennen we zonder AI: body-classes (WordPress `page-template-*`, `single-*`), anders een vingerafdruk van de DOM-structuur. De keuze wordt per site opgeslagen, zodat een hertest dezelfde pagina's gebruikt. Zelf maximaal vijf pagina's toevoegen.
   - *Volledige scan*: sitemap plus crawl (Crawlee), maximaal 2.000 pagina's.
   - *Voor en na*: dezelfde 10 paden op twee adressen, als twee runs in één groep. Een lijst sites geeft een groep per paar.
2. **Per pagina meten** (wachtrij `browser`). Eén browsercontext per pagina, op 375, 768 en 1440 pixels breed. In één bezoek per breedte: axe, consolefouten, koppen en meta, formulieren, links, stijlen voor Ontwerp en tekst voor Inhoud. Daarna een korte ronde in Firefox, WebKit en Edge.
3. **Lighthouse** (wachtrij `lighthouse`). Per pagina mobiel en desktop, in één run: Snelheid, SEO-basis en Agentic Browsing. Eén run per pagina bij de steekproef, de mediaan van drie bij Eén pagina.
4. **Site-checks** (wachtrij `http`, zonder browser): TLS en headers, geheime bestanden, robots.txt, sitemap, redirects, linkcheck, de versie zonder JavaScript, en internet.nl. Internet.nl vragen we direct bij de start aan, omdat het minuten kan duren.
5. **ScoreRun**. Rekent de score uit zodra alle jobs klaar zijn. Puur PHP, deterministisch.

**Tijdbudget.** Steekproef: 10 pagina-jobs en 20 Lighthouse-runs. Met 6 browserworkers en 3 Lighthouse-workers is dat 4 tot 6 minuten. Met ontwerp erbij blijft het onder de 10.

**Voortgang.** De runpagina vraagt elke 2 seconden de status op (Inertia `usePoll`). Geen websockets nodig.

## 4. Meten per thema

| Thema | Hoe we meten | Erkende meter |
|---|---|---|
| **Ontwerp** | Computed styles per rol (koppen, tekst, links, knoppen, velden, secties) op 3 breedtes. Kleurverschil in ΔE (culori), maten met ±2px of ±5% | Eigen methode, op basis van de skill van Fred |
| **Schermen en browsers** | Chromium, Firefox, WebKit, Edge × 3 breedtes. Horizontale scroll, elementen buiten beeld, afgesneden tekst, overlap, layout shift, JS-fouten per browser | Eigen controles |
| **Werking** | Linkcheck (HEAD, bij 405 GET), 404-pagina met echte 404-status, consolefouten, formulieren: labels, verplichte velden, versturen wordt onderschept en afgebroken | Eigen controles |
| **Snelheid** | Lighthouse 13 performance, mobiel en desktop. CrUX als extra info als die er is, telt niet mee | Lighthouse |
| **Toegankelijkheid** | axe-core 4.14 met WCAG 2.2 A en AA, plus een eigen toetsenbordtest (focus zichtbaar, tabvolgorde) | axe-core |
| **Veiligheid en privacy** | internet.nl Batch API, security headers, cookies en trackers vóór toestemming (lijst van Disconnect), geheime bestanden | internet.nl |
| **Vindbaar in Google** | Titels, meta, h1, canonical, noindex, robots.txt, sitemap, redirectketens, statuscodes, plus Lighthouse SEO | Lighthouse SEO als basis |
| **Vindbaar in AI** | robots.txt per AI-bot (GPTBot, OAI-SearchBot, ClaudeBot, Claude-SearchBot, PerplexityBot, Google-Extended, Applebot-Extended en meer), tekst zonder JS tegen tekst met JS, JSON-LD | Geen vaste norm |
| **Bruikbaar voor AI-agents** | Lighthouse Agentic Browsing: toegankelijkheidsboom, layout shift, llms.txt, ARD. De WebMCP-audits tonen we, maar ze tellen in v1 niet mee | Lighthouse, experimenteel |
| *Inhoud (telt niet mee)* | Spelling met nspell + de OpenTaal-woordenlijst, leesbaarheid met Flesch-Douma als indicatie. LiNT-II later | LiNT-II later |
| *NLDS-kleuren (telt niet mee)* | Pagina twee keer renderen, de tweede keer met andere `--nlds-*` tokens. Kleuren die niet meeveranderen staan vast in de CSS | Eigen methode |

**Geheime bestanden.** We vragen alleen de status op van bijvoorbeeld `.env`, `.git/HEAD`, back-ups en `phpinfo.php`. Bij een 200 lezen we hooguit de eerste byte en het content-type, om soft-404's te herkennen. De inhoud wordt nooit opgeslagen.

## 5. De score

- Elke controle heeft een gewicht: kritiek 10, hoog 5, middel 2, laag 1.
- Per controle tellen we op hoeveel van de geteste pagina's hij slaagt. Site-checks zijn 0 of 1.
- **Themascore** = 100 × (gewogen geslaagd) ÷ (gewogen totaal). Controles die niet te testen zijn of een bewuste keuze zijn, vallen uit teller en noemer.
- **Snelheid** neemt de Lighthouse-score over, gemiddeld over mobiel en desktop. **Bruikbaar voor AI-agents** is het aandeel geslaagde audits.
- **Totaal** = gemiddelde van de thema's die meedoen.
- **Drie blokkerende fouten** zetten het totaal op maximaal 69: open geheime bestanden, geen HTTPS, live site onvindbaar voor Google. Het vinkje "hoort niet vindbaar te zijn" heft alleen de laatste op. Een bewuste keuze kan een blokkerende fout niet opheffen.
- **Hertest**: elke bevinding krijgt een vingerafdruk. Vergelijken met de vorige run van hetzelfde type geeft opgelost, nieuw en open.

De controles staan in code: per controle een PHP-klasse met sleutel, thema, gewicht en evaluatie. De vaste teksten in gewone taal staan in `lang/nl/checks.php`: wat is er mis, waarom telt het, hoe los je het op, plus een klanttekst. Alles zit in git, en elke run onthoudt de `suite_version`.

## 6. Ontwerp vergelijken

**Geen projectwachtwoord.** Het projectwachtwoord in Studio is er voor de klant. Wie de suite gebruikt, is altijd een Draad-medewerker die al met Google is ingelogd. Studio vertrouwt de suite daarom rechtstreeks.

**Studio heeft de gegevens al.** Een project in Studio heeft `versions` (naam plus previewlink, bijvoorbeeld `website-concept/v1` en `website-concept/V2`), `current_version` en `sites` met de live adressen. Dat staat in de Studio-MCP (`studio_project_get`). Projecten van het type prototype zijn HTML uit een zip-upload, dus de stijl is eruit te halen. De suite toont de versies uit Studio in een keuzelijst, met de nieuwste als standaard.

**In Studio komen twee kleine endpoints bij**, alleen voor de testsuite. Ze hergebruiken die gegevens:

| Endpoint | Wat het doet |
|---|---|
| `GET /api/testsuite/projects?domain=www.test.nl` | Zoekt het project bij een domein. Geeft project, ontwerpversies en datum terug |
| `GET /api/testsuite/projects/{id}/design?version=` | Geeft per ontwerppagina een link die 15 minuten geldig is en alleen voor dat project werkt |

- De suite heeft één eigen sleutel voor Studio (Sanctum-token in `.env`) en stuurt bij elke vraag mee welke medewerker de test start.
- Studio controleert of die medewerker bij het project mag en houdt bij wie wat heeft opgehaald.
- De links lopen na 15 minuten af. De suite bewaart ze niet.

**Zo werkt het:**

1. Je vult het adres van de site in. De suite zoekt het project in Studio aan de hand van het domein en toont wat hij gevonden heeft. Je kunt een ander project of een oudere ontwerpversie kiezen.
2. De suite onthoudt de koppeling per site (`sites.studio_project_id`). Een hertest vraagt dus niets meer.
3. Omdat er geen wachtwoord meer in het spel is, kan een test met ontwerp ook via Claude en MCP starten.
4. Ontwerp en site worden allebei op 375, 768 en 1440 gerenderd. Per rol halen we de stijl op: lettertype, grootte, gewicht, regelhoogte, kleur, achtergrond, afronding, padding en afstanden tussen secties.
5. We vergelijken de meest voorkomende waarde per rol, niet de pixels. Andere tekst, foto's of paginalengte tellen dus niet mee.
6. Het rapport noemt welke ontwerpversie is gebruikt. Dat helpt ook bij het open punt over het bijhouden van het ontwerp.
7. Elk verschil wordt een bevinding met de ontwerpwaarde, de sitewaarde en de breedte. Met het vinkje "bewuste keuze" en een bron telt het niet meer mee, ook niet bij een hertest.

Dit is de skill van Fred, omgezet naar vaste regels en drempels zonder AI-oordeel. We bewaren alleen de stijlwaarden, niet het ontwerp zelf.

## 7. MCP-koppeling

Op `test.draad.nl/mcp`, achter dezelfde Google-login als de website, net als Studio.

| Tool | Wat het doet |
|---|---|
| `start_test` | Test starten (site, type, eventueel één thema). Met ontwerp als de site aan een Studio-project gekoppeld is |
| `get_run_status` | Voortgang |
| `list_runs`, `get_report`, `get_finding` | Rapport lezen, gepagineerd |
| `compare_runs` | Twee runs van hetzelfde type vergelijken |
| `get_design_diff` | Ontwerpverschillen, zodat Claude ze naast de feedback in Studio kan leggen |
| `add_claude_note` | Opmerking van Claude toevoegen. Staat apart in het rapport, verandert niets aan cijfer of bevindingen |

Er is bewust geen tool voor "bewuste keuze". Die verandert het cijfer, en dat blijft een handeling van een mens op de website.

De knop **"Loop dit rapport door met Claude"** opent Claude met een vaste prompt en het run-id. De instructies voor het beoordelen staan in de MCP-koppeling, zodat het bij iedereen hetzelfde gaat.

## 8. Rapport en PDF

- Bovenaan de score in dot-matrix cijfers, de negen thema's als balken en één regel over de grootste winst.
- Elk thema is open te klikken, met de bevindingen per controle: wat, waar, hoe op te lossen.
- Bij elke score het aantal pagina's waarop hij is gebaseerd.
- Altijd twee kanttekeningen: snelheid is gemeten in een test, en toegankelijkheid is geen officiële keuring.
- Wat niet te testen was, staat in een eigen blok.
- PDF en klant-PDF komen van een aparte printpagina, gerenderd door de runner. De klantversie laat interne velden en Claude-notities weg.
- Rapporten worden na één jaar automatisch verwijderd (`model:prune`).

## 9. Datamodel (kern)

| Tabel | Belangrijkste velden |
|---|---|
| `users` | google_id, email, name |
| `sites` | base_url, platform (wp, laravel, openstad, anders), is_nlds, studio_project_id, noindex_expected + reden |
| `sample_pages` | site_id, url, template_key, source (auto, handmatig), position |
| `run_groups` | type (voor_na), created_by |
| `runs` | site_id, group, role, type, theme_filter, with_design, status, phase, total_score, capped_by, theme_scores, page_count, suite_version, expires_at |
| `run_pages` | run_id, url, template_key, http_status, raw (json), screenshots |
| `findings` | run_id, run_page_id, check_key, theme, severity, status, fingerprint, detail, counts_in_score |
| `waivers` | site_id, check_key, scope, reason, source, user_id, revoked_at |
| `design_snapshots` | run_id, studio_project_id, design_version, tokens per breedte (geen ontwerpbestanden) |
| `claude_notes` | run_id, finding_id, user_id, body |
| `report_exports` | run_id, variant (intern, klant), path |

## 10. Infra

- **App-server**: 2 vCPU, 4 GB. nginx, PHP-FPM, MySQL, Redis.
- **Worker-server**: 8 vCPU, 16 GB. Horizon met `browser` max 6, `lighthouse` max 3, `http` max 10.
- Maximaal 3 runs tegelijk. De rest wacht, en de UI toont de plek in de rij.
- Netjes testen: maximaal 2 gelijktijdige verzoeken per geteste site, volledige scan maximaal 3 per seconde.
- Herkenbare bot: `DraadTestsuite/1.0 (+https://test.draad.nl/bot)`, met een pagina die uitlegt wat hij doet. Vast uitgaand IP, zodat klanten hem kunnen toelaten in hun firewall.
- Deploy: `npm ci --prefix runner` en `npx playwright install --with-deps`, daarna `horizon:terminate`.

## 11. Bouwen in blokken

| Blok | Wat | Dagen |
|---|---|---|
| 1. Fundament | Laravel-skelet, Google-login, sites, runs, pipeline, voortgang, score-engine | 5 |
| 2. Eerste thema's | Eén pagina en Steekproef met Werking, Veiligheid (eigen checks), Vindbaar in Google en in AI. Blokkerende fouten en het rapport | 8 |
| 3. Browserthema's | Toegankelijkheid, Snelheid, AI-agents, Schermen en browsers | 6 |
| 4. Rapport+ | Bewuste keuzes, hertest-vergelijking, PDF en klant-PDF, bewaartermijn, internet.nl | 5 |
| 5. MCP | OAuth, tools, Claude-notities, knop naar Claude | 4 |
| 6. Ontwerp | Twee Studio-endpoints, projectkoppeling per site, stijlextractie, vergelijken, NLDS-kleuren | 8 |
| 7. Volledige scan, Voor en na, Inhoud | Crawler, groepen, spelling en leesbaarheid | 7 |
| 8. Proefdraaien | Kalibreren op 10 echte Draad-sites | 5 |

**Totaal ongeveer 48 werkdagen.** Na blok 2, na ongeveer 2,5 week, is er een bruikbare eerste versie.

## 12. Risico's

- **WebKit is geen Safari.** Fouten die alleen op iPhone optreden, missen we. Beslissen of BrowserStack in fase 2 komt.
- **Agentic Browsing verandert nog.** We zetten de Lighthouse-versie vast. Gaat de meting mis, dan wordt het thema "niet testbaar".
- **Eigen controles geven vals alarm**, zoals overlap, afgesneden tekst en kleurverschil. Eerst kalibreren op bekende sites voordat ze meetellen.
- **Snelheid schommelt** met 5 tot 10 punten door de belasting van de worker. Maximaal 3 Lighthouse-runs tegelijk.
- **Firewalls** zoals Cloudflare blokkeren soms headless browsers. Daarom vast IP en een uitleg voor de klant.
- **Testen van andermans site** raakt aan pentesten. Daarom alleen statuscodes bij geheime bestanden, formulieren nooit echt versturen en een herkenbare bot.

## 13. Open beslissingen

1. **Studio-API.** Twee endpoints in Studio (zie hoofdstuk 6). Versies en live sites staan al bij het project. Wie bouwt ze, en zijn de `sites` bij projecten goed genoeg ingevuld om het project via het domein te vinden?
2. **internet.nl.** Toegang tot de Batch API aanvragen. Draad komt waarschijnlijk in aanmerking door het werk voor gemeenten. Anders wordt het een eigen internet.nl-installatie of testssl.sh.
3. **Echte Safari.** BrowserStack in fase 2, of blijft WebKit genoeg?
4. **Server.** Komt de worker-server bij dezelfde hoster als Studio, en delen we de database-server?
5. **Bijhouden van het ontwerp.** Het open punt uit het algemene plan: in Studio of in de repository.
