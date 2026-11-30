import { test } from "node:test";
import assert from "node:assert/strict";
import { addressQueries, coordsFromMapsPage, coordsFromMapsUrl, isMapsHost } from "./maps-core";

test("lee coordenadas de los links de Google Maps", () => {
  assert.deepEqual(
    coordsFromMapsUrl("https://www.google.com/maps/place/Barbacoa/@20.6801,-101.3712,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x1!8m2!3d20.680512!4d-101.369845"),
    { lat: 20.680512, lng: -101.369845 },
  );
  assert.deepEqual(coordsFromMapsUrl("https://www.google.com/maps/@20.6767,-101.3563,15z"), { lat: 20.6767, lng: -101.3563 });
  assert.deepEqual(coordsFromMapsUrl("https://maps.google.com/?q=20.6767,-101.3563"), { lat: 20.6767, lng: -101.3563 });
  assert.deepEqual(coordsFromMapsUrl("https://www.google.com/maps/search/20.6767,+-101.3563"), { lat: 20.6767, lng: -101.3563 });
  assert.deepEqual(coordsFromMapsUrl("https://www.google.com/maps/dir/?api=1&destination=20.6767%2C-101.3563"), { lat: 20.6767, lng: -101.3563 });
  assert.equal(coordsFromMapsUrl("https://maps.app.goo.gl/abc123"), null);
});

test("solo sigue links de Google", () => {
  assert.equal(isMapsHost("https://maps.app.goo.gl/abc"), true);
  assert.equal(isMapsHost("https://www.google.com.mx/maps/place/x"), true);
  assert.equal(isMapsHost("https://evil.com/?u=google.com"), false);
  assert.equal(isMapsHost("no es link"), false);
});

test("lee coordenadas de la página cuando el link no las trae", () => {
  assert.deepEqual(
    coordsFromMapsPage('<meta content="https://maps.google.com/maps/api/staticmap?center=20.6612%2C-101.3411&amp;zoom=15" property="og:image">'),
    { lat: 20.6612, lng: -101.3411 },
  );
  assert.deepEqual(coordsFromMapsPage("window.APP_INITIALIZATION_STATE=[[[3542.1,-101.3411,20.6612],[0,0,0]"), { lat: 20.6612, lng: -101.3411 });
  assert.equal(coordsFromMapsPage("<html>nada</html>"), null);
});

test("saca la dirección del link de un lugar, sin el nombre", () => {
  assert.deepEqual(
    addressQueries("https://www.google.com/maps/place/Los+Barvaqueros,+Edificio+Florencia,+Florencia+749,+Residencial+Campestre,+36698+Irapuato,+Gto./data=!4m2"),
    [
      "Edificio Florencia, Florencia 749, Residencial Campestre, 36698 Irapuato, Gto.",
      "Florencia 749, Residencial Campestre, 36698 Irapuato, Gto.",
      "Residencial Campestre, 36698 Irapuato, Gto.",
      "36698 Irapuato, Gto.",
    ],
  );
  assert.deepEqual(addressQueries("https://www.google.com/maps/@20.6,-101.3,15z"), []);
});
