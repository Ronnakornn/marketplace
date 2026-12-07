import { describe, expect, it } from "vitest";
import { assertUxFixtureDatabase, uxFixtureId } from "./seed-ux-browser-fixtures";

describe("UX browser fixture boundary", () => {
  const local = { NODE_ENV: "development", DATABASE_URL: "postgresql://test:secret@localhost:5432/sming", UX_FIXTURE_DATABASE: "sming" };

  it("requires an explicit matching local database", () => {
    expect(assertUxFixtureDatabase(local)).toBe("sming");
  });

  it.each([
    { ...local, NODE_ENV: "production" },
    { ...local, DATABASE_URL: "postgresql://test:secret@production.example.com/sming" },
    { ...local, UX_FIXTURE_DATABASE: undefined },
    { ...local, UX_FIXTURE_DATABASE: "other" },
    { ...local, DATABASE_URL: "https://localhost/sming" },
  ])("rejects an unsafe destination before opening Prisma", (env) => {
    expect(() => assertUxFixtureDatabase(env)).toThrow();
  });

  it("keeps reruns on the same namespaced fixture IDs", () => {
    expect(uxFixtureId("pending-order")).toBe(uxFixtureId("pending-order"));
    expect(uxFixtureId("pending-order")).not.toBe(uxFixtureId("delivered-order"));
    expect(uxFixtureId("pending-order")).toMatch(/^[\da-f]{8}-[\da-f]{4}-5[\da-f]{3}-a[\da-f]{3}-[\da-f]{12}$/);
  });
});
