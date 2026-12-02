(() => {
  const list = document.querySelector('.faq-list');
  if (!list) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = 'cubic-bezier(.16, 1, .3, 1)';
  const items = [...list.querySelectorAll('.faq-item')];
  list.classList.add('faq-js');

  // Split each answer into words so the text can reveal word by word.
  items.forEach(item => {
    const p = item.querySelector('p');
    const words = p.textContent.trim().split(/\s+/);
    p.textContent = '';
    words.forEach((word, i) => {
      const wrap = document.createElement('span');
      const inner = document.createElement('span');
      wrap.className = 'w';
      inner.style.setProperty('--i', i);
      inner.textContent = word;
      wrap.appendChild(inner);
      p.appendChild(wrap);
      if (i < words.length - 1) p.appendChild(document.createTextNode(' '));
    });
    if (item.open) item.classList.add('is-open');
  });

  function animate(item, from, to, done) {
    if (item._anim) item._anim.cancel();
    if (reduce.matches) { done(); return; }
    item.style.overflow = 'hidden';
    const anim = item.animate({ height: [from + 'px', to + 'px'] }, { duration: 650, easing: ease });
    item._anim = anim;
    const finish = () => { item._anim = null; item.style.overflow = ''; done(); };
    anim.onfinish = finish;
    anim.oncancel = () => { item.style.overflow = ''; };
  }

  function openItem(item) {
    const from = item.offsetHeight;
    item.open = true;
    item.classList.add('is-open');
    animate(item, from, item.offsetHeight, () => {});
  }

  function closeItem(item) {
    const from = item.offsetHeight;
    const to = item.querySelector('summary').offsetHeight + (item.offsetHeight - item.clientHeight);
    item.classList.remove('is-open');
    animate(item, from, to, () => { item.open = false; });
    if (reduce.matches) item.open = false;
  }

  // Show the first four questions, reveal the rest with a button.
  const VISIBLE = 4;
  const extras = items.slice(VISIBLE);
  if (extras.length) {
    const wrap = document.createElement('div');
    wrap.className = 'faq-extra';
    wrap.id = 'faq-extra';
    wrap.hidden = true;
    extras.forEach(item => wrap.appendChild(item));
    list.appendChild(wrap);

    const more = document.createElement('div');
    more.className = 'faq-more';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'b b1 corner-action';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'faq-extra');
    btn.innerHTML = '<span>View more</span><i aria-hidden="true"></i>';
    more.appendChild(btn);
    list.after(more);
    const text = btn.querySelector('span');

    btn.addEventListener('click', () => {
      if (wrap.hidden) {
        wrap.hidden = false;
        const full = wrap.offsetHeight;
        text.textContent = 'View less';
        btn.setAttribute('aria-expanded', 'true');
        if (reduce.matches) return;
        wrap.style.overflow = 'hidden';
        const grow = wrap.animate({ height: ['0px', full + 'px'] }, { duration: 800, easing: ease });
        grow.onfinish = grow.oncancel = () => { wrap.style.overflow = ''; };
        extras.forEach((item, i) => item.animate(
          { opacity: [0, 1], transform: ['translateY(28px)', 'none'] },
          { duration: 700, delay: 120 + i * 90, easing: ease, fill: 'backwards' }
        ));
      } else {
        extras.forEach(item => {
          if (item._anim) item._anim.cancel();
          item.classList.remove('is-open');
          item.open = false;
        });
        const full = wrap.offsetHeight;
        text.textContent = 'View more';
        btn.setAttribute('aria-expanded', 'false');
        if (reduce.matches) { wrap.hidden = true; return; }
        wrap.style.overflow = 'hidden';
        const shrink = wrap.animate({ height: [full + 'px', '0px'] }, { duration: 600, easing: ease });
        shrink.onfinish = () => { wrap.hidden = true; wrap.style.overflow = ''; };
      }
    });
  }

  items.forEach(item => {
    item.querySelector('summary').addEventListener('click', event => {
      event.preventDefault();
      if (item.classList.contains('is-open')) {
        closeItem(item);
      } else {
        items.forEach(other => { if (other !== item && other.classList.contains('is-open')) closeItem(other); });
        openItem(item);
      }
    });
  });
})();
