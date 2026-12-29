import { describe, expect, it } from "vitest";
import { emptyProfileForm, toProfileUpdate } from "./profile-form";

describe("student profile form", () => {
  it("keeps unknown fields empty in the persisted profile payload", () => {
    const payload = toProfileUpdate(emptyProfileForm());

    expect(payload.undergraduateSchool).toBeNull();
    expect(payload.greTotal).toBeNull();
    expect(payload.targetMajor).toBeNull();
  });

  it("preserves provided profile values and clears whitespace-only fields", () => {
    const form = { ...emptyProfileForm(), undergraduateMajor: "Computer Science", greTotal: "  " };

    expect(toProfileUpdate(form)).toMatchObject({
      undergraduateMajor: "Computer Science",
      greTotal: null,
    });
  });
});
