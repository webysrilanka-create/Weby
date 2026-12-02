(async () => {
  const root = document.documentElement;
  if (!root.classList.contains('welcome-active')) return;

  const welcome = document.querySelector('.welcome');
  const art = welcome.querySelector('.welcome-art');
  const tail = welcome.querySelector('.welcome-tail');
  const backdrop = welcome.querySelector('.welcome-backdrop');
  const tag = welcome.querySelector('.welcome-tag');
  const meta = welcome.querySelector('.welcome-meta');
  const count = welcome.querySelector('.welcome-count');
  const bar = welcome.querySelector('.welcome-bar');
  const edge = welcome.querySelector('.welcome-edge');
  const initial = welcome.querySelector('.welcome-initial');
  const mark = welcome.querySelector('.welcome-mark');
  const destination = document.querySelector('.nav-mark');
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const animations = [];
  const ease = 'cubic-bezier(.65,0,.25,1)';
  const centeredW = 'translateX(30.34%)';
  const tucked = 'translateX(-720px)';

  function finish() {
    root.classList.remove('welcome-active');
    listeners.abort();
    animations.forEach(animation => animation.cancel());
  }
  function move(element, frames, timing) {
    const animation = element.animate(frames, { fill: 'both', easing: ease, ...timing });
    animations.push(animation);
    return animation.finished.catch(() => {});
  }
  function runCounter(duration, delay) {
    return new Promise(resolve => {
      const begin = performance.now() + delay;
      const tick = now => {
        if (listeners.signal.aborted) return resolve();
        const t = Math.max(0, Math.min(1, (now - begin) / duration));
        const eased = t < .5 ? 4 * t ** 3 : 1 - Math.pow(-2 * t + 2, 3) / 2;
        count.textContent = String(Math.round(eased * 100)).padStart(3, '0');
        t < 1 ? requestAnimationFrame(tick) : resolve();
      };
      requestAnimationFrame(tick);
    });
  }

  try {
    if (window.scrollY > 0) return;
    for (const event of ['pointerdown', 'keydown', 'scroll', 'resize', 'pagehide']) {
      window.addEventListener(event, finish, options);
    }
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', finish, options);

    window.addEventListener('pointermove', event => {
      welcome.style.setProperty('--mx', event.clientX + 'px');
      welcome.style.setProperty('--my', event.clientY + 'px');
    }, { ...options, passive: true });

    const preload = new Image();
    preload.src = document.querySelector('#welcome-artwork').getAttribute('href');
    await Promise.all([preload.decode(), destination.decode()]);
    if (listeners.signal.aborted || !root.classList.contains('welcome-active')) return;

    // 1) The logo reveals on its own: the wordmark slides out of the W.
    //    Nothing else is on screen yet (tagline, label and counter start clipped in CSS).
    const reveal = { duration: 650, delay: 250, easing: 'cubic-bezier(.16,1,.3,1)' };
    await Promise.all([
      move(tail, [{ transform: tucked }, { transform: 'none' }], reveal),
      move(art, [{ transform: centeredW }, { transform: 'none' }], reveal)
    ]);
    if (listeners.signal.aborted) return;

    // 2) Only once the logo is revealed do the tagline, footer row, bar and counter come in.
    //    The hold is shortened by the time the reveal now takes, so the intro keeps its length.
    const hold = 1150;
    await Promise.all([
      move(tag, [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0)' }], { duration: 520 }),
      move(meta, [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0)' }], { duration: 400 }),
      move(bar, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: hold }),
      runCounter(hold, 0)
    ]);
    if (listeners.signal.aborted) return;
    const retract = { duration: 420, delay: 220 };
    await Promise.all([
      move(tail, [{ transform: 'none' }, { transform: tucked }], retract),
      move(art, [{ transform: 'none' }, { transform: centeredW }], retract),
      move(tag, [{ clipPath: 'inset(0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: 300, delay: 220 })
    ]);
    if (listeners.signal.aborted) return;

    // Align the W's ink bounds in the supplied artwork with the menu icon.
    const bounds = art.getBoundingClientRect();
    const unit = bounds.width / 1068;
    const target = destination.getBoundingClientRect();
    const scale = target.width / (414 * unit);
    const left = bounds.left - bounds.width * .3034;
    const x = target.left - left - 3 * unit * scale;
    const y = target.top + target.height / 2 - bounds.top - 155 * unit * scale;
    // Keep the entire W painted while the light travels across its folds.
    initial.style.visibility = 'hidden';
    mark.style.visibility = 'visible';
    await Promise.all([
      move(mark, [
        { transform: 'scale(1)', offset: 0 },
        { transform: 'scale(1)', offset: .15 },
        { transform: 'scale(1.22)', offset: .48, easing: 'ease-in-out' },
        { transform: 'scale(1)', offset: 1 }
      ], { duration: 690, easing: 'linear' }),
      move(welcome.querySelector('.welcome-wave'), [
        { transform: 'translateX(-150px)' }, { transform: 'translateX(550px)' }
      ], { duration: 690, easing: 'cubic-bezier(.38,0,.32,1)' }),
      move(meta, [{ clipPath: 'inset(0)' }, { clipPath: 'inset(100% 0 0 0)' }], { duration: 300 }),
      move(bar, [{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: 1, delay: 260, fill: 'forwards' }),
      move(edge, [{ visibility: 'visible', transform: 'none' }, { visibility: 'visible', transform: 'translateY(-' + welcome.clientHeight + 'px)' }], { duration: 950, delay: 260, fill: 'none' }),
      move(art, [{ transform: centeredW }, { transform: `translate(${x}px, ${y}px) scale(${scale})` }], { duration: 950, delay: 260 }),
      move(backdrop, [{ clipPath: 'inset(0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: 950, delay: 260 }),
      move(document.querySelector('.hero h1'), [
        { clipPath: 'inset(0 0 100% 0)', translate: '0 28px' },
        { clipPath: 'inset(0)', translate: '0 0' }
      ], { delay: 620, duration: 1000, easing: 'cubic-bezier(.16,1,.3,1)' }),
      move(document.querySelector('.device-stage'), [
        { translate: '0 64px' }, { translate: '0 0' }
      ], { delay: 700, duration: 1100, easing: 'cubic-bezier(.16,1,.3,1)' })
    ]);
  } catch (error) {
    if (!listeners.signal.aborted) console.warn('Welcome animation skipped:', error);
  } finally {
    finish();
  }
})();
