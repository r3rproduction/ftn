/* CREATOR-AUTO-DOWNLOAD-ONE-CLICK-2026-12-15
   Compte createur seulement : un clic lance, en sequence, le telechargement
   de toutes les MP3 telechargeables de la page artiste. Le droit est verifie
   cote serveur avant l'affichage et de nouveau avant le depart. Aucun
   telechargement automatique au chargement de la page. */
(function () {
  'use strict';
  if (window.__fameCreatorAutoDownload) return;
  window.__fameCreatorAutoDownload = true;

  var ENTITLEMENT_URL = 'https://fame-server.thastevefame.workers.dev/api/creator/downloads/entitlement';
  var MP3_SERVER = 'https://fame-server.thastevefame.workers.dev/mp3/';
  var MANIFEST_SITES = {
    stevefame: { manifest: 'assets/mp3/manifest.json', base: MP3_SERVER },
    ftn: { manifest: 'assets/mp3/manifest.json', base: MP3_SERVER + 'r3r/ftn/' }
  };

  var running = false;
  var cancelRequested = false;
  var abortController = null;
  var lastToken = null;
  var creatorVerified = false;
  var knownCount = null;

  function siteKey() {
    var host = (location.hostname || '').toLowerCase();
    var first = host.split('.')[0];
    if (MANIFEST_SITES[first]) return first;
    var parts = location.pathname.split('/').filter(Boolean);
    for (var i = 0; i < parts.length; i++) {
      if (MANIFEST_SITES[parts[i]]) return parts[i];
    }
    return first;
  }

  function isEn() {
    return (document.documentElement.lang || '').toLowerCase().indexOf('en') === 0;
  }

  function text(fr, en) { return isEn() ? en : fr; }

  function normalizeUrl(raw) {
    if (!raw) return '';
    try {
      var u = new URL(raw, location.href);
      if (!/\.mp3$/i.test(u.pathname)) return '';
      /* Les anciennes URL R2 publiques n'envoient pas d'en-tete CORS : le
         meme fichier via fame-server permet le telechargement en blob. */
      if (/\.r2\.dev$/i.test(u.hostname)) {
        return MP3_SERVER + u.pathname.replace(/^\//, '');
      }
      return u.href;
    } catch (e) {
      return '';
    }
  }

  function uniqueUrls(urls) {
    var seen = {};
    var out = [];
    (urls || []).forEach(function (raw) {
      var u = normalizeUrl(raw);
      if (u && !seen[u]) { seen[u] = true; out.push(u); }
    });
    return out;
  }

  function domUrls() {
    var urls = [];
    document.querySelectorAll('[data-mp3]').forEach(function (el) {
      urls.push(el.getAttribute('data-mp3'));
    });
    document.querySelectorAll('a[href$=".mp3"], audio[src$=".mp3"], source[src$=".mp3"]').forEach(function (el) {
      urls.push(el.getAttribute('href') || el.getAttribute('src'));
    });
    return uniqueUrls(urls);
  }

  function collectUrls() {
    var cfg = MANIFEST_SITES[siteKey()];
    if (!cfg) return Promise.resolve(domUrls());
    var manifestUrl = new URL(cfg.manifest, location.href);
    manifestUrl.searchParams.set('creator-auto-download', String(Date.now()));
    return fetch(manifestUrl.href, { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('manifest http ' + r.status);
        return r.json();
      })
      .then(function (data) {
        var files = (data && data.files) || [];
        return uniqueUrls(files.map(function (mid) {
          return cfg.base + String(mid).replace(/^\//, '') + '.mp3';
        }));
      });
  }

  function filenameFor(url) {
    try {
      var name = decodeURIComponent(new URL(url).pathname.split('/').pop() || 'track.mp3');
      name = name.replace(/[\\/:*?"<>|]+/g, '-');
      return /\.mp3$/i.test(name) ? name : name + '.mp3';
    } catch (e) {
      return 'track.mp3';
    }
  }

  function saveBlob(blob, filename) {
    var objectUrl = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 10000);
  }

  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  var wrap = document.createElement('div');
  wrap.id = 'creator-auto-download-wrap';
  wrap.hidden = true;
  wrap.style.cssText = 'text-align:center;margin:14px auto 8px;padding:0 16px;max-width:760px';

  var button = document.createElement('button');
  button.id = 'creator-auto-download-button';
  button.type = 'button';
  button.style.cssText = 'min-height:56px;padding:14px 28px;font-size:19px;font-weight:800;background:#d40000;color:#fff;border:3px solid #fff;border-radius:999px;cursor:pointer;font-family:inherit;box-shadow:0 0 0 2px #d40000';

  var cancelButton = document.createElement('button');
  cancelButton.id = 'creator-auto-download-cancel';
  cancelButton.type = 'button';
  cancelButton.hidden = true;
  cancelButton.style.cssText = 'min-height:48px;margin-left:10px;padding:10px 22px;font-size:17px;font-weight:800;background:#fff;color:#000;border:3px solid #d40000;border-radius:999px;cursor:pointer;font-family:inherit';

  var status = document.createElement('p');
  status.id = 'creator-auto-download-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.style.cssText = 'margin:10px auto 0;font-size:16px;line-height:1.45';

  wrap.appendChild(button);
  wrap.appendChild(cancelButton);
  wrap.appendChild(status);

  function placePanel() {
    if (wrap.parentNode) return;
    var share = document.getElementById('fame-share-top-wrap');
    if (share && share.parentNode) {
      share.parentNode.insertBefore(wrap, share.nextSibling);
      return;
    }
    var header = document.querySelector('header');
    if (header && header.parentNode) {
      header.parentNode.insertBefore(wrap, header.nextSibling);
      return;
    }
    document.body.insertBefore(wrap, document.body.firstChild);
  }

  function refreshLabels() {
    var count = knownCount === null ? '' : ' (' + knownCount + ')';
    button.textContent = running
      ? text('Auto-download en cours…', 'Auto-download in progress…')
      : text('Auto-download — toutes les MP3' + count + ' en 1 clic',
             'Auto-download — all MP3s' + count + ' in 1 click');
    button.setAttribute('aria-label', button.textContent);
    cancelButton.textContent = text('Annuler', 'Cancel');
    cancelButton.setAttribute('aria-label', cancelButton.textContent);
  }

  function setStatus(fr, en) {
    status.textContent = text(fr, en);
  }

  function verifyCreator() {
    var token = '';
    try { token = localStorage.getItem('fame-login-session') || ''; } catch (e) {}
    if (!token) return Promise.resolve(false);
    return fetch(ENTITLEMENT_URL, { headers: { 'x-login-session': token } })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (data) {
          return r.status === 200 && data && data.creator === true &&
            data.downloads && data.downloads.free === true &&
            data.downloads.lifetime === true;
        });
      })
      .catch(function () { return false; });
  }

  function refreshVisibility(force) {
    var token = '';
    try { token = localStorage.getItem('fame-login-session') || ''; } catch (e) {}
    if (!force && token === lastToken) {
      if (creatorVerified) refreshLabels();
      return;
    }
    lastToken = token;
    if (!token) {
      creatorVerified = false;
      wrap.hidden = true;
      return;
    }
    verifyCreator().then(function (ok) {
      creatorVerified = ok;
      placePanel();
      wrap.hidden = !ok;
      refreshLabels();
      if (!ok || knownCount !== null) return;
      collectUrls().then(function (urls) {
        knownCount = urls.length;
        refreshLabels();
      }).catch(function () {});
    });
  }

  function downloadAll() {
    if (running) return;
    running = true;
    cancelRequested = false;
    button.disabled = true;
    cancelButton.hidden = false;
    refreshLabels();
    setStatus('Vérification du compte créateur…', 'Checking creator account…');

    verifyCreator().then(function (ok) {
      if (!ok) {
        creatorVerified = false;
        wrap.hidden = true;
        throw new Error('creator-not-verified');
      }
      return collectUrls();
    }).then(function (urls) {
      knownCount = urls.length;
      refreshLabels();
      if (!urls.length) {
        setStatus('Aucune MP3 téléchargeable trouvée sur cette page.',
                  'No downloadable MP3 found on this page.');
        return null;
      }
      var done = 0;
      var failed = 0;
      var chain = Promise.resolve();
      urls.forEach(function (url, index) {
        chain = chain.then(function () {
          if (cancelRequested) return null;
          setStatus('Auto-download : ' + (index + 1) + ' / ' + urls.length +
                    ' — ' + filenameFor(url),
                    'Auto-download: ' + (index + 1) + ' / ' + urls.length +
                    ' — ' + filenameFor(url));
          abortController = (typeof AbortController !== 'undefined')
            ? new AbortController() : null;
          return fetch(url, abortController ? { signal: abortController.signal } : {})
            .then(function (r) {
              if (!r.ok) throw new Error('http ' + r.status);
              return r.blob();
            })
            .then(function (blob) {
              if (cancelRequested) return;
              saveBlob(blob, filenameFor(url));
              done++;
            })
            .catch(function () {
              if (!cancelRequested) failed++;
            })
            .then(function () {
              abortController = null;
              return delay(350);
            });
        });
      });
      return chain.then(function () {
        if (cancelRequested) {
          setStatus('Auto-download annulé : ' + done + ' / ' + urls.length +
                    ' téléchargée(s), ' + failed + ' échec(s).',
                    'Auto-download cancelled: ' + done + ' / ' + urls.length +
                    ' downloaded, ' + failed + ' failed.');
        } else {
          setStatus('Auto-download terminé : ' + done + ' / ' + urls.length +
                    ' téléchargée(s), ' + failed + ' échec(s).',
                    'Auto-download complete: ' + done + ' / ' + urls.length +
                    ' downloaded, ' + failed + ' failed.');
        }
      });
    }).catch(function (err) {
      if (!err || err.message !== 'creator-not-verified') {
        setStatus('Auto-download impossible pour le moment. Réessaie après avoir rechargé la page.',
                  'Auto-download is unavailable right now. Reload the page and try again.');
      }
    }).then(function () {
      running = false;
      abortController = null;
      button.disabled = false;
      cancelButton.hidden = true;
      refreshLabels();
    });
  }

  button.addEventListener('click', downloadAll);
  cancelButton.addEventListener('click', function () {
    cancelRequested = true;
    if (abortController) {
      try { abortController.abort(); } catch (e) {}
    }
    setStatus('Annulation…', 'Cancelling…');
  });

  placePanel();
  refreshLabels();
  refreshVisibility(true);
  setInterval(function () { refreshVisibility(false); }, 2000);
  window.addEventListener('storage', function () { refreshVisibility(true); });
  document.addEventListener('fame-creator-direct', function () { refreshVisibility(true); });
})();
