interface Acknowledgement {
  success: boolean;
  operation_id?: string;
  message?: string;
}

export interface ReloadResult {
  status:
    | "pending"
    | "applying"
    | "applied"
    | "degraded"
    | "rejected"
    | "unknown";
  generation?: number;
  reason?: string;
  failed_projects?: number;
  failed_components?: number;
}

type Outcome =
  | ReloadResult
  | { status: "queued" | "timeout" | "queue_full" | "unacknowledged" };

/** Never retry a write: a lost reply does not mean the daemon missed it. */
export async function observeReload(
  submit: () => Promise<Acknowledgement>,
  query: (id: string) => Promise<ReloadResult>,
  timeoutMs = 15000,
  intervalMs = 350,
): Promise<Outcome> {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<Outcome>((resolve) => {
    timer = setTimeout(() => {
      stopped = true;
      resolve({ status: "timeout" });
    }, timeoutMs);
  });
  async function observe(): Promise<Outcome> {
    const ack = await submit();
    if (ack?.success !== true)
      return {
        status: ack?.message === "queue_full" ? "queue_full" : "unacknowledged",
      };
    if (ack.operation_id === undefined) return { status: "queued" };
    if (typeof ack.operation_id !== "string" || !ack.operation_id)
      return { status: "unknown" };
    while (!stopped) {
      const result = await query(ack.operation_id);
      switch (result?.status) {
        case "applied":
        case "degraded":
        case "rejected":
          return result;
        case "pending":
        case "applying":
          break;
        default:
          return { status: "unknown" };
      }
      if (!stopped)
        await new Promise<void>((resolve) => setTimeout(resolve, intervalMs));
    }
    return { status: "timeout" };
  }
  try {
    return await Promise.race([observe(), timeout]);
  } catch {
    return { status: "unknown" };
  } finally {
    stopped = true;
    clearTimeout(timer);
  }
}

function formatResultNumber(value: number | null | undefined): string {
  return typeof value === "number" ? String(value) : _("Unknown");
}

export function reloadNotice(result: Outcome) {
  switch (result.status) {
    case "applied":
      return {
        level: "info",
        text: _("Configuration saved and applied (generation %s).").format(
          formatResultNumber(result.generation),
        ),
      };
    case "degraded":
      return {
        level: "warning",
        text: _(
          "Configuration saved and partially applied. Failed projects: %s; failed components: %s.",
        ).format(
          formatResultNumber(result.failed_projects),
          formatResultNumber(result.failed_components),
        ),
      };
    case "rejected":
      return {
        level: "error",
        text: _(
          "Configuration saved but rejected (%s). The previous configuration remains active.",
        ).format(result.reason || _("Unknown")),
      };
    case "queued":
      return {
        level: "info",
        text: _(
          "Configuration saved. Reload queued; completion is not confirmed.",
        ),
      };
    case "timeout":
      return {
        level: "warning",
        text: _(
          "Configuration saved. Timed out waiting for the reload result.",
        ),
      };
    case "queue_full":
      return {
        level: "warning",
        text: _(
          "Configuration saved. The reload queue is full; try again later.",
        ),
      };
    default:
      return {
        level: "warning",
        text: _(
          "Configuration saved. The reload result could not be confirmed.",
        ),
      };
  }
}
