import { describe, expect, it } from "vitest";
import { studioAvailability } from "@/lib/studio";

describe("Initial studio boundaries", () => {
  it("does not enable audiovisual production before the engine is connected", () => {
    expect(studioAvailability.production).toBe(false);
  });
  it("does not enable account operations in the prepared entry area", () => {
    expect(studioAvailability.authentication).toBe(false);
  });
  it("does not enable charges in the initial presentation", () => {
    expect(studioAvailability.billing).toBe(false);
  });
});