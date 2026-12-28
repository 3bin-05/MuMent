import { describe, expect, it } from "vitest";
import { buildTaskCatalogFromCsv } from "../../scripts/generate-task-catalog";
import { createTaskCatalogLookup } from "@shared/task-catalog";
import officialCatalog from "@shared/data/mulearn-task-catalog.json";

describe("Official µLearn task catalog generation & validation", () => {
  it("loads the real generated official catalog with 668 unique hashtags", () => {
    const lookup = createTaskCatalogLookup(officialCatalog);
    expect(lookup.count).toBe(668);
    expect(lookup.version).toMatch(/^mulearn_[0-9a-f]{12}$/);

    // Spot-check real official hashtags including special chars
    expect(lookup.isValidHashtag("#cl-react-todo")).toBe(true);
    expect(lookup.isValidHashtag("  #cl-react-todo  ")).toBe(true);
    expect(lookup.isValidHashtag("#CL-REACT-TODO")).toBe(true);
    expect(lookup.getCanonicalHashtag("#CL-REACT-TODO")).toBe("#cl-react-todo");
    expect(lookup.isValidHashtag("#cl-game-dev-1/20games")).toBe(true);
    expect(lookup.isValidHashtag("#cl-iot-led-simulate(c)")).toBe(true);

    // Reject invalid, empty, partial, and lookalike values
    expect(lookup.isValidHashtag("")).toBe(false);
    expect(lookup.isValidHashtag("   ")).toBe(false);
    expect(lookup.isValidHashtag("#cl-react")).toBe(false);
    expect(lookup.isValidHashtag("#not-a-real-mulearn-task")).toBe(false);
    expect(lookup.isValidHashtag("#cl-react-todo-extra")).toBe(false);
    expect(lookup.isValidHashtag("#uMENT")).toBe(false);
  });

  it("handles CSV BOM, duplicates, Deleted At rows, and malformed rows cleanly", () => {
    const csv = [
      "\uFEFF,Hashtag,Deleted At",
      ",#task-alpha,",
      ",#task-beta,",
      ",#task-alpha,",
      ",#task-deleted,2026-01-01",
      ",not-a-hashtag,",
      ",#task-gamma,",
    ].join("\n");

    const { catalog, report } = buildTaskCatalogFromCsv(csv, "test.csv");
    expect(catalog.hashtags).toEqual(["#task-alpha", "#task-beta", "#task-gamma"]);
    expect(report.duplicatesRemoved).toBe(1);
    expect(report.deletedSkipped).toBe(1);
    expect(report.malformedSkipped).toBe(1);
  });

  it("fails safely on empty CSV or missing Hashtag column", () => {
    expect(() => buildTaskCatalogFromCsv("", "empty.csv")).toThrow(/empty/i);
    expect(() => buildTaskCatalogFromCsv("Name,Other\nfoo,bar", "bad.csv")).toThrow(
      /Hashtag column/i
    );
    expect(() =>
      buildTaskCatalogFromCsv(",Hashtag\n,invalid-no-hash", "zero.csv")
    ).toThrow(/zero valid/i);
  });

  it("limits search suggestions cleanly", () => {
    const lookup = createTaskCatalogLookup(officialCatalog);
    const results = lookup.searchHashtags("react", 5);
    expect(results.length).toBeGreaterThan(0);
    expect(results.length).toBeLessThanOrEqual(5);
    expect(results.every((tag) => tag.toLowerCase().includes("react"))).toBe(true);
  });
});
