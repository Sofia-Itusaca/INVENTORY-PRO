import test from "node:test";
import assert from "node:assert/strict";
import { formatSku } from "./sku.js";

test("formatea SKU con tres dígitos", () => {
  assert.equal(formatSku(1), "PROD001");
  assert.equal(formatSku(999), "PROD999");
});
test("continúa naturalmente después de 999", () => {
  assert.equal(formatSku(1000), "PROD1000");
});
test("rechaza correlativos inválidos", () => {
  assert.throws(() => formatSku(0), TypeError);
  assert.throws(() => formatSku(1.5), TypeError);
});
