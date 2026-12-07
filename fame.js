/* Fame Software — petit JS statique (groupe A)
   Bascule FR/EN, menu mobile, annee courante.
   Aucun appel reseau, aucune donnee simulee, aucune IA en direct. */
(function () {
  "use strict";

  // Annee courante dans le pied de page
  var yearEls = document.querySelectorAll("[data-year]");
  var year = new Date().getFullYear();
  yearEls.forEach(function (el) { el.textContent = String(year); });

  // Menu mobile
  var toggle = document.querySelector("[data-nav-toggle]");
  var nav = document.querySelector("[data-main-nav]");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  // Bascule FR / EN : change html lang + les textes avec data-fr / data-en
  var buttons = document.querySelectorAll("[data-lang-toggle]");
  function applyLang(lang) {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-fr]").forEach(function (el) {
      var text = el.getAttribute(lang === "en" ? "data-en" : "data-fr");
      if (text) el.textContent = text;
    });
    buttons.forEach(function (btn) {
      btn.textContent = lang === "en" ? "FR" : "EN";
      btn.setAttribute("aria-label", lang === "en" ? "Passer au francais" : "Switch to English");
    });
    try { localStorage.setItem("fame-lang", lang); } catch (e) { /* stockage indisponible : on ignore */ }
  }
  buttons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      applyLang(document.documentElement.lang === "en" ? "fr" : "en");
    });
  });
  var saved = null;
  try { saved = localStorage.getItem("fame-lang"); } catch (e) { saved = null; }
  if (saved === "en" || saved === "fr") applyLang(saved);
})();
