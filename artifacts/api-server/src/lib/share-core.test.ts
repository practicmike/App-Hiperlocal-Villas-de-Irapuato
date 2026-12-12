import { test } from "node:test";
import assert from "node:assert/strict";
import { injectMeta, shareMeta, shareTeaser } from "./share-core";

const place = {
  name: "Barvaqueros",
  description:
    "Barbacoa estilo Sonora, hecha en casa cada fin de semana. Pides por WhatsApp y te la llevamos caliente dentro de Villas. También hay consomé y tortillas hechas a mano.",
  category: "Barbacoa",
  outsideVillas: false,
  delivers: true,
  welcomeOffer: "Consomé gratis",
};

test("teaser corta en frase completa", () => {
  const t = shareTeaser(place.description);
  assert.ok(t.length <= 160);
  assert.ok(t.endsWith("."));
});

test("negocio vs vecino cambian el título; con foto usa la portada", () => {
  const photo = { id: "abc", width: 1200, height: 800 };
  const neg = shareMeta(place, photo, "https://x.mx", "barvaqueros", "negocio");
  const vec = shareMeta(place, photo, "https://x.mx", "barvaqueros", "vecino");
  assert.equal(neg.title, "Barvaqueros · OrbiTú Villas");
  assert.equal(vec.title, "Te recomiendan Barvaqueros · OrbiTú Villas");
  assert.equal(neg.image, "https://x.mx/api/photos/abc");
  assert.match(neg.description, /Consomé gratis/);
});

test("sin foto usa el ícono; inyecta y escapa", () => {
  const m = shareMeta({ ...place, name: 'Tacos "El <Güero>"' }, null, "https://x.mx", "tacos", "negocio");
  assert.equal(m.image, "https://x.mx/icon-512.png");
  const html = injectMeta('<head><meta name="description" content="a" /><title>OrbiTú Villas</title></head>', m, false);
  assert.match(html, /og:image" content="https:\/\/x.mx\/icon-512.png"/);
  assert.match(html, /&quot;El &lt;Güero&gt;&quot;/);
  assert.equal((html.match(/name="description"/g) ?? []).length, 1);
});
