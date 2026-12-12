import { test } from "node:test";
import assert from "node:assert/strict";
import { needWords, othersWithSameNeed, missingRanking } from "./missing-core";

test("palabras de la necesidad, sin relleno y en singular", () => {
  assert.deepEqual(needWords("Busco quien haga pays de queso"), ["pay", "queso"]);
  assert.deepEqual(needWords("pasteles para fiesta"), ["pastel", "fiesta"]);
  assert.deepEqual(needWords("pastel de tres leches"), ["pastel", "tres", "leche"]);
});

test("cuenta vecinos distintos, sin contarte a ti", () => {
  const past = [
    { residentId: "a", query: "pay de queso" },
    { residentId: "a", query: "pays" },
    { residentId: "b", query: "quiero un pay" },
    { residentId: "me", query: "pay" },
    { residentId: "c", query: "cerrajero" },
  ];
  assert.equal(othersWithSameNeed("pays de nuez", "me", past), 2);
  assert.equal(missingRanking(past)[0]!.word, "pay");
  assert.equal(missingRanking(past)[0]!.residents, 3);
});
