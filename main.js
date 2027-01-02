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

const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TURN_SECONDS = 5;
const POINTED_MS = 90;
// The edge of blocks that runs over the picture from the right to the left, a gold one a little before it.
const CUT = { duration: 480, easing: 'cubic-bezier(.7, 0, .2, 1)', fill: 'backwards' };
const CUT_STEPS = 9;
const CUT_SLOPE = 24;
const stairsFrom = top => {
  const points = Array.from({ length: CUT_STEPS }, (_, step) => {
    const across = top - CUT_SLOPE * step / (CUT_STEPS - 1);
    return `${across}% ${step / CUT_STEPS * 100}%, ${across}% ${(step + 1) / CUT_STEPS * 100}%`;
  });
  return `polygon(${points.join(', ')}, 125% 100%, 125% 0)`;
};
const CUT_FROM = stairsFrom(125);
const CUT_TO = stairsFrom(0);
const WAKE_LEADS_MS = 45;

// A picture that has not come is asked for once more; until it comes, the former one stays.
async function hasCome(frame) {
  for (let tries = 0; tries < 2; tries++) {
    try {
      await frame.decode();
      return true;
    } catch {
      frame.src = frame.src;
    }
  }
  return false;
}

// The strips of a poster change its frame: when pressed or pointed at, and by themselves until somebody chooses.
function setupFrames(stage) {
  const frames = [...stage.querySelectorAll('.frame')];
  let standing = frames[0];
  const strips = [...stage.querySelectorAll('button.strip')];
  let shown = 0;
  let chosen = isStill;
  let pointed;

  async function show(at) {
    if (at === shown) return;
    shown = at;
    strips.forEach((strip, index) => strip.setAttribute('aria-pressed', index === at));
    if (!await hasCome(frames[at]) || shown !== at) return;
    frames.forEach((frame, index) => { frame.className = index === at ? 'frame shown' : frame === standing ? 'frame under' : 'frame'; });
    standing = frames[at];
    if (isStill) return;
    const wake = document.createElement('i');
    wake.className = 'wake';
    frames[at].before(wake);
    wake.animate({ clipPath: [CUT_FROM, CUT_TO] }, CUT);
    frames[at].animate({ clipPath: [CUT_FROM, CUT_TO] }, { ...CUT, delay: WAKE_LEADS_MS }).finished.finally(() => wake.remove());
  }

  strips.forEach((strip, at) => {
    const choose = () => {
      chosen = true;
      show(at);
    };
    strip.addEventListener('click', choose);
    // It is the mouse that must move: a strip that flies in under a still one chooses nothing.
    strip.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse') pointed ??= setTimeout(choose, POINTED_MS);
    });
    strip.addEventListener('pointerleave', () => {
      clearTimeout(pointed);
      pointed = undefined;
    });
  });
  setInterval(() => {
    if (stage.classList.contains('here') && !chosen && !document.hidden && !document.querySelector('dialog[open]')) show((shown + 1) % frames.length);
  }, TURN_SECONDS * 1000);
}

// A browser may stop a pixel or two short of a poster.
const HAS_COME = .004;

// Tells every poster how far it has come over the one before it.
function setupPosters() {
  const stages = [...document.querySelectorAll('.stage')];
  // Only these parts of a poster move with the scrolling; told one by one, the rest of it is not counted anew.
  const parts = stages.map(stage => [stage, stage.querySelector('.inside'), ...stage.querySelectorAll('.frame')]);
  const laid = stages.map(() => '');
  let asked = false;

  function lay() {
    asked = false;
    const away = stages.map(stage => Math.min(Math.max(stage.getBoundingClientRect().top / stage.offsetHeight, 0), 1));
    stages.forEach((stage, at) => {
      const gone = at + 1 < stages.length ? 1 - away[at + 1] : 0;
      const place = `${away[at]} ${gone}`;
      if (place === laid[at]) return;
      laid[at] = place;
      parts[at].forEach(part => {
        part.style.setProperty('--away', isStill ? 0 : away[at]);
        part.style.setProperty('--gone', isStill ? 0 : gone);
      });
      stage.classList.toggle('moves', !isStill && away[at] > HAS_COME);
      stage.classList.toggle('off', away[at] === 1 || gone === 1);
      stage.classList.toggle('here', away[at] < .45 && gone < .55);
    });
  }

  function ask() {
    if (!asked) requestAnimationFrame(lay);
    asked = true;
  }

  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  // A poster that lies under others is brought out when the keyboard comes to something on it.
  stages.forEach(stage => stage.addEventListener('focusin', () => {
    if (!stage.classList.contains('here')) document.getElementById(stage.dataset.stage).scrollIntoView();
  }));
  document.documentElement.classList.add('ready');
  lay();
}

