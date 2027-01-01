'use strict';

const languages = document.querySelectorAll('[data-lang]');

function initialLanguage() {
  try {
    const saved = localStorage.getItem('delirium.language');
    if (Object.hasOwn(TEXTS, saved)) return saved;
  } catch {
    // Private browsing can block storage.
  }
  return navigator.language.toLowerCase().startsWith('uk') ? 'uk' : 'en';
}

function translate(lang) {
  const copy = TEXTS[lang];
  document.documentElement.lang = lang;
  document.title = copy.title;
  document.querySelectorAll('[data-t]').forEach(element => {
    element.textContent = copy[element.dataset.t];
  });
  for (const [key, attribute] of [['label', 'aria-label'], ['alt', 'alt'], ['content', 'content']]) {
    const source = 'data-t-' + key;
    document.querySelectorAll('[' + source + ']').forEach(element => {
      element.setAttribute(attribute, copy[element.getAttribute(source)]);
    });
  }
  languages.forEach(button => {
    button.setAttribute('aria-pressed', button.dataset.lang === lang);
  });
}

function setupLanguages() {
  translate(initialLanguage());
  languages.forEach(button => {
    button.addEventListener('click', () => {
      const lang = button.dataset.lang;
      translate(lang);
      try {
        localStorage.setItem('delirium.language', lang);
      } catch {
        // The selection still works for this page.
      }
    });
  });
}

function setupHeader() {
  const header = document.querySelector('.site-header');
  const hero = document.querySelector('.hero');
  const links = [...header.querySelectorAll('nav a')];
  const sections = links.map(link => document.querySelector(link.hash));
  const boundaries = [sections[1], sections[2], document.querySelector('.stories'), document.querySelector('#download')];
  let current = -1;

  function updateHeader() {
    const edge = header.offsetHeight + 1;
    const marker = edge + window.innerHeight * 0.18;
    const active = sections.findIndex((section, index) =>
      section.getBoundingClientRect().top <= marker && boundaries[index].getBoundingClientRect().top > marker
    );
    header.classList.toggle('scrolled', hero.getBoundingClientRect().bottom <= edge);
    if (active === current) return;
    links[current]?.removeAttribute('aria-current');
    links[active]?.setAttribute('aria-current', 'location');
    current = active;
  }

  updateHeader();
  window.addEventListener('scroll', updateHeader, { passive: true });
  window.addEventListener('resize', updateHeader);
}

function setupActivities() {
  const gallery = document.querySelector('.activities');
  const entries = gallery.querySelectorAll('.activity');
  const wide = matchMedia('(min-width: 901px)');

  function selectActivity(selected) {
    entries.forEach(entry => {
      const active = entry === selected;
      entry.classList.toggle('current', active);
      entry.querySelector('button').setAttribute('aria-pressed', active);
    });
  }

  function setLayout() {
    gallery.classList.toggle('interactive', wide.matches);
    entries.forEach(entry => {
      const button = entry.querySelector('button');
      button.disabled = !wide.matches;
      if (!wide.matches) button.removeAttribute('aria-pressed');
    });
    if (wide.matches) selectActivity(gallery.querySelector('.current'));
  }

  entries.forEach(entry => {
    entry.querySelector('button').addEventListener('click', () => selectActivity(entry));
  });
  setLayout();
  wide.addEventListener('change', setLayout);
}

function setupTrailer() {
  const video = document.querySelector('video');
  const poster = document.querySelector('.poster');
  video.hidden = true;
  poster.hidden = false;
  poster.addEventListener('click', () => {
    video.hidden = false;
    poster.hidden = true;
    video.focus({ preventScroll: true });
    video.play().catch(() => {
      // Keep the native controls available if playback was interrupted.
    });
  });
}

function setupReveals() {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.remove('waiting');
      observer.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px 40px' });
  document.querySelectorAll('.reveal').forEach(element => {
    element.classList.add('waiting');
    observer.observe(element);
  });
}

setupLanguages();
setupHeader();
setupActivities();
setupTrailer();
setupReveals();
