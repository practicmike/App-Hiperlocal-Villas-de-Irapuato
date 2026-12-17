import { test } from "node:test";
import assert from "node:assert/strict";
import { commonWords, parsePrice, readWish, scrubPersonal, wishMatch, type HomeFacts } from "./homes-core";
import { factsLine, factsSentence, homeKind, kindFits, readKind, type PropertyData } from "./homes-core";
import { normalize } from "./search-core";

test("precios como los escribe el creador", () => {
  assert.equal(parsePrice("$14,500 / mes"), 14500);
  assert.equal(parsePrice("$2,350,000"), 2350000);
  assert.equal(parsePrice("14 mil al mes"), 14000);
  assert.equal(parsePrice("1.8 millones"), 1800000);
  assert.equal(parsePrice("$2.5M"), 2500000);
  assert.equal(parsePrice("A tratar"), null);
});

test("lee una búsqueda escrita como plática", () => {
  const f = readWish(
    "Somos tres y un perro. Queremos rentar una casa de 3 recámaras con patio, cerca de una escuela primaria. Podemos pagar hasta $15,000 al mes y nos gustaría mudarnos en enero.",
  );
  assert.equal(f.operation, "renta");
  assert.equal(f.bedrooms, 3);
  assert.equal(f.budgetMax, 15000);
  assert.equal(f.moveWhen, "En enero");
  assert.deepEqual(f.tags, ["Patio", "Mascotas", "Escuela cerca"]);
});

test("compra con crédito y números con palabra", () => {
  const f = readWish("Primera casa con crédito Infonavit, cuatro recámaras, hasta 2.3 millones, sin prisa");
  assert.equal(f.operation, "venta");
  assert.equal(f.bedrooms, 4);
  assert.equal(f.budgetMax, 2300000);
  assert.equal(f.moveWhen, "Sin prisa");
});

test("un teléfono no se confunde con presupuesto", () => {
  const f = readWish("Busco rentar, mi cel 462 123 4567, hasta 12 mil");
  assert.equal(f.budgetMax, 12000);
});

test("quita datos personales y deja lo demás", () => {
  const s = scrubPersonal("Hola, me llamo Ana López, mi cel es 462-123-4567 y mi correo ana@mail.com. Vivo en calle Encino 45 y queremos patio.");
  assert.ok(!s.includes("Ana"));
  assert.ok(!s.includes("4567"));
  assert.ok(!s.includes("ana@mail.com"));
  assert.ok(!s.includes("45 "));
  assert.ok(s.includes("queremos patio"));
  assert.equal(scrubPersonal("Me llamo Laura Pérez, cel 462 555 1234"), "Me llamo [nombre], cel [teléfono]");
  assert.equal(scrubPersonal("Soy maestra y trabajo desde casa"), "Soy maestra y trabajo desde casa");
  // «Somos tres» no es un nombre.
  assert.equal(scrubPersonal("Somos tres y un perro"), "Somos tres y un perro");
});

const casa = (o: Partial<HomeFacts> = {}): HomeFacts => ({
  operation: "renta",
  bedrooms: 3,
  parking: 1,
  priceLabel: "$14,500 / mes",
  text: "Casa en renta con patio amplio, aceptamos mascotas",
  ...o,
});
const wish = { operation: "renta" as const, bedrooms: 3, budgetMax: 15000, moveWhen: null, tags: ["Patio", "Mascotas", "Cochera"] };

test("casa que cumple todo: match alto y explicado", () => {
  const m = wishMatch(wish, casa())!;
  assert.equal(m.score, 1);
  assert.deepEqual(m.ok, [
    "Tiene las 3 recámaras que buscas",
    "Cabe en tu presupuesto",
    "Tiene patio o jardín",
    "Aceptan mascotas",
    "Tiene dónde guardar el carro",
  ]);
  assert.deepEqual(m.partial, []);
});

test("busca rentar y la casa se vende: no aplica", () => {
  assert.equal(wishMatch(wish, casa({ operation: "venta" })), null);
});

test("una recámara menos y algo caro: match parcial con motivo", () => {
  const m = wishMatch(wish, casa({ bedrooms: 2, priceLabel: "$16,000", text: "Casa con patio", parking: 0 }))!;
  assert.ok(m.score > 0.2 && m.score < 0.6, `score ${m.score}`);
  assert.ok(m.partial.includes("Tiene 2 recámaras y buscas 3"));
  assert.ok(m.partial.includes("Se pasa un poco de tu presupuesto: $16,000"));
  assert.ok(m.partial.includes("Pregunta si aceptan mascotas"));
});

test("con IA mezcla el parecido de significado", () => {
  const sinIa = wishMatch(wish, casa({ text: "Casa" , parking: 0}))!.score;
  const conIa = wishMatch(wish, casa({ text: "Casa", parking: 0 }), 0.6)!.score;
  assert.ok(conIa > sinIa);
});

test("«de un piso» en la ficha cumple «una planta»", () => {
  const m = wishMatch({ operation: null, bedrooms: null, budgetMax: null, moveWhen: null, tags: ["Una planta"] }, casa({ text: "Casa de un piso Privada Roble" }))!;
  assert.deepEqual(m.ok, ["Es de una planta, sin escaleras"]);
});

