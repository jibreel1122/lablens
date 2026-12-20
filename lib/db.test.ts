import { describe, expect, it, vi } from "vitest";

describe("database row mapping and assistant memory", () => {
  it("returns camelCase reports and combines user/guest-owned reports", async () => {
    process.env.LL_DB_PATH = ":memory:";
    vi.resetModules();
    const db = await import("./db");
    const user = db.createUser({ email: "mapping@example.test", name: "Mapping", passwordHash: "hash" });
    const userReport = db.createReport(
      { userId: user.id, guestId: null },
      { title: "User report", labName: "Lab A", collectedAt: "2026-01-02" }
    );
    const guestReport = db.createReport({ userId: null, guestId: "guest-1" }, { title: "Guest report" });

    expect(userReport.userId).toBe(user.id);
    expect(userReport.labName).toBe("Lab A");
    expect(userReport.collectedAt).toBe("2026-01-02");
    expect(db.listReportsForOwner({ userId: user.id, guestId: "guest-1" })).toHaveLength(2);
    expect(db.getReportAccess(guestReport.id, { userId: null, guestId: "guest-1", isAdmin: false })?.title).toBe("Guest report");

    db.closeDb();
  });

  it("persists assistant memory in chronological order", async () => {
    process.env.LL_DB_PATH = ":memory:";
    vi.resetModules();
    const db = await import("./db");
    const owner = { userId: null, guestId: "guest-memory" };
    db.addAssistantMessage(owner, "user", "Compare my reports");
    db.addAssistantMessage(owner, "assistant", "I can compare matching tests.");

    expect(db.listAssistantMessages(owner).map((m) => m.content)).toEqual([
      "Compare my reports",
      "I can compare matching tests.",
    ]);

    db.closeDb();
  });
});
