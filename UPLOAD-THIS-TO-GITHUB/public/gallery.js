// gallery.js — framed captions this phone has seen, newest first. Never a real caption.
import { store } from './net.js';
import { imageUrl } from './living.js';
import { openZoom } from './zoom.js';
import { shareFramed, creditLine, prewarmShare } from './share.js';

export function galleryEntries() {
  const list = store.get('cc.gallery', []);
  return list.slice().sort((a, b) => (b.at || 0) - (a.at || 0));
}

// The word after the tap, briefly: the sheet needs none; a saved picture or a copied line says so (COPY.md, Gallery).
const AFTER = { downloaded: 'Saved.', copied: 'Link copied.' };

export function renderGallery(h) {
  const entries = galleryEntries();
  if (!entries.length) {
    return h('p', { class: 'empty' }, 'Nothing framed yet. A fake that beats the real caption hangs here.');
  }
  prewarmShare(entries[0]);   // fonts, and the newest print, before the first tap
  return h('div', { class: 'gallery-list' }, entries.map((e) => {
    const src = imageUrl(e.image || `card_${e.cartoonId}.jpg`);
    let busy = false;
    const btn = h('button', { class: 'btn-text', 'aria-label': 'Share this caption with its cartoon', onclick: async (ev) => {
      if (busy) return;
      busy = true;
      const b = ev.currentTarget;
      const r = await shareFramed(e);
      busy = false;
      if (AFTER[r]) { b.textContent = AFTER[r]; setTimeout(() => { b.textContent = 'Share'; }, 2000); }
    } }, 'Share');
    return h('figure', { class: 'gallery-item' },
      h('div', { class: 'print poster', role: 'button', tabindex: '0', onclick: () => openZoom(src),
        onpointerenter: () => prewarmShare(e) },
        h('img', { src, alt: 'Cartoon', loading: 'lazy' })),
      h('figcaption', null,
        h('p', { class: 'caption' }, e.caption),
        h('p', { class: 'by sc' }, creditLine(e)),
        h('div', { style: 'display:flex;justify-content:center;margin-top:2px' }, btn)));
  }));
}
