/* ============================================================================
   Discographie F.T.N. — pochettes en gros, album ouvrable, titre cliquable (lecture)
   + UN SEUL bouton Download par chanson (Steve 2026-12-05 13:40/13:41).
   ----------------------------------------------------------------------------
   Règles appliquées :
     1. Grille de pochettes larges ; clic sur une pochette (ou sur le titre
        de l'album quand il n'a pas de pochette) -> l'album s'ouvre et
        affiche toutes ses chansons (classe .open sur la carte).
     2. Clic sur le titre d'une chanson -> lecture immédiate (pas de
        bouton « Écouter » séparé, pas de ligne de lecture par chanson).
     3. UN SEUL bouton Download par chanson (classe .mini-dl, data-mid) ;
        sans MP3 jouable : bouton désactivé « Télécharger — à venir ».
   ----------------------------------------------------------------------------
   POINT D'ENTRÉE UNIQUE DE LECTURE (discographie) : playTrack(mid) —
   Lecteur45Tours.chargerTitreParMid d'abord (lecteur 45 tours, cycle
   aléatoire, crochet compteur temps réel via window.FameEcoutesSignaler
   dans player-engine.js — on ne touche à rien de ce côté), repli <audio>
   partagé MP3 direct ensuite (même repli que l'ancien bouton
   .mini-ecouter). Le compteur temps réel (coordinateur 7e839f64) se
   branche sur le 'playing' du lecteur : ce fichier ne compte rien
   lui-même et n'émet aucun signalement.
   ----------------------------------------------------------------------------
   TÉLÉCHARGEMENT : UN SEUL gestionnaire, celui déjà en place dans la
   page — wireStaticDl() (boutons #discographie button.mini-dl[data-mid]
   + .single-msg voisin) et downloadMids() ; ce fichier n'en crée pas
   d'autre et ne touche à aucun bouton .mini-dl. Le code promo MP3
   (coordinateur 4a2b3832 : POST /api/promo/validate, flag promoUnlocked,
   localStorage {expires_at} seulement, jamais le code en clair) se
   branche sur ce gestionnaire unique : ne pas le dupliquer ici.
   ========================================================================== */
