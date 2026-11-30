import { test } from "node:test";
import assert from "node:assert/strict";
import { canHaveCatalog, cleanDrafts, readPrice } from "./catalog-core";

test("precios como vienen en un menú", () => {
  assert.equal(readPrice("$70"), 70);
  assert.equal(readPrice("$1,250.00"), 1250);
  assert.equal(readPrice("85 pesos"), 85);
  assert.equal(readPrice(42.5), 43);
  assert.equal(readPrice("precio de temporada"), null);
  assert.equal(readPrice(null), null);
});

test("lo leído de la foto se limpia: sin vacíos ni repetidos", () => {
  const out = cleanDrafts({
    items: [
      { section: "Tortas", name: "Torta de pierna", price: "$70" },
      { section: "Tortas", name: "torta de pierna", price: "$70" },
      { name: "", price: 10 },
      { section: "Bebidas", name: "Agua de horchata", description: "  1 litro ", price: "35" },
      "basura",
    ],
  });
  assert.deepEqual(out, [
    { section: "Tortas", name: "Torta de pierna", description: "", price: 70 },
    { section: "Bebidas", name: "Agua de horchata", description: "1 litro", price: 35 },
  ]);
  const many = Array.from({ length: 10 }, (_, i) => ({ name: `Producto ${i}`, price: i }));
  assert.equal(cleanDrafts(many, 3).length, 3);
});

test("catálogo para comercios que llevan a domicilio a Villas (dentro o fuera)", () => {
  assert.equal(canHaveCatalog({ kind: "comercio", delivers: true, outsideVillas: false }), true);
  assert.equal(canHaveCatalog({ kind: "comercio", delivers: false, outsideVillas: false }), false);
  assert.equal(canHaveCatalog({ kind: "comercio", delivers: true, outsideVillas: true }), true);
  assert.equal(canHaveCatalog({ kind: "oficio", delivers: true, outsideVillas: false }), false);
});