test("quien ofrece casa lee la explicación en tercera persona", () => {
  const m = wishMatch(wish, casa({ text: "Casa", parking: 0 }), null, "anunciante")!;
  assert.ok(m.ok.includes("Tiene las 3 recámaras que busca"));
  assert.ok(m.ok.includes("Cabe en su presupuesto"));
  assert.ok(m.partial.includes("Tu descripción no dice si tiene patio"));
});

test("la magia: las dos descripciones hablan de lo mismo", () => {
  const busco = "Trabajo desde casa y me encanta la luz de la mañana; quiero un huerto pequeño y vecinos tranquilos";
  const casaTexto = "Casa luminosa, entra luz de mañana a la cocina; el patio trasero tiene espacio para huerto. Vecinos tranquilos.";
  assert.deepEqual(commonWords(busco, casaTexto), ["mañana", "huerto", "vecinos", "tranquilos"]);
  const sin = wishMatch({ operation: null, bedrooms: null, budgetMax: null, moveWhen: null, tags: [], text: busco }, casa({ text: "Casa en esquina con terreno" }))!;
  const con = wishMatch({ operation: null, bedrooms: null, budgetMax: null, moveWhen: null, tags: [], text: busco }, casa({ text: casaTexto }))!;
  assert.ok(con.score > sin.score, `${con.score} > ${sin.score}`);
  assert.ok(con.common.includes("huerto"));
});


const prop = (o: Partial<PropertyData>): PropertyData => ({
  category: "Casa en renta", bedrooms: null, bathrooms: null, parking: null, garden: null, floors: null, landM2: null, builtM2: null, ...o,
});

test("la ficha de una casa en frases, no en etiquetas", () => {
  assert.equal(
    factsSentence(prop({ bedrooms: 4, bathrooms: 1.5, floors: 2, parking: 2, garden: true, builtM2: 154, landM2: 200 })),
    "4 recámaras y 1 baño y medio, en dos plantas. Cochera para 2 carros y jardín. 154 m² construidos en 200 m² de terreno.",
  );
  assert.equal(factsSentence(prop({ bedrooms: 1, floors: 1 })), "1 recámara, de una planta.");
  assert.equal(factsSentence(prop({ category: "Terreno en venta", landM2: 300, bedrooms: 2 })), "300 m² de terreno.");
  assert.equal(factsSentence(prop({ category: "Local en renta", bedrooms: 2, bathrooms: 1, builtM2: 80 })), "1 baño. 80 m² construidos.");
  assert.equal(factsSentence(prop({})), null);
});

test("la línea de la tarjeta: lo que decide si la abres", () => {
  assert.equal(factsLine(prop({ bedrooms: 4, parking: 2, garden: true, bathrooms: 2 })), "4 recámaras, cochera para 2 carros y jardín");
  assert.equal(factsLine(prop({ bedrooms: 3 })), "3 recámaras");
  assert.equal(factsLine(prop({ category: "Local en renta", builtM2: 80, parking: 1 })), "80 m² y estacionamiento para un carro");
  assert.equal(factsLine(prop({ category: "Terreno en venta", landM2: 250 })), "250 m² de terreno");
  assert.equal(factsLine(prop({})), null);
});

test("el jardín de la ficha cuenta como patio en el match", () => {
  const m = wishMatch(
    { operation: "renta", bedrooms: null, budgetMax: null, moveWhen: null, tags: ["Patio"], text: "quiero patio" },
    { operation: "renta", bedrooms: null, parking: null, garden: true, priceLabel: null, text: "casa" },
    null,
  );
  assert.ok(m?.ok.includes("Tiene patio o jardín"));
});

test("a quien busca casa no se le ofrecen locales ni terrenos", () => {
  const casa = "Queremos comprar casa de tres recámaras";
  assert.equal(kindFits(casa, "Casa en venta"), true);
  assert.equal(kindFits(casa, "Terreno en venta"), false);
  assert.equal(kindFits(casa, "Local en renta"), false);
  assert.equal(kindFits("Busco un local para mi estética", "Local en renta"), true);
  assert.equal(kindFits("Busco un local para mi estética", "Casa en renta"), false);
  assert.equal(kindFits("Busco terreno para construir", "Terreno en venta"), true);
  assert.equal(kindFits("Algo con patio cerca de la primaria", "Casa en renta"), true);
});

test("readKind: qué tipo de inmueble pide", () => {
  const k = (t: string) => readKind(normalize(t));
  assert.equal(k("Busco un local para mi estética"), "local");
  assert.equal(k("Un espacio para poner mi negocio cerca de la entrada"), "local");
  assert.equal(k("Busco terreno para construir mi casa"), "terreno");
  assert.equal(k("Un depa chico, solo somos dos"), "depa");
  assert.equal(k("Casa con jardín para mis perritas"), "casa");
  assert.equal(k("Casa o depa, me da igual"), null);
  assert.equal(k("Algo con patio cerca de la primaria"), null);
});

test("homeKind: el tipo de la ficha", () => {
  assert.equal(homeKind("Departamento en renta"), "depa");
  assert.equal(homeKind("Terreno en venta"), "terreno");
  assert.equal(homeKind("Local en renta"), "local");
  assert.equal(homeKind("Casa en venta"), "casa");
});
