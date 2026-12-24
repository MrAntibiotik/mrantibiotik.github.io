// Мови сайту для сервера: заголовки й описи сторінок, hreflang, мова документа.
// Українська — без префікса; /en /cs /pl — переклади (текст сторінки перекладає /site/i18n/engine.js).
const BASE = 'https://www.mrantibiotik.com';
const LANGS = ['uk', 'en', 'cs', 'pl', 'fr'];
const LOC = { uk: 'uk_UA', en: 'en_GB', cs: 'cs_CZ', pl: 'pl_PL', fr: 'fr_FR' };
const pick = l => (LANGS.includes(l) ? l : 'uk');

const META = {
  en: {
    '': ['Mr Antibiotik — gaming streams in Ukrainian, WN8 calculator and WoT modpack', 'Mr Antibiotik (Ruslan Doroshenko) — veteran, combat medic and Ukrainian World of Tanks streamer. WN8 calculator, combined damage for 3 marks, Ace Tanker XP, WoT modpack.'],
    wn8: ['World of Tanks WN8 calculator for EU, NA, Asia — session, 24 h, 7 days · Mr Antibiotik', 'Free WN8 calculator for World of Tanks: pick the EU, NA or Asia server, enter a nickname and see WN8, damage and win rate for the session, 24 hours, 7 and 30 days, 1000 battles and all time. By streamer Mr Antibiotik.'],
    tanks: ['WoT tanks: combined damage for 3 marks, Ace Tanker XP, characteristics · Mr Antibiotik', 'All World of Tanks tanks: how much combined damage (damage + assist) you need for 1, 2 and 3 marks, XP for Ace Tanker and classes, characteristics, armor and equipment.'],
    mods: ['WoT modpack for 2.4 — marks, Ace Tanker, session stats · Mr Antibiotik', 'Free World of Tanks 2.4 modpack by Mr Antibiotik: in-battle mark percentage, Ace Tanker XP in the garage, session statistics, server reticle, reward auto-claim. Installer or ZIP.'],
    about: ['Ruslan Doroshenko — Mr Antibiotik, veteran and World of Tanks streamer', 'Ruslan Serhiyovych Doroshenko (Mr Antibiotik) — veteran, combat medic 2022–2023, Ukrainian streamer of World of Tanks, PUBG, Elden Ring, S.T.A.L.K.E.R. No Russian content.'],
    links: ['Where to watch Mr Antibiotik streams: Twitch, YouTube, TikTok, Telegram, Discord', 'Mr Antibiotik streams in Ukrainian — Twitch, YouTube, TikTok, the “Field Hospital” Telegram channel, Discord and Instagram. Tanks, PUBG and other games.'],
    donate: ['Support the Mr Antibiotik channel — donations, part goes to the Armed Forces', 'Support Ukrainian streamer Mr Antibiotik (Ruslan Doroshenko): Donatello, Donatik, Monobank, PayPal. Part of the donations supports the Armed Forces of Ukraine.'],
    zvit: ['Mr Antibiotik fundraising reports — where the donations went', 'Reports on Mr Antibiotik\'s charity fundraisers: thermal imagers, EW systems, evacuation vehicles, night vision, drone detectors for the 254th battalion of the 118th TDF brigade, Okhmatdyt. Photos and links to posts.'],
    replays: ['World of Tanks player replays — best battles · Mr Antibiotik', 'Replays of the best World of Tanks battles from players: tank, map, damage, assist, kills, medals and result. Upload your replay — the best battles make it into Mr Antibiotik\'s videos.'],
    merch: ['Mr Antibiotik merch — coming soon', 'Mr Antibiotik channel merch: the first collection is coming soon.']
  },
  cs: {
    '': ['Mr Antibiotik — herní streamy v ukrajinštině, kalkulačka WN8 a modpack pro WoT', 'Mr Antibiotik (Ruslan Dorošenko) — veterán, bojový zdravotník a ukrajinský streamer World of Tanks. Kalkulačka WN8, kombinované poškození na 3 značky, zkušenosti na Mistra, modpack pro WoT.'],
    wn8: ['Kalkulačka WN8 pro World of Tanks EU, NA, Asia — relace, 24 h, 7 dní · Mr Antibiotik', 'Bezplatná kalkulačka WN8 pro World of Tanks: vyber server EU, NA nebo Asia, zadej přezdívku a sleduj WN8, poškození a % výher za relaci, 24 hodin, 7 a 30 dní, 1000 bitev i celkově. Od streamera Mr Antibiotik.'],
    tanks: ['Tanky WoT: kombinované poškození na 3 značky, zkušenosti na Mistra, parametry · Mr Antibiotik', 'Všechny tanky World of Tanks: kolik kombinovaného poškození (poškození + asistence) je potřeba na 1, 2 a 3 značky, zkušenosti na Mistra a třídy, parametry, pancíř a vybavení.'],
    mods: ['Modpack pro WoT 2.4 — značky, Mistr, statistiky relace · Mr Antibiotik', 'Bezplatný modpack pro World of Tanks 2.4 od Mr Antibiotik: procento značky v bitvě, zkušenosti na Mistra v garáži, statistiky relace, serverový zaměřovač, automatické vybírání odměn. Instalátor nebo ZIP.'],
    about: ['Ruslan Dorošenko — Mr Antibiotik, veterán a streamer World of Tanks', 'Ruslan Serhijovyč Dorošenko (Mr Antibiotik) — veterán, bojový zdravotník 2022–2023, ukrajinský streamer World of Tanks, PUBG, Elden Ring, S.T.A.L.K.E.R. Bez ruského obsahu.'],
    links: ['Kde sledovat streamy Mr Antibiotik: Twitch, YouTube, TikTok, Telegram, Discord', 'Streamy Mr Antibiotik v ukrajinštině — Twitch, YouTube, TikTok, telegramový kanál „Polní nemocnice“, Discord a Instagram. Tanky, PUBG a další hry.'],
    donate: ['Podpořit kanál Mr Antibiotik — dary, část jde ukrajinské armádě', 'Podpoř ukrajinského streamera Mr Antibiotik (Ruslan Dorošenko): Donatello, Donatik, Monobank, PayPal. Část darů jde na podporu ukrajinské armády.'],
    zvit: ['Zprávy ze sbírek Mr Antibiotik — kam šly dary', 'Zprávy z charitativních sbírek streamera Mr Antibiotik: termovize, systémy REB, evakuační auta, noční vidění, detektory dronů pro 254. prapor 118. brigády územní obrany, Ochmatdyt. Fotky a odkazy na příspěvky.'],
    replays: ['Replaye hráčů World of Tanks — nejlepší bitvy · Mr Antibiotik', 'Replaye nejlepších bitev ve World of Tanks od hráčů: tank, mapa, poškození, asistence, zničení, medaile a výsledek. Nahraj svůj replay — nejlepší bitvy se dostanou do videí Mr Antibiotik.'],
    merch: ['Merch Mr Antibiotik — brzy', 'Merch kanálu Mr Antibiotik: první kolekce už brzy.']
  },
  pl: {
    '': ['Mr Antibiotik — streamy po ukraińsku, kalkulator WN8 i modpack do WoT', 'Mr Antibiotik (Rusłan Doroszenko) — weteran, medyk polowy i ukraiński streamer World of Tanks. Kalkulator WN8, łączne obrażenia na 3 biegłości, doświadczenie na Asa Pancernego, modpack do WoT.'],
    wn8: ['Kalkulator WN8 do World of Tanks EU, NA, Asia — sesja, 24 h, 7 dni · Mr Antibiotik', 'Darmowy kalkulator WN8 do World of Tanks: wybierz serwer EU, NA lub Asia, wpisz nick i zobacz WN8, obrażenia i % zwycięstw z sesji, 24 godzin, 7 i 30 dni, 1000 bitew i całego okresu. Od streamera Mr Antibiotik.'],
    tanks: ['Czołgi WoT: łączne obrażenia na 3 biegłości, doświadczenie na Asa, parametry · Mr Antibiotik', 'Wszystkie czołgi World of Tanks: ile łącznych obrażeń (obrażenia + asysta) trzeba na 1, 2 i 3 biegłości, doświadczenie na Asa Pancernego i klasy, parametry, pancerz i wyposażenie.'],
    mods: ['Modpack do WoT 2.4 — biegłości, As Pancerny, statystyki sesji · Mr Antibiotik', 'Darmowy modpack do World of Tanks 2.4 od Mr Antibiotik: procent biegłości w bitwie, doświadczenie na Asa Pancernego w garażu, statystyki sesji, celownik serwerowy, automatyczny odbiór nagród. Instalator lub ZIP.'],
    about: ['Rusłan Doroszenko — Mr Antibiotik, weteran i streamer World of Tanks', 'Rusłan Serhijowycz Doroszenko (Mr Antibiotik) — weteran, medyk polowy 2022–2023, ukraiński streamer World of Tanks, PUBG, Elden Ring, S.T.A.L.K.E.R. Bez rosyjskich treści.'],
    links: ['Gdzie oglądać streamy Mr Antibiotik: Twitch, YouTube, TikTok, Telegram, Discord', 'Streamy Mr Antibiotik po ukraińsku — Twitch, YouTube, TikTok, kanał Telegram „Szpital polowy”, Discord i Instagram. Czołgi, PUBG i inne gry.'],
    donate: ['Wesprzyj kanał Mr Antibiotik — wpłaty, część dla Sił Zbrojnych Ukrainy', 'Wesprzyj ukraińskiego streamera Mr Antibiotik (Rusłan Doroszenko): Donatello, Donatik, Monobank, PayPal. Część wpłat idzie na wsparcie Sił Zbrojnych Ukrainy.'],
    zvit: ['Raporty ze zbiórek Mr Antibiotik — na co poszły wpłaty', 'Raporty z charytatywnych zbiórek streamera Mr Antibiotik: termowizory, systemy WRE, auta ewakuacyjne, noktowizory, detektory dronów dla 254. batalionu 118. brygady OT, Ochmatdyt. Zdjęcia i linki do wpisów.'],
    replays: ['Powtórki graczy World of Tanks — najlepsze bitwy · Mr Antibiotik', 'Powtórki najlepszych bitew World of Tanks od graczy: czołg, mapa, obrażenia, asysta, zniszczenia, medale i wynik. Wgraj swoją powtórkę — najlepsze bitwy trafią do filmów Mr Antibiotik.'],
    merch: ['Merch Mr Antibiotik — wkrótce', 'Merch kanału Mr Antibiotik: pierwsza kolekcja już wkrótce.']
  },
  fr: {
    '': ['Mr Antibiotik — streams de jeux en ukrainien, calculateur WN8 et modpack WoT', 'Mr Antibiotik (Ruslan Doroshenko) — vétéran, infirmier de combat et streamer ukrainien de World of Tanks. Calculateur WN8, dégâts combinés pour 3 marques, XP pour l\'As, modpack WoT.'],
    wn8: ['Calculateur WN8 World of Tanks EU, NA, Asia — session, 24 h, 7 jours · Mr Antibiotik', 'Calculateur WN8 gratuit pour World of Tanks : choisis le serveur EU, NA ou Asia, entre un pseudo et vois le WN8, les dégâts et le taux de victoire sur la session, 24 heures, 7 et 30 jours, 1000 batailles et toute la période. Par le streamer Mr Antibiotik.'],
    tanks: ['Chars WoT : dégâts combinés pour 3 marques, XP pour l\'As, caractéristiques · Mr Antibiotik', 'Tous les chars de World of Tanks : combien de dégâts combinés (dégâts + assistance) il faut pour 1, 2 et 3 marques, l\'XP pour l\'As et les classes, caractéristiques, blindage et équipement.'],
    mods: ['Modpack WoT pour 2.4 — marques, As, statistiques de session · Mr Antibiotik', 'Modpack gratuit pour World of Tanks 2.4 par Mr Antibiotik : pourcentage de marque en bataille, XP pour l\'As au garage, statistiques de session, réticule serveur, réclamation automatique des récompenses. Installateur ou ZIP.'],
    about: ['Ruslan Doroshenko — Mr Antibiotik, vétéran et streamer World of Tanks', 'Ruslan Serhiyovych Doroshenko (Mr Antibiotik) — vétéran, infirmier de combat 2022–2023, streamer ukrainien de World of Tanks, PUBG, Elden Ring, S.T.A.L.K.E.R. Aucun contenu russe.'],
    links: ['Où regarder les streams de Mr Antibiotik : Twitch, YouTube, TikTok, Telegram, Discord', 'Les streams de Mr Antibiotik en ukrainien — Twitch, YouTube, TikTok, la chaîne Telegram « Hôpital de campagne », Discord et Instagram. Chars, PUBG et autres jeux.'],
    donate: ['Soutenir la chaîne Mr Antibiotik — dons, une partie va aux Forces armées', 'Soutiens le streamer ukrainien Mr Antibiotik (Ruslan Doroshenko) : Donatello, Donatik, Monobank, PayPal. Une partie des dons soutient les Forces armées de l\'Ukraine.'],
    zvit: ['Rapports des collectes de Mr Antibiotik — où sont allés les dons', 'Rapports des collectes caritatives du streamer Mr Antibiotik : caméras thermiques, brouilleurs, véhicules d\'évacuation, vision nocturne, détecteurs de drones pour le 254e bataillon de la 118e brigade, Okhmatdyt. Photos et liens vers les publications.'],
    replays: ['Replays des joueurs World of Tanks — meilleures batailles · Mr Antibiotik', 'Replays des meilleures batailles World of Tanks des joueurs : char, carte, dégâts, assistance, destructions, médailles et résultat. Envoie ton replay — les meilleures batailles vont dans les vidéos de Mr Antibiotik.'],
    merch: ['Merch Mr Antibiotik — bientôt', 'Merch de la chaîne Mr Antibiotik : la première collection arrive bientôt.']
  }
};
const OGD = { en: 'A veteran and combat medic streams World of Tanks in Ukrainian. WN8 calculator, combined damage for 3 marks, WoT modpack.', cs: 'Veterán a bojový zdravotník streamuje World of Tanks v ukrajinštině. Kalkulačka WN8, kombinované poškození na 3 značky, modpack pro WoT.', pl: 'Weteran i medyk polowy streamuje World of Tanks po ukraińsku. Kalkulator WN8, łączne obrażenia na 3 biegłości, modpack do WoT.', fr: 'Un vétéran et infirmier de combat streame World of Tanks en ukrainien. Calculateur WN8, dégâts combinés pour 3 marques, modpack WoT.' };

