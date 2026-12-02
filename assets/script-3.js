
(() => {
  if (!('IntersectionObserver' in window) || !Element.prototype.animate) return;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const observer = new IntersectionObserver(entries => {
    let cardDelay = 0;
    for (const {target, intersectionRatio} of entries) {
      if (intersectionRatio < 0.12) continue;
      observer.unobserve(target);
      target.classList.remove('reveal-pending');
      if (reducedMotion.matches) continue;
      const card = target.matches('.svc-item, .preview-stage, .preview-cta');
      const staggered = target.classList.contains('svc-item');
      target.animate(!card ? [
        { clipPath: 'inset(0 0 100% 0)', translate: '0 22px' },
        { clipPath: 'inset(0)', translate: '0 0' }
      ] : [
        { opacity: 0, translate: '0 28px' },
        { opacity: 1, translate: '0 0' }
      ], {
        duration: card ? 1100 : 1250, delay: staggered ? cardDelay : Number(target.dataset.delay || 0),
        easing: 'cubic-bezier(.35,.05,.2,1)', fill: 'backwards'
      });
      if (staggered) cardDelay += 140;
    }
  }, { threshold: 0.12 });
  document.querySelectorAll('#preview-title, .preview-heading p, .preview-stage, .preview-cta, #services-title, .svc-head p, #services .svc-item, .svc-note, #faq-title, #faq .faq-item').forEach(item => {
    item.classList.add('reveal-pending');
    observer.observe(item);
  });
})();
