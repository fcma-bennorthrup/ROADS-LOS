import pg from "pg";

export function createPool() {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  // pg removes failed idle clients before emitting this event. Active queries
  // still reject normally; never retry a write whose outcome is unknown.
  pool.on("error", (error: Error & { code?: string }) => {
    console.error("[postgres] Idle connection dropped:", error.code ?? "unknown");
  });
  return pool;
}
