import { test } from "node:test";
import assert from "node:assert/strict";
import { coordsFromMapsUrl, isMapsHost } from "./maps-core";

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
