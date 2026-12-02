import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { z } from "zod";

const accountId = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9._:-]+$/, "Invalid account id");

describe("account id schema", () => {
  it("accepts mock-website catalog ids", () => {
    assert.equal(accountId.parse("demo-wonka"), "demo-wonka");
    assert.equal(accountId.parse("demo-acme"), "demo-acme");
  });

  it("accepts legacy uuid ids", () => {
    const id = "550e8400-e29b-41d4-a716-446655440000";
    assert.equal(accountId.parse(id), id);
  });

  it("rejects empty or unsafe ids", () => {
    assert.throws(() => accountId.parse(""));
    assert.throws(() => accountId.parse("../etc"));
    assert.throws(() => accountId.parse("bad id"));
  });
});
