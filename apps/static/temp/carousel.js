for (const carousel of document.querySelectorAll('[data-carousel]')) {
  const slides = [...carousel.querySelectorAll('[data-slide]')];
  if (slides.length < 2) continue;

  const controls = carousel.querySelector('[data-controls]');
  const position = carousel.querySelector('[data-position]');
  const navigation = carousel.querySelector('[data-navigation]');
  const progress = carousel.querySelector('[data-progress]');
  const toggle = carousel.querySelector('[data-toggle]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let index = 0;
  let playing = false;
  let timer;

  function render(announce = false) {
    slides.forEach((slide, i) => {
      slide.hidden = false;
      slide.classList.toggle('is-active', i === index);
      slide.setAttribute('aria-hidden', String(i !== index));
      slide.setAttribute('aria-label', `${i + 1} de ${slides.length}`);
    });
    position.setAttribute('aria-live', announce ? 'polite' : 'off');
    position.textContent = `${index + 1} / ${slides.length}`;
    progress.style.width = `${((index + 1) / slides.length) * 100}%`;
    toggle.textContent = playing ? 'Pausar fotos' : 'Reproduzir fotos';
  }

  function stopTimer() {
    clearInterval(timer);
    timer = undefined;
  }

  function startTimer() {
    stopTimer();
    if (playing && !document.hidden && !carousel.contains(document.activeElement)) {
      timer = setInterval(() => { index = (index + 1) % slides.length; render(); }, 5000);
    }
  }

  function move(step) {
    index = (index + step + slides.length) % slides.length;
    render(true);
    startTimer();
  }

  carousel.querySelector('[data-prev]').addEventListener('click', () => move(-1));
  carousel.querySelector('[data-next]').addEventListener('click', () => move(1));
  toggle.addEventListener('click', () => { playing = !playing; render(); startTimer(); });
  carousel.addEventListener('focusin', stopTimer);
  carousel.addEventListener('focusout', (event) => { if (!carousel.contains(event.relatedTarget)) queueMicrotask(startTimer); });
  document.addEventListener('visibilitychange', startTimer);
  reducedMotion.addEventListener('change', (event) => {
    if (event.matches) playing = false;
    render();
    startTimer();
  });
  carousel.setAttribute('role', 'region');
  carousel.setAttribute('aria-roledescription', 'carrossel');
  render();
  carousel.classList.add('is-ready');
  controls.hidden = false;
  navigation.hidden = false;
  startTimer();
}
