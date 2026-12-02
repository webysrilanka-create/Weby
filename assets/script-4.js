
(() => {
  const motion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  for (const list of document.querySelectorAll('.svc-list')) {
    list.addEventListener('pointermove', event => {
      if (!motion.matches || event.pointerType === 'touch') return;
      const bounds = list.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
      const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
      list.style.setProperty('--light-x', x * 100 + '%');
      list.style.setProperty('--light-y', y * 100 + '%');
    });
  }
})();
