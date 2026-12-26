import {text} from './locale.js';
// Catalog discovery operates on the loaded public rows, never on private data.
const label = value => String(value ?? '').normalize('NFC').trim().replace(/\s+/gu, ' ');
const key = value => label(value).toLowerCase();

export function buildCatalog(shops, products) {
  const approved = new Map(shops.filter(shop => shop.approved === true).map(shop => [shop.id, shop]));
  return products.filter(product => product.active === true && approved.has(product.shop_id))
    .map(product => ({ product, shop: approved.get(product.shop_id) }));
}

export function categoryOptions(entries) {
  const options = new Map();
  for (const { product } of entries) {
    const value = key(product.category);
    if (value && !options.has(value)) options.set(value, label(product.category));
  }
  return [...options].map(([value, text]) => ({ value, text }))
    .sort((a, b) => a.text.localeCompare(b.text, 'tg'));
}

export function filterCatalog(entries, { query = '', category = '' } = {}) {
  const terms = key(query).split(' ').filter(Boolean);
  const selected = key(category);
  return entries.filter(({ product, shop }) => {
    if (selected && key(product.category) !== selected) return false;
    const searchable = key([product.title, product.category, product.description, shop.name].join(' '));
    return terms.every(term => searchable.includes(term));
  });
}

// The default keeps the existing Tajik standalone renderer contract.
const tajik=(el,key,values={},property='textContent')=>{
  el[property==='label'?'textContent':property]=text('tg',key,values);return el;
};
export async function renderCatalog(target, { db, node, btn, money, onAdd, onCatalog, localize=tajik }) {
  target.append(localize(node('h1'),'catalogHeading'),localize(node('p',undefined,'muted'),'catalogDescription'));
  const filters = node('div', undefined, 'panel stack catalog-filters');
  const searchLabel = localize(node('label','Ҷустуҷӯи маҳсулот ё мағоза'),'search',{},'label');
  const search = node('input');
  search.type = 'search';
  localize(search,'searchPlaceholder',{},'placeholder');
  search.disabled = true;
  searchLabel.append(search);
  const categoryLabel = localize(node('label','Категория'),'category',{},'label');
  const category = node('select');
  const all = localize(node('option'),'allCategories');
  all.value = '';
  category.append(all);
  category.disabled = true;
  categoryLabel.append(category);
  const status = localize(node('p',undefined,'muted'),'loading');
  status.setAttribute('role', 'status');
  filters.append(searchLabel, categoryLabel, status);
  const grid = node('div', undefined, 'grid');
  target.append(filters, grid);

  const limit = 1000;
  let shops, products;
  try {
    [shops, products] = await Promise.all([
      db(`bz_shops?select=id,name,approved&approved=eq.true&limit=${limit}`),
      db(`bz_products?select=id,shop_id,title,description,category,price,stock,active&active=eq.true&order=created_at.desc&limit=${limit}`)
    ]);
  } catch (error) {
    if (target.isConnected) localize(status,'loadFailed');
    throw error;
  }
  // An earlier request must not update shared cart labels or a newer view.
  if (!target.isConnected) return;
  const entries = buildCatalog(shops, products);
  const shopCapped=shops.length>=limit,productCapped=products.length>=limit;
  const resultsKey=shopCapped?(productCapped?'resultsCapBoth':'resultsCapShops'):(productCapped?'resultsCapProducts':'results');
  onCatalog(shops.filter(shop => shop.approved === true));
  const options = categoryOptions(entries);
  for (const { value, text } of options) {
    const option = node('option', text);
    option.value = value;
    category.append(option);
  }
  search.disabled = false;
  category.disabled = options.length === 0;
  function paint() {
    const visible = filterCatalog(entries, { query: search.value, category: category.value });
    grid.replaceChildren();
    localize(status,resultsKey,{visible:visible.length,total:entries.length,limit});
    for (const { product: p, shop } of visible) {
      const card = node('article', undefined, 'product');
      const button = localize(btn('', () => onAdd(p), true),'addToCart');
      button.disabled = p.stock <= 0;
      card.append(node('small', shop.name + (p.category ? ' · ' + p.category : '')),
        node('h2', p.title), node('p', p.description), node('p', money(p.price), 'price'),
        localize(node('small'),'stockCount',{stock:p.stock}), button);
      grid.append(card);
    }
    if (!visible.length) grid.append(localize(node('p'),'noProducts'));
  }
  search.oninput = paint;
  category.onchange = paint;
  paint();
}
