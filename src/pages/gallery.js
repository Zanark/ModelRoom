import './gallery.css';
import template from './gallery.html?raw';
import portrait from '../../docs/images/gallery/after-hours.png';
import { afterHours } from '../shelf.js';
import { unpack } from './unpack.js';

export const { originals, fitted, extras } = __ROOM_LIBRARY__;
const collection = [...fitted, ...originals, ...extras];
const category = (asset) => asset.category ?? (asset.source ? 'Joint fit' : 'Originals');
const $ = (id) => document.getElementById(id);

function mount(select) {
  document.body.classList.add('published');
  document.body.insertAdjacentHTML('beforeend', template);
  const dialog = $('gallery');
  const launch = document.createElement('button');
  launch.id = 'browse-models';
  launch.textContent = 'All models';
  launch.setAttribute('aria-haspopup', 'dialog');
  document.querySelector('.header-actions').prepend(launch);
  document.querySelector('.topbar-center').textContent = 'Public library  /  Edits stay in this tab';
  $('feature-model').src = portrait;
  $('collection-theme').addEventListener('click', () => $('theme').click());
  $('collection-close').addEventListener('click', () => dialog.close());
  launch.addEventListener('click', () => dialog.showModal());
  document.querySelector('.brand').addEventListener('click', (event) => {
    event.preventDefault();
    dialog.showModal();
  });
  const loading = document.createElement('div');
  loading.id = 'library-progress';
  loading.setAttribute('role', 'status');
  loading.hidden = true;
  document.querySelector('.viewport-shell').append(loading);

  function pick(asset) {
    dialog.close();
    select(asset);
    $('viewport').focus({ preventScroll: true });
    if (matchMedia('(max-width: 940px)').matches) document.querySelector('.work-area').scrollIntoView();
  }
  $('feature-open').addEventListener('click', () => pick(fitted.find(({ key }) => key === afterHours)));
  const cards = collection.map((asset) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.dataset.model = asset.key;
    const image = document.createElement('img');
    image.src = asset.key === afterHours ? portrait : asset.preview;
    image.alt = '';
    image.width = image.height = 96;
    const label = document.createElement('strong');
    label.textContent = asset.name.replace('TrickRoomModelZanark', 'Zanark').replaceAll('-', ' / ');
    const note = document.createElement('small');
    note.textContent = `${category(asset)}  ·  ${(asset.bytes / 1e6).toFixed(1)} MB GLB`;
    card.append(image, label, note);
    card.addEventListener('click', () => pick(asset));
    return card;
  });
  $('collection-grid').append(...cards);
  let group = 'All';
  const search = $('collection-search');
  const filters = $('collection-filter');
  function filter() {
    const query = search.value.toLowerCase().trim().split(/\s+/);
    let count = 0;
    collection.forEach((asset, i) => {
      const text = [asset.name, asset.key, asset.detail, category(asset)].join(' ').toLowerCase();
      cards[i].hidden = (group !== 'All' && group !== category(asset)) || !query.every((word) => text.includes(word));
      if (!cards[i].hidden) count++;
    });
    for (const button of filters.children) button.setAttribute('aria-pressed', String(button.textContent === group));
    $('collection-count').textContent = `${count} ${count === 1 ? 'model' : 'models'}`;
    $('collection-empty').hidden = count > 0;
  }
  for (const name of ['All', ...new Set(collection.map(category))]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.addEventListener('click', () => { group = name; filter(); });
    filters.append(button);
  }
  search.addEventListener('input', filter);
  filter();
  if (!location.hash || location.hash === '#gallery') dialog.showModal();
}

let pending;
function start(asset) {
  stop();
  pending = new AbortController();
  const status = $('library-progress');
  status.hidden = false;
  status.textContent = `Opening ${asset.name}…`;
  return pending.signal;
}
function stop(signal) {
  if (!pending || (signal && pending.signal !== signal)) return;
  pending.abort();
  pending = null;
  $('library-progress').hidden = true;
}
function read(response, asset, signal) {
  let last = 0;
  return unpack(response, asset, (ratio) => {
    const percent = Math.floor(ratio * 100);
    if (last === percent || signal.aborted) return;
    last = percent;
    $('library-progress').textContent = percent === 100 ? 'Preparing the scene…' : `Opening ${asset.name} · ${percent}%`;
  });
}

export const gallery = { extras, mount, start, stop, read };
