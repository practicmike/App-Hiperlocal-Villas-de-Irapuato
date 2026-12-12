import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, PROPOSED } from "./categories-core";

const p = (name: string, category: string, description = "", constellation = "resolver") => ({ name, category, description, constellation });

test("los fundadores caen donde se espera", () => {
  assert.equal(classify(p("Barvaqueros", "Barbacoa", "Barbacoa estilo Sonora", "antojos")), "antojos");
  assert.equal(classify(p("Té de la casa", "Comida y bebidas", "Té en botella con pedidos semanales", "antojos")), "antojos");
  assert.equal(classify(p("Practic Mike", "Servicio de mantenimiento residencial", "Hago remodelaciones")), "tu-casa");
  assert.equal(classify(p("Óptica Visión", "Óptica", "Lentes y examen de la vista", "cuidar")), "salud");
  assert.equal(classify(p("Jardín de niños Arcoíris", "Educación", "Kínder con método Montessori", "aprender")), "ninos");
  assert.equal(classify(p("Pinta conmigo", "Arte", "Cuadros pintados a mano", "aprender")), "hecho-en-villas");
  assert.equal(classify(p("Uñas Bonitas", "Uñas", "Manicure y pedicure", "cuidar")), "belleza");
  assert.equal(classify(p("Doctor Patitas", "Veterinaria", "Consulta para perros y gatos", "cuidar")), "mascotas");
});

test("sin pistas, usa la categoría de antes", () => {
  assert.equal(classify(p("X", "Varios", "", "aprender")), "ninos");
  assert.equal(classify(p("X", "Varios", "", "desconocida")), "mandados");
});

test("«te» no se confunde dentro de otras palabras", () => {
  assert.notEqual(classify(p("Aceites y lubricantes", "Refaccionaria", "aceite para auto", "resolver")), "antojos");
});

test("8 categorías con ids y colores distintos", () => {
  assert.equal(PROPOSED.length, 8);
  assert.equal(new Set(PROPOSED.map((c) => c.id)).size, 8);
  assert.equal(new Set(PROPOSED.map((c) => c.color)).size, 8);
});
