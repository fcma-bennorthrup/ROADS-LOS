import { expect, it, vi } from "vitest";
import { createPool } from "../create-pool";

it("handles idle PostgreSQL disconnects without dumping client details", async () => {
  const pool = createPool();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const error = Object.assign(new Error("connection closed"), { code: "57P01" });
    expect(() => pool.emit("error", error)).not.toThrow();
    expect(log).toHaveBeenCalledWith("[postgres] Idle connection dropped:", "57P01");
  } finally {
    log.mockRestore();
    await pool.end();
  }
});
