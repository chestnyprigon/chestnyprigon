import test from "node:test";
import assert from "node:assert/strict";
import { needsTksTariffRefresh } from "./tks-tariff-refresh";

test("requeues previous Vehicle Power tariff years", () => {
  assert.equal(needsTksTariffRefresh({ source: "korea", listing_id: "a", calculation: { tks: { engine: "koredigital-tks", recyclingFeeTariffYear: 2026 } } }), true);
});

test("requeues legacy Vehicle Power snapshots with no tariff year", () => {
  assert.equal(needsTksTariffRefresh({ source: "korea", listing_id: "b", calculation: { tks: { engine: "koredigital-tks" } } }), true);
});

test("uses the production API's estimated clearance date when tariff-year metadata is absent", () => {
  assert.equal(needsTksTariffRefresh({ source: "korea", listing_id: "legacy-2027", calculation: { tks: { engine: "koredigital-tks", estimatedClearanceDate: "2027-01-14T00:00:00.000Z" } } }), false);
  assert.equal(needsTksTariffRefresh({ source: "korea", listing_id: "legacy-2026", calculation: { tks: { engine: "koredigital-tks", estimatedClearanceDate: "2026-12-20T00:00:00.000Z" } } }), true);
});

test("keeps current-year snapshots and unrelated engines untouched", () => {
  assert.equal(needsTksTariffRefresh({ source: "korea", listing_id: "c", calculation: { tks: { engine: "koredigital-tks", recyclingFeeTariffYear: 2027 } } }), false);
  assert.equal(needsTksTariffRefresh({ source: "europe", listing_id: "d", calculation: { tks: { engine: "other", recyclingFeeTariffYear: 2026 } } }), false);
  assert.equal(needsTksTariffRefresh({ source: "europe", listing_id: "e", calculation: { totalRub: 1 } }), false);
  assert.equal(needsTksTariffRefresh({ source: "europe", listing_id: "f", calculation: null }), false);
});
