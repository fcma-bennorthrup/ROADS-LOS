import { emptyEvaluation } from "../../shared/collateral-replacement";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { newLoanApplication } from "../../shared/loan-factory";
import { newSfOpportunity } from "../sf-opportunity";
import { applyBlendApplication } from "../../shared/loan-events/blend-application";
import { deterministicRandom } from "../../shared/loan-events/random";
import { withOriginationFee } from "../../shared/business-rules/origination-fee";
const db = vi.hoisted(() => ({ query: vi.fn(), connect: vi.fn(), release: vi.fn() }));
vi.mock("pg", () => ({ default: { Pool: class {
  on = vi.fn();
  query = db.query;
  connect = db.connect;
} } }));
import { registerLoanApplicationRoutes } from "../loan-application";

const routes: Record<string, (req: any, res: any) => Promise<void>> = {};
registerLoanApplicationRoutes({
  get: (path: string, fn: any) => { routes[`GET ${path}`] = fn; },
  post: (path: string, fn: any) => { routes[`POST ${path}`] = fn; },
  put: (path: string, fn: any) => { routes[`PUT ${path}`] = fn; },
} as any);
function document(id = "1") {
  return newLoanApplication({ id, loanNumber: id === "1" ? "123456789" : "123456790",
    source: "blank", borrowerCount: 2, now: "2026-11-01T00:00:00.000Z" });
}
async function request(route: string, body = {}, id = "1") {
  const result: any = { statusCode: 200, headers: {} };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.set = (key: string, value: string) => { result.headers[key] = value; return result; };
  result.json = (data: unknown) => { result.body = data; return result; };
  await routes[route]({ body, params: { id } }, result);
  return result;
}
beforeEach(() => {
  vi.resetAllMocks();
  db.connect.mockResolvedValue({ query: db.query, release: db.release });
});
describe("pipeline API", () => {
  it("persists an automatic origination fee when opening a loan with a saved amount", async () => {
    const current = document("origination-fee-loan");
    current.revision = 2;
    current.sections["loan-details"] = { requestedLoanAmount: "50000" };
    db.query.mockResolvedValueOnce({ rows: [{ document: current }] });
    db.query.mockImplementationOnce(async (_sql, params) => ({
      rowCount: 1, rows: [{ document: JSON.parse(params[1]) }],
    }));
    const result = await request("GET /api/loans/:id/application", {}, current.loan.id);
    expect(result.statusCode).toBe(200);
    expect(result.body.sections.fees).toEqual([expect.objectContaining({
      fee: "Origination Fee", leAmount: "500.00", cdAmount: "500.00", waived: false,
    })]);
    expect(result.body.revision).toBe(3);
    expect(db.query.mock.calls[1][0]).toContain("(document->>'revision')::int=$3");
    db.query.mockResolvedValueOnce({ rows: [{ document: result.body }] });
    const reloaded = await request("GET /api/loans/:id/application", {}, current.loan.id);
    expect(reloaded.body.sections.fees).toHaveLength(1);
    expect(db.query).toHaveBeenCalledTimes(3);
  });
  it.each([
    ["Financed", "Seller", "Appraisal provider", true],
    ["Cash", "Buyer", "", false],
  ])("saves fee choices %s/%s and reloads them for the same loan", async (methodOfPayment, paidBy, paidTo, shoppedForProvider) => {
    const current = document("fee-loan");
    const fees = [{ id: "fee-1", fee: "Appraisal Fee", leAmount: "500.00", cdAmount: "510.00",
      methodOfPayment, paidBy, paidTo, shoppedForProvider }];
    const saved = { ...current, revision: current.revision + 1, sections: { ...current.sections, fees } };
    db.query.mockResolvedValueOnce({ rows: [{ document: current }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ document: saved }] });
    const result = await request("PUT /api/loans/:id/application",
      { generation: current.generation, revision: current.revision, section: "fees", value: fees }, "fee-loan");
    expect(result.statusCode).toBe(200);
    expect(db.query.mock.calls[1][0]).toContain("WHERE loan_id=$1");
    expect(db.query.mock.calls[1][1].slice(0, 3)).toEqual(["fee-loan", "fees", JSON.stringify(fees)]);
    db.query.mockResolvedValueOnce({ rows: [{ document: saved }] });
    const reloaded = await request("GET /api/loans/:id/application", {}, "fee-loan");
    expect(reloaded.body.sections.fees).toEqual(fees);
  });
  it("rejects invalid new fee field types before any database write", async () => {
    const result = await request("PUT /api/loans/:id/application",
      { generation: 0, revision: 0, section: "fees", value: [{ shoppedForProvider: "yes" }] });
    expect(result.statusCode).toBe(400);
    expect(db.query).not.toHaveBeenCalled();
  });
  it.each([
    { value: [{ id: "promotion", creditType: "Lender Credit - Promotion", cdAmount: "250.00", description: "Test credit" }] },
    { value: [] },
  ])("persists credits including deletion in only the selected loan", async ({ value }) => {
    const current = document("credit-loan");
    const saved = { ...current, revision: current.revision + 1, sections: { ...current.sections, credits: value } };
    db.query.mockResolvedValueOnce({ rows: [{ document: current }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ document: saved }] });
    const result = await request("PUT /api/loans/:id/application",
      { generation: 0, revision: 0, section: "credits", value }, "credit-loan");
    expect(result.statusCode).toBe(200);
    expect(result.body.sections.credits).toEqual(value);
    expect(db.query.mock.calls[1][1].slice(0, 3)).toEqual(["credit-loan", "credits", JSON.stringify(value)]);
    db.query.mockResolvedValueOnce({ rows: [{ document: saved }] });
    const reloaded = await request("GET /api/loans/:id/application", {}, "credit-loan");
    expect(reloaded.body.sections.credits).toEqual(value);
  });
  it("rejects malformed credit rows before database access", async () => {
    const result = await request("PUT /api/loans/:id/application",
      { generation: 0, revision: 0, section: "credits",
        value: [{ id: "bad", creditType: "Unsupported", cdAmount: "-1", description: "" }] });
    expect(result.statusCode).toBe(400);
    expect(db.query).not.toHaveBeenCalled();
  });
  it("blocks frozen credit on the server without saving scores, liabilities or task progress", async () => {
    const current = document("frozen-loan");
    current.sections["credit-frozen"] = true;
    const before = structuredClone(current);
    db.query.mockResolvedValueOnce({ rows: [{ document: current }] });
    const result = await request("POST /api/loans/:id/application/credit",
      { generation: current.generation, revision: current.revision }, "frozen-loan");
    expect(result.statusCode).toBe(423);
    expect(result.body.code).toBe("CREDIT_FROZEN");
    expect(db.query).toHaveBeenCalledTimes(1);
    expect(current).toEqual(before);
  });
  it.each(["001-042-A", ""])("persists parcel %j in the selected loan's property section", async parcel => {
    const current = document("parcel-loan");
    current.sections["subject-property"] = { zip: "40234", parcel: "old" };
    const value = { zip: "40234", parcel };
    const saved = { ...current, revision: current.revision + 1,
      sections: { ...current.sections, "subject-property": value } };
    db.query.mockResolvedValueOnce({ rows: [{ document: current }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ document: saved }] });
    const result = await request("PUT /api/loans/:id/application",
      { generation: current.generation, revision: current.revision, section: "subject-property", value }, "parcel-loan");
    expect(result.statusCode).toBe(200);
    expect(result.body.sections["subject-property"]).toEqual(value);
    const [sql, params] = db.query.mock.calls[1];
    expect(sql).toContain("WHERE loan_id=$1");
    expect(params.slice(0, 3)).toEqual(["parcel-loan", "subject-property", JSON.stringify(value)]);
    db.query.mockResolvedValueOnce({ rows: [{ document: saved }] });
    const reloaded = await request("GET /api/loans/:id/application", {}, "parcel-loan");
    expect(reloaded.body.sections["subject-property"].parcel).toBe(parcel);
  });
  it.each([1, 2] as const)("recovers a lost %i-borrower SF response and serializes retries without regenerating values", async borrowerCount => {
    const source = "sf";
    const saved: any[] = [document()];
    const key = "76a7c45c-9998-465c-afed-67b8f3588618";
    let tail = Promise.resolve();
    let allocations = 0;
    db.query.mockImplementation(async () => ({ rows: [{ document: saved[0] }] }));
    db.connect.mockImplementation(async () => {
      let unlock: () => void = () => {};
      return { release: db.release, query: async (sql: string, args?: any[]) => {
        if (sql.includes("pg_advisory_xact_lock")) {
          const previous = tail;
          tail = new Promise<void>(resolve => { unlock = resolve; });
          await previous;
        } else if (sql.includes("creationAttempt")) {
          return { rows: saved.filter(doc => doc.meta?.creationAttempt?.key === args![0]).map(document => ({ document })) };
        } else if (sql.includes("GREATEST")) {
          allocations++;
          return { rows: [{ number: String(123456789 + saved.length) }] };
        } else if (sql.includes(" AS cif")) {
          return { rows: saved.map(doc => ({ cif: doc.loan.cifNumber })) };
        } else if (sql.startsWith("INSERT")) {
          saved.push(JSON.parse(args![1]));
          return { rowCount: 1, rows: [] };
        } else if (sql === "COMMIT" || sql === "ROLLBACK") unlock();
        return { rows: [] };
      } };
    });
    // The database commits, then the transport loses the first response.
    const lostResponse: any = { status: () => lostResponse,
      json: () => { throw new Error("Connection lost after commit"); } };
    await expect(routes["POST /api/loans"]({
      body: { source, borrowerCount, idempotencyKey: key },
    }, lostResponse)).rejects.toThrow("Connection lost after commit");
    const original = structuredClone(saved[1]);
    const retries = await Promise.all(Array.from({ length: 3 }, () =>
      request("POST /api/loans", { source, borrowerCount, idempotencyKey: key })));
    for (const result of retries) {
      expect(result.statusCode).toBe(201);
      expect(result.body).toEqual({ id: original.loan.id, loanNumber: original.loan.loanNumber });
    }
    expect(saved).toEqual([document(), original]);
    expect(allocations).toBe(1);
    expect((await request("POST /api/loans", {
      source, borrowerCount: borrowerCount === 1 ? 2 : 1, idempotencyKey: key,
    })).statusCode).toBe(409);
    expect(saved).toHaveLength(2);
    const next = await request("POST /api/loans", {
      source, borrowerCount, idempotencyKey: "56a7c45c-9998-465c-afed-67b8f3588618",
    });
    expect(next.statusCode).toBe(201);
    expect(next.body.id).not.toBe(original.loan.id);
    expect(saved).toHaveLength(3);
  });
  it("rejects malformed retry keys before accessing the database", async () => {
    for (const idempotencyKey of ["", "invalid", 123, null]) {
      expect((await request("POST /api/loans", { source: "sf", idempotencyKey })).statusCode).toBe(400);
    }
    expect(db.query).not.toHaveBeenCalled();
  });
  it("recovers a legacy single-borrower receipt and rejects a saved different source", async () => {
    const key = "76a7c45c-9998-465c-afed-67b8f3588618";
    const saved = newSfOpportunity("legacy-retry-test", "123456790", "123456");
    saved.meta!.creationAttempt = { key, source: "sf" };
    db.query.mockImplementation(async (sql: string) => {
      if (sql.includes("creationAttempt")) return { rows: [{ document: saved }] };
      if (sql.startsWith("SELECT document FROM")) return { rows: [{ document: document() }] };
      return { rows: [] };
    });
    const retry = await request("POST /api/loans", { source: "sf", idempotencyKey: key });
    expect(retry.statusCode).toBe(201);
    expect(retry.body.id).toBe(saved.loan.id);
    expect((await request("POST /api/loans", { source: "sf", borrowerCount: 2, idempotencyKey: key })).statusCode).toBe(409);
    saved.meta!.creationAttempt.source = "blank";
    expect((await request("POST /api/loans", { source: "sf", idempotencyKey: key })).statusCode).toBe(409);
    expect(db.query.mock.calls.some(([sql]) => sql.startsWith("INSERT"))).toBe(false);
  });
  it("serializes simultaneous opportunity allocations and preserves both inserts", async () => {
    const saved: any[] = [document()];
    let tail = Promise.resolve();
    db.query.mockImplementation(async () => ({ rows: [{ document: saved[0] }] }));
    db.connect.mockImplementation(async () => {
      let unlock: () => void = () => {};
      return {
        release: vi.fn(),
        query: async (sql: string, args?: any[]) => {
          if (sql.includes("pg_advisory_xact_lock")) {
            const previous = tail;
            tail = new Promise<void>(resolve => { unlock = resolve; });
            await previous;
          } else if (sql.includes("GREATEST")) {
            return { rows: [{ number: String(123456789 + saved.length) }] };
          } else if (sql.includes(" AS cif")) {
            return { rows: saved.map(document => ({ cif: document.loan.cifNumber })) };
          } else if (sql.startsWith("INSERT")) {
            saved.push(JSON.parse(args![1]));
            return { rowCount: 1, rows: [] };
          } else if (sql === "COMMIT" || sql === "ROLLBACK") unlock();
          return { rows: [] };
        },
      };
    });
    const results = await Promise.all([request("POST /api/loans", { source: "sf" }), request("POST /api/loans", { source: "sf" })]);
    expect(results.map(result => result.statusCode)).toEqual([201, 201]);
    expect(saved).toHaveLength(3);
    expect(new Set(saved.slice(1).map(app => app.loan.cifNumber)).size).toBe(2);
    expect(new Set(saved.slice(1).map(app => app.loan.loanNumber)).size).toBe(2);
  });
  it("allocates SF CIFs only after locking and commits the generated document", async () => {
    db.query.mockResolvedValueOnce({ rows: [{ document: document() }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ number: "123456790" }] })
      .mockResolvedValueOnce({ rows: [{ cif: "100000" }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const result = await request("POST /api/loans", { source: "sf" });
    expect(result.statusCode).toBe(201);
    expect(db.query.mock.calls[2][0]).toContain("pg_advisory_xact_lock");
    expect(db.query.mock.calls[4][0]).toContain("cifNumber");
    const saved = JSON.parse(db.query.mock.calls[5][1][1]);
    expect(saved.loan.cifNumber).toMatch(/^[1-9]\d{5}$/);
    expect(saved.loan.cifNumber).not.toBe("100000");
    expect(saved.meta.opportunity.queue).toBe("Sales Support");
    expect(db.query.mock.calls[6][0]).toBe("COMMIT");
  });
  it("rejects malformed sections before a database write", async () => {
    const result = await request("PUT /api/loans/:id/application", {
      generation: 0, revision: 0, section: "current-liabilities", value: "invalid",
    });
    expect(result.statusCode).toBe(400);
    expect(db.query).not.toHaveBeenCalled();
  });
  it("rejects a newer document format without overwriting its data", async () => {
    const current = document(); current.schemaVersion = 999;
    db.query.mockResolvedValueOnce({ rows: [{ document: current }] });
    const result = await request("PUT /api/loans/:id/stage", { stage: "Decisioning", generation: 0, revision: 0 });
    expect(result.statusCode).toBe(409);
    expect(result.body.error).toContain("does not match this code version");
    expect(db.query).toHaveBeenCalledTimes(1);
  });
  it("lists projections, newest first, without leaking full documents", async () => {
    const a = document(), b = document("other");
    b.meta!.updatedAt = "2026-11-09T00:00:00.000Z";
    db.query.mockResolvedValueOnce({ rows: [{ document: a }] })
      .mockResolvedValueOnce({ rows: [{ loan_id: "1" }, { loan_id: "other" }] })
      .mockResolvedValueOnce({ rows: [{ document: a }] })
      .mockResolvedValueOnce({ rows: [{ document: b }] });
    const result = await request("GET /api/loans");
    expect(result.headers["Cache-Control"]).toBe("no-store");
    expect(result.body.map((row: any) => row.id)).toEqual(["other", "1"]);
    expect(result.body[0]).not.toHaveProperty("sections");
    expect(result.body[0]).not.toHaveProperty("borrowers");
    expect(result.body[0].amountRequested).toBeNull();
  });
  it("allocates an SF opportunity with a default single borrower under a transaction lock", async () => {
    db.query.mockResolvedValueOnce({ rows: [{ document: document() }] })
      .mockResolvedValueOnce({ rows: [] }) // begin
      .mockResolvedValueOnce({ rows: [] }) // lock
      .mockResolvedValueOnce({ rows: [{ number: "123456790" }] })
      .mockResolvedValueOnce({ rows: [] }) // CIF allocation
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // insert
      .mockResolvedValueOnce({ rows: [] }); // commit
    const result = await request("POST /api/loans", { source: "sf" });
    expect(result.statusCode).toBe(201);
    expect(result.body.loanNumber).toBe("123456790");
    const insert = db.query.mock.calls.find(([sql]) => sql.startsWith("INSERT"));
    const saved = JSON.parse(insert![1][1]);
    expect(saved.mode).toBe("empty");
    expect(saved.borrowers).toHaveLength(1);
    expect(saved.sections.income).toHaveLength(1);
    expect(saved.meta.baseline.loan).toEqual(saved.loan);
    expect(saved.loan.stage).toBe("Customer Application");
    expect(saved.borrowers[0].id).toBe(`${result.body.id}-primary`);
    expect(db.query.mock.calls.some(([sql]) => sql.includes("pg_advisory_xact_lock"))).toBe(true);
    expect(db.release).toHaveBeenCalledOnce();
  });
  it("rejects unsupported creation and stage values before querying", async () => {
    for (const source of ["blank", "blend"])
      expect((await request("POST /api/loans", { source })).statusCode).toBe(400);
    for (const borrowerCount of [0, 3, "2", null])
      expect((await request("POST /api/loans", { source: "sf", borrowerCount })).statusCode).toBe(400);
    expect((await request("POST /api/loans", { source: "existing" })).statusCode).toBe(400);
    expect((await request("PUT /api/loans/:id/stage", { stage: "Unknown", generation: 0, revision: 0 })).statusCode).toBe(400);
    expect(db.query).not.toHaveBeenCalled();
  });
  it("uses CAS for stage writes and reports stale saves", async () => {
    db.query.mockResolvedValueOnce({ rows: [{ document: document() }] })
      .mockResolvedValueOnce({ rowCount: 0, rows: [] });
    const result = await request("PUT /api/loans/:id/stage", { stage: "Decisioning", generation: 0, revision: 2 });
    expect(result.statusCode).toBe(409);
    const [sql, params] = db.query.mock.calls[1];
    expect(sql).toContain("'{loan,stage}'");
    expect(sql).toContain("'{meta,updatedAt}'");
    expect(sql).toContain("(document->>'generation')::int=$3");
    expect(sql).toContain("(document->>'revision')::int=$4");
    expect(params).toEqual(["1", "Decisioning", 0, 2]);
  });
  it("returns saved stage and leaves unrelated sections unchanged", async () => {
    const current = document();
    current.sections.test = { retained: true };
    const next = structuredClone(current);
    next.loan.stage = "Pre-Approval"; next.revision++;
    db.query.mockResolvedValueOnce({ rows: [{ document: current }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ document: next }] });
    const result = await request("PUT /api/loans/:id/stage", { stage: "Pre-Approval", generation: 0, revision: 0 });
    expect(result.statusCode).toBe(200);
    expect(result.body.sections).toEqual(current.sections);
    expect(result.body.revision).toBe(1);
  });
  it("backfills seed metadata without changing seed stage or stored fields", async () => {
    const seed = document();
    seed.mode = "existing"; seed.loan.stage = "Loan Setup"; delete seed.meta;
    db.query.mockResolvedValueOnce({ rows: [{ document: seed }] })
      .mockImplementationOnce(async (_sql, args) => ({ rows: [{ document: JSON.parse(args[1]) }] }));
    const result = await request("GET /api/loans/:id/application");
    expect(result.body.meta.source).toBe("seed");
    expect(result.body.loan.stage).toBe("Loan Setup");
    expect(result.body.revision).toBe(0);
  });
  it.each(["reset", "blend"])("retains creation time and baseline on %s replacement", async action => {
    const current = document("other");
    current.meta!.baseline = newSfOpportunity("other", current.loan.loanNumber, "123456").meta!.baseline;
    current.meta!.creationAttempt = { key: "76a7c45c-9998-465c-afed-67b8f3588618", source: "sf", borrowerCount: 2 };
    db.query.mockResolvedValueOnce({ rows: [{ document: current }] })
      .mockImplementationOnce(async (_sql, args) => ({ rowCount: 1, rows: [{ document: JSON.parse(args[1]) }] }));
    const result = await request("POST /api/loans/:id/application/demo", {
      action, borrowerCount: 1, confirmed: true, generation: 0, revision: 0,
      sections: { "current-liabilities": [], "noncurrent-liabilities": [] },
    }, "other");
    expect(result.body.loan.id).toBe("other");
    expect(result.body.meta.createdAt).toBe(current.meta!.createdAt);
    expect(result.body.meta.creationAttempt).toEqual(current.meta!.creationAttempt);
    expect(result.body.meta.baseline).toEqual(current.meta!.baseline);
    expect(result.body.meta.source).toBe(action === "blend" ? current.meta!.source : "sf");
    expect(result.body.borrowers).toHaveLength(action === "blend" ? 2 : 1);
    expect(result.body.generation).toBe(action === "blend" ? 0 : 1);
  });
  it("rejects stale baseline resets before saving", async () => {
    const current = document("reset-stale-test");
    current.meta!.baseline = newSfOpportunity(current.loan.id, current.loan.loanNumber, "123456").meta!.baseline;
    db.query.mockResolvedValueOnce({ rows: [{ document: current }] });
    const result = await request("POST /api/loans/:id/application/demo", {
      action: "reset", borrowerCount: 1, confirmed: true, generation: 0, revision: 9,
    }, current.loan.id);
    expect(result.statusCode).toBe(409);
    expect(db.query).toHaveBeenCalledTimes(1);
    expect(db.connect).not.toHaveBeenCalled();
  });
  it("builds Trigger TRID templates on the server, ignoring client sections", async () => {
    const current = document("server-trid-test");
    db.query.mockResolvedValueOnce({ rows: [{ document: current }] })
      .mockImplementationOnce(async (_sql, args) => ({ rowCount: 1, rows: [{ document: JSON.parse(args[1]) }] }));
    const result = await request("POST /api/loans/:id/application/demo", {
      action: "trid", confirmed: true, generation: 0, revision: 0,
      sections: { "evaluation-1": { estimatedValue: "1" } },
    }, current.loan.id);
    expect(result.statusCode).toBe(200);
    expect(result.body.sections["evaluation-1"].estimatedValue).toBe("195000.00");
    expect(result.body.sections["loan-details"].requestedLoanAmount).toBe("145000.00");
    expect(result.body.businessRules.trid.status).toBe("required");
  });
  it("saves Loan Certification together with successful booking", async () => {
    const current = withOriginationFee(newSfOpportunity("booking-completion", "123456790", "123456"));
    current.loan.stage = "Booking";
    db.query.mockResolvedValueOnce({ rows: [{ document: current }] })
      .mockImplementationOnce(async (sql, args) => {
        expect(sql).toContain("'{loan,stage}'");
        expect(args[1]).toBe("booking-state");
        expect(JSON.parse(args[2])).toBe("booked");
        expect(args[7]).toBe("Loan Certification");
        expect(sql).toContain("(document->>'revision')::int=$5");
        return { rowCount: 1, rows: [{ document: { ...current, loan: { ...current.loan, stage: args[7] } } }] };
      });
    const result = await request("PUT /api/loans/:id/application", {
      section: "booking-state", value: "booked", generation: current.generation, revision: current.revision,
    }, current.loan.id);
    expect(result.statusCode).toBe(200);
    expect(result.body.loan.stage).toBe("Loan Certification");
  });
  it("saves finalization atomically when intent is the last prerequisite", async () => {
    const current = withOriginationFee(newSfOpportunity("finalization", "123456790", "123456"));
    current.loan.stage = "Decisioning";
    current.sections[`storage:loan-checklist-statuses:${current.loan.id}`] = JSON.stringify({
      "Loan Decision": ["complete"], "Title Work": ["complete"],
      "Appraisal Evaluation": ["complete"], "Early Disclosures": ["complete", "complete"],
      "Loan Estimate": ["complete", "complete"], "Decision Letter": ["complete", "complete"],
    });
    db.query.mockResolvedValueOnce({ rows: [{ document: current }] })
      .mockImplementationOnce(async (sql, args) => {
        expect(sql).toContain("'{loan,stage}'");
        expect(args[7]).toBe("Loan Finalization");
        expect(JSON.parse(args[2]).intentToProceed).toBe(true);
        expect(sql).toContain("(document->>'revision')::int=$5");
        return { rowCount: 1, rows: [{ document: { ...current, loan: { ...current.loan, stage: args[7] } } }] };
      });
    const result = await request("PUT /api/loans/:id/application", {
      section: "loan-details", value: { intentToProceed: true },
      generation: current.generation, revision: current.revision,
    }, current.loan.id);
    expect(result.statusCode).toBe(200);
    expect(result.body.loan.stage).toBe("Loan Finalization");
  });
  it("does not write on a complete Blend import and rejects stale requests", async () => {
    const current = applyBlendApplication(newSfOpportunity("blend-api-test", "123456790", "123456"), {
      borrowerCount: 1, random: deterministicRandom(1), now: new Date(),
    });
    db.query.mockResolvedValue({ rows: [{ document: current }] });
    const body = { action: "blend", borrowerCount: 1, confirmed: true, generation: current.generation, revision: current.revision };
    const result = await request("POST /api/loans/:id/application/demo", { ...body, sections: { "borrower-primary": { firstName: "Malicious replacement" } } }, current.loan.id);
    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual(current);
    expect(db.query).toHaveBeenCalledTimes(1);
    expect((await request("POST /api/loans/:id/application/demo", { ...body, revision: 99 }, current.loan.id)).statusCode).toBe(409);
  });
  it.each([1, 2] as const)("uses the original %i-borrower Salesforce count despite a conflicting import option", async count => {
    const current = withOriginationFee(newSfOpportunity("blend-count", "123456790", "123456", new Date(), count));
    db.query.mockResolvedValueOnce({ rows: [{ document: current }] })
      .mockImplementationOnce(async (_sql, args) => ({ rowCount: 1, rows: [{ document: JSON.parse(args[1]) }] }));
    const result = await request("POST /api/loans/:id/application/demo", {
      action: "blend", confirmed: true, generation: current.generation, revision: current.revision,
      borrowerCount: count === 1 ? 2 : 1,
    }, current.loan.id);
    expect(result.statusCode).toBe(200);
    expect(result.body.borrowers).toHaveLength(count);
    expect(result.body.loan.stage).toBe("Decisioning");
    expect(result.body.sections.income).toHaveLength(count);
    expect(result.body.sections.income.every((borrower: any) => borrower.incomeSources.length > 0)).toBe(true);
    expect(result.body.meta.baseline).toEqual(current.meta!.baseline);
  });
  it("does not confirm a Blend stage transition when the save conflicts", async () => {
    const current = withOriginationFee(newSfOpportunity("blend-conflict", "123456790", "123456"));
    db.query.mockResolvedValueOnce({ rows: [{ document: current }] })
      .mockResolvedValueOnce({ rowCount: 0, rows: [] });
    const result = await request("POST /api/loans/:id/application/demo", {
      action: "blend", confirmed: true, generation: current.generation, revision: current.revision,
    }, current.loan.id);
    expect(result.statusCode).toBe(409);
    expect(current.loan.stage).toBe("Customer Application");
    const saved = JSON.parse(db.query.mock.calls[1][1][1]);
    expect(saved.loan.stage).toBe("Decisioning");
    expect(saved.sections.income[0].incomeSources.length).toBeGreaterThan(0);
  });
  it.each([true, false])("captures a legacy baseline only during reset (existing CIF: %s)", async hasCif => {
    const current = document("legacy-reset-test");
    current.loan.cifNumber = hasCif ? "123456" : "";
    current.borrowers[0].name = "Avery Legacy";
    current.borrowers[1].name = "Jordan Legacy";
    current.sections["borrower-primary"] = { firstName: "Avery", lastName: "Legacy", ssn: "000-12-3456", address: "101 Example Lane" };
    current.sections["borrower-secondary"] = { firstName: "Jordan", lastName: "Legacy", phone: "(502) 555-0199" };
    let saved: any;
    db.query.mockImplementation(async (sql: string, args: any[]) => {
      if (sql.startsWith("SELECT document FROM")) return { rows: [{ document: structuredClone(current) }] };
      if (sql.includes(" AS cif")) return { rows: [{ cif: "999999" }] };
      if (sql.startsWith("UPDATE")) {
        saved = JSON.parse(args[1]);
        expect(args[0]).toBe("legacy-reset-test");
        expect(args.slice(2)).toEqual([0, 0]);
        expect(sql).toContain("(document->>'generation')::int=$3");
        expect(sql).toContain("(document->>'revision')::int=$4");
        return { rowCount: 1, rows: [{ document: saved }] };
      }
      return { rows: [] };
    });
    const result = await request("POST /api/loans/:id/application/demo", {
      action: "reset", borrowerCount: 1, confirmed: true, generation: 0, revision: 0,
    }, current.loan.id);
    expect(result.statusCode).toBe(200);
    expect(saved.meta.baseline).toBeDefined();
    expect(saved.meta.createdAt).toBe(current.meta!.createdAt);
    expect(saved.sections["borrower-primary"]).toMatchObject(current.sections["borrower-primary"]);
    expect(saved.sections["borrower-secondary"]).toMatchObject(current.sections["borrower-secondary"]);
    expect(saved.sections["borrower-primary"].dob).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(saved.borrowers).toHaveLength(2);
    expect(saved.loan.cifNumber).toMatch(/^\d{6}$/);
    if (hasCif) expect(saved.loan.cifNumber).toBe("123456");
    expect(db.query.mock.calls.some(([sql]) => sql.includes(" AS cif"))).toBe(!hasCif);
    expect(db.query.mock.calls.some(([sql]) => sql.includes("pg_advisory_xact_lock(784219)"))).toBe(true);
    expect(db.query.mock.calls.some(([sql]) => sql === "COMMIT")).toBe(true);
    expect(db.query.mock.calls.filter(([sql]) => sql.startsWith("UPDATE"))).toHaveLength(1);
    expect(db.release).toHaveBeenCalled();
  });
  it("rolls back a legacy reset if a newer version wins before the lock", async () => {
    const current = document("legacy-stale-test");
    db.query.mockImplementation(async (sql: string) => {
      if (sql.includes("FOR UPDATE")) return { rows: [{ document: { ...current, revision: 2 } }] };
      if (sql.startsWith("SELECT document FROM")) return { rows: [{ document: current }] };
      return { rows: [] };
    });
    const result = await request("POST /api/loans/:id/application/demo", {
      action: "reset", borrowerCount: 1, confirmed: true, generation: 0, revision: 0,
    }, current.loan.id);
    expect(result.statusCode).toBe(409);
    expect(db.query.mock.calls.some(([sql]) => sql === "ROLLBACK")).toBe(true);
    expect(db.query.mock.calls.some(([sql]) => sql.startsWith("UPDATE"))).toBe(false);
  });
  it("returns a clear database error rather than an empty successful list", async () => {
    db.query.mockRejectedValueOnce(new Error("offline"));
    expect((await request("GET /api/loans")).statusCode).toBe(503);
  });
});


