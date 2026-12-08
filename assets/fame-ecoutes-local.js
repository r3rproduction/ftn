/* ============================================================================
   fame-ecoutes-local.js — v1.0.0 — 8 déc. 2026
   Compteur LOCAL d'écoutes du portail + mise à jour automatique à minuit pile.
   ----------------------------------------------------------------------------
   Pourquoi un compteur local : la route serveur /api/listens/total n'existe
   pas encore (vérifié le 6 déc. 2026, serveur v1.3.39) — en attendant, chaque
   lecture réelle du lecteur du portail est comptée dans CE navigateur
   (localStorage, aucune donnée personnelle, aucun envoi réseau) et ajoutée
   au grand total. Dès que la route serveur existera, le total serveur
   (tous les navigateurs) remplacera ce total local — voir la spec serveur
   docs/SPEC-serveur-ecoutes-minuit.md.

   Règle de comptage (identique à compteur-ecoutes.js) : 1 écoute = le titre
   est lancé dans le lecteur ET l'élément <audio> émet 'playing' (le son
   démarre vraiment). Pause/reprise du même titre = pas une nouvelle écoute
   (un seul comptage par chargement de titre). Changement de titre = nouvelle
   écoute. Seuls les MP3 du lecteur du portail comptent (jamais YouTube /
   Spotify / Audiomack — ces liens externes ne passent pas par le lecteur).

   Mise à jour à minuit pile : à chaque minuit (heure locale), le compteur
   « aujourd'hui » bascule dans l'historique par jour, les affichages
   (aujourd'hui / hier / 7 jours / 30 jours / grand total) sont recalculés
   et la mention « Mis à jour à minuit » est mise à jour. Un minuteur
   programme la prochaine minuit ; au chargement, si le jour stocké n'est
   plus aujourd'hui, la bascule est faite immédiatement.

   Chargement : <script src="assets/fame-ecoutes-local.js" defer
   data-site="el-padre" data-base=""></script> — data-site = slug du
   portail (stevefame, famestyle, chikas, el-padre, king-cognac-bear, ftn),
   data-base = total « de tous les temps » connu (nombre) ou vide quand
   aucun total n'est connu (le grand total = alors les écoutes du portail).
   Le module définit window.FameEcoutesSignaler (enchaîné avec celui de
   compteur-ecoutes.js quand il est déjà chargé) : player-engine.js
   l'appelle sur 'playing'. Il s'attache aussi directement à tout <audio>
   de la page, présent ou ajouté plus tard.
   ========================================================================== */
