import { test } from "node:test";
import assert from "node:assert/strict";
import { placeBadges, residentBadges, nextResidentBadge } from "./badges-core";

test("negocio fundador y favorito; los ejemplos no tienen sellos", () => {
  const base = { createdAt: new Date("2026-12-01"), isDemo: false, neighbors: 30, passesSent: 0, verifiedEndorsements: 2 };
  assert.deepEqual(placeBadges(base).map((b) => b.id), ["fundador", "favorito"]);
  assert.deepEqual(placeBadges({ ...base, isDemo: true }), []);
  assert.deepEqual(placeBadges({ ...base, createdAt: new Date("2028-01-01"), neighbors: 1 }), []);
});

test("vecino: sellos y el siguiente que le falta", () => {
  const r = { approvedAt: new Date("2026-12-12"), placesVisited: 3, passesUsed: 0, verifiedEndorsements: 0 };
  assert.deepEqual(residentBadges(r).map((b) => b.id), ["fundador"]);
  assert.match(nextResidentBadge(r)!, /Visita 2 negocios más/);
  assert.equal(nextResidentBadge({ placesVisited: 9, passesUsed: 5, verifiedEndorsements: 9 }), null);
});
