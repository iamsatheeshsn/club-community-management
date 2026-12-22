import { describe, expect, it } from "vitest";
import { z } from "zod";
import { personalFields, profileProgress } from "@/lib/member-fields";

const schema = z.object(personalFields);

describe("member details", () => {
  it("can be saved with nothing filled in", () => {
    expect(schema.safeParse({}).success).toBe(true);
  });
  it("does not need address, locality or emergency contact", () => {
    expect(schema.safeParse({ email: "a@example.com", occupation: "Teacher" }).success).toBe(true);
    // any one of them alone is fine too
    expect(schema.safeParse({ emergencyContactName: "Asha" }).success).toBe(true);
    expect(schema.safeParse({ locality: "Kochi" }).success).toBe(true);
  });
  it("still checks a value that is given", () => {
    expect(schema.safeParse({ emergencyContactNumber: "abc" }).success).toBe(false);
    expect(schema.safeParse({ emergencyContactNumber: "98765 43210" }).success).toBe(true);
    expect(schema.safeParse({ email: "nope" }).success).toBe(false);
  });
  it("counts a profile as complete without address, locality or emergency contact", () => {
    const p = profileProgress({ photoFileId: 1, dob: new Date(), gender: "Female", bloodGroup: "O+", email: "a@example.com", occupation: "Teacher" });
    expect(p).toEqual({ percent: 100, missing: [] });
  });
});
