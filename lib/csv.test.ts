import { describe, expect, it } from "vitest";
import { parseCsvCandidates } from "./csv";

describe("CSV parsing", () => {
  it("parses a named CSV with a header", () => {
    expect(
      parseCsvCandidates(
        "name,secret\nGitHub,JBSWY3DPEHPK3PXP\nEmail,KRSXG5DSNFXGOIDB"
      )
    ).toEqual([
      { name: "GitHub", secret: "JBSWY3DPEHPK3PXP", line: 2 },
      { name: "Email", secret: "KRSXG5DSNFXGOIDB", line: 3 }
    ]);
  });

  it("parses one secret per line", () => {
    expect(
      parseCsvCandidates("JBSWY3DPEHPK3PXP\nKRSXG5DSNFXGOIDB")
    ).toHaveLength(2);
  });

  it("supports quoted commas and semicolon-delimited files", () => {
    expect(
      parseCsvCandidates(
        'name;secret\n"Personal, mail";JBSWY3DPEHPK3PXP'
      )[0]
    ).toMatchObject({
      name: "Personal, mail",
      secret: "JBSWY3DPEHPK3PXP"
    });
  });
});
