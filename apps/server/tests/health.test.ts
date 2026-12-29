import { describe, expect, it } from "vitest";
import { app } from "../src/index";

describe("health route", () => {
  it("returns an ok status", async () => {
    const response = await app.handle(new Request("http://localhost/health"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });
});
