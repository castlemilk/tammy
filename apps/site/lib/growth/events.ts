/**
 * Privacy-first event contract. This module never sends network requests.
 * Transport must be explicitly injected AFTER policy/consent approval.
 * Do not add autocapture, form values, monetary amounts, ABNs, URLs or PDFs.
 */
export const EVENT_NAMES = Object.freeze([
  "tool_started", "tool_completed", "tool_error",
  "export_started", "export_completed", "export_failed",
  "save_offer_shown", "save_offer_selected",
  "accounting_interest_opened",
] as const);
export const TOOL_IDS = Object.freeze([
  "invoice", "quote", "gst", "abn", "due_date", "margin",
  "break_even", "runway", "cash_forecast", "receipts",
] as const);
export const PAGE_KEYS = Object.freeze([
  "home", "tools_index", "tool_detail", "blog_post", "guide", "accounting_info",
] as const);
export const OUTCOMES = Object.freeze([
  "success", "invalid_input", "export_error", "unavailable", "unknown",
] as const);

export type EventName = typeof EVENT_NAMES[number];
export type ToolId = typeof TOOL_IDS[number];
export type PageKey = typeof PAGE_KEYS[number];
export type Outcome = typeof OUTCOMES[number];

export interface GrowthEvent {
  readonly version: 1;
  readonly event: EventName;
  readonly tool_id: ToolId;
  readonly page_key: PageKey;
  readonly outcome: Outcome;
  readonly consent_state: "allowed";
}
const keys = new Set(["version", "event", "tool_id", "page_key", "outcome", "consent_state"]);
const contains = <T extends string>(items: readonly T[], item: unknown): item is T =>
  typeof item === "string" && items.includes(item as T);

export function validateGrowthEvent(value: unknown): GrowthEvent {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype) {
    throw new Error("Analytics event must be a plain object");
  }
  const names = Reflect.ownKeys(value);
  if (names.length !== keys.size || names.some((key) =>
    typeof key !== "string" || !keys.has(key) || !Object.prototype.propertyIsEnumerable.call(value, key)
  )) {
    throw new Error("Analytics event contains forbidden or missing fields");
  }
  // Never re-read caller-provided properties after validation.
  const { version, event, tool_id, page_key, outcome, consent_state } = value as Record<string, unknown>;
  if (version !== 1 || consent_state !== "allowed" ||
    !contains(EVENT_NAMES, event) || !contains(TOOL_IDS, tool_id) ||
    !contains(PAGE_KEYS, page_key) || !contains(OUTCOMES, outcome)) {
    throw new Error("Analytics event contains unknown or unconsented values");
  }
  return Object.freeze({ version, event, tool_id, page_key, outcome, consent_state });
}

export interface GrowthReporter {
  readonly begin: (tool: ToolId) => boolean;
  readonly complete: (tool: ToolId) => boolean;
  readonly exportStarted: (tool: ToolId) => boolean;
  readonly exportCompleted: (tool: ToolId) => boolean;
  readonly exportFailed: (tool: ToolId) => boolean;
  /** Retire this reporter on opt-out; a new consent period needs a new reporter. */
  readonly revoke: () => void;
  readonly resetAttempt: (tool: ToolId) => void;
}
type Consent = "allowed" | "denied" | "unknown";

/**
 * No default transport, persistent ID or fingerprint. Events can be tested with
 * injected collectors, but nothing is sent from the production website until
 * an approved consent gate and transport are explicitly wired.
 */
export function createGrowthReporter({
  getConsent,
  publish,
  pageKey = "tool_detail",
}: {
  readonly getConsent: () => Consent;
  readonly publish?: (event: GrowthEvent) => void;
  readonly pageKey?: PageKey;
}): GrowthReporter {
  const started = new Set<ToolId>();
  const completed = new Set<ToolId>();
  const exporting = new Set<ToolId>();
  let state: "pending" | "active" | "revoked" = "pending";

  function revoke() {
    state = "revoked";
    started.clear();
    completed.clear();
    exporting.clear();
  }

  function readConsent(): Consent {
    try {
      const consent = getConsent();
      return state === "revoked" ? "denied" : consent;
    } catch {
      return "unknown";
    }
  }

  function dispatch(name: EventName, tool: ToolId, outcome: Outcome, eligible: boolean) {
    if (!publish || state === "revoked") return false;
    // Check even duplicate actions: this may be the only observed opt-out.
    if (readConsent() !== "allowed") {
      if (state === "active") revoke();
      return false;
    }
    if (!eligible) return false;
    state = "active";
    const event = validateGrowthEvent({
      version: 1, event: name, tool_id: tool,
      page_key: pageKey, outcome, consent_state: "allowed",
    });
    publish(event);
    return true;
  }
  return {
    revoke,
    begin(tool) {
      if (!dispatch("tool_started", tool, "success", !started.has(tool))) return false;
      started.add(tool);
      return true;
    },
    complete(tool) {
      const eligible = started.has(tool) && !completed.has(tool);
      if (!dispatch("tool_completed", tool, "success", eligible)) return false;
      completed.add(tool);
      return true;
    },
    exportStarted(tool) {
      const eligible = started.has(tool) && !exporting.has(tool);
      if (!dispatch("export_started", tool, "success", eligible)) return false;
      exporting.add(tool);
      return true;
    },
    exportCompleted(tool) {
      if (!dispatch("export_completed", tool, "success", exporting.has(tool))) return false;
      exporting.delete(tool);
      return true;
    },
    exportFailed(tool) {
      if (!dispatch("export_failed", tool, "export_error", exporting.has(tool))) return false;
      exporting.delete(tool);
      return true;
    },
    resetAttempt(tool) {
      started.delete(tool);
      completed.delete(tool);
      exporting.delete(tool);
    },
  };
}