const WHEEL_LEAST = 8;
const WHEEL_RESTS_MS = 140;
const TURN_MS = 320;
const SETTLES_MS = 900;

// One push of the wheel turns one poster; what a touchpad sends after the push is let go by.
function setupWheel() {
  const anchors = [...document.querySelectorAll('.anchor')];
  let turnedAt = -TURN_MS;
  let goal = 0;
  let lastAt = 0;

  addEventListener('wheel', event => {
    if (event.ctrlKey || document.querySelector('dialog[open]') || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
    event.preventDefault();
    const now = performance.now();
    const isSamePush = now - lastAt < WHEEL_RESTS_MS && Math.abs(event.deltaY) < 100;
    lastAt = now;
    if (Math.abs(event.deltaY) < WHEEL_LEAST || now - turnedAt < TURN_MS || isSamePush) return;
    // While the page still turns, the next push counts from the poster it turns to.
    const from = now - turnedAt < SETTLES_MS ? goal : Math.round(scrollY / anchors[0].offsetHeight);
    turnedAt = now;
    goal = Math.min(Math.max(from + Math.sign(event.deltaY), 0), anchors.length - 1);
    anchors[goal].scrollIntoView();
  }, { passive: false });
}

function setupTrailer() {
  const stage = document.querySelector('[data-stage="trailer"]');
  const video = stage.querySelector('video');
  const play = stage.querySelector('.play');
  stage.classList.add('waiting');
  video.controls = false;
  play.hidden = false;
  play.addEventListener('click', () => {
    stage.classList.remove('waiting');
    video.controls = true;
    play.hidden = true;
    video.focus({ preventScroll: true });
    video.play().catch(() => {
      // The native controls stay for another try.
    });
  });
  new IntersectionObserver(() => {
    if (!stage.classList.contains('here')) video.pause();
  }, { threshold: [0, .5] }).observe(document.getElementById('trailer'));
}

// Opens a devlog as a sheet; its words come from devlogs.js in the language of the page.
function setupReader() {
  const reader = document.querySelector('.reader');
  if (!reader) return;
  const older = reader.querySelector('.older');
  const newer = reader.querySelector('.newer');
  let open = 0;

  function show(at) {
    open = at;
    const copy = DEVLOGS[at][document.documentElement.lang];
    reader.querySelector('h3').textContent = copy.title;
    reader.querySelector('time').textContent = copy.date;
    reader.querySelector('.words').innerHTML = copy.words;
    older.hidden = at === DEVLOGS.length - 1;
    newer.hidden = at === 0;
    reader.scrollTop = 0;
  }

  document.querySelectorAll('[data-at]').forEach(button => button.addEventListener('click', () => {
    show(Number(button.dataset.at));
    reader.showModal();
  }));
  older.addEventListener('click', () => show(open + 1));
  newer.addEventListener('click', () => show(open - 1));
  reader.addEventListener('click', event => {
    if (event.target === reader || event.target.closest('.close')) reader.close();
  });
}

const SEEN_MS = 1000;

// What visitors do here, for the statistics of the author; no cookies and no names. The names of events are read by the program of statistics.
function setupCounting() {
  const count = (path, title = path) => window.goatcounter?.count?.({ path, title, event: true });
  const once = new Set();
  const countOnce = path => {
    if (!once.has(path)) count(path);
    once.add(path);
  };
  const onClick = (selector, pathOf) => document.querySelectorAll(selector).forEach(element => element.addEventListener('click', () => count(pathOf(element))));

  onClick('.get', () => 'download');
  onClick('.play', () => 'trailer');
  onClick('.links a', link => 'link-' + link.getAttribute('aria-label').toLowerCase());
  document.querySelectorAll('[data-at]').forEach(button => button.addEventListener('click', () => {
    const devlog = DEVLOGS[button.dataset.at];
    count('devlog-' + devlog.name, devlog.uk.title);
  }));
  onClick('[data-lang]', button => 'language-' + button.dataset.lang);

  // A poster is seen when it stays for a while: those that only fly by on the way are not.
  const waiting = new Map();
  const watcher = new MutationObserver(changes => changes.forEach(({ target }) => {
    const isHere = target.classList.contains('here');
    if (isHere && !waiting.has(target)) waiting.set(target, setTimeout(countOnce, SEEN_MS, 'screen-' + target.dataset.stage));
    if (!isHere) {
      clearTimeout(waiting.get(target));
      waiting.delete(target);
    }
  }));
  document.querySelectorAll('.stage:not([data-stage="top"])').forEach(stage => watcher.observe(stage, { attributeFilter: ['class'] }));
}

setupLanguages();
setupPosters();
setupWheel();
document.querySelectorAll('.stage:has(li button.strip)').forEach(setupFrames);
setupTrailer();
setupReader();
setupCounting();
