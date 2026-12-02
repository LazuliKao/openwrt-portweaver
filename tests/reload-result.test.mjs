import assert from "node:assert/strict";
import { observeReload } from "../utils/reload-result.ts";

const ack = (id) => async () => ({ success: true, operation_id: id });
assert.equal(
  (
    await observeReload(ack(undefined), async () => {
      throw Error();
    })
  ).status,
  "queued",
);
assert.equal(
  (
    await observeReload(
      async () => ({ success: false, message: "queue_full" }),
      async () => {
        throw Error();
      },
    )
  ).status,
  "queue_full",
);
let calls = 0;
const observed = await observeReload(
  ack("id"),
  async (id) => {
    assert.equal(id, "id");
    return ++calls === 1
      ? { status: "applying" }
      : { status: "degraded", failed_projects: 1 };
  },
  100,
  1,
);
assert.equal(observed.status, "degraded");
assert.equal(calls, 2);
assert.equal(
  (
    await observeReload(ack("id"), async () => {
      throw Error("disconnect");
    })
  ).status,
  "unknown",
);
let submits = 0;
assert.equal(
  (
    await observeReload(
      () => {
        submits++;
        return new Promise(() => {});
      },
      async () => ({ status: "applied" }),
      10,
    )
  ).status,
  "timeout",
);
assert.equal(submits, 1);
console.log("reload result compatibility, polling and timeout passed");
