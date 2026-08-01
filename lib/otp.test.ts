import { describe, expect, it } from "vitest";
import { decodeBase32, generateTotp, parseOtpInput } from "./otp";

describe("TOTP generation", () => {
  it("matches the RFC 6238 SHA-1 test vector", async () => {
    await expect(
      generateTotp(
        {
          secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
          algorithm: "SHA-1",
          digits: 8,
          period: 30
        },
        59_000
      )
    ).resolves.toBe("94287082");
  });

  it("accepts formatted lowercase Base32", () => {
    expect(decodeBase32("jbsw-y3dp ehpk3pxp")).toHaveLength(10);
  });

  it("keeps settings from an otpauth URL", () => {
    expect(
      parseOtpInput(
        "otpauth://totp/Acme%3Aalex?secret=JBSWY3DPEHPK3PXP&issuer=Acme&algorithm=SHA256&digits=8&period=45"
      )
    ).toMatchObject({
      name: "alex",
      issuer: "Acme",
      algorithm: "SHA-256",
      digits: 8,
      period: 45
    });
  });
});
