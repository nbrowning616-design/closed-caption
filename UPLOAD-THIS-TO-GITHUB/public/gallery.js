// gallery.js — framed captions this phone has seen, newest first. Never a real caption.
import { store, joinLink } from './net.js';
import { imageUrl } from './living.js';
import { openZoom } from './zoom.js';

export function galleryEntries() {
  const list = store.get('cc.gallery', []);
  return list.slice().sort((a, b) => (b.at || 0) - (a.at || 0));
}

async function share(entry) {
  const url = joinLink('');
  const data = { title: 'Closed Caption', text: `“${entry.caption}” — ${entry.author}, in the Gallery.`, url };
  try { if (navigator.share) { await navigator.share(data); return 'shared'; } } catch (e) { return null; }
  try { await navigator.clipboard.writeText(url); return 'copied'; } catch (e) { return null; }
}

export function renderGallery(h) {
  const entries = galleryEntries();
  if (!entries.length) {
    return h('p', { class: 'empty' }, 'Nothing hangs here yet. A fake that beats the real one gets framed.');
  }
  return h('div', { class: 'gallery-list' }, entries.map((e) => {
    const src = imageUrl(e.image || `card_${e.cartoonId}.jpg`);
    const btn = h('button', { class: 'btn-text', onclick: async (ev) => {
      const r = await share(e);
      if (r === 'copied') { ev.target.textContent = 'Link copied'; setTimeout(() => { ev.target.textContent = 'Share'; }, 2000); }
    } }, 'Share');
    return h('figure', { class: 'gallery-item' },
      h('div', { class: 'print poster', role: 'button', tabindex: '0', onclick: () => openZoom(src) },
        h('img', { src, alt: 'Cartoon', loading: 'lazy' })),
      h('figcaption', null,
        h('p', { class: 'caption' }, e.caption),
        h('p', { class: 'by sc' }, h('span', { class: 'accent' }, 'Framed'), ` · ${e.author || 'Someone'} · ${e.month || ''}`),
        h('div', { style: 'display:flex;justify-content:center;margin-top:2px' }, btn)));
  }));
}
