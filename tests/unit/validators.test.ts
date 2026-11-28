import { describe, expect, it } from "vitest";
import {
  appearanceSchema,
  changePasswordSchema,
  profileSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validators";

const validRegistration = {
  name: "Amina Yusuf",
  email: "amina@example.com",
  password: "CorrectHorse1",
  phone: "+254 700 123 456",
  country: "ke",
  timezone: "Africa/Nairobi",
  acceptTerms: true,
};

describe("registerSchema", () => {
  it("accepts a complete registration", () => {
    const result = registerSchema.safeParse(validRegistration);
    expect(result.success).toBe(true);
  });

  it("requires strong passwords", () => {
    for (const password of ["short1A", "alllowercase1", "ALLUPPERCASE1", "NoDigitsHere"]) {
      expect(registerSchema.safeParse({ ...validRegistration, password }).success).toBe(false);
    }
  });

  it("requires accepting terms", () => {
    const result = registerSchema.safeParse({ ...validRegistration, acceptTerms: false });
    expect(result.success).toBe(false);
  });

  it("rejects malformed emails and phone numbers", () => {
    expect(registerSchema.safeParse({ ...validRegistration, email: "nope" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...validRegistration, phone: "call me" }).success).toBe(false);
  });
});

describe("password confirmation", () => {
  it("requires matching confirmations for reset and change", () => {
    expect(
      resetPasswordSchema.safeParse({ token: "a".repeat(24), password: "StrongPass1", confirm: "StrongPass1" }).success
    ).toBe(true);
    expect(
      resetPasswordSchema.safeParse({ token: "a".repeat(24), password: "StrongPass1", confirm: "OtherPass1" }).success
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({ current: "x", password: "StrongPass1", confirm: "StrongPass1" }).success
    ).toBe(true);
  });
});

describe("profileSchema", () => {
  it("accepts a profile with visibility", () => {
    const result = profileSchema.safeParse({
      name: "Amina Yusuf",
      timezone: "Africa/Nairobi",
      skills: ["Design", "Research"],
      profileVisibility: "members",
    });
    expect(result.success).toBe(true);
  });

  it("rejects unsafe links and other visibilities", () => {
    expect(
      profileSchema.safeParse({
        name: "Amina Yusuf",
        timezone: "Africa/Nairobi",
        profileVisibility: "public",
        website: "javascript:alert(1)",
      }).success
    ).toBe(false);
    expect(
      profileSchema.safeParse({ name: "Amina Yusuf", timezone: "UTC", profileVisibility: "friends" }).success
    ).toBe(false);
  });
});

describe("appearanceSchema", () => {
  it("clamps font scale and validates theme/density", () => {
    expect(
      appearanceSchema.safeParse({
        theme: "dark",
        accent: "paceup",
        density: "compact",
        fontScale: 110,
        reducedMotion: true,
      }).success
    ).toBe(true);
    expect(
      appearanceSchema.safeParse({ theme: "dark", accent: "paceup", density: "compact", fontScale: 120, reducedMotion: true })
        .success
    ).toBe(false);
    expect(
      appearanceSchema.safeParse({ theme: "neon", accent: "paceup", density: "compact", fontScale: 100, reducedMotion: false })
        .success
    ).toBe(false);
  });
});
