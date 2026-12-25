import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalog, categoryOptions, filterCatalog, renderCatalog } from '../web/catalog.js';

const shops = [
  { id: 'a', name: 'Мағозаи Сомон', approved: true },
  { id: 'b', name: 'Дӯкони Нав', approved: true },
  { id: 'private', name: 'Hidden shop', approved: false }
];
const products = [
  { id: 'one', shop_id: 'a', title: 'Чойи сабз', description: 'Бастаи хурд', category: 'Хӯрок', active: true },
  { id: 'two', shop_id: 'b', title: 'Нон', description: 'Тару тоза', category: '  ХӮРОК  ', active: true },
  { id: 'three', shop_id: 'b', title: 'Ҷомаи кабуд', description: 'Пахта', category: 'Либос', active: true },
  { id: 'four', shop_id: 'a', title: 'Китоб', category: '', active: true },
  { id: 'five', shop_id: 'private', title: 'Private item', category: 'Hidden category', active: true },
  { id: 'six', shop_id: 'a', title: 'Inactive item', category: 'Hidden category', active: false },
  { id: 'seven', shop_id: 'missing', title: 'Orphan item', category: 'Hidden category', active: true }
];
const entries = buildCatalog(shops, products);
const ids = rows => rows.map(row => row.product.id);

test('catalog includes only active products in explicitly approved shops', () => {
  assert.deepEqual(ids(entries), ['one', 'two', 'three', 'four']);
  assert.equal(entries[0].shop, shops[0]);
});
test('category options deduplicate case and whitespace and omit empty or hidden categories', () => {
  assert.deepEqual(new Set(categoryOptions(entries).map(option => option.value)), new Set(['хӯрок', 'либос']));
  assert.equal(categoryOptions(entries).find(option => option.value === 'хӯрок').text, 'Хӯрок');
  assert.deepEqual(categoryOptions([]), []);
});
test('search matches words across shop, title and description regardless of case or whitespace', () => {
  assert.deepEqual(ids(filterCatalog(entries, { query: '  СОМОН\tсабз  хурд ' })), ['one']);
  assert.deepEqual(ids(filterCatalog(entries, { query: 'нав  ПАХТА' })), ['three']);
  assert.deepEqual(ids(filterCatalog(entries, { query: 'hidden' })), []);
});
test('canonical Unicode forms match for Tajik search and categories', () => {
  assert.deepEqual(ids(filterCatalog(entries, { query: 'ДУ\u0304КОНИ', category: 'ХУ\u0304РОК' })), ['two']);
});
test('category and search are conjunctive; clearing filters restores original order', () => {
  assert.deepEqual(ids(filterCatalog(entries, { category: ' ХӮРОК ', query: 'нон' })), ['two']);
  assert.deepEqual(ids(filterCatalog(entries, { category: 'либос', query: 'нон' })), []);
  assert.deepEqual(ids(filterCatalog(entries, { query: '   ' })), ['one', 'two', 'three', 'four']);
  assert.deepEqual(ids(filterCatalog(entries, { category: 'unknown' })), []);
});
test('discovery does not mutate loaded rows or reorder the catalog', () => {
  const before = JSON.stringify({ shops, products });
  categoryOptions(entries);
  filterCatalog(entries, { query: 'нон' });
  assert.equal(JSON.stringify({ shops, products }), before);
  assert.deepEqual(ids(entries), ['one', 'two', 'three', 'four']);
});

// Minimal DOM double: a detached view must never update the current cart's shop list.
const node = () => ({ append() {}, setAttribute() {} });
test('late catalog response after navigation cannot replace current shop labels', async () => {
  let resolveShops;
  const pending = new Promise(resolve => { resolveShops = resolve; });
  const target = { ...node(), isConnected: true };
  let updated = false;
  const loading = renderCatalog(target, {
    node, db: path => path.startsWith('bz_shops?') ? pending : Promise.resolve(products),
    onCatalog: () => { updated = true; }
  });
  target.isConnected = false;
  resolveShops(shops);
  await loading;
  assert.equal(updated, false);
});

function domNode(tag, text, cls) {
  return {
    tag, textContent: text ?? '', className: cls ?? '', children: [], value: '',
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    setAttribute(name, value) { this[name] = value; }
  };
}

test('catalog render wires accessible filters, empty results, and cart action to loaded data', async () => {
  const target = { ...domNode('div'), isConnected: true };
  const calls = [], added = [];
  let visibleShops;
  await renderCatalog(target, {
    node: domNode, db: async path => {
      calls.push(path);
      return path.startsWith('bz_shops?') ? shops : products.map(p => ({ ...p, stock: p.id === 'two' ? 0 : 2, price: 10 }));
    },
    btn: (text, action) => ({ ...domNode('button', text), action }), money: value => `${value} TJS`,
    onAdd: p => added.push(p.id), onCatalog: rows => { visibleShops = rows; }
  });
  assert.deepEqual(calls, [
    'bz_shops?select=id,name,approved&approved=eq.true&limit=1000',
    'bz_products?select=id,shop_id,title,description,category,price,stock,active&active=eq.true&order=created_at.desc&limit=1000'
  ]);
  assert.deepEqual(visibleShops.map(s => s.id), ['a', 'b']);
  const [heading, , filters, grid] = target.children;
  assert.equal(heading.tag, 'h1');
  const [searchLabel, categoryLabel, status] = filters.children;
  const [search] = searchLabel.children, [category] = categoryLabel.children;
  assert.equal(searchLabel.tag, 'label');
  assert.equal(categoryLabel.tag, 'label');
  assert.equal(search.type, 'search');
  assert.equal(category.tag, 'select');
  assert.equal(status.role, 'status');
  assert.equal(grid.children.length, 4);
  assert.equal(grid.children[1].children.at(-1).disabled, true);
  category.value = 'либос';
  category.onchange();
  assert.equal(grid.children.length, 1);
  assert.equal(grid.children[0].children[1].textContent, 'Ҷомаи кабуд');
  grid.children[0].children.at(-1).action();
  assert.deepEqual(added, ['three']);
  search.value = 'нон';
  search.oninput();
  assert.equal(grid.children[0].textContent, 'Маҳсулот ёфт нашуд.');
  assert.equal(status.textContent, 'Натиҷаҳо: 0 аз 4');
  category.value = '';
  category.onchange();
  assert.equal(grid.children[0].children[1].textContent, 'Нон');
});

test('failed catalog fetch exposes an error without enabling controls or updating shop data', async () => {
  const target = { ...domNode('div'), isConnected: true };
  let updated = false;
  await assert.rejects(renderCatalog(target, {
    node: domNode, db: async () => { throw new Error('synthetic unavailable'); },
    onCatalog: () => { updated = true; }
  }), /synthetic unavailable/);
  const filters = target.children[2];
  assert.equal(filters.children[2].textContent, 'Боргирӣ ноком шуд.');
  assert.equal(filters.children[0].children[0].disabled, true);
  assert.equal(filters.children[1].children[0].disabled, true);
  assert.equal(updated, false);
});
