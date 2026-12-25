import { describe, expect, it } from "vitest";
import { fromPublishTimeInput, toPublishTimeInput } from "@/domain/publishTime";

describe("Publish time conversion", () => {
  it("shows stored timestamps in the account timezone", () => {
    expect(toPublishTimeInput("2026-05-10T22:15:00Z", "Europe/Istanbul")).toBe("2026-05-11T01:15");
    expect(toPublishTimeInput("2026-05-10T20:15:00+03:00", "America/New_York")).toBe(
      "2026-05-10T13:15",
    );
    expect(toPublishTimeInput("2026-05-10T20:15:00", "Asia/Tokyo")).toBe("2026-05-10T20:15");
    expect(toPublishTimeInput("2026-05-10", "America/New_York")).toBe("2026-05-10T00:00");
    expect(toPublishTimeInput("not a date", "Europe/Istanbul")).toBe("");
  });

  it("adds the offset that applies on the chosen date", () => {
    expect(fromPublishTimeInput("2026-05-12T20:00", "Europe/Istanbul")).toBe(
      "2026-05-12T20:00:00+03:00",
    );
    expect(fromPublishTimeInput("2026-05-12T20:00", "Asia/Kolkata")).toBe(
      "2026-05-12T20:00:00+05:30",
    );
    // New York switches to daylight saving time on 2026-03-08 at 02:00.
    expect(fromPublishTimeInput("2026-03-08T01:30", "America/New_York")).toBe(
      "2026-03-08T01:30:00-05:00",
    );
    expect(fromPublishTimeInput("2026-03-08T03:30", "America/New_York")).toBe(
      "2026-03-08T03:30:00-04:00",
    );
  });

  it("rejects empty and malformed values", () => {
    expect(fromPublishTimeInput("", "Europe/Istanbul")).toBeNull();
    expect(fromPublishTimeInput("2026-13-40T20:00", "Europe/Istanbul")).toBeNull();
  });
});