(function () {
  'use strict';

  /* --- Noyau pur (testable sous node) ------------------------------------ */
  function jourISO(d) {
    var a = d.getFullYear();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var j = ('0' + d.getDate()).slice(-2);
    return a + '-' + m + '-' + j;
  }

  function nouvelEtat() {
    return { total: 0, jour: '', aujourdhui: 0, parJour: {}, parTitre: {}, derniereCle: null };
  }

  function normaliserEtat(e) {
    var etat = nouvelEtat();
    if (!e || typeof e !== 'object') return etat;
    if (typeof e.total === 'number' && isFinite(e.total) && e.total >= 0) etat.total = Math.floor(e.total);
    if (typeof e.jour === 'string') etat.jour = e.jour;
    if (typeof e.aujourdhui === 'number' && isFinite(e.aujourdhui) && e.aujourdhui >= 0) etat.aujourdhui = Math.floor(e.aujourdhui);
    if (e.parJour && typeof e.parJour === 'object') etat.parJour = e.parJour;
    if (e.parTitre && typeof e.parTitre === 'object') etat.parTitre = e.parTitre;
    if (typeof e.derniereCle === 'string') etat.derniereCle = e.derniereCle;
    return etat;
  }

  /* Bascule de minuit : archive le compteur « aujourd'hui » dans l'historique
     par jour et repart à zéro pour le nouveau jour. */
  function basculerMinuit(etat, maintenant) {
    var auj = jourISO(maintenant || new Date());
    if (!etat.jour) { etat.jour = auj; return etat; }
    if (etat.jour !== auj) {
      etat.parJour[etat.jour] = (etat.parJour[etat.jour] || 0) + etat.aujourdhui;
      etat.jour = auj;
      etat.aujourdhui = 0;
      etat.derniereCle = null;
    }
    return etat;
  }

  /* 1 écoute par chargement de titre (cleChargement = mp3_url). */
  function enregistrerEcoute(etat, mid, cleChargement, maintenant) {
    basculerMinuit(etat, maintenant);
    if (cleChargement && cleChargement === etat.derniereCle) return { comptee: false, etat: etat };
    if (cleChargement) etat.derniereCle = cleChargement;
    etat.total += 1;
    etat.aujourdhui += 1;
    if (mid) etat.parTitre[mid] = (etat.parTitre[mid] || 0) + 1;
    return { comptee: true, etat: etat };
  }

  function sommeDerniersJours(etat, n, maintenant) {
    var d = new Date(maintenant || new Date());
    var somme = 0;
    var i, cle;
    for (i = 0; i < n; i++) {
      cle = jourISO(d);
      if (cle === etat.jour) somme += etat.aujourdhui;
      else somme += (etat.parJour[cle] || 0);
      d.setDate(d.getDate() - 1);
    }
    return somme;
  }

  function ecoutesHier(etat, maintenant) {
    var d = new Date(maintenant || new Date());
    d.setDate(d.getDate() - 1);
    return etat.parJour[jourISO(d)] || 0;
  }

  /* Grand total = base « de tous les temps » connue + écoutes du portail.
     base null = aucun total connu : le grand total est alors les écoutes
     du portail seules (jamais un chiffre inventé). */
  function grandTotal(base, etat) {
    if (base == null) return etat.total;
    return base + etat.total;
  }

  function msJusquaMinuit(maintenant) {
    var d = new Date(maintenant || new Date());
    var minuit = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);
    return minuit.getTime() - d.getTime();
  }

  function formaterNombre(n, langue) {
    try { return Number(n).toLocaleString(langue === 'en' ? 'en-US' : 'fr-FR'); }
    catch (e) { return String(n); }
  }

  var noyau = {
    jourISO: jourISO, nouvelEtat: nouvelEtat, normaliserEtat: normaliserEtat,
    basculerMinuit: basculerMinuit, enregistrerEcoute: enregistrerEcoute,
    sommeDerniersJours: sommeDerniersJours, ecoutesHier: ecoutesHier,
    grandTotal: grandTotal, msJusquaMinuit: msJusquaMinuit,
    formaterNombre: formaterNombre
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = noyau;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  /* --- Colle navigateur --------------------------------------------------- */
  if (window.__FameEcoutesLocalInit) return;
  window.__FameEcoutesLocalInit = true;

  function config() {
    var script = null;
    try {
      var scripts = document.getElementsByTagName('script');
      for (var i = scripts.length - 1; i >= 0; i--) {
        if ((scripts[i].getAttribute('src') || '').indexOf('fame-ecoutes-local.js') !== -1) { script = scripts[i]; break; }
      }
      if (!script && document.currentScript) script = document.currentScript;
    } catch (e) {}
    var site = 'portail';
    var base = null;
    if (script) {
      if (script.getAttribute('data-site')) site = script.getAttribute('data-site');
      var b = script.getAttribute('data-base');
      if (b !== null && b !== '' && !isNaN(Number(b))) base = Math.floor(Number(b));
    }
    if (window.FAME_ECOUTES_SITE) site = window.FAME_ECOUTES_SITE;
    if (typeof window.FAME_ECOUTES_BASE === 'number') base = window.FAME_ECOUTES_BASE;
    return { site: site, base: base };
  }

  var cfg = config();
  var CLE_STOCKAGE = 'fame-ecoutes-local-' + cfg.site + '-v1';

  function charger() {
    try {
      var brut = window.localStorage.getItem(CLE_STOCKAGE);
      if (!brut) return nouvelEtat();
      return normaliserEtat(JSON.parse(brut));
    } catch (e) { return nouvelEtat(); }
  }

  function sauver(etat) {
    try { window.localStorage.setItem(CLE_STOCKAGE, JSON.stringify(etat)); } catch (e) {}
  }

  var etat = charger();
  basculerMinuit(etat, new Date());
  sauver(etat);

  function estEn() {
    if (typeof isEn === 'function') { try { return isEn(); } catch (e) {} }
    return (document.documentElement.lang || 'fr') === 'en';
  }

  function afficher() {
    var langue = estEn() ? 'en' : 'fr';
    var cartes = document.querySelectorAll('[data-ecoutes-local]');
    var i, el, cle;
    for (i = 0; i < cartes.length; i++) {
      el = cartes[i]; cle = el.getAttribute('data-ecoutes-local');
      if (cle === 'total') el.textContent = formaterNombre(etat.total, langue);
      else if (cle === 'aujourdhui') el.textContent = formaterNombre(etat.aujourdhui, langue);
      else if (cle === 'hier') el.textContent = formaterNombre(ecoutesHier(etat, new Date()), langue);
      else if (cle === '7j') el.textContent = formaterNombre(sommeDerniersJours(etat, 7, new Date()), langue);
      else if (cle === '30j') el.textContent = formaterNombre(sommeDerniersJours(etat, 30, new Date()), langue);
    }
    var totaux = document.querySelectorAll('[data-ecoutes-grand-total]');
    for (i = 0; i < totaux.length; i++) {
      el = totaux[i];
      var b = el.getAttribute('data-ecoutes-base');
      var baseEl = (b !== null && b !== '' && !isNaN(Number(b))) ? Math.floor(Number(b)) : cfg.base;
      el.textContent = formaterNombre(grandTotal(baseEl, etat), langue);
    }
    /* Base en ligne (tous sites) seule, sans les écoutes du portail. */
    var enLigne = document.querySelectorAll('[data-ecoutes-en-ligne]');
    for (i = 0; i < enLigne.length; i++) {
      el = enLigne[i];
      var bl = el.getAttribute('data-ecoutes-base');
      var baseL = (bl !== null && bl !== '' && !isNaN(Number(bl))) ? Math.floor(Number(bl)) : cfg.base;
      el.textContent = (baseL == null) ? '—' : formaterNombre(baseL, langue);
    }
    var majs = document.querySelectorAll('[data-ecoutes-maj]');
    for (i = 0; i < majs.length; i++) {
      majs[i].textContent = estEn()
        ? 'Updated at midnight (00:00, local time).'
        : 'Mis à jour à minuit pile (00 h 00, heure locale).';
    }
  }

  function signaler(mid, cleChargement) {
    var r = enregistrerEcoute(etat, mid || null, cleChargement || null, new Date());
    if (r.comptee) { sauver(etat); afficher(); }
    return r.comptee;
  }

  /* Enchaînement avec compteur-ecoutes.js quand il est déjà chargé : le
     signalement serveur (POST) et le comptage local ont lieu tous les deux. */
  var precedent = window.FameEcoutesSignaler;
  window.FameEcoutesSignaler = function (mid, cleChargement) {
    try { if (typeof precedent === 'function') precedent(mid, cleChargement); } catch (e) {}
    try { signaler(mid, cleChargement); } catch (e) {}
  };

  /* Attache directe à tout <audio> : 1 écoute quand le son démarre vraiment
     ('playing'), clé = URL du MP3 en cours. */
  function attacherAudio(audio) {
    if (!audio || audio.__fameEcoutesAttache) return;
    audio.__fameEcoutesAttache = true;
    audio.addEventListener('playing', function () {
      var cle = audio.currentSrc || audio.src || null;
      var mid = (audio.getAttribute && audio.getAttribute('data-mid')) || cle;
      signaler(mid, cle);
    });
  }

  function attacherTous() {
    var audios = document.querySelectorAll('audio');
    for (var i = 0; i < audios.length; i++) attacherAudio(audios[i]);
  }

  /* Minuteur de minuit pile : bascule + réaffichage, puis on reprogramme
     la minuit suivante. */
  function programmerMinuit() {
    var delai = msJusquaMinuit(new Date());
    setTimeout(function () {
      basculerMinuit(etat, new Date());
      sauver(etat);
      afficher();
      programmerMinuit();
    }, delai + 1000);
  }

  function demarrer() {
    afficher();
    attacherTous();
    if (typeof MutationObserver === 'function') {
      try {
        var obs = new MutationObserver(function () { attacherTous(); });
        obs.observe(document.documentElement, { childList: true, subtree: true });
      } catch (e) {}
    }
    programmerMinuit();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { basculerMinuit(etat, new Date()); afficher(); } });
  }

  window.FameEcoutesLocal = {
    noyau: noyau, config: cfg, etat: function () { return etat; },
    signaler: signaler, afficher: afficher, cleStockage: CLE_STOCKAGE
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();
})();
