const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const source = fs.readFileSync(
  path.join(__dirname, "../bundle/app.js"), "utf8"
);

function section(start, end) {
  const a = source.indexOf(start);
  const b = source.indexOf(end, a);
  assert.notEqual(a, -1, `Missing source marker: ${start}`);
  assert.notEqual(b, -1, `Missing end marker: ${end}`);
  return source.slice(a, b);
}

const productionFunctions = [
  section("async function persistCollection(", "\nfunction fillSelect("),
  section("async function restoreProfiles(", "\nfunction loadBrandForm("),
  section("async function deleteBrand(", "\nasync function saveProduct("),
  section("async function deleteProduct(", "\nfunction selectedProfileFacts(")
].join("\n");

function makeHarness({brands = [], products = [], connected = true,
                      fail = () => false} = {}) {
  const remote = new Map();
  const local = new Map();
  const messages = [];
  const calls = [];
  const elements = new Map();

  for (const [id, value] of [
    ["brand-select", ""], ["product-select", ""]
  ]) elements.set(id, {value});

  const localStorage = {
    getItem(key) { return local.has(key) ? local.get(key) : null; },
    setItem(key, value) { local.set(key, String(value)); }
  };

  const hostObject = connected ? {
    storage: {
      async set({key, value}) {
        calls.push({operation: "set", key, value: copy(value)});
        if (fail(key, calls.filter(c => c.key === key).length, value)) {
          throw new Error("Simulated Anna storage failure: " + key);
        }
        remote.set(key, copy(value));
      },
      async get({key}) {
        calls.push({operation: "get", key});
        return {value: remote.get(key)};
      }
    }
  } : null;

  const context = {
    localStorage,
    console: {warn() {}, error() {}},
    showToast(message, type) { messages.push({message, type}); },
    renderProfiles() {},
    loadBrandForm() {},
    loadProductForm() {},
    el(id) {
      if (!elements.has(id)) elements.set(id, {value: ""});
      return elements.get(id);
    }
  };

  vm.createContext(context);
  vm.runInContext(`
    let host = null;
    let brands = ${JSON.stringify(brands)};
    let products = ${JSON.stringify(products)};
    const BRAND_KEY = "pocket-creator:brands";
    const PRODUCT_KEY = "pocket-creator:products";

    ${productionFunctions}

    globalThis.setHost = value => { host = value; };
    globalThis.setCollections = (b, p) => { brands = b; products = p; };
    globalThis.getCollections = () => ({brands, products});
    globalThis.runDeleteBrand = deleteBrand;
    globalThis.runDeleteProduct = deleteProduct;
    globalThis.runRestoreProfiles = restoreProfiles;
    globalThis.runPersistCollection = persistCollection;
  `, context);

  context.setHost(hostObject);
  for (const [key, value] of [
    ["pocket-creator:brands", brands],
    ["pocket-creator:products", products]
  ]) {
    remote.set(key, copy(value));
    local.set(key, JSON.stringify(value));
  }

  return {context, remote, local, messages, calls};
}

function copy(value) {
  return JSON.parse(JSON.stringify(value));
}

const originalBrands = [{id: "b1", name: "Test brand"}];
const originalProducts = [
  {id: "p1", name: "Linked product", brandId: "b1"},
  {id: "p2", name: "Unrelated product", brandId: ""}
];

test("brand deletion is blocked when Anna is disconnected", async () => {
  const h = makeHarness({
    brands: originalBrands, products: originalProducts, connected: false
  });

  await h.context.runDeleteBrand("b1");

  assert.deepEqual(copy(h.context.getCollections().brands), originalBrands);
  assert.deepEqual(copy(h.context.getCollections().products), originalProducts);
  assert.equal(h.calls.length, 0);
  assert.match(h.messages.at(-1).message, /Connect to Anna/);
});

test("successful brand deletion persists and unlinks, but retains products", async () => {
  const h = makeHarness({
    brands: originalBrands, products: originalProducts
  });

  await h.context.runDeleteBrand("b1");

  assert.deepEqual(h.remote.get("pocket-creator:brands"), []);
  assert.deepEqual(h.remote.get("pocket-creator:products"), [
    {id: "p1", name: "Linked product", brandId: ""},
    originalProducts[1]
  ]);
  assert.match(h.messages.at(-1).message, /brand profile deleted/i);
});

test("brand deletion rolls both collections back if the second hosted write fails", async () => {
  const h = makeHarness({
    brands: originalBrands,
    products: originalProducts,
    fail: (key, count) =>
      key === "pocket-creator:products" && count === 1
  });

  await h.context.runDeleteBrand("b1");

  assert.deepEqual(h.remote.get("pocket-creator:brands"), originalBrands);
  assert.deepEqual(h.remote.get("pocket-creator:products"), originalProducts);
  assert.ok(h.calls.some(c =>
    c.key === "pocket-creator:brands" &&
    c.operation === "set" &&
    JSON.stringify(c.value) === JSON.stringify(originalBrands)
  ));
  assert.ok(h.calls.some(c =>
    c.key === "pocket-creator:products" &&
    c.operation === "set" &&
    JSON.stringify(c.value) === JSON.stringify(originalProducts)
  ));
  assert.match(h.messages.at(-1).message, /Previous data was restored/i);
});

test("brand deletion warns if hosted rollback also fails", async () => {
  const h = makeHarness({
    brands: originalBrands,
    products: originalProducts,
    fail: (key, count) =>
      key === "pocket-creator:products" && count >= 1
  });

  await h.context.runDeleteBrand("b1");

  assert.ok(h.calls.some(c =>
    c.key === "pocket-creator:brands" &&
    c.operation === "set" &&
    JSON.stringify(c.value) === JSON.stringify(originalBrands)
  ));
  assert.match(h.messages.at(-1).message, /could not be fully restored/i);
});

test("product deletion is blocked when Anna is disconnected", async () => {
  const h = makeHarness({
    brands: originalBrands, products: originalProducts, connected: false
  });

  await h.context.runDeleteProduct("p1");

  assert.deepEqual(copy(h.context.getCollections().products), originalProducts);
  assert.equal(h.calls.length, 0);
  assert.match(h.messages.at(-1).message, /Connect to Anna/);
});

test("successful product deletion persists to Anna storage", async () => {
  const h = makeHarness({
    brands: originalBrands, products: originalProducts
  });

  await h.context.runDeleteProduct("p1");

  assert.deepEqual(h.remote.get("pocket-creator:products"), [originalProducts[1]]);
  assert.match(h.messages.at(-1).message, /deleted/i);
});

test("product deletion restores the previous collection after hosted failure", async () => {
  const h = makeHarness({
    brands: originalBrands,
    products: originalProducts,
    fail: (key, count) =>
      key === "pocket-creator:products" && count === 1
  });

  await h.context.runDeleteProduct("p1");

  assert.deepEqual(h.remote.get("pocket-creator:products"), originalProducts);
  assert.match(h.messages.at(-1).message, /Previous data was restored/i);
});

test("hosted collections remain authoritative during profile restoration", async () => {
  const h = makeHarness({
    brands: [{id: "stale-local", name: "Stale local brand"}],
    products: [{id: "stale-product", name: "Stale local product"}]
  });

  h.remote.set("pocket-creator:brands", []);
  h.remote.set("pocket-creator:products", []);

  await h.context.runRestoreProfiles();

  assert.deepEqual(copy(h.context.getCollections()), {
    brands: [],
    products: []
  });
});