const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const url = (l, p) => BASE + (l === 'uk' ? '' : '/' + l) + (p === '/' ? (l === 'uk' ? '/' : '') : p);

// p — шлях без мовного префікса ('/', '/tanks', '/t/123-IS-7')
function localize(h, lang, p, meta) {
  const l = pick(lang);
  h = h.replace(/<link rel="alternate" hreflang="[^"]*" href="[^"]*">\n?/g, '');
  const alt = LANGS.map(x => `<link rel="alternate" hreflang="${x}" href="${esc(url(x, p))}">`).join('\n') + `\n<link rel="alternate" hreflang="x-default" href="${esc(url('uk', p))}">`;
  h = h.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${esc(url(l, p))}">\n${alt}`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${esc(url(l, p))}">`);
  if (l === 'uk') return h;
  h = h.replace('<html lang="uk">', `<html lang="${l}">`)
    .replace('<script src="/site/i18n/engine.js"></script>', `<script src="/site/i18n/${l}.js"></script>\n<script src="/site/i18n/engine.js"></script>`)
    .replace(/<meta property="og:locale" content="[^"]*">/, `<meta property="og:locale" content="${LOC[l]}">\n<meta property="og:locale:alternate" content="uk_UA">`);
  const m = meta || (META[l] || {})[p.replace(/^\//, '')] || (META[l] || {})[''];
  if (m) {
    h = h.replace(/<title>[^<]*<\/title>/, `<title>${esc(m[0])}</title>`)
      .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(m[1])}">`)
      .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(m[0])}">`)
      .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(m[2] || (p === '/' ? OGD[l] : m[1]))}">`);
  }
  return h;
}
module.exports = { LANGS, META, localize, pick, url, BASE };
