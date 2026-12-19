// Progressive interactions for the documentation page: header, command copy,
// snapshot lightbox. No external dependencies.

(() => {
  const header = document.getElementById('site-header');
  const onScroll = () => header?.classList.toggle('scrolled', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  document.querySelectorAll('.copy-btn[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = document.getElementById(btn.dataset.copy);
      if (!target) return;
      const text = target.innerText.trim();
      let copied = false;
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        ta.remove();
      }
      const old = btn.textContent;
      btn.textContent = copied ? 'Copiato' : 'Copia fallita';
      window.setTimeout(() => {
        btn.textContent = old;
      }, 1400);
    });
  });

  const dialog = document.getElementById('lightbox');
  if (dialog && typeof dialog.showModal === 'function') {
    const img = document.getElementById('lightbox-img');
    const caption = document.getElementById('lightbox-caption');
    const link = document.getElementById('lightbox-link');
    let opener = null;

    document.querySelectorAll('a[data-lightbox]').forEach((a) => {
      a.addEventListener('click', (ev) => {
        ev.preventDefault();
        opener = a;
        const source = a.querySelector('img');
        img.src = a.href;
        img.alt = source?.alt || 'Istantanea Planetarium';
        caption.textContent = a.dataset.caption || 'Istantanea Planetarium';
        link.href = a.href;
        dialog.showModal();
      });
    });

    const close = () => {
      if (dialog.open) dialog.close();
    };
    dialog.querySelector('[data-close]')?.addEventListener('click', close);
    dialog.addEventListener('click', (ev) => {
      if (ev.target === dialog) close();
    });
    dialog.addEventListener('close', () => {
      img.src = '';
      if (opener instanceof HTMLElement) opener.focus();
      opener = null;
    });
  }
})();
