/* F.T.N. — Sous-assistant portail artiste (staging, 2026-12-05).
   Patron : bunkers-autogestion.js / marketpulse-assistant.js (IIFE, vérification
   60 s, localStorage, rapport local, réel seulement).
   Rôle spécifique (PRIORITÉ) : portail artiste F.T.N. — rock/métal, 40 titres.
   Expert en sa matière : F.T.N. : 40 titres rock/métal, formation complète 5 membres, chaîne YouTube @officialftn.
   Reçoit des tâches (enveloppe v1) d’OMEGA, de Steve, d’un autre assistant ou
   d’un serveur ; exécute uniquement ce que le portail sait déjà faire en
   staging (vérification MP3 par HEAD 200, vérification des liens, lecture
   des compteurs vérifiés, compte-rendu).
   SECOURS HORS RÔLE (précision Steve) : quand le répartiteur confie une tâche
   hors rôle en secours (spécialiste saturé, hors ligne, bascule — marqué
   payload.fallback / payload.fallbackReason), le portail l’ACCEPTE s’il peut
   honnêtement l’exécuter avec ses capacités réelles en staging ; sinon il
   refuse avec la raison honnête. Le rôle spécifique reste la PRIORITÉ :
   une tâche dans le rôle passe devant une tâche de secours (file prioritaire,
   secours refusé quand la capacité est atteinte). Chaque tâche exécutée hors
   rôle est signalée (result.fallback = true, compteurs.tasksFallback, rapport).
   En staging, un secours ne prend que des vérifications en staging, jamais
   de tâche live (payload.live = true refusé ; URL live du portail refusée).
   BANQUE DE DONNÉES LOCALE ULTRA NANO (précision Steve) : le portail fait
   grandir LUI-MÊME sa banque de données dans sa matière (MP3 vérifiés,
   compteurs observés, liens vérifiés de l’artiste). À chaque tâche exécutée
   et chaque mesure vérifiée, le résultat RÉEL est enregistré (type de tâche,
   résultat, source, horodatage) — jamais rien d’inventé. Stockage COMPACT :
   clés courtes (t/i/y/k/s/r/o), résultats minimaux, taille mesurée en octets
   (getBank().bytes, getStatus().storage) — jamais ré-encoder les MP3, la
   banque ne contient que des mesures et des textes. Taille plafonnée à
   200 entrées (la plus ancienne est effacée). Lisible par OMEGA en
   couche 1 : getDataBank() (forme lisible) + getBank() + résumé dans
   getStatus() et buildReport(), et clé localStorage ftn-subassistant-v1-bank.
   OBJECTIFS MESURÉS (Steve 2026-12-05, patch 2026-12-06) : (1) Performance —
   taux de réussite tâches et vérifications mesurés (getStatus().performance) ;
   (2) Vitesse — latence réelle en ms de chaque tâche et vérification
   (getStatus().latency) ; (3) Auto-calibration — l'intervalle de vérification
   s'ajuste seul selon la charge mesurée (60 s de base, ×2 jusqu'à 240 s quand
   saturé, retour progressif quand ok) ; (4) Légèreté ULTRA NANO — voir banque
   ci-dessus ; (5) Auto-stabilisation — bascule primaire→secours mesurée et
   comptée, retour au primaire quand il revient (getStatus().connectors).
   CLÉ D'IDEMPOTENCE (format unique, coordinateur 2026-12-06) :
   "<type>:<yyyymmdd>:<cible>:<seq>" — seq tiré de l'id de l'enveloppe
   "task-<app>-<yyyymmdd>-<seq>" ; même enveloppe renvoyée = même clé =
   résultat rejoué sans ré-exécution ; tâche distincte (seq différent) =
   clé distincte = exécutée. L'ancien format sans seq est rejeté comme
   invalide (rupture propre : rien n'est en ligne). Date <yyyymmdd> = date
   telle qu'écrite dans createdAt (jamais convertie en UTC). Cible <cible> = destinataire (env.to) — alignement 2026-12-06 (jamais les champs du payload).
   Ce qu’il ne fait PAS : aucun envoi vers une route inexistante (le canal
   POST /api/omega/app-report n’existe pas sur le serveur v1.3.39 — le rapport
   est conservé localement en attendant) ; AUCUNE vérification en live du
   portail lui-même (dépôt GitHub ftn inexistant, 404 — création bloquée
   403, Steve seul peut le créer) ; aucune mise en ligne, aucun argent, aucun
   secret, aucune écriture GitHub. Réel seulement : un chiffre non mesuré est
   absent (« unknown »), jamais 0 inventé ni estimé.
   Catalogue intégré (vérifié, source : assets/lecteur-playlist.json) :
   40 titres (méta), 38 MP3 vérifiés HEAD 200 — lecteur 43 titres / 39 jouables / 38 URLs uniques — 43 titres au lecteur, 39 jouables, 38 MP3 uniques, 42 lien(s) d’écoute.
   Branchement (DOCUMENTÉ, NON APPLIQUÉ — index.html non modifié) :
   Insérer après la ligne 1254 de index.html (<script src="assets/discographie.js" defer></script>) : <script src="assets/ftn-subassistant.js" defer></script> — NON APPLIQUÉ (index.html non modifié).
   Notes honnêtes du portail : Comptes à réconcilier — méta 40 titres / 38 MP3 vs lecteur 43 titres / 39 jouables / 38 URLs uniques (doublon tired-of-pain.mp3 ×2) vs 39 FTN_ALBUMS ; 2 MP3 Holes contradictoires (backup les liste, page dit « à venir » — 38 retenu, choix conservateur) ; 44 vs 45 vidéos YouTube — à trancher par Steve ; Clé promo localStorage « sf_promo » partagée avec Steve Fame — à isoler ; Formation complète 5 membres : Steve Fame (chant), Daniel Roy (guitare lead), Yvan Magny (batterie), Jason Newsted (basse), Dave Grohl (guitare rythmique) */
