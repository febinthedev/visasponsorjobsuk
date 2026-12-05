import { describe, expect, it } from "vitest";
import { buildSponsorIndex, matchBoard } from "./match";

// Live, non-agency employers as stored (name_normalised from the register).
const index = buildSponsorIndex([
  { id: 1, name_normalised: "monzo bank" },
  { id: 2, name_normalised: "wise payments" },
  { id: 3, name_normalised: "palantir technologies uk" },
  { id: 4, name_normalised: "global logistics" },
  { id: 5, name_normalised: "global payments" },
  { id: 6, name_normalised: "acme" },
  { id: 7, name_normalised: "acme solutions" },
  { id: 8, name_normalised: "deliveroo" },
  { id: 9, name_normalised: "deliveroo" }, // same name, two towns
]);

describe("matchBoard", () => {
  it("matches a brand that is the start of exactly one employer's name", () => {
    expect(matchBoard("Monzo", index)).toEqual({ result: "matched", sponsorId: 1 });
    expect(matchBoard("Palantir Technologies", index)).toEqual({ result: "matched", sponsorId: 3 });
  });

  it("matches whole words only", () => {
    expect(matchBoard("Mon", index)).toEqual({ result: "no_match" });
    expect(matchBoard("Monzo Bankers", index)).toEqual({ result: "no_match" });
  });

  it("rejects a board whose name fits no employer (Greenhouse 'wise' is a US firm)", () => {
    expect(matchBoard("Wise Worksite Field Sales", index)).toEqual({ result: "no_match" });
  });

  it("skips a name that fits several employers rather than guessing", () => {
    expect(matchBoard("Global", index)).toEqual({ result: "ambiguous" });
  });

  it("treats an exact name as ambiguous if longer names also start with it (real case: 'Wise' vs 'WISE')", () => {
    // In the real register "wise" is a different organisation from "wise payments"; picking the
    // exact name would have put Wise's 209 jobs under the wrong employer.
    expect(matchBoard("Acme Ltd", index)).toEqual({ result: "ambiguous" });
    expect(matchBoard("Wise", index)).toEqual({ result: "matched", sponsorId: 2 }); // only "wise payments" in this index
  });

  it("treats two employers with exactly the same name as ambiguous", () => {
    expect(matchBoard("Deliveroo", index)).toEqual({ result: "ambiguous" });
  });

  it("ignores 'Careers' / 'Jobs' added to a board's name", () => {
    expect(matchBoard("Monzo Careers", index)).toEqual({ result: "matched", sponsorId: 1 });
    expect(matchBoard("Monzo Jobs", index)).toEqual({ result: "matched", sponsorId: 1 });
  });

  // Spelled differently on NHS Jobs and the register (2026-12-04).
  it("matches NHS trusts by the distinctive part of their names", () => {
    const trusts = buildSponsorIndex(
      ["oxford university hospitals nhs trust", "oxford health nhs foundation trust", "barts health national health service trust", "nhs dorset", "mid yorkshire teaching nhs trust", "mid yorkshire hospitals nhs trust"].map((name_normalised, i) => ({ id: i + 1, name_normalised })),
    );
    expect(matchBoard("Oxford University Hospitals NHS Foundation Trust", trusts)).toEqual({ result: "matched", sponsorId: 1 });
    expect(matchBoard("Oxford Health NHS FT", trusts)).toEqual({ result: "matched", sponsorId: 2 });
    expect(matchBoard("Barts Health NHS Trust", trusts)).toEqual({ result: "matched", sponsorId: 3 });
    expect(matchBoard("University Hospitals Dorset NHS Foundation Trust", trusts)).toEqual({ result: "no_match" }); // NHS Dorset is another body
    expect(matchBoard("The Mid Yorkshire NHS Trust", trusts)).toEqual({ result: "ambiguous" });
  });

  // Real spellings that didn't match on 2026-12-05 (NHS Jobs name → register name).
  it("matches NHS bodies spelled other ways", () => {
    const nhs = buildSponsorIndex(
      [
        "cumbria northumberland tyne and wear nhs foundation trust",
        "central london community healthcare nhs trust",
        "lincolnshire community health services nhs trust",
        "welsh ambulance services trust",
        "east midlands ambulance service",
        "avon and wiltshire mental health nhs partnership",
        "swansea bay university local health board",
        "university hospitals dorset",
        "nhs norfolk and suffolk integrated care board",
        "norfolk and suffolk nhs foundation trust",
      ].map((name_normalised, i) => ({ id: i + 1, name_normalised })),
    );
    const matched = (sponsorId: number) => ({ result: "matched", sponsorId });
    expect(matchBoard("Cumbria, Northumberland, Tyne and wear (CNTW) NHS Foundation Trust", nhs)).toEqual(matched(1));
    expect(matchBoard("Central London Community Health Trust", nhs)).toEqual(matched(2));
    expect(matchBoard("Lincolnshire Community Health Service NHS Trust", nhs)).toEqual(matched(3));
    expect(matchBoard("Welsh Ambulance NHS Trust", nhs)).toEqual(matched(4));
    expect(matchBoard("East Midlands Ambulance Service NHS Trust", nhs)).toEqual(matched(5));
    expect(matchBoard("Avon & Wiltshire Mental Health Partnership NHS Trust", nhs)).toEqual(matched(6));
    expect(matchBoard("Swansea Bay University Health Board", nhs)).toEqual(matched(7));
    expect(matchBoard("University Hospitals Dorset NHS Foundation Trust", nhs)).toEqual(matched(8));
    expect(matchBoard("Norfolk and Suffolk Integrated Care Board", nhs)).toEqual(matched(9)); // the board, not the trust
    expect(matchBoard("Norfolk and Suffolk NHS FT", nhs)).toEqual(matched(10));
  });

  // Mistakes the wider rules could make, seen in the register on 2026-12-05.
  it("keeps private hospitals and other trusts apart", () => {
    const nhs = buildSponsorIndex(
      ["st georges hospital", "sussex partnership nhs foundation trust", "university hospitals sussex nhs foundation trust"].map((name_normalised, i) => ({ id: i + 1, name_normalised })),
    );
    expect(matchBoard("St George's University Hospitals NHS Foundation Trust", nhs)).toEqual({ result: "no_match" }); // a private firm
    expect(matchBoard("University Hospitals Sussex NHS Foundation Trust (279)", nhs)).toEqual({ result: "matched", sponsorId: 3 });
  });

  // Many surgeries and hospices share a name with one in another town (2026-12-04).
  it("needs the town to fit too for surgeries and hospices", () => {
    const practices = buildSponsorIndex([
      { id: 1, name_normalised: "riverside surgery", town: "Brigg" },
      { id: 2, name_normalised: "st james medical practice", town: "Kings Lynn" },
      { id: 3, name_normalised: "st james medical practice", town: "Taunton" },
      { id: 4, name_normalised: "marie curie", town: "London" },
    ]);
    expect(matchBoard("Riverside Surgery", practices, ["Evesham"])).toEqual({ result: "no_match" });
    expect(matchBoard("Riverside Surgery", practices, ["BRIGG"])).toEqual({ result: "matched", sponsorId: 1 });
    expect(matchBoard("St James Medical Practice", practices, ["King's Lynn, Norfolk"])).toEqual({ result: "matched", sponsorId: 2 });
    expect(matchBoard("Marie Curie", practices, ["Liverpool"])).toEqual({ result: "matched", sponsorId: 4 });
    expect(matchBoard("ICG Medical", buildSponsorIndex([{ id: 5, name_normalised: "icg medical", town: "London" }]), ["Leeds"])).toEqual({ result: "matched", sponsorId: 5 });
  });

  it("can't match a board with no name", () => {
    expect(matchBoard(null, index)).toEqual({ result: "no_name" });
    expect(matchBoard("  ", index)).toEqual({ result: "no_name" });
  });
});
