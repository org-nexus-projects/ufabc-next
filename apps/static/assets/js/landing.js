(function () {
  'use strict';

  /* ---------- Links e configuração ---------- */
  var REQUESTER_KEY = 'ufabc-next';
  var EXTENSION_URL =
    'https://chrome.google.com/webstore/detail/ufabc-matricula/gphjopenfpnlnffmhhhhdiecgdcopmhk';
  var FIREFOX_EXTENSION_URL =
    'https://addons.mozilla.org/pt-BR/firefox/addon/ufabc-next/';
  var STATS_URL = 'https://api.v2.ufabcnext.com/v2/components/statistics/usage';

  function isLocalEnvironment() {
    var l = window.location;
    return (
      l.protocol === 'file:' ||
      l.hostname === 'localhost' ||
      l.hostname === '127.0.0.1'
    );
  }

  var GOOGLE_LINK = isLocalEnvironment()
    ? '/app/login'
    : 'https://api.v2.ufabcnext.com/login/google?requesterKey=' + REQUESTER_KEY;

  document.querySelectorAll('[data-link="login"]').forEach(function (a) {
    a.href = GOOGLE_LINK;
  });
  document.querySelectorAll('[data-link="chrome"]').forEach(function (a) {
    a.href = EXTENSION_URL;
  });
  document.querySelectorAll('[data-link="firefox"]').forEach(function (a) {
    a.href = FIREFOX_EXTENSION_URL;
  });

  /* ---------- Menu no celular ---------- */
  var navToggle = document.querySelector('.nav-toggle');
  var siteNav = document.getElementById('menu-principal');
  if (navToggle && siteNav) {
    var setMenu = function (open) {
      navToggle.setAttribute('aria-expanded', String(open));
      siteNav.classList.toggle('is-open', open);
    };
    navToggle.addEventListener('click', function () {
      setMenu(navToggle.getAttribute('aria-expanded') !== 'true');
    });
    siteNav.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && siteNav.classList.contains('is-open')) {
        setMenu(false);
        navToggle.focus();
      }
    });
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.site-header')) setMenu(false);
    });
  }

  /* ---------- Link da extensão no celular ---------- */
  var shareBtn = document.querySelector('[data-share-extension]');
  if (shareBtn) {
    var shareStatus = document.querySelector('.how__share-status');
    shareBtn.addEventListener('click', function () {
      var data = { title: 'Extensão do UFABC next', text: 'Instale a extensão do UFABC next no Chrome do computador:', url: EXTENSION_URL };
      if (navigator.share) {
        navigator.share(data).catch(function () {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(EXTENSION_URL).then(function () {
          if (shareStatus) shareStatus.textContent = 'Link copiado. Abra no Chrome do computador.';
        });
      } else {
        window.open(EXTENSION_URL, '_blank');
      }
    });
  }

  /* ---------- Números em tempo real ---------- */
  var numberFormat = new Intl.NumberFormat('pt-BR');
  function setStat(key, value) {
    var el = document.querySelector('[data-stat="' + key + '"]');
    if (el && typeof value === 'number') el.textContent = numberFormat.format(value);
  }
  if (window.fetch) {
    fetch(STATS_URL)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (stats) {
        setStat('users', stats.users || 0);
        setStat('concepts', stats.enrollments || 0);
        setStat('reviews', stats.comments || 0);
      })
      .catch(function (err) {
        console.log(err);
      });
  }

  /* ---------- Hero: Avaliações / Matrícula ---------- */
  var heroButtons = document.querySelectorAll('[data-hero-view]');
  heroButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var view = btn.getAttribute('data-hero-view');
      heroButtons.forEach(function (b) {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      document.querySelectorAll('[data-hero-layer]').forEach(function (img) {
        var on = img.getAttribute('data-hero-layer') === view;
        img.classList.toggle('is-on', on);
        img.setAttribute('aria-hidden', String(!on));
      });
    });
  });

  /* ---------- Abas de funcionalidades ---------- */
  // Só as abas de funcionalidades: os passos de "Como funciona" têm o próprio controle.
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tabs [role="tab"]'));
  var figCaption = document.getElementById('feature-caption');
  function selectTab(tab, focus) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      var panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
    });
    var key = tab.getAttribute('data-feature');
    document.querySelectorAll('[data-feature-layer]').forEach(function (layer) {
      layer.classList.toggle('is-on', layer.getAttribute('data-feature-layer') === key);
    });
    if (figCaption) figCaption.textContent = tab.getAttribute('data-caption');
    if (focus) tab.focus();
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () {
      selectTab(tab, false);
    });
    tab.addEventListener('keydown', function (e) {
      var next = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = tabs[(i + 1) % tabs.length];
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = tabs[(i - 1 + tabs.length) % tabs.length];
      if (e.key === 'Home') next = tabs[0];
      if (e.key === 'End') next = tabs[tabs.length - 1];
      if (next) {
        e.preventDefault();
        selectTab(next, true);
      }
    });
  });

  /* ---------- Carrossel da história ---------- */
  var carousel = document.querySelector('[data-carousel]');
  if (carousel) {
    var slides = Array.prototype.slice.call(carousel.querySelectorAll('.slide'));
    var dots = Array.prototype.slice.call(carousel.querySelectorAll('.carousel__dot'));
    var position = carousel.querySelector('.carousel__position');
    var current = 0;
    var pad = function (n) {
      return (n < 10 ? '0' : '') + n;
    };
    var go = function (index) {
      current = (index + slides.length) % slides.length;
      slides.forEach(function (s, i) {
        var on = i === current;
        s.hidden = !on;
        s.classList.toggle('is-entering', on);
      });
      dots.forEach(function (d, i) {
        if (i === current) d.setAttribute('aria-current', 'true');
        else d.removeAttribute('aria-current');
      });
      if (position) position.textContent = pad(current + 1) + ' / ' + pad(slides.length);
    };
    carousel.querySelector('[data-prev]').addEventListener('click', function () {
      go(current - 1);
    });
    carousel.querySelector('[data-next]').addEventListener('click', function () {
      go(current + 1);
    });
    dots.forEach(function (d, i) {
      d.addEventListener('click', function () {
        go(i);
      });
    });
    carousel.addEventListener('keydown', function (e) {
      if (e.target.closest('a')) return;
      if (e.key === 'ArrowRight') go(current + 1);
      if (e.key === 'ArrowLeft') go(current - 1);
    });
    go(0);
  }

  /* ---------- Como funciona: passos com vídeo ---------- */
  var how = document.querySelector('[data-how]');
  if (how) {
    var steps = Array.prototype.slice.call(how.querySelectorAll('.how__step'));
    var videos = Array.prototype.slice.call(how.querySelectorAll('[data-step-video]'));
    var bars = Array.prototype.slice.call(how.querySelectorAll('.how__progress span'));
    var urlLabel = how.querySelector('[data-how-url]');
    var screen = document.getElementById('passo-video');
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var visible = false;
    var currentStep = 0;

    var playCurrent = function () {
      var v = videos[currentStep];
      if (!v || reduceMotion || !visible) return;
      var p = v.play();
      if (p && p.catch) p.catch(function () {});
    };
    var showStep = function (index, focus) {
      currentStep = (index + steps.length) % steps.length;
      steps.forEach(function (st, i) {
        var on = i === currentStep;
        st.setAttribute('aria-selected', String(on));
        st.tabIndex = on ? 0 : -1;
      });
      videos.forEach(function (v, i) {
        var on = i === currentStep;
        v.classList.toggle('is-on', on);
        if (!on) {
          v.pause();
          try { v.currentTime = 0; } catch (e) {}
        } else if (v.preload === 'none') {
          v.preload = 'auto';
        }
      });
      bars.forEach(function (b, i) {
        b.classList.toggle('is-on', i <= currentStep);
      });
      if (urlLabel) urlLabel.textContent = steps[currentStep].getAttribute('data-url');
      if (screen) screen.setAttribute('aria-labelledby', steps[currentStep].id);
      if (focus) steps[currentStep].focus();
      playCurrent();
    };

    steps.forEach(function (st, i) {
      st.addEventListener('click', function () {
        showStep(i, false);
      });
      st.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = i + 1;
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = i - 1;
        if (e.key === 'Home') next = 0;
        if (e.key === 'End') next = steps.length - 1;
        if (next !== null) {
          e.preventDefault();
          showStep(next, true);
        }
      });
    });
    videos.forEach(function (v) {
      if (reduceMotion) v.controls = true;
      v.addEventListener('ended', function () {
        showStep(currentStep + 1, false);
      });
    });

    // Só toca quando a seção está na tela.
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) playCurrent();
        else if (videos[currentStep]) videos[currentStep].pause();
      }, { threshold: 0.35 }).observe(how);
    } else {
      visible = true;
      playCurrent();
    }
  }

  /* ---------- FAQ: uma pergunta aberta por vez ---------- */
  var faqItems = document.querySelectorAll('.faq__item');
  faqItems.forEach(function (item) {
    item.addEventListener('toggle', function () {
      if (!item.open) return;
      faqItems.forEach(function (other) {
        if (other !== item) other.open = false;
      });
    });
  });

  /* ---------- Aviso no celular ---------- */
  if (window.matchMedia && window.matchMedia('(max-width: 768px)').matches) {
    var toast = document.createElement('div');
    toast.className = 'mobile-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.innerHTML =
      '<span class="mobile-toast__icon" aria-hidden="true">i</span>' +
      '<div class="mobile-toast__content">Para melhor experiência, todas as contas foram migradas para acesso via e-mail institucional vinculado ao Google.</div>' +
      '<button class="mobile-toast__close" type="button" aria-label="Fechar aviso">&times;</button>';
    toast.querySelector('.mobile-toast__close').addEventListener('click', function () {
      toast.remove();
    });
    document.body.appendChild(toast);
  }
})();
