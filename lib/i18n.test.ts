import { describe, expect, it } from "vitest";
import { flatLabels } from "./i18n";

describe("flatLabels", () => {
  it("provides leaf aliases for client component props without dropping full keys", () => {
    const labels = flatLabels("en", ["review.addTest", "review.addName"]);
    expect(labels["review.addTest"]).toBe("Add a missing test");
    expect(labels.addTest).toBe("Add a missing test");
    expect(labels.addName).toBe("Test name");
  });
});