(function (root) {
  "use strict";

  var LS_KEY = "ftn-subassistant-v1";
  var CHECK_EVERY_MS = 60000;
  var MAX_CHECKS = 20;
  var MAX_REPORTS = 20;
  var MAX_BANK_ENTRIES = 200;
  var PRIMARY = "https://fame-server.thastevefame.workers.dev";
  var BACKUP = "https://fame-server-backup.thastevefame.workers.dev";
  var LIVE_URL = "https://r3rproduction.github.io/ftn/";
  var LOAD_TENDU = 0.50;
  var LOAD_SATURE = 0.90;
  var LAT_TENDU_MS = 1500;
  var LAT_SATURE_MS = 3000;

  /* ------------------------------------------------------------------ */
  /* Identité                                                            */
  /* ------------------------------------------------------------------ */
  var IDENTITY = {
    id: "ftn",
    name: "F.T.N.",
    role: "sub-assistant",
    supervisor: "omega-ai",
    parents: ["omega-ai", "relay", "marketpulse", "business-ultimum", "bunkers-os-zeta", "wb1"],
    domain: "portail artiste F.T.N. — rock/métal, 40 titres",
    expertise: "F.T.N. : 40 titres rock/métal, formation complète 5 membres, chaîne YouTube @officialftn",
    specialties: ["musique", "mp3", "compteurs"],
    accepts: ["verify_links", "verify_mp3", "check_counters", "report_status", "web_search"],
    searchAngle: "groupe F.T.N., formation et albums",
    fallbackAccepts: ["verify_page", "check_link", "link_audit", "health_check", "verify_discography", "audit_catalogue"],
    maxConcurrent: 1,
    status: "staging",
    version: "staging-2026-12-05",
    repoExists: false,
    liveUrl: LIVE_URL
  };

  /* Catalogue vérifié du portail (source : assets/lecteur-playlist.json,
     généré le 2026-12-05 — titres jouables avec MP3 vérifié HEAD 200). */
  var MP3_LIST = [{"titre": "Freedom", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/freedom.mp3"}, {"titre": "Butt Butt Butt", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/butt-butt-butt.mp3"}, {"titre": "Metal Up your A**", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/metal-up-your-ass.mp3"}, {"titre": "C** in ya Face", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/cum-in-ya-face.mp3"}, {"titre": "Hate (Haterz)", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/hate-haterz.mp3"}, {"titre": "S** S** S**", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/sex-sex-sex.mp3"}, {"titre": "Yummy", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/yummy.mp3"}, {"titre": "KKKJ", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/kkkj.mp3"}, {"titre": "Don Wana", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/don-wana.mp3"}, {"titre": "My Luv", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/my-luv.mp3"}, {"titre": "Beat It", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/beat-it.mp3"}, {"titre": "Hate that World", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/hate-that-world.mp3"}, {"titre": "B**** not my Music", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/bitch-not-my-music.mp3"}, {"titre": "Thats Suck", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/that-s-suck.mp3"}, {"titre": "Ultimate Victory G F.T.N.", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/ultimate-victory-g-f-t-n.mp3"}, {"titre": "They Killin My Luv (Inspired by Kurt Cobain)", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/they-killin-my-luv.mp3"}, {"titre": "Tired of Pain (Inspired by Kurt Cobain)", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/tired-of-pain.mp3"}, {"titre": "Territorial Pissing Nirvana & Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/territorial-pissing-nirvana-fame.mp3"}, {"titre": "In Bloom Nirvana & Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/in-bloom-nirvana-fame.mp3"}, {"titre": "You know your Right Nirvana & Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/you-know-your-right-nirvana-fame.mp3"}, {"titre": "Heart Shaped Box Nirvana & Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/heart-shaped-box-nirvana-fame.mp3"}, {"titre": "Smells like teen Spirits Nirvana & Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/smells-like-teen-spirits-nirvana-fame.mp3"}, {"titre": "Breed Nirvana & Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/breed-nirvana-fame.mp3"}, {"titre": "Lithium Nirvana & Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/lithium-nirvana-fame.mp3"}, {"titre": "Rape Me Nirvana & Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/rape-me-nirvana-fame.mp3"}, {"titre": "Polly Nirvana & Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/polly-nirvana-fame.mp3"}, {"titre": "Something in the Way Nirvana & Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/something-in-the-way-nirvana-fame.mp3"}, {"titre": "About a Girl Nirvana & Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/about-a-girl-nirvana-fame.mp3"}, {"titre": "On Plain Nirvana & Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/on-plain-nirvana-fame.mp3"}, {"titre": "Fly by Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/fly-by-fame.mp3"}, {"titre": "Smashing Pumpkins by Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/smashing-pumpkins-by-fame.mp3"}, {"titre": "Cumbersome by Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/cumbersome-by-fame.mp3"}, {"titre": "Last Caress by Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/last-caress-by-fame.mp3"}, {"titre": "Under The Bridge by Fame", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/under-the-bridge-by-fame.mp3"}, {"titre": "Nimporte Quoi", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/n-importe-quoi.mp3"}, {"titre": "Le Mouvement", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/le-mouvement.mp3"}, {"titre": "Final Level Of The Devil", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/final-level-of-the-devil.mp3"}, {"titre": "Mi Arriva Enfero", "url": "https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/mi-arriva-enfero.mp3"}];
  var ARTIST_LINKS = [{"label": "YouTube", "url": "https://www.youtube.com/watch?v=2lQnDO-cjsA"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=weN31K5RbiI"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=LvCvDVooAqY"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=ZPUN1Lpi4Ak"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=LAG9ICaSUdo"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=AKyF9apzsmQ"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=IQ4MwBGgXwg"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=R7ePf6Z_pzA"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=UNoB4J_k_dg"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=tOV7nH7Q1Do"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=1N0ZNQqfEw8"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=PTxOjcLclBA"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=Gb_OZOEe7oA"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=R4mTMfaiCqw"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=RHsgKcuGb0k"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=yTrXpbPqalQ"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=x0qhQikBPHI"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=Pm3U0JBv7sI"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=GL5ogGyLhIg"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=T40QU3Xl2q8"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=lTq1eXF035c"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=61MOfgqmuIY"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=vQas6uExbaA"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=gNodlf7lCXw"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=VEFcqLVkyzY"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=U20OgHXSorA"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=xuZt_-1Zego"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=NliUV1ZHVZ0"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=ZllVyaP9v6U"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=oKtv9L0UFRY"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=YCx2siO-SEE"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=n5nPO8wYi9I"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=3nSCSTncpAo"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=Lqq7pw0XhLo"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=iTLdeykP23k"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=OoOE77vgdxM"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=MDIXy6csV64"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=GI2EZhgA9do"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=CpQZdis9_6Y"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=Fsk-TThmTH8"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=Kl3LZKVZLXY"}, {"label": "YouTube", "url": "https://www.youtube.com/watch?v=p8PjsW_TYhQ"}];
  var COUNTERS_VERIFIED = [{"name": "youtube_abonnes", "value": "12", "unit": "abonnés", "source": "YouTube @officialftn, relevé 2026-12-03 (rapport portails-artistes-copie-stevefame-2026-12-05)"}, {"name": "youtube_videos", "value": "44", "unit": "vidéos", "source": "YouTube @officialftn, relevé 2026-12-03 (rapport portails-artistes-copie-stevefame-2026-12-05)"}, {"name": "distributeur", "value": "—", "unit": null, "source": "F.T.N. n’est pas sur le distributeur (rapport portails-artistes-copie-stevefame-2026-12-05)"}];
  var COUNTER_NOTE = "Compteur en direct non mesurable — beacon Web Analytics inactif (jeton jamais déployé), /api/listens/* 404 sur le serveur v1.3.39. Seules les valeurs relevées ci-dessous sont affichées.";
  var PORTAL_NOTES = ["Comptes à réconcilier — méta 40 titres / 38 MP3 vs lecteur 43 titres / 39 jouables / 38 URLs uniques (doublon tired-of-pain.mp3 ×2) vs 39 FTN_ALBUMS", "2 MP3 Holes contradictoires (backup les liste, page dit « à venir » — 38 retenu, choix conservateur)", "44 vs 45 vidéos YouTube — à trancher par Steve", "Clé promo localStorage « sf_promo » partagée avec Steve Fame — à isoler", "Formation complète 5 membres : Steve Fame (chant), Daniel Roy (guitare lead), Yvan Magny (batterie), Jason Newsted (basse), Dave Grohl (guitare rythmique)"];

  var HARD_REFUSALS = {
    deploy: "mise en ligne interdite sans feu vert explicite de Steve pour CETTE poussée (règle d’or §9.4) — et impossible : dépôt GitHub inexistant",
    publish: "publication interdite sans feu vert explicite de Steve",
    github_write: "écriture GitHub interdite sans feu vert explicite de Steve",
    secret: "aucun secret ne transite par ce module, jamais en clair, jamais en chat",
    pay: "paiement réel : Steve requis",
    deposit: "dépôt réel : Steve requis",
    withdraw: "retraits interdits partout",
    place_order: "ordre réel : Steve requis (session + double PIN)",
    execute_trade: "trade réel : Steve requis (session + double PIN)"
  };
  var FALLBACK_REASONS = ["specialist_saturated", "specialist_offline", "specialist_unavailable", "handoff", "backup", "dispatcher_fallback"];
  var KNOWN_SENDERS = ["omega", "omega-ai", "steve", "relay", "marketpulse", "business-ultimum", "bunkers-os-zeta", "wb1", "chikas", "elpadredelacornus", "kingcognacbear", "famestyle", "ftn"];
  var PRIORITIES = ["low", "normal", "high", "critical"];

  /* ------------------------------------------------------------------ */
  /* État                                                                  */
  /* ------------------------------------------------------------------ */
  var state = {
    checks: [], reports: [],
    bank: { entries: [] },
    perf: { lastLatencyMs: null, lastAt: null, lastServer: null, servers: {},
      failovers: { toBackup: 0, toPrimary: 0, lastFailoverAt: null, lastReturnAt: null, current: null } },
    counters: { ok: 0, fail: 0, tasksReceived: 0, tasksAccepted: 0, tasksRefused: 0, tasksDone: 0, tasksFailed: 0, tasksFallback: 0 },
    lastAt: null, lastStatus: "unknown",
    lastHealthOk: null,
    servers: {
      primary: { url: PRIMARY, ok: null, latencyMs: null, lastSeenAt: null, failures: 0 },
      backup: { url: BACKUP, ok: null, latencyMs: null, lastSeenAt: null, failures: 0 }
    },
    activeServer: "unknown",
    queue: [], running: 0, tasks: {}
  };
  var seenKeys = {};
  var timer = null;
  var currentIntervalMs = CHECK_EVERY_MS;
  var calibrationAdjustments = 0;
  var primaryDown = false;

  /* ------------------------------------------------------------------ */
  /* Utilitaires                                                           */
  /* ------------------------------------------------------------------ */
  function nowIso() { return new Date().toISOString(); }
  /* Date <yyyymmdd> de la clé d'idempotence : date telle qu'écrite dans
     createdAt (fuseau de l'émetteur), JAMAIS convertie en UTC — un
     createdAt "2026-12-05T23:30:00-05:00" donne 20261205, pas 20261206
     (même règle que les 5 assistants et le répartiteur). */
  function ymdOf(iso) {
    if (typeof iso === "string") {
      var m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (m) return m[1] + m[2] + m[3];
    }
    try { var d = new Date(iso); if (isNaN(d)) return null; return d.toISOString().slice(0, 10).replace(/-/g, ""); }
    catch (e) { return null; }
  }
  /* Seq de l'id d'enveloppe "task-<app>-<yyyymmdd>-<seq>" — 4e partie de
     la clé d'idempotence (format unique). */
  function seqOfId(id) {
    if (typeof id !== "string") return null;
    var m = id.match(/^task-[a-z0-9-]+-\d{8}-(\d+)$/);
    return m ? m[1] : null;
  }
  function el(id) { return (typeof document !== "undefined") ? document.getElementById(id) : null; }
  function fmtTime(iso) {
    try { return new Date(iso).toLocaleString("fr-CA", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }); }
    catch (e) { return iso || ""; }
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function load() {
    try {
      if (typeof localStorage === "undefined") return;
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (d && d.counters) state.counters = d.counters;
      if (d && Array.isArray(d.checks)) state.checks = d.checks.slice(-MAX_CHECKS);
      if (d && Array.isArray(d.reports)) state.reports = d.reports.slice(-MAX_REPORTS);
      if (d && d.bank && Array.isArray(d.bank.entries)) state.bank.entries = d.bank.entries.slice(-MAX_BANK_ENTRIES);
      if (d && d.servers) state.servers = d.servers;
      if (d && d.activeServer) state.activeServer = d.activeServer;
      if (d && d.lastAt) state.lastAt = d.lastAt;
      if (d && d.lastStatus) state.lastStatus = d.lastStatus;
      if (d && typeof d.lastHealthOk !== "undefined") state.lastHealthOk = d.lastHealthOk;
      if (d && d.perf && typeof d.perf === "object") {
        if (typeof d.perf.lastLatencyMs === "number") state.perf.lastLatencyMs = d.perf.lastLatencyMs;
        if (d.perf.lastServer) state.perf.lastServer = d.perf.lastServer;
        if (d.perf.lastAt) state.perf.lastAt = d.perf.lastAt;
        if (d.perf.failovers && typeof d.perf.failovers === "object") {
          var f = d.perf.failovers;
          if (typeof f.toBackup === "number") state.perf.failovers.toBackup = f.toBackup;
          if (typeof f.toPrimary === "number") state.perf.failovers.toPrimary = f.toPrimary;
          if (f.lastFailoverAt) state.perf.failovers.lastFailoverAt = f.lastFailoverAt;
          if (f.lastReturnAt) state.perf.failovers.lastReturnAt = f.lastReturnAt;
          if (f.current) state.perf.failovers.current = f.current;
        }
      }
      if (d && typeof d.intervalMs === "number") currentIntervalMs = Math.max(60000, Math.min(240000, d.intervalMs));
      if (d && typeof d.calibrationAdjustments === "number") calibrationAdjustments = d.calibrationAdjustments;
    } catch (e) { /* stockage indisponible : on continue sans historique */ }
  }
  function save() {
    try {
      if (typeof localStorage === "undefined") return;
      localStorage.setItem(LS_KEY, JSON.stringify({
        checks: state.checks.slice(-MAX_CHECKS),
        reports: state.reports.slice(-MAX_REPORTS),
        bank: { entries: state.bank.entries.slice(-MAX_BANK_ENTRIES) },
        counters: state.counters, servers: state.servers,
        activeServer: state.activeServer, lastAt: state.lastAt,
        lastStatus: state.lastStatus, lastHealthOk: state.lastHealthOk,
        perf: state.perf, intervalMs: currentIntervalMs, calibrationAdjustments: calibrationAdjustments,
        updatedAt: nowIso()
      }));
    } catch (e) { /* stockage indisponible : on continue sans persistance */ }
  }

  /* ------------------------------------------------------------------ */
  /* Banque de données locale — grandit seule, jamais rien d’inventé     */
  /* ------------------------------------------------------------------ */
  /* Une entrée = une mesure RÉELLE : { at, kind, taskType, taskId, source,
     result, ok }. kind : mp3_verified | link_verified | counter_observed |
     discography_audit | server_health | task_completed. */
  /* Stockage compact ULTRA NANO : clés courtes (t/i/y/k/s/r/o), résultats
     minimaux par kind. Une entrée lisible {at, kind, taskType, taskId,
     source, result, ok} est compactée à l'écriture et décompactée à la
     lecture (getDataBank / getBank) — OMEGA lit la forme lisible en
     couche 1. Taille mesurée en octets : bankBytes() = JSON.stringify()
     du stockage compact. Ne jamais ré-encoder les MP3 : la banque ne
     contient aucune donnée MP3, que des mesures et des textes. */
  function compactResult(kind, r) {
    if (r === null || r === undefined || typeof r !== "object") return r;
    if (kind === "mp3_verified" || kind === "link_verified") {
      return { u: r.url, o: !!r.ok, s: r.status, m: r.ms };
    }
    if (kind === "counter_observed") return { n: r.name, v: r.value, u: r.unit };
    if (kind === "discography_audit") return { g: r.got, m: !!r.matches, x: r.mismatches };
    if (kind === "server_health") return { p: r.primary, b: r.backup, m: r.latencyMsPrimary, n: r.latencyMsBackup };
    return r;
  }
  function expandResult(kind, r) {
    if (r === null || r === undefined || typeof r !== "object") return r;
    if (kind === "mp3_verified" || kind === "link_verified") {
      return { url: r.u, ok: !!r.o, status: r.s, ms: r.m };
    }
    if (kind === "counter_observed") return { name: r.n, value: r.v, unit: r.u };
    if (kind === "discography_audit") return { got: r.g, matches: !!r.m, mismatches: r.x };
    if (kind === "server_health") return { primary: r.p, backup: r.b, latencyMsPrimary: r.m, latencyMsBackup: r.n };
    return r;
  }
  function compactEntry(e) {
    return {
      t: e.at || nowIso(),
      i: e.taskId || null,
      y: e.taskType || "cycle",
      k: e.kind || "task_completed",
      s: e.source || null,
      r: compactResult(e.kind || "task_completed", (typeof e.result === "undefined") ? null : e.result),
      o: (typeof e.ok === "undefined") ? null : !!e.ok
    };
  }
  /* Décompacte une entrée ; tolère une ancienne entrée étendue (avant le
     patch compact) en la renvoyant telle quelle. */
  function expandEntry(c) {
    if (!c || typeof c !== "object") return c;
    if (!("t" in c) && !("k" in c)) return c;
    var res = expandResult(c.k, c.r);
    if (c.k === "counter_observed" && res && typeof res === "object") res.observedAt = c.t;
    return {
      at: c.t, kind: c.k, taskType: c.y, taskId: c.i, source: c.s,
      result: res,
      ok: ("o" in c) ? c.o : null,
      measuredAt: c.t
    };
  }
  function bankKindOf(e) { return (e && (e.k || e.kind)) || "task_completed"; }
  function bankAtOf(e) { return (e && (e.t || e.at)) || null; }
  function bankAdd(entry) {
    if (!entry || typeof entry !== "object") return null;
    var e = compactEntry(entry);
    state.bank.entries.push(e);
    while (state.bank.entries.length > MAX_BANK_ENTRIES) state.bank.entries.shift();
    return e;
  }
  function bankBytes() {
    try { return JSON.stringify(state.bank.entries).length; }
    catch (e) { return null; }
  }
  function getBank() {
    var byKind = {};
    var expanded = state.bank.entries.map(expandEntry);
    expanded.forEach(function (e) { byKind[e.kind] = (byKind[e.kind] || 0) + 1; });
    var bytes = bankBytes();
    var bytesExpanded = null;
    try { bytesExpanded = JSON.stringify(expanded).length; } catch (e) { bytesExpanded = null; }
    return {
      portal: IDENTITY.id,
      entries: state.bank.entries.length,
      cap: MAX_BANK_ENTRIES,
      oldestAt: expanded.length ? expanded[0].at : null,
      newestAt: expanded.length ? expanded[expanded.length - 1].at : null,
      byKind: byKind,
      bytes: bytes,
      bytesExpanded: bytesExpanded,
      ratio: (bytes !== null && bytesExpanded) ? Math.round(bytes / bytesExpanded * 100) / 100 : null,
      recent: expanded.slice(-10)
    };
  }
  function bankSummary() {
    var byKind = {};
    var oldest = null, newest = null;
    state.bank.entries.forEach(function (e) {
      var k = bankKindOf(e);
      byKind[k] = (byKind[k] || 0) + 1;
      var at = bankAtOf(e);
      if (at) {
        if (!oldest || at < oldest) oldest = at;
        if (!newest || at > newest) newest = at;
      }
    });
    return { total: state.bank.entries.length, cappedAt: MAX_BANK_ENTRIES, byKind: byKind, oldestAt: oldest, newestAt: newest, bytes: bankBytes() };
  }
  /* Lisible par OMEGA en couche 1 : résumé ou entrées filtrées par kind,
     les plus récentes d’abord — forme lisible (décompactée). */
  function getDataBank(kind, limit) {
    var list = state.bank.entries.map(expandEntry);
    if (kind) list = list.filter(function (e) { return e.kind === kind; });
    list.reverse();
    if (typeof limit === "number" && limit >= 0) list = list.slice(0, limit);
    return { portal: IDENTITY.id, at: nowIso(), summary: bankSummary(), entries: list };
  }

  /* ------------------------------------------------------------------ */
  /* Enveloppe v1 — validation exacte                                     */
  /* ------------------------------------------------------------------ */
  /* Cible de la clé d'idempotence — ALIGNEMENT 2026-12-06 (décision
     coordinateur) : le destinataire de l'enveloppe (env.to), avec
     repli sur le slug du portail. JAMAIS les champs du payload
     (payload.url / symbol / target / account) : le répartiteur
     génère la clé avec dispatchIdempotencyKey(type, to, …), donc
     une tâche routée avec payload.url serait refusée sinon.
     L'ancien targetOf() (champs payload d'abord) est supprimé —
     même patron que les 4 portails. */
  /* Clé d'idempotence — FORMAT UNIQUE (décision coordinateur 2026-12-06) :
     "<type>:<yyyymmdd>:<cible>:<seq>" — seq tiré de l'id de l'enveloppe.
     Même enveloppe renvoyée (même id) → même clé → résultat rejoué sans
     ré-exécution ; tâche distincte (seq différent) → clé distincte →
     exécutée. L'ancien format sans seq est rejeté comme invalide.
     Cible <cible> = destinataire de l'enveloppe (env.to) — alignement 2026-12-06. */
  function makeIdempotencyKey(type, createdAt, target, seq) {
    var ymd = ymdOf(createdAt);
    if (!ymd || seq == null) return null;
    return type + ":" + ymd + ":" + String(target) + ":" + String(seq);
  }
  function isServerOrigin(from) {
    if (typeof from !== "string") return false;
    if (from === "fame-server" || from === "fame-server-backup") return true;
    if (from.indexOf("server:") === 0) return true;
    if (from.indexOf("fame-server") !== -1) return true;
    if (from.indexOf(".workers.dev") !== -1) return true;
    return false;
  }
  function serverIdOf(from) {
    if (!isServerOrigin(from)) return null;
    if (from.indexOf("backup") !== -1) return "backup";
    return "primary";
  }
  function validateEnvelope(env) {
    var errors = [];
    if (!env || typeof env !== "object") return { ok: false, errors: ["enveloppe absente ou invalide"] };
    if (typeof env.id !== "string" || !/^task-[a-z0-9-]+-\d{8}-\d+$/.test(env.id)) errors.push("id invalide (attendu task-<app>-<yyyymmdd>-<seq>)");
    if (typeof env.type !== "string" || !env.type) errors.push("type absent");
    if (typeof env.from !== "string" || !env.from) errors.push("from absent");
    else if (KNOWN_SENDERS.indexOf(env.from) === -1 && !isServerOrigin(env.from)) errors.push("expéditeur inconnu : " + env.from);
    if (env.to !== IDENTITY.id) errors.push("tâche adressée à " + (env.to || "?") + ", pas à ftn");
    if (typeof env.createdAt !== "string" || isNaN(new Date(env.createdAt))) errors.push("createdAt invalide (ISO-8601 attendu)");
    if (PRIORITIES.indexOf(env.priority) === -1) errors.push("priority invalide (low|normal|high|critical)");
    if (!env.payload || typeof env.payload !== "object") errors.push("payload absent ou invalide");
    if (typeof env.idempotencyKey !== "string" || !env.idempotencyKey) errors.push("idempotencyKey absent");
    else if (env.createdAt && !isNaN(new Date(env.createdAt))) {
      var expected = makeIdempotencyKey(env.type, env.createdAt, env.to || "ftn", seqOfId(env.id));
      if (expected && env.idempotencyKey !== expected) errors.push("idempotencyKey non déterministe (attendu " + expected + ")");
    }
    if (env.status && env.status !== "queued") errors.push("status initial attendu : queued (reçu " + env.status + ")");
    return { ok: errors.length === 0, errors: errors };
  }

  /* ------------------------------------------------------------------ */
  /* Secours hors rôle — ce que le portail peut honnêtement faire         */
  /* ------------------------------------------------------------------ */
  function isFallbackTask(env) {
    var p = (env && env.payload) || {};
    if (env && env.fallback === true) return true; /* signal canonique du répartiteur (registre v1.3) */
    if (p.fallback === true) return true;
    if (typeof p.fallbackReason === "string" && FALLBACK_REASONS.indexOf(p.fallbackReason) !== -1) return true;
    return false;
  }
  function fallbackReasonOf(env) {
    var p = (env && env.payload) || {};
    if (typeof p.fallbackReason === "string" && p.fallbackReason) return p.fallbackReason;
    if (p.fallback === true) return "dispatcher_fallback";
    return null;
  }
  function isOwnLiveUrl(url) {
    if (typeof url !== "string") return false;
    if (url.indexOf("r3rproduction.github.io/ftn") !== -1) return true;
    if (url.indexOf("ftn.thefamecorporation.github.io") !== -1) return true;
    if (url.indexOf("github.com/thefamecorporation/ftn") !== -1) return true;
    return false;
  }
  /* Capacités réelles du portail en staging : vérifications par HEAD/GET
     sur des URL connues ou fournies, lecture de son catalogue intégré et
     de ses compteurs vérifiés, compte-rendu. Rien d’autre. */
  function canExecuteFallback(env) {
    var p = env.payload || {};
    if (p.live === true) return { ok: false, reason: "tâche live refusée en staging — le portail ne prend en secours que des vérifications en staging, jamais de tâche live" };
    if (typeof p.url === "string" && isOwnLiveUrl(p.url)) return { ok: false, reason: "URL live du portail refusée — portail non en ligne, dépôt GitHub ftn inexistant (404), aucune vérification live possible, Steve seul peut créer le dépôt" };
    if (typeof p.url === "string" && p.url.indexOf(LIVE_URL) === 0) return { ok: false, reason: "URL live du portail refusée — portail non en ligne, dépôt GitHub ftn inexistant (404)" };
    if (IDENTITY.fallbackAccepts.indexOf(env.type) === -1) {
      if (/ndax|trade|order|pay|deposit|withdraw|bank|wallet|browser|message|notify|auth|pin|secret|publish|deploy|github|evolution|upload/.test(env.type)) {
        return { ok: false, reason: "hors capacités du portail — « " + env.type + " » appartient à un autre assistant ou exige Steve (argent, mise en ligne, secret)" };
      }
      return { ok: false, reason: "type « " + env.type + " » non exécutable honnêtement en staging par ce portail (secours acceptés : " + IDENTITY.fallbackAccepts.join(", ") + ")" };
    }
    if ((env.type === "verify_page" || env.type === "check_link" || env.type === "link_audit") && (typeof p.url !== "string" || !/^https?:\/\//.test(p.url))) {
      return { ok: false, reason: "secours « " + env.type + " » exige payload.url (http(s)) — aucune URL fournie" };
    }
    return { ok: true };
  }

  /* ------------------------------------------------------------------ */
  /* Charge temps réel (répartiteur)                                      */
  /* ------------------------------------------------------------------ */
  function computeLoad(running, maxConcurrent, latencyMs) {
    var util = maxConcurrent > 0 ? running / maxConcurrent : 0;
    var marginPct = Math.round((1 - util) * 100);
    var level = "ok";
    if (util >= LOAD_SATURE || (latencyMs != null && latencyMs > LAT_SATURE_MS)) level = "sature";
    else if (util >= LOAD_TENDU || (latencyMs != null && latencyMs > LAT_TENDU_MS)) level = "tendu";
    return {
      utilization: Math.round(util * 100) / 100,
      marginPct: marginPct,
      hardPoint10: marginPct <= 10,
      loadLevel: level,
      canAccept: level !== "sature"
    };
  }
  function worstLatencyMs() {
    var p = state.servers.primary.latencyMs, b = state.servers.backup.latencyMs;
    if (p == null) return b;
    if (b == null) return p;
    return Math.max(p, b);
  }
  function preferredServer() {
    var p = state.servers.primary, b = state.servers.backup;
    if (p.ok === true && b.ok === true && p.latencyMs != null && b.latencyMs != null) {
      return (b.latencyMs < p.latencyMs) ? "backup" : "primary";
    }
    if (p.ok === true) return "primary";
    if (b.ok === true) return "backup";
    return "primary";
  }
  function getLoad() {
    var load = computeLoad(state.running, IDENTITY.maxConcurrent, worstLatencyMs());
    return {
      app: IDENTITY.id,
      at: nowIso(),
      running: state.running,
      queued: state.queue.length,
      maxConcurrent: IDENTITY.maxConcurrent,
      utilization: load.utilization,
      marginPct: load.marginPct,
      hardPoint10: load.hardPoint10,
      loadLevel: load.loadLevel,
      canAccept: load.canAccept,
      servers: {
        primary: clone(state.servers.primary),
        backup: clone(state.servers.backup),
        active: state.activeServer,
        preferred: preferredServer()
      },
      latencyMs: { primary: state.servers.primary.latencyMs, backup: state.servers.backup.latencyMs },
      dataBank: bankSummary(),
      bankBytes: bankBytes(),
      fallback: {
        available: state.running < IDENTITY.maxConcurrent,
        canDo: IDENTITY.fallbackAccepts.slice(),
        inRole: IDENTITY.accepts.slice()
      }
    };
  }
  function buildNeeds() {
    var needs = [
      "dépôt GitHub « ftn » à créer par Steve (création bloquée 403) — sans lui, aucune mise en ligne ni vérification live du portail",
      "canal POST /api/omega/app-report (serveur v1.3.40+, décision Steve D1) — rapports conservés localement en attendant"
    ];
    PORTAL_NOTES.forEach(function (n) { needs.push(n); });
    if (state.bank.entries.length === 0) needs.push("banque de données vide — aucune mesure enregistrée pour l’instant (elle grandit à chaque tâche exécutée)");
    if (state.activeServer === "backup") needs.push("serveur primaire injoignable — instance basculée sur le secours");
    return needs;
  }
  function getStatus() {
    return {
      identity: clone(IDENTITY),
      load: getLoad(),
      lastCheckAt: state.lastAt,
      lastStatus: state.lastStatus,
      counters: clone(state.counters),
      dataBank: bankSummary(),
      bank: getBank(),
      performance: computePerformance(),
      latency: computeLatency(),
      calibration: {
        intervalMs: currentIntervalMs, baseMs: CHECK_EVERY_MS, minMs: 60000, maxMs: 240000,
        adjustments: calibrationAdjustments,
        rule: "saturé → intervalle ×2 (max 240 s) ; tendu → +30 s (max 180 s) ; ok → −15 s (min 60 s)"
      },
      storage: getStorage(),
      connectors: getConnectors(),
      tasks: taskSummary(),
      needs: buildNeeds(),
      version: IDENTITY.version
    };
  }

  /* ------------------------------------------------------------------ */
  /* Transport : HEAD/GET avec timeout, primaire -> secours si besoin     */
  /* ------------------------------------------------------------------ */
  function fetchTimeout(url, opts, ms) {
    if (typeof fetch !== "function") return Promise.reject(new Error("transport indisponible (hors navigateur, aucun fetch)"));
    var ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
    var t = null;
    if (ctrl) t = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, ms);
    var options = opts || {};
    if (ctrl) options.signal = ctrl.signal;
    var p = fetch(url, options);
    return p.then(function (r) { if (t) clearTimeout(t); return r; },
      function (err) { if (t) clearTimeout(t); throw err; });
  }
  function timedHead(url, ms) {
    var t0 = Date.now();
    return fetchTimeout(url, { method: "HEAD" }, ms || 8000).then(function (r) {
      state.perf.lastLatencyMs = Date.now() - t0; state.perf.lastAt = nowIso();
      var ct = null;
      try { ct = r.headers ? r.headers.get("content-type") : null; } catch (e) {}
      return { ok: r.ok, status: r.status, ms: Date.now() - t0, contentType: ct };
    });
  }
  function timedGet(url, ms) {
    var t0 = Date.now();
    return fetchTimeout(url, {}, ms || 8000).then(function (r) {
      state.perf.lastLatencyMs = Date.now() - t0; state.perf.lastAt = nowIso();
      return { ok: r.ok, status: r.status, ms: Date.now() - t0 };
    });
  }
  /* Auto-stabilisation : bascule primaire→secours comptée, retour compté
     (même règle que les 4 autres portails : le secours ne compte comme
     bascule que si le primaire vient de tomber ; un retour ne compte que
     si l'on était sur le secours). */
  function noteFailover() {
    var f = state.perf.failovers;
    if (f.current !== "secours") {
      f.toBackup++; f.lastFailoverAt = nowIso(); f.current = "secours";
    }
  }
  function noteReturn() {
    var f = state.perf.failovers;
    if (f.current === "secours") {
      f.toPrimary++; f.lastReturnAt = nowIso(); f.current = "principal";
    } else if (!f.current) {
      f.current = "principal";
    }
  }
  function noteServer(id, ok, ms, status) {
    var s = state.servers[id];
    if (!s) return;
    s.ok = !!ok;
    s.latencyMs = ms;
    s.lastSeenAt = nowIso();
    if (typeof ms === "number") { state.perf.lastLatencyMs = ms; state.perf.lastAt = nowIso(); state.perf.lastServer = (id === "primary") ? "principal" : "secours"; }
    if (ok) { s.failures = 0; state.activeServer = id; }
    else s.failures++;
    if (status === 401 || status === 403) s.ok = true;
    if (id === "primary" && !ok) primaryDown = true;
    if (id === "primary" && ok) { primaryDown = false; noteReturn(); }
    if (id === "backup" && ok && primaryDown) { noteFailover(); primaryDown = false; }
  }

  /* ------------------------------------------------------------------ */
  /* Exécuteurs de tâches — rôle spécifique                               */
  /* ------------------------------------------------------------------ */
  function headMany(list, env, kind, sourceLabel) {
    /* Vérifie chaque URL par HEAD, enregistre CHAQUE mesure réelle dans
       la banque (kind mp3_verified ou link_verified). Séquentiel : le
       portail ne fait qu’une tâche à la fois (maxConcurrent 1). */
    var results = [];
    var chain = Promise.resolve();
    list.forEach(function (item) {
      chain = chain.then(function () {
        return timedHead(item.url, 8000).then(function (r) {
          var entry = { url: item.url, titre: item.titre || item.label || null, ok: r.ok, status: r.status, ms: r.ms, contentType: r.contentType };
          results.push(entry);
          bankAdd({ kind: kind, taskType: env.type, taskId: env.id, source: sourceLabel, result: entry, ok: r.ok });
        }).catch(function (e) {
          var entry = { url: item.url, titre: item.titre || item.label || null, ok: false, status: null, ms: null, contentType: null, error: (e && e.message) || String(e) };
          results.push(entry);
          bankAdd({ kind: kind, taskType: env.type, taskId: env.id, source: sourceLabel, result: entry, ok: false });
        });
      });
    });
    return chain.then(function () { return results; });
  }
  function taskVerifyMp3(env) {
    var list = MP3_LIST.slice();
    var p = env.payload || {};
    if (Array.isArray(p.urls) && p.urls.length) {
      list = p.urls.map(function (u, i) { return { titre: null, url: u }; });
    }
    if (typeof p.limit === "number" && p.limit >= 0) list = list.slice(0, p.limit);
    return headMany(list, env, "mp3_verified", "fame-server /mp3 (HEAD)").then(function (results) {
      var okCount = results.filter(function (r) { return r.ok; }).length;
      var bad = results.filter(function (r) { return !r.ok; });
      return {
        checked: results.length, ok: okCount, failed: bad.length,
        expectedCatalogue: MP3_LIST.length,
        failedUrls: bad.map(function (r) { return { url: r.url, status: r.status, error: r.error || null }; }),
        note: "MP3 du catalogue intégré (lecteur-playlist.json, généré le 2026-12-05) — HEAD 200 attendu, content-type audio/mpeg"
      };
    });
  }
  function taskVerifyLinks(env) {
    var list = ARTIST_LINKS.slice();
    var p = env.payload || {};
    if (Array.isArray(p.urls) && p.urls.length) {
      list = p.urls.map(function (u) { return { label: null, url: u }; });
    }
    if (typeof p.limit === "number" && p.limit >= 0) list = list.slice(0, p.limit);
    return headMany(list, env, "link_verified", "lien artiste (HEAD)").then(function (results) {
      var okCount = results.filter(function (r) { return r.ok; }).length;
      var bad = results.filter(function (r) { return !r.ok; });
      return {
        checked: results.length, ok: okCount, failed: bad.length,
        expectedCatalogue: ARTIST_LINKS.length,
        failedUrls: bad.map(function (r) { return { url: r.url, status: r.status, error: r.error || null }; }),
        note: "liens d’écoute de l’artiste (Spotify / YouTube, lecteur-playlist.json) — un lien injoignable est signalé, jamais déclaré mort sans preuve"
      };
    });
  }
  function taskCheckCounters(env) {
    /* Lecture des compteurs VÉRIFIÉS uniquement (valeurs relevées, source
       et date citées). Le compteur en direct n’est pas mesurable (beacon
       inactif, /api/listens/* 404) : absent, jamais inventé. Chaque valeur
       observée est enregistrée dans la banque. */
    var at = nowIso();
    COUNTERS_VERIFIED.forEach(function (c) {
      bankAdd({ kind: "counter_observed", taskType: env.type, taskId: env.id, source: c.source, result: { name: c.name, value: c.value, unit: c.unit || null, observedAt: at }, ok: true });
    });
    return Promise.resolve({
      counters: clone(COUNTERS_VERIFIED),
      liveCounter: null,
      note: COUNTER_NOTE
    });
  }
  function taskReportStatus(env) {
    var report = buildReport();
    state.reports.push(report);
    if (state.reports.length > MAX_REPORTS) state.reports = state.reports.slice(-MAX_REPORTS);
    save();
    return Promise.resolve({ report: report, storedLocally: true, sentToOmega: false, reasonNotSent: "route POST /api/omega/app-report inexistante sur le serveur v1.3.39" });
  }

  /* ------------------------------------------------------------------ */
  /* Exécuteurs de secours (hors rôle, staging seulement)                 */
  /* ------------------------------------------------------------------ */
  function taskVerifyPage(env) {
    var url = env.payload.url;
    return timedHead(url, 8000).then(function (r) {
      var entry = { url: url, ok: r.ok, status: r.status, ms: r.ms, contentType: r.contentType };
      bankAdd({ kind: "link_verified", taskType: env.type, taskId: env.id, source: "secours — lien fourni par le répartiteur (HEAD)", result: entry, ok: r.ok });
      return { url: url, ok: r.ok, status: r.status, ms: r.ms, contentType: r.contentType, fallback: true, fallbackReason: fallbackReasonOf(env) };
    }).catch(function (e) {
      var entry = { url: url, ok: false, status: null, ms: null, error: (e && e.message) || String(e) };
      bankAdd({ kind: "link_verified", taskType: env.type, taskId: env.id, source: "secours — lien fourni par le répartiteur (HEAD)", result: entry, ok: false });
      return { url: url, ok: false, status: null, error: (e && e.message) || String(e), fallback: true, fallbackReason: fallbackReasonOf(env) };
    });
  }
  function taskHealthCheck(env) {
    return timedGet(PRIMARY + "/api/health", 8000).then(function (h) {
      noteServer("primary", h.ok, h.ms, h.status);
      if (!h.ok) {
        return timedGet(BACKUP + "/api/health", 8000).then(function (b) {
          noteServer("backup", b.ok, b.ms, b.status);
          return { primary: { ok: h.ok, status: h.status, ms: h.ms }, backup: { ok: b.ok, status: b.status, ms: b.ms }, activeServer: state.activeServer, fallback: true, fallbackReason: fallbackReasonOf(env) };
        });
      }
      return timedGet(BACKUP + "/api/health", 8000).then(function (b) {
        noteServer("backup", b.ok, b.ms, b.status);
        return { primary: { ok: h.ok, status: h.status, ms: h.ms }, backup: { ok: b.ok, status: b.status, ms: b.ms }, activeServer: state.activeServer, fallback: true, fallbackReason: fallbackReasonOf(env) };
      }).catch(function () {
        noteServer("backup", false, null, null);
        return { primary: { ok: h.ok, status: h.status, ms: h.ms }, backup: { ok: false, status: null, ms: null }, activeServer: state.activeServer, fallback: true, fallbackReason: fallbackReasonOf(env) };
      });
    }).catch(function (e) {
      return timedGet(BACKUP + "/api/health", 8000).then(function (b) {
        noteServer("backup", b.ok, b.ms, b.status);
        return { primary: { ok: false, status: null, ms: null, error: (e && e.message) || String(e) }, backup: { ok: b.ok, status: b.status, ms: b.ms }, activeServer: state.activeServer, fallback: true, fallbackReason: fallbackReasonOf(env) };
      }).catch(function (e2) {
        noteServer("backup", false, null, null);
        return { primary: { ok: false, status: null, ms: null }, backup: { ok: false, status: null, ms: null, error: (e2 && e2.message) || String(e2) }, activeServer: state.activeServer, fallback: true, fallbackReason: fallbackReasonOf(env) };
      });
    });
  }
  function taskVerifyDiscography(env) {
    /* Compare le catalogue intégré aux effectifs attendus (payload.expected
       { titres, mp3 }) — mesure réelle sur les données du portail, jamais
       une valeur inventée. */
    var expected = (env.payload && env.payload.expected) || {};
    var got = { titresCatalogue: MP3_LIST.length, mp3Uniques: MP3_LIST.length, liensArtiste: ARTIST_LINKS.length };
    var mismatches = [];
    if (typeof expected.titres === "number" && expected.titres !== got.titresCatalogue) mismatches.push("titres attendus " + expected.titres + ", catalogue intégré " + got.titresCatalogue);
    if (typeof expected.mp3 === "number" && expected.mp3 !== got.mp3Uniques) mismatches.push("MP3 attendus " + expected.mp3 + ", catalogue intégré " + got.mp3Uniques);
    var result = { got: got, expected: expected, matches: mismatches.length === 0, mismatches: mismatches, fallback: true, fallbackReason: fallbackReasonOf(env) };
    bankAdd({ kind: "discography_audit", taskType: env.type, taskId: env.id, source: "catalogue intégré (lecteur-playlist.json)", result: result, ok: mismatches.length === 0 });
    return Promise.resolve(result);
  }
  /* Part de recherche web (phase 2) : le portail exécute SA part seul —
     sa propre exécution, sa propre banque, sans attendre les autres
     sites. Sans endpoint configuré, la part échoue honnêtement (jamais
     inventée) ; avec endpoint, GET endpoint?q=<requête + angle>, seuls
     les résultats avec URL vérifiable sont gardés. */
  function taskWebSearch(env) {
    var payload = env.payload || {};
    var query = payload.query;
    var angle = payload.angle || IDENTITY.searchAngle || "groupe F.T.N., formation et albums";
    var endpoint = payload.endpoint || null;
    var t0 = Date.now();
    if (typeof query !== "string" || !query.trim()) {
      return Promise.resolve({ executed: false, error: "Recherche sans requête : payload.query (string) requis — part non exécutée, jamais inventée." });
    }
    if (!endpoint) {
      return Promise.resolve({ executed: false, searchId: payload.searchId || null, partIndex: payload.partIndex, partCount: payload.partCount,
        error: "Aucun moteur de recherche configuré (endpoint null) — part non exécutée, jamais inventée." });
    }
    var url = endpoint + (endpoint.indexOf("?") === -1 ? "?q=" : "&q=") + encodeURIComponent(query + " " + angle);
    return fetchTimeout(url, {}, 8000).then(function (r) {
      if (!r.ok) return { executed: false, searchId: payload.searchId || null, partIndex: payload.partIndex, partCount: payload.partCount, error: "Moteur de recherche en échec : HTTP " + r.status + " — part non exécutée, jamais inventée." };
      return r.json().catch(function () { return null; }).then(function (data) {
        var ms = Date.now() - t0;
        var list = (data && Array.isArray(data.results)) ? data.results : [];
        var kept = [];
        list.forEach(function (it) {
          if (it && typeof it.url === "string" && it.url) kept.push({ title: typeof it.title === "string" ? it.title : it.url, url: it.url, snippet: typeof it.snippet === "string" ? it.snippet : null });
        });
        return { ok: true, executed: true, searchId: payload.searchId || null, partIndex: payload.partIndex, partCount: payload.partCount,
          angle: angle, results: kept, latencyMs: ms,
          detail: kept.length + " résultat(s) vérifié(s) pour « " + query + " » (angle : " + angle + ", " + ms + " ms)" };
      });
    }).catch(function (e) {
      return { executed: false, searchId: payload.searchId || null, partIndex: payload.partIndex, partCount: payload.partCount,
        error: "Moteur de recherche injoignable : " + ((e && e.message) || String(e)) + " — part non exécutée, jamais inventée." };
    });
  }
  var EXECUTORS = {
    verify_links: taskVerifyLinks,
    verify_mp3: taskVerifyMp3,
    check_counters: taskCheckCounters,
    report_status: taskReportStatus,
    web_search: taskWebSearch,
    verify_page: taskVerifyPage,
    check_link: taskVerifyPage,
    link_audit: taskVerifyPage,
    health_check: taskHealthCheck,
    verify_discography: taskVerifyDiscography,
    audit_catalogue: taskVerifyDiscography
  };

  /* ------------------------------------------------------------------ */
  /* Rapport local au format app-report proposé (§8.1) — JAMAIS envoyé   */
  /* ------------------------------------------------------------------ */
  function fallbackTasksList() {
    var list = [];
    Object.keys(state.tasks).forEach(function (id) {
      var t = state.tasks[id];
      if (t && t.result && t.result.fallback === true) {
        list.push({ id: t.id, type: t.type, from: t.from, fallbackReason: t.result.fallbackReason || null, status: t.status, at: t.reportedAt || t.createdAt });
      }
    });
    return list.slice(-5);
  }
  function buildReport() {
    var load = getLoad();
    var checks = [];
    var last = state.checks[state.checks.length - 1];
    if (last && last.checks) checks = last.checks.slice();
    checks.push({ name: "load", ok: load.loadLevel !== "sature", detail: "utilisation " + Math.round(load.utilization * 100) + " % (" + state.running + "/" + IDENTITY.maxConcurrent + "), marge " + load.marginPct + " %, niveau " + load.loadLevel + (load.hardPoint10 ? " — POINT DUR 10 % ATTEINT" : "") });
    checks.push({ name: "repo", ok: false, detail: "dépôt GitHub ftn INEXISTANT (404) — création bloquée 403, Steve seul peut le créer ; aucune mise en ligne ni vérification live possible" });
    checks.push({ name: "catalogue", ok: MP3_LIST.length > 0, detail: MP3_LIST.length + " MP3 au catalogue intégré, " + ARTIST_LINKS.length + " lien(s) artiste, compteurs vérifiés : " + COUNTERS_VERIFIED.length });
    checks.push({ name: "data_bank", ok: true, detail: "banque de données : " + state.bank.entries.length + " mesure(s) enregistrée(s) (plafond " + MAX_BANK_ENTRIES + ") — " + Object.keys(bankSummary().byKind).map(function (k) { return k + " " + bankSummary().byKind[k]; }).join(", ") });
    var fb = fallbackTasksList();
    if (fb.length) checks.push({ name: "fallback", ok: true, detail: fb.length + " tâche(s) exécutée(s) hors rôle (secours) — dernière : " + fb[fb.length - 1].type + " (" + (fb[fb.length - 1].fallbackReason || "?") + ")" });
    return {
      app: IDENTITY.id,
      at: state.lastAt || nowIso(),
      status: state.lastStatus,
      version: IDENTITY.version,
      checks: checks,
      metrics: {
        tasks_received: state.counters.tasksReceived,
        tasks_done: state.counters.tasksDone,
        tasks_failed: state.counters.tasksFailed,
        tasks_refused: state.counters.tasksRefused,
        tasks_fallback: state.counters.tasksFallback,
        fallback_tasks: fb,
        bank_entries: state.bank.entries.length,
        bank_by_kind: bankSummary().byKind,
        bank_bytes: bankBytes(),
        tasks_success_rate: computePerformance().tasksSuccessRate,
        checks_success_rate: computePerformance().checksSuccessRate,
        last_task_ms: computeLatency().lastTaskMs,
        avg_task_ms: computeLatency().avgTaskMs,
        last_check_ms: computeLatency().lastCheckMs,
        avg_check_ms: computeLatency().avgCheckMs,
        failovers_to_backup: state.perf.failovers.toBackup,
        failovers_to_primary: state.perf.failovers.toPrimary,
        calibration_interval_ms: currentIntervalMs,
        latency_ms: state.perf.lastLatencyMs,
        running: state.running,
        queued: state.queue.length,
        utilization: load.utilization,
        margin_pct: load.marginPct,
        latency_ms_primary: state.servers.primary.latencyMs,
        latency_ms_backup: state.servers.backup.latencyMs,
        checks_ok: state.counters.ok,
        checks_fail: state.counters.fail,
        mp3_catalogue: MP3_LIST.length,
        links_catalogue: ARTIST_LINKS.length
      },
      bank: getBank(),
      needs: buildNeeds(),
      next_action: load.loadLevel === "sature" ? "surchargé — aucune nouvelle tâche acceptée" : "prochaine vérification dans 60 s"
    };
  }

  /* ------------------------------------------------------------------ */
  /* receiveTask — valide, accepte ou refuse avec raison honnête         */
  /* Rôle spécifique = PRIORITÉ ; secours hors rôle accepté seulement    */
  /* si le répartiteur le marque (fallback) ET si le portail peut        */
  /* honnêtement l’exécuter en staging.                                  */
  /* ------------------------------------------------------------------ */
  function refuse(env, reason, extra) {
    var out = clone(env || {});
    out.status = "refused";
    out.result = { reason: reason };
    if (extra) for (var k in extra) out.result[k] = extra[k];
    out.reportedAt = null;
    state.counters.tasksRefused++;
    if (env && env.id) state.tasks[env.id] = out;
    return out;
  }
  function receiveTask(env) {
    state.counters.tasksReceived++;
    var v = validateEnvelope(env);
    if (!v.ok) return refuse(env, "enveloppe invalide : " + v.errors.join(" ; "));
    if (seenKeys[env.idempotencyKey] && state.tasks[seenKeys[env.idempotencyKey]]) {
      var prev = clone(state.tasks[seenKeys[env.idempotencyKey]]);
      prev.result = prev.result || {};
      prev.result.replayed = true;
      prev.result.replayOf = seenKeys[env.idempotencyKey];
      return prev;
    }
    /* Refus durs — mise en ligne, argent, secret, écriture GitHub. */
    if (HARD_REFUSALS[env.type]) {
      return refuse(env, "Steve requis — " + HARD_REFUSALS[env.type], { hardRefusal: true });
    }
    var inRole = IDENTITY.accepts.indexOf(env.type) !== -1;
    var isFb = isFallbackTask(env);
    if (!inRole) {
      if (!isFb) {
        return refuse(env, "hors rôle ftn (acceptés : " + IDENTITY.accepts.join(", ") + ") — aucune mission de secours déclarée (payload.fallback / fallbackReason absent) ; le répartiteur doit marquer la tâche comme secours");
      }
      var can = canExecuteFallback(env);
      if (!can.ok) return refuse(env, can.reason, { fallback: true, fallbackReason: fallbackReasonOf(env) });
    }
    /* Capacité (maxConcurrent 1) — le rôle prioritaire passe d’abord :
       une tâche dans le rôle est mise en file, une tâche de secours est
       refusée quand la capacité est atteinte. */
    if (state.running >= IDENTITY.maxConcurrent) {
      if (isFb && !inRole) {
        return refuse(env, "capacité atteinte (" + state.running + "/" + IDENTITY.maxConcurrent + ", marge 0 % < point dur 10 %) — tâche de secours refusée, le rôle prioritaire passe d’abord", { fallback: true, fallbackReason: fallbackReasonOf(env) });
      }
      var queued = clone(env);
      queued.status = "accepted";
      queued.result = { originServer: serverIdOf(env.from), receivedVia: state.activeServer, queued: true, fallback: isFb, fallbackReason: fallbackReasonOf(env) };
      state.tasks[queued.id] = queued;
      seenKeys[queued.idempotencyKey] = queued.id;
      state.counters.tasksAccepted++;
      enqueueTask(queued, inRole);
      return queued;
    }
    var accepted = clone(env);
    accepted.status = "accepted";
    accepted.result = { originServer: serverIdOf(env.from), receivedVia: state.activeServer, fallback: isFb, fallbackReason: fallbackReasonOf(env) };
    state.tasks[accepted.id] = accepted;
    seenKeys[accepted.idempotencyKey] = accepted.id;
    state.counters.tasksAccepted++;
    runTask(accepted);
    return accepted;
  }
  /* File prioritaire : une tâche dans le rôle passe devant les tâches de
     secours déjà en file ; une tâche de secours va en fin de file. */
  function enqueueTask(env, inRole) {
    if (inRole) {
      var idx = -1;
      for (var i = 0; i < state.queue.length; i++) {
        var q = state.queue[i];
        if (q.result && q.result.fallback === true) { idx = i; break; }
      }
      if (idx === -1) state.queue.push(env);
      else state.queue.splice(idx, 0, env);
    } else {
      state.queue.push(env);
    }
  }
  function runTask(env) {
    state.running++;
    env.status = "running";
    var t0 = Date.now();
    var exec = EXECUTORS[env.type];
    var isFb = !!(env.result && env.result.fallback);
    var done = function (result) {
      state.running--;
      env.status = "done";
      env.durationMs = Date.now() - t0;
      result = result || {};
      result.fallback = isFb;
      if (isFb) result.fallbackReason = fallbackReasonOf(env);
      env.result = result;
      env.reportedAt = null; /* rapport local seulement, jamais envoyé */
      state.counters.tasksDone++;
      if (isFb) state.counters.tasksFallback++;
      state.tasks[env.id] = env;
      bankAdd({ kind: "task_completed", taskType: env.type, taskId: env.id, source: env.from, result: summarizeResult(env.type, result), ok: true });
      save();
      pumpQueue();
    };
    var fail = function (err) {
      state.running--;
      env.status = "failed";
      env.durationMs = Date.now() - t0;
      env.result = { error: (err && err.message) || String(err), code: (err && err.code) || null, fallback: isFb, fallbackReason: isFb ? fallbackReasonOf(env) : null };
      state.counters.tasksFailed++;
      if (isFb) state.counters.tasksFallback++;
      state.tasks[env.id] = env;
      bankAdd({ kind: "task_completed", taskType: env.type, taskId: env.id, source: env.from, result: "échec : " + ((err && err.message) || String(err)), ok: false });
      save();
      pumpQueue();
    };
    try {
      var r = exec(env);
      if (r && typeof r.then === "function") r.then(done, fail);
      else done(r);
    } catch (e) { fail(e); }
  }
  function summarizeResult(type, result) {
    if (!result || typeof result !== "object") return String(result);
    if (typeof result.checked === "number") return type + " : " + result.checked + " vérifié(s), " + (result.ok || 0) + " OK, " + (result.failed || 0) + " en échec";
    if (result.counters) return type + " : " + result.counters.length + " compteur(s) vérifié(s) relevé(s)";
    if (result.report) return type + " : rapport local généré (non envoyé — route inexistante)";
    if (typeof result.matches === "boolean") return type + " : audit discographie — " + (result.matches ? "conforme" : "écarts : " + result.mismatches.join(" ; "));
    if (typeof result.url === "string") return type + " : " + result.url + " → HTTP " + (result.status == null ? "injoignable" : result.status);
    if (result.primary) return type + " : santé serveur — primaire " + (result.primary.ok ? "OK" : "KO") + ", secours " + (result.backup.ok ? "OK" : "KO");
    return type + " : terminé";
  }
  function pumpQueue() {
    while (state.running < IDENTITY.maxConcurrent && state.queue.length) {
      var next = state.queue.shift();
      if (next) runTask(next);
    }
  }
  function getTask(id) { return state.tasks[id] ? clone(state.tasks[id]) : null; }

  /* ------------------------------------------------------------------ */
  /* Boucle d’auto-vérification 60 s                                     */
  /* ------------------------------------------------------------------ */
  function timedHealth(serverId) {
    var s = state.servers[serverId];
    return timedGet(s.url + "/api/health", 8000).then(function (r) {
      noteServer(serverId, r.ok, r.ms, r.status);
      return { name: "server_health_" + serverId, ok: r.ok, detail: r.ok ? ("en ligne, " + r.ms + " ms") : ("HTTP " + r.status) };
    }).catch(function () {
      noteServer(serverId, false, null, null);
      return { name: "server_health_" + serverId, ok: false, detail: "injoignable" };
    });
  }
  function runCheck() {
    if (typeof document !== "undefined" && document.hidden) return Promise.resolve(null);
    var at = nowIso();
    var t0 = Date.now();
    var results = [];
    return timedHealth("primary").then(function (h) {
      results.push(h);
      if (h.ok) { results.push({ name: "server_health_backup", ok: true, detail: "secours non sondé (primaire OK)" }); return Promise.resolve(null); }
      return timedHealth("backup").then(function (b) { results.push(b); });
    }).then(function () {
      results.push({ name: "repo", ok: false, detail: "dépôt GitHub ftn inexistant (404) — aucune vérification live du portail possible" });
      results.push({ name: "catalogue", ok: MP3_LIST.length > 0, detail: MP3_LIST.length + " MP3 au catalogue intégré, " + ARTIST_LINKS.length + " lien(s) artiste" });
      results.push({ name: "data_bank", ok: true, detail: "banque de données : " + state.bank.entries.length + " mesure(s) enregistrée(s) (plafond " + MAX_BANK_ENTRIES + ")" });
      var healthOk = results[0].ok || results[1].ok;
      /* La banque enregistre la santé serveur seulement quand elle CHANGE
         (ou en échec) — pas une entrée toutes les 60 s. */
      if (state.lastHealthOk !== healthOk) {
        bankAdd({ kind: "server_health", taskType: null, taskId: null, source: "auto-vérification 60 s (GET /api/health)", result: { primary: state.servers.primary.ok, backup: state.servers.backup.ok, latencyMsPrimary: state.servers.primary.latencyMs, latencyMsBackup: state.servers.backup.latencyMs }, ok: healthOk });
        state.lastHealthOk = healthOk;
      }
      var allOk = results.every(function (r) { return r.ok; });
      var cycleMs = Date.now() - t0;
      var entry = { at: at, ok: allOk, checks: results, load: getLoad(), durationMs: cycleMs };
      state.checks.push(entry);
      if (state.checks.length > MAX_CHECKS) state.checks = state.checks.slice(-MAX_CHECKS);
      if (allOk) state.counters.ok++; else state.counters.fail++;
      state.lastAt = at;
      state.lastStatus = allOk ? "ok" : (!healthOk ? "down" : "degraded"); /* branche down (BETA B5) : deux serveurs down → « hors ligne » */
      applyCalibration(getLoad().loadLevel, cycleMs);
      save();
      render();
      return entry;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Rendu (optionnel : éléments <slug>-sa-* dans index.html, non requis)*/
  /* ------------------------------------------------------------------ */
  function render() {
    var st = el("ftn-sa-status");
    if (st) {
      st.textContent = state.lastAt
        ? ("F.T.N. — Sous-assistant Portail : " + (state.lastStatus === "ok" ? "en ligne (staging)" : state.lastStatus === "down" ? "hors ligne" : state.lastStatus === "degraded" ? "dégradé (staging) — dépôt inexistant, voir le détail ci-dessous" : "état inconnu (staging)") + " — dernière vérification " + fmtTime(state.lastAt) + ".")
        : "F.T.N. — Sous-assistant Portail : démarrage… (staging)";
    }
    var lc = el("ftn-sa-last-check");
    if (lc) lc.textContent = "Dernière vérification : " + (state.lastAt ? fmtTime(state.lastAt) : "jamais");
    var bk = el("ftn-sa-bank");
    if (bk) {
      var s = bankSummary();
      bk.textContent = "Banque de données : " + s.total + " mesure(s) (plafond " + s.cappedAt + ") — " + Object.keys(s.byKind).map(function (k) { return k + " " + s.byKind[k]; }).join(", ");
    }
    var ct = el("ftn-sa-counters");
    if (ct) ct.textContent = "Vérifications réussies : " + state.counters.ok + " · en échec : " + state.counters.fail + " · tâches reçues : " + state.counters.tasksReceived + " · terminées : " + state.counters.tasksDone + " · refusées : " + state.counters.tasksRefused + " · hors rôle (secours) : " + state.counters.tasksFallback;
    var pre = el("ftn-sa-report-json");
    if (pre) {
      try { pre.textContent = JSON.stringify(buildReport(), null, 2); }
      catch (e) { pre.textContent = "{}"; }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Mesures : performance, vitesse, auto-calibration, stockage,         */
  /* connecteurs (objectifs mesurés, même patron que les 4 autres        */
  /* portails — famesoftware-subassistant.js). Tout est MESURÉ : un      */
  /* chiffre absent (null) n'est jamais inventé.                         */
  /* ------------------------------------------------------------------ */
  function taskSummary() {
    var s = { received: 0, done: 0, failed: 0, refused: 0, queued: 0, running: 0, fallback: 0, fallbackDone: 0 };
    Object.keys(state.tasks).forEach(function (id) {
      var t = state.tasks[id];
      var st = t.status;
      s.received++;
      if (st === "done") s.done++;
      else if (st === "failed") s.failed++;
      else if (st === "refused") s.refused++;
      else if (st === "queued" || (t.result && t.result.queued)) s.queued++;
      else if (st === "running" || st === "accepted") s.running++;
      if (t.result && t.result.fallback === true) {
        s.fallback++;
        if (st === "done") s.fallbackDone++;
      }
    });
    return s;
  }
  function computePerformance() {
    var ts = taskSummary();
    var tasksDen = ts.done + ts.failed;
    var checksDen = state.counters.ok + state.counters.fail;
    function rate(n, d) { return d > 0 ? Math.round(n / d * 1000) / 1000 : null; }
    return {
      tasksSuccessRate: rate(ts.done, tasksDen),
      checksSuccessRate: rate(state.counters.ok, checksDen),
      tasksDone: ts.done, tasksFailed: ts.failed, tasksRefused: ts.refused,
      checksOk: state.counters.ok, checksFail: state.counters.fail,
      note: "tâches refusées exclues du taux : ce sont des décisions honnêtes, pas des échecs"
    };
  }
  function computeLatency() {
    var taskMs = [], checkMs = [];
    Object.keys(state.tasks).forEach(function (id) {
      var t = state.tasks[id];
      if ((t.status === "done" || t.status === "failed") && typeof t.durationMs === "number") taskMs.push(t.durationMs);
    });
    state.checks.forEach(function (c) { if (typeof c.durationMs === "number") checkMs.push(c.durationMs); });
    function avg(a) {
      if (!a.length) return null;
      var s = 0; a.forEach(function (v) { s += v; });
      return Math.round(s / a.length * 10) / 10;
    }
    function last(a) { return a.length ? a[a.length - 1] : null; }
    return {
      lastTaskMs: last(taskMs), avgTaskMs: avg(taskMs),
      lastCheckMs: last(checkMs), avgCheckMs: avg(checkMs),
      lastApiMs: state.perf.lastLatencyMs
    };
  }
  function getConnectors() {
    function conn(name, s) {
      return { name: name, ok: s ? s.ok : null, latencyMs: s ? s.latencyMs : null, at: s ? s.lastSeenAt : null };
    }
    return {
      current: state.perf.failovers.current,
      primary: conn("principal", state.servers.primary),
      backup: conn("secours", state.servers.backup),
      failovers: {
        toBackup: state.perf.failovers.toBackup,
        toPrimary: state.perf.failovers.toPrimary,
        lastFailoverAt: state.perf.failovers.lastFailoverAt,
        lastReturnAt: state.perf.failovers.lastReturnAt
      },
      note: "bascule primaire→secours comptée à chaque panne du primaire suivie d'une réponse du secours ; retour au primaire compté quand il revient"
    };
  }
  function getStorage() {
    var bytes = bankBytes();
    return {
      bankEntries: state.bank.entries.length,
      bankBytes: bytes,
      bankBytesPerEntry: (bytes !== null && state.bank.entries.length) ? Math.round(bytes / state.bank.entries.length * 10) / 10 : null,
      bankCap: MAX_BANK_ENTRIES,
      note: "banque ULTRA NANO : clés courtes, entrées minimales, plafond strict — taille mesurée en octets ; jamais ré-encoder les MP3"
    };
  }

  /* Auto-calibration (règle mesurée, documentée — même règle que les
     4 autres portails) : intervalle de base 60 s. Après chaque cycle,
     selon la charge mesurée : saturé (1/1 emplacement occupé, ou latence
     > 3000 ms) → intervalle ×2, plafonné à 240 s ; tendu (latence
     > 1500 ms) → +30 s, plafonné à 180 s ; ok → −15 s par cycle, plancher
     60 s. Chaque changement est compté (calibrationAdjustments) et
     visible dans getStatus().calibration. L'intervalle est persisté.
     Jamais de vérification en dessous de 60 s : le portail ne doit pas
     spammer le serveur. Le module ajuste SEUL ses seuils/intervalles
     selon la charge mesurée — aucune intervention de Steve. */
  function applyCalibration(level, ms) {
    var prev = currentIntervalMs;
    var slow = (level === "sature") || (typeof ms === "number" && ms > 3000);
    var strained = (level === "tendu") || (typeof ms === "number" && ms > 1500);
    if (slow) currentIntervalMs = Math.min(240000, currentIntervalMs * 2);
    else if (strained) currentIntervalMs = Math.min(180000, currentIntervalMs + 30000);
    else currentIntervalMs = Math.max(60000, currentIntervalMs - 15000);
    if (currentIntervalMs !== prev) {
      calibrationAdjustments++;
      reschedule();
    }
    return currentIntervalMs;
  }
  function reschedule() {
    if (typeof document === "undefined" || !timer) return;
    try {
      clearInterval(timer);
      timer = setInterval(function () {
        if (document.visibilityState === "visible") runCheck();
      }, currentIntervalMs);
    } catch (e) { /* replanification impossible : on garde l'ancien minuteur */ }
  }

  /* ---- Branchement livraison (ALPHA B1, 2026-12-06) --------------
     À son chargement navigateur, le module s'abonne à ses livraisons
     et achemine chaque enveloppe vers receiveTask(). Si OmegaDispatch
     est chargé sur la page, on utilise son listenDelivery() ; sinon
     (cas réel des pages modules, qui ne chargent pas
     omega-dispatch.js), un récepteur local lit la même boîte
     partagée (localStorage omega.dispatch.inbox.<site>.v1 +
     BroadcastChannel « omega-dispatch » + événement storage +
     polling 5 s) avec la même déduplication par idempotencyKey.
     En Node/tests (ni window ni document, ni répartiteur fourni),
     rien n'est branché : le test appelle
     subscribeDelivery(dispatch) explicitement. */
  var DELIVERY_CHANNEL = "omega-dispatch";
  var DELIVERY_POLL_MS = 5000;
  var deliverySubscribed = false;
  var deliveryDispatch = null;
  var deliverySeen = {};
  function deliveryLoadJSON(key, fallback) {
    try { var v = (typeof localStorage !== "undefined") ? localStorage.getItem(key) : null; return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function deliverySaveJSON(key, val) {
    try { if (typeof localStorage !== "undefined") localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* stockage indisponible : déduplication en mémoire seulement */ }
  }
  function deliverToReceiveTask(env) {
    var result;
    try { result = receiveTask(env); } catch (e) { result = { status: "failed", error: "receiveTask en échec : " + ((e && e.message) || String(e)) }; }
    var D = deliveryDispatch || ((typeof window !== "undefined" && window.OmegaDispatch) ? window.OmegaDispatch : null);
    if (D && typeof D.ackDelivery === "function") {
      try { Promise.resolve(result).then(function (r) { try { D.ackDelivery(r, env); } catch (e) { /* accusé perdu : tâche déjà exécutée */ } }); } catch (e) { /* pas de promesse : accusé ignoré */ }
    }
    return result;
  }
  function subscribeDelivery(dispatch) {
    if (deliverySubscribed) return { ok: true, already: true };
    var D = dispatch || ((typeof window !== "undefined" && window.OmegaDispatch) ? window.OmegaDispatch : null);
    if (D && typeof D.listenDelivery === "function") {
      var sub = null;
      try { sub = D.listenDelivery(IDENTITY.id, function (env) { deliverToReceiveTask(env); }); } catch (e) { return { ok: false, error: "listenDelivery en échec : " + ((e && e.message) || String(e)) }; }
      if (sub && sub.ok) {
        deliverySubscribed = true;
        deliveryDispatch = D;
        return { ok: true, via: "dispatch", stop: function () { deliverySubscribed = false; deliveryDispatch = null; return sub.stop(); } };
      }
      return (sub && typeof sub === "object") ? sub : { ok: false, error: "listenDelivery sans résultat" };
    }
    if (typeof window === "undefined" || typeof document === "undefined") {
      return { ok: false, error: "livraison non branchée : ni OmegaDispatch ni navigateur (Node/test) — appeler subscribeDelivery(dispatch) explicitement." };
    }
    /* Récepteur local : même protocole que omega-dispatch.js. */
    var siteId = IDENTITY.id;
    function inboxKey() { return "omega.dispatch.inbox." + siteId + ".v1"; }
    function seenKey() { return "omega.dispatch.seen." + siteId + ".v1"; }
    function hasSeen(key) { return !!deliverySeen[key] || deliveryLoadJSON(seenKey(), []).indexOf(key) !== -1; }
    function markSeen(key) {
      deliverySeen[key] = true;
      var seen = deliveryLoadJSON(seenKey(), []);
      if (seen.indexOf(key) === -1) { seen.push(key); if (seen.length > 200) seen = seen.slice(-200); deliverySaveJSON(seenKey(), seen); }
    }
    function receive(env) {
      if (!env || typeof env !== "object") return;
      var key = env.idempotencyKey || env.id;
      if (!key || hasSeen(key)) return; /* déjà remise : jamais deux fois */
      markSeen(key);
      deliverToReceiveTask(env);
    }
    function drainInbox() { deliveryLoadJSON(inboxKey(), []).forEach(function (r) { if (r && r.envelope) receive(r.envelope); }); }
    if (typeof localStorage === "undefined" && typeof BroadcastChannel === "undefined") {
      return { ok: false, error: "livraison non branchée : aucun canal disponible (ni localStorage ni BroadcastChannel)." };
    }
    drainInbox();
    var bc = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel(DELIVERY_CHANNEL);
        bc.onmessage = function (ev) { var d = ev && ev.data; if (d && d.channel === DELIVERY_CHANNEL && d.envelope && (!d.site || d.site === siteId)) receive(d.envelope); };
      } catch (e) { bc = null; }
    }
    function onStorage(ev) { if (ev && ev.key === inboxKey()) drainInbox(); }
    if (typeof window.addEventListener === "function") window.addEventListener("storage", onStorage);
    var timer = null;
    if (typeof localStorage !== "undefined") {
      timer = setInterval(drainInbox, DELIVERY_POLL_MS);
      if (timer && typeof timer.unref === "function") { try { timer.unref(); } catch (e) {} }
    }
    deliverySubscribed = true;
    return { ok: true, via: "local", stop: function () {
      if (bc) { try { bc.close(); } catch (e) {} }
      if (typeof window.removeEventListener === "function") window.removeEventListener("storage", onStorage);
      if (timer) clearInterval(timer);
      deliverySubscribed = false;
      return { ok: true };
    } };
  }

  function start() {
    subscribeDelivery();
    load();
    render();
    setTimeout(function () { runCheck(); }, 2000);
    if (!timer) {
      timer = setInterval(function () {
        if (typeof document === "undefined" || document.visibilityState === "visible") runCheck();
      }, currentIntervalMs);
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", function () {
        if (!document.hidden) runCheck();
      });
    }
  }

  /* Auto-gestion des opérations (phase 4) : le site opère SES opérations
     lui-même — vérification fraîche (runCheck) + rapport (buildReport) —
     sous supervision d'OMEGA. Retourne une promesse { site, at, ok,
     status, report } honnête : une opération non exécutée est déclarée
     non exécutée (jamais ok:true sans effet). */
  function runOperations() {
    var at = nowIso();
    try {
      return runCheck().then(function (entry) {
        var report = null;
        try { report = buildReport(); } catch (e) { report = null; }
        if (!entry && !report) return { site: "ftn", at: at, ok: false, status: "unknown", error: "runCheck non exécuté (page masquée ou erreur) — aucune opération simulée." };
        var status = report ? report.status : (entry ? (entry.ok ? "ok" : "degraded") : "unknown");
        return { site: "ftn", at: at, ok: true, status: status, report: report, lastCheckAt: entry ? entry.at : null };
      }, function (err) {
        return { site: "ftn", at: at, ok: false, status: "error", error: "runCheck en échec : " + ((err && err.message) || String(err)) + " — aucune opération simulée." };
      });
    } catch (e) {
      return Promise.resolve({ site: "ftn", at: at, ok: false, status: "error", error: "runOperations en échec : " + ((e && e.message) || String(e)) });
    }
  }

  var api = {
    identity: IDENTITY,
    receiveTask: receiveTask,
    subscribeDelivery: subscribeDelivery,
    getTask: getTask,
    getLoad: getLoad,
    getStatus: getStatus,
    buildReport: buildReport,
    runCheck: runCheck,
    runOperations: runOperations,
    start: start,
    getDataBank: getDataBank,
    getBank: getBank,
    taskSummary: taskSummary,
    bankSummary: bankSummary,
    catalogue: { mp3: MP3_LIST, links: ARTIST_LINKS, counters: COUNTERS_VERIFIED },
    _pure: {
      validateEnvelope: validateEnvelope,
      makeIdempotencyKey: makeIdempotencyKey,
      isServerOrigin: isServerOrigin,
      serverIdOf: serverIdOf,
      computeLoad: computeLoad,
      isFallbackTask: isFallbackTask,
      canExecuteFallback: canExecuteFallback,
      isOwnLiveUrl: isOwnLiveUrl,
      seqOfId: seqOfId,
      ymdOf: ymdOf,
      expandEntry: expandEntry,
      bankBytes: bankBytes,
      applyCalibration: applyCalibration,
      getIntervalMs: function () { return currentIntervalMs; },
      computePerformance: computePerformance,
      computeLatency: computeLatency,
      getConnectors: getConnectors,
      getStorage: getStorage,
      taskSummary: taskSummary,
      bankAdd: bankAdd
    },
    _state: state
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root["FtnSubassistant"] = api;
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
  }
})(typeof self !== "undefined" ? self : (typeof global !== "undefined" ? global : this));
