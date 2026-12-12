import { test } from "node:test";
import assert from "node:assert/strict";
import { canHaveCatalog, cleanDrafts, readPackSize, readPrice, readRules } from "./catalog-core";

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
    { section: "Tortas", name: "Torta de pierna", description: "", price: 70, packSize: null },
    { section: "Bebidas", name: "Agua de horchata", description: "1 litro", price: 35, packSize: null },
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

test("paquetes: el pack trae piezas, lo demás no", () => {
  assert.equal(readPackSize(6), 6);
  assert.equal(readPackSize("12"), 12);
  assert.equal(readPackSize(1), null);
  assert.equal(readPackSize(null), null);
  const out = cleanDrafts({ items: [{ section: "Packs", name: "Pack 6 botellas", price: 360, packSize: 6 }] });
  assert.equal(out[0]!.packSize, 6);
});

test("reglas del pedido: neutras si no hay, y sin datos raros", () => {
  assert.deepEqual(readRules({}), { delivery: { mode: "sin_definir", fee: null, freeFrom: null }, deposit: null });
  assert.deepEqual(readRules({ delivery: { mode: "fijo", fee: 30, freeFrom: 500 }, deposit: { amount: 25, unit: "Botella" } }), {
    delivery: { mode: "fijo", fee: 30, freeFrom: 500 },
    deposit: { amount: 25, unit: "botella" },
  });
  // Costo fijo sin monto: el negocio lo confirma.
  assert.equal(readRules({ delivery: { mode: "fijo", fee: null } }).delivery.mode, "confirma");
  // Envío gratis no trae costo aunque llegue uno.
  assert.deepEqual(readRules({ delivery: { mode: "gratis", fee: 40 } }).delivery, { mode: "gratis", fee: null, freeFrom: null });
  assert.equal(readRules({ deposit: { amount: 0, unit: "botella" } }).deposit, null);
});