(function () {

  var MP3_BASE = 'https://fame-server.thastevefame.workers.dev/mp3/r3r/ftn/';
  var partage = null; /* <audio> de repli, un seul son à la fois */

  function estEn() {
    if (typeof isEn === 'function') { try { return isEn(); } catch (e) {} }
    return (document.documentElement.lang || 'fr') === 'en';
  }

  function texteBientot() {
    return estEn() ? 'MP3 coming soon' : 'MP3 bientôt disponible';
  }

  function arreterAutresSons() {
    var la = document.getElementById('lecteur-audio');
    if (la && !la.paused) { try { la.pause(); } catch (e) {} }
    if (typeof stopActivePlayer === 'function') {
      try { stopActivePlayer(); } catch (e) {}
    }
    var dl = document.getElementById('dl-list');
    if (dl) {
      dl.querySelectorAll('audio').forEach(function (a) {
        try { a.pause(); } catch (e) {}
      });
    }
  }

  /* Point d'entrée unique de lecture pour la discographie. */
  function playTrack(mid) {
    if (typeof mid !== 'string' || !mid) return false;
    if (window.Lecteur45Tours &&
        typeof window.Lecteur45Tours.chargerTitreParMid === 'function') {
      try {
        if (window.Lecteur45Tours.chargerTitreParMid(mid)) return true;
      } catch (e) {}
      /* false = titre absent du lecteur ou non jouable : on passe au
         repli MP3 direct (le MP3 est téléchargeable donc présent sur
         le Worker) — même contrat que l'ancien bouton .mini-ecouter. */
    }
    arreterAutresSons();
    if (!partage) {
      partage = document.createElement('audio');
      document.body.appendChild(partage);
    }
    if (partage.getAttribute('src') !== MP3_BASE + mid + '.mp3') {
      partage.src = MP3_BASE + mid + '.mp3';
    }
    try {
      var p = partage.play();
      if (p && p.catch) { p.catch(function () {}); }
    } catch (e) {}
    return true;
  }

  /* Ouvre / ferme un album (classe .open sur la carte). */
  function basculerAlbum(carte) {
    if (!carte) return;
    var ouvert = carte.classList.toggle('open');
    var cible = carte.querySelector('.cover-wrap') ||
      carte.querySelector(':scope > img') ||
      carte.querySelector('h3');
    if (cible && cible.setAttribute) {
      cible.setAttribute('aria-expanded', ouvert ? 'true' : 'false');
    }
  }

  function estDeclencheurPochette(noeud) {
    if (!noeud || !noeud.closest) return null;
    return noeud.closest('.album-card .cover-wrap, .album-card > img');
  }

  function init() {
    var section = document.getElementById('discographie');
    if (!section) return;

    /* Accessibilité des pochettes : focus clavier + aria-expanded. */
    var cartes = section.querySelectorAll('.album-card');
    cartes.forEach(function (carte) {
      var pochette = carte.querySelector('.cover-wrap') ||
        carte.querySelector(':scope > img');
      var titre = carte.querySelector('h3');
      if (pochette) {
        if (!pochette.hasAttribute('tabindex')) {
          pochette.setAttribute('tabindex', '0');
        }
        if (!pochette.hasAttribute('role')) {
          pochette.setAttribute('role', 'button');
        }
        pochette.setAttribute('aria-expanded', 'false');
        if (titre) {
          pochette.setAttribute('aria-label',
            'Ouvrir l’album ' + titre.textContent.trim());
        }
      } else if (titre) {
        /* Album sans pochette (3 singles) : le titre ouvre l'album. */
        titre.classList.add('cover-toggle');
        if (!titre.hasAttribute('tabindex')) {
          titre.setAttribute('tabindex', '0');
        }
        if (!titre.hasAttribute('role')) {
          titre.setAttribute('role', 'button');
        }
        titre.setAttribute('aria-expanded', 'false');
      }
    });

    /* Clic sur une pochette (ou sur le titre d'un album sans pochette)
       : ouvrir / fermer l'album. */
    section.addEventListener('click', function (e) {
      var cible = estDeclencheurPochette(e.target);
      if (cible) {
        basculerAlbum(cible.closest('.album-card'));
        return;
      }
      var h3 = e.target && e.target.closest
        ? e.target.closest('.album-card h3.cover-toggle') : null;
      if (h3) basculerAlbum(h3.closest('.album-card'));
    });

    /* Clavier : Entrée / Espace sur une pochette ou un titre ouvrable. */
    section.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var cible = estDeclencheurPochette(e.target);
      var h3 = !cible && e.target && e.target.closest
        ? e.target.closest('.album-card h3.cover-toggle') : null;
      if (cible || h3) {
        e.preventDefault();
        basculerAlbum((cible || h3).closest('.album-card'));
      }
    });

    /* Clic sur le titre d'une chanson : lecture immédiate.
       - Jouable (data-mid) : lecteur 45 tours (point d'entrée unique).
       - Non jouable avec lien d'écoute externe (data-ecoute) : on
         ouvre QQ Music / YouTube / Audiomack dans un nouvel onglet.
       - Non jouable sans lien : message honnête, rien de simulé. */
    section.addEventListener('click', function (e) {
      var t = e.target && e.target.closest
        ? e.target.closest('.track-title') : null;
      if (!t || !section.contains(t)) return;
      var mid = t.getAttribute('data-mid');
      if (mid) { playTrack(mid); return; }
      var url = t.getAttribute('data-ecoute');
      if (url) {
        window.open(url, '_blank', 'noopener');
        return;
      }
      var sm = t.parentNode
        ? t.parentNode.querySelector('.single-msg') : null;
      if (sm) {
        sm.textContent = texteBientot();
        sm.style.display = '';
      }
    });

    /* Un seul son à la fois (miroir de la règle du lecteur) : si un
       autre audio démarre, on coupe le repli partagé. */
    document.addEventListener('play', function (e) {
      if (partage && e.target !== partage && !partage.paused) {
        try { partage.pause(); } catch (err) {}
      }
    }, true);
  }

  /* API publique (pour les tests et les coordinateurs promo / compteur) :
     un seul point d'entrée de lecture pour la discographie. */
  window.FtnDiscographie = {
    playTrack: playTrack,
    init: init
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
