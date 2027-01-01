import { modelFamilies } from './shelf.js';

export function shelfLabel(name, detail) {
  const copy = document.createElement('span');
  const title = document.createElement('strong');
  const note = document.createElement('small');
  title.textContent = name;
  note.textContent = detail;
  copy.append(title, note);
  return copy;
}

export function mountShelf({ list, search, count, empty, imports }, models, select, expandAll = false) {
  const cards = new Map();
  const groups = modelFamilies(models).map((group) => {
    const section = document.createElement('details');
    section.className = 'shelf-family';
    section.dataset.family = group.key;
    section.open = expandAll;
    const summary = document.createElement('summary');
    const title = document.createElement('span');
    title.textContent = group.name;
    const badge = document.createElement('span');
    badge.className = 'count-pill';
    summary.append(title, badge);
    const rows = document.createElement('div');
    rows.className = 'model-cards';
    for (const asset of group.models) {
      const card = document.createElement('button');
      card.id = asset.button;
      card.type = 'button';
      card.className = 'model-card';
      card.dataset.modelKey = asset.key;
      card.setAttribute('aria-pressed', 'false');
      if (asset.preview) {
        const image = document.createElement('img');
        image.className = 'shelf-preview';
        image.alt = '';
        image.width = image.height = 44;
        image.loading = 'lazy';
        image.src = asset.preview;
        card.append(image);
      }
      card.append(shelfLabel(asset.name, asset.detail));
      card.addEventListener('click', () => select(asset));
      cards.set(asset.key, card);
      rows.append(card);
    }
    section.append(summary, rows);
    list.append(section);
    return { ...group, section, badge };
  });

  let query = '';
  let openBeforeSearch;
  function filter() {
    const next = search.value.toLowerCase().trim();
    if (next && !query) openBeforeSearch = groups.map(({ section }) => section.open);
    const words = next.split(/\s+/).filter(Boolean);
    const matches = (text) => words.every((word) => text.toLowerCase().includes(word));
    let total = 0;
    for (const { models, section, badge, name } of groups) {
      let found = 0;
      for (const asset of models) {
        const match = matches(`${name} ${asset.name} ${asset.detail} ${asset.key}`);
        cards.get(asset.key).hidden = !match;
        found += Number(match);
      }
      section.hidden = !found;
      if (found && next && next !== query) section.open = true;
      badge.textContent = String(found);
      total += found;
    }
    if (!next && openBeforeSearch) {
      groups.forEach(({ section }, i) => { section.open = openBeforeSearch[i]; });
      openBeforeSearch = undefined;
    }
    query = next;
    for (const row of imports.children) {
      row.hidden = !matches(row.dataset.modelName);
      total += Number(!row.hidden);
    }
    const fixture = list.querySelector('[data-preset]');
    if (fixture) {
      fixture.hidden = !matches(fixture.textContent);
      total += Number(!fixture.hidden);
    }
    count.textContent = `${total} ${total === 1 ? 'model' : 'models'}`;
    empty.hidden = total > 0;
    empty.textContent = query ? 'No matching models.' : 'No models installed. Open a local .glb to start.';
  }
  search.addEventListener('input', filter);

  let selectedKey;
  return {
    filter,
    select(key) {
      for (const [id, card] of cards) {
        const selected = id === key;
        card.classList.toggle('active', selected);
        card.setAttribute('aria-pressed', String(selected));
      }
      if (key !== selectedKey && cards.has(key)) {
        const section = cards.get(key).closest('details');
        section.open = true;
        if (openBeforeSearch) openBeforeSearch[groups.findIndex((group) => group.section === section)] = true;
      }
      selectedKey = key;
    },
  };
}
