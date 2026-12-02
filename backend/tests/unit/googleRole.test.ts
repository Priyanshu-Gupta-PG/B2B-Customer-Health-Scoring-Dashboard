import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { roleForGoogleSignup } from "../../src/services/AuthService.js";

describe("roleForGoogleSignup", () => {
  it("promotes an allowlisted existing CSM to admin", () => {
    assert.equal(
      roleForGoogleSignup({
        existingRole: "csm",
        email: "ommhire@gmail.com",
        adminEmails: ["ommhire@gmail.com", "priyanshuguptaunique@gmail.com"],
        hasGoogleAdmin: true,
      }),
      "admin",
    );
  });

  it("keeps an existing non-allowlisted role", () => {
    assert.equal(
      roleForGoogleSignup({
        existingRole: "csm",
        email: "teammate@gmail.com",
        adminEmails: ["ommhire@gmail.com"],
        hasGoogleAdmin: true,
      }),
      "csm",
    );
  });

  it("makes a listed email an admin on first sign-up", () => {
    assert.equal(
      roleForGoogleSignup({
        existingRole: null,
        email: "PriyanshuGuptaUnique@gmail.com",
        adminEmails: ["priyanshuguptaunique@gmail.com"],
        hasGoogleAdmin: true,
      }),
      "admin",
    );
  });

  it("makes the first Google account an admin", () => {
    assert.equal(
      roleForGoogleSignup({
        existingRole: null,
        email: "first@gmail.com",
        adminEmails: [],
        hasGoogleAdmin: false,
      }),
      "admin",
    );
  });

  it("makes later Google accounts read-only", () => {
    assert.equal(
      roleForGoogleSignup({
        existingRole: null,
        email: "teammate@gmail.com",
        adminEmails: [],
        hasGoogleAdmin: true,
      }),
      "csm",
    );
  });
});
