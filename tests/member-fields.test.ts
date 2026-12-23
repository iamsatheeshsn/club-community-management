import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ownProfileFields, personalFields, profileProgress } from "@/lib/member-fields";

const schema = z.object(personalFields);

describe("member details", () => {
  it("can be saved with nothing filled in", () => {
    expect(schema.safeParse({}).success).toBe(true);
  });
  it("does not need address, locality or emergency contact in the admin form", () => {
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
  it("needs an emergency contact when members edit their own profile", () => {
    const own = z.object(ownProfileFields);
    expect(own.safeParse({}).success).toBe(false);
    expect(own.safeParse({ emergencyContactName: "Asha" }).success).toBe(false);
    expect(own.safeParse({ emergencyContactNumber: "98765 43210" }).success).toBe(false);
    expect(own.safeParse({ emergencyContactName: "Asha", emergencyContactNumber: "98765 43210" }).success).toBe(true);
  });
  it("counts a profile as complete without address or locality, but not without an emergency contact", () => {
    const m = { photoFileId: 1, dob: new Date(), gender: "Female", bloodGroup: "O+", email: "a@example.com", occupation: "Teacher", emergencyContactName: "Asha", emergencyContactNumber: "9876543210" };
    expect(profileProgress(m)).toEqual({ percent: 100, missing: [] });
    expect(profileProgress({ ...m, emergencyContactNumber: null }).missing).toEqual(["emergency contact number"]);
  });
});