it("replaces only collateral in one revision and rejects stale replacement", async () => {
  const current = withOriginationFee(newSfOpportunity("replacement", "123456790", "123456"));
  const checklist = `storage:loan-checklist-statuses:${current.loan.id}`;
  Object.assign(current.sections, { [checklist]: JSON.stringify({"Title Work":["complete"]}),
    "subject-property": { address1: "Old" }, "appraisal-split": true, "evaluation-2": { estimatedValue: "300" } });
  const property = {address1:"New",address2:"",city:"",county:"",zip:"",state:"",monthlyPropertyTaxes:"",monthlyInsurance:"",collateralOwnerId:"",collateralOwnerIds:[]};
  const body = { generation: current.generation, revision: current.revision, replacement: { property, evaluation: emptyEvaluation } };
  const route = "PUT /api/loans/:id/application/collateral";
  db.query.mockResolvedValueOnce({rows:[{document:current}]}).mockImplementationOnce(async (_sql, args) => ({rowCount:1,rows:[{document:JSON.parse(args[1])}]}));
  const result = await request(route, body, current.loan.id);
  expect(result.statusCode).toBe(200);
  expect(result.body.revision).toBe(current.revision+1);
  expect(result.body.sections).toMatchObject({[checklist]:current.sections[checklist],"subject-property":property,"appraisal-split":false,"evaluation-2":emptyEvaluation});
  expect(new Set(result.body.changeLog.map((row: {id:number}) => row.id)).size).toBe(result.body.changeLog.length);
  db.query.mockResolvedValueOnce({rows:[{document:result.body}]});
  expect((await request(route,body,current.loan.id)).statusCode).toBe(409);
  expect(db.query).toHaveBeenCalledTimes(3);
});
