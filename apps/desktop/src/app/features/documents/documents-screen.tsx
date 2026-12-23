import { create } from "@bufbuild/protobuf";
import {
  CivilDateSchema,
  CommandContextSchema,
  MoneySchema,
  PageRequestSchema,
} from "@tammy/connect-client/tammy/v1/common_pb.js";
import {
  type Document,
  DocumentAccountingFilter,
  DocumentCandidateSchema,
  DocumentStatus,
  GetDocumentRequestSchema,
  GetDocumentResponseSchema,
  IngestDocumentRequestSchema,
  IngestDocumentResponseSchema,
  ListDocumentsRequestSchema,
  ListDocumentsResponseSchema,
  SaveDocumentReviewRequestSchema,
  SaveDocumentReviewResponseSchema,
} from "@tammy/connect-client/tammy/v1/documents_pb.js";
import { type ChangeEvent, type FormEvent, useEffect, useMemo, useRef, useState } from "react";

import type { TammyConveyorModule } from "../../../conveyor/client";
import {
  DOCUMENT_PAYLOAD_TOO_LARGE,
  MAX_DOCUMENT_INGEST_REQUEST_BYTES,
  MAX_DOCUMENT_ORIGINAL_BYTES,
} from "../../../shared/document-limits";
import { createProtoMethodCodec } from "../../../shared/proto-ipc";
import { HorizontalScrollArea } from "../../components/horizontal-scroll-area";
import { Check, FileText, RefreshCw, Upload, X } from "../../components/icons";
import {
  WorkFilters,
  WorkHeading,
  WorkNotice,
  WorkSearch,
  WorkState,
} from "../../components/review-workspace";
import { Button } from "../../components/ui/button";
import type { AuthenticatedWorkspace } from "../setup/setup-screen";
import { extractNativePdfText } from "./pdf-text";
import {
  type PurchaseAccountingAPI,
  PurchaseAccountingPanel,
  type PurchaseAPI,
} from "./purchase-accounting-panel";
import { aud } from "./purchase-command-state";

const TOO_LARGE_MESSAGE = "Choose a PDF, PNG or JPEG no larger than 800 KB.";

function isPayloadTooLarge(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === DOCUMENT_PAYLOAD_TOO_LARGE
  );
}

const ingestCodec = createProtoMethodCodec({
  input: IngestDocumentRequestSchema,
  maximumRequestBytes: MAX_DOCUMENT_INGEST_REQUEST_BYTES,
  maximumResponseBytes: 2 * 1024 * 1024,
  output: IngestDocumentResponseSchema,
});
const listCodec = createProtoMethodCodec({
  input: ListDocumentsRequestSchema,
  maximumRequestBytes: 16_384,
  maximumResponseBytes: 4 * 1024 * 1024,
  output: ListDocumentsResponseSchema,
});
const reviewCodec = createProtoMethodCodec({
  input: SaveDocumentReviewRequestSchema,
  maximumRequestBytes: 32_768,
  maximumResponseBytes: 2 * 1024 * 1024,
  output: SaveDocumentReviewResponseSchema,
});
const getDocumentCodec = createProtoMethodCodec({
  input: GetDocumentRequestSchema,
  output: GetDocumentResponseSchema,
  maximumRequestBytes: 16_384,
  maximumResponseBytes: 2_097_152,
});

interface DocumentsScreenProps {
  readonly api: Pick<
    TammyConveyorModule<"documents">,
    "ingestDocument" | "listDocuments" | "getDocument" | "saveDocumentReview"
  >;
  readonly onDocumentsChanged?: () => Promise<void>;
  readonly purchaseApi?: PurchaseAPI;
  readonly accountingApi?: PurchaseAccountingAPI;
  readonly initialDocumentId?: string;
  readonly workspace: AuthenticatedWorkspace | undefined;
}

type DocumentState =
  | { readonly status: "loading" }
  | { readonly status: "unavailable" }
  | {
      readonly documents: readonly Document[];
      readonly nextCursor: string;
      readonly status: "ready";
    };

interface ReviewFields {
  readonly supplierName: string;
  readonly invoiceNumber: string;
  readonly date: string;
  readonly subtotal: string;
  readonly gst: string;
  readonly total: string;
}

export function DocumentsScreen({
  api,
  onDocumentsChanged,
  purchaseApi,
  accountingApi,
  initialDocumentId,
  workspace,
}: DocumentsScreenProps) {
  const [selectedID, setSelectedID] = useState(initialDocumentId ?? "");
  const [retainedSelection, setRetainedSelection] = useState<Document>();
  const [cursors, setCursors] = useState<readonly string[]>([""]);
  const [accountingFilter, setAccountingFilter] = useState<DocumentAccountingFilter>();
  const [statusFilter, setStatusFilter] = useState<DocumentStatus>();
  const [locating, setLocating] = useState(Boolean(initialDocumentId));
  const [selectionDismissed, setSelectionDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [refreshError, setRefreshError] = useState(false);
  const [query, setQuery] = useState("");
  const [statusChoice, setStatusChoice] = useState<"all" | "review" | "reviewed">("all");
  const input = useRef<HTMLInputElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const uploadActive = useRef(false);
  const rowButtons = useRef(new Map<string, HTMLButtonElement>());
  const organisationId = workspace?.organisationId ?? "";
  const userId = workspace?.userId ?? "";
  const sessionId = workspace?.sessionId ?? "";
  const listInput = useMemo(
    () =>
      listCodec.encodeRequest(
        create(ListDocumentsRequestSchema, {
          authentication: { actorUserId: userId, sessionId },
          organisationId,
          page: create(PageRequestSchema, { pageSize: 200, cursor: cursors.at(-1) || undefined }),
          ...(accountingFilter ? { accounting: accountingFilter } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
        }),
      ),
    [accountingFilter, cursors, organisationId, sessionId, statusFilter, userId],
  );
  const documentsQuery = api.listDocuments.useQuery({
    enabled: organisationId.length > 0,
    input: listInput,
    retry: false,
  });
  const selectedInput = useMemo(
    () =>
      getDocumentCodec.encodeRequest(
        create(GetDocumentRequestSchema, {
          authentication: { actorUserId: userId, sessionId },
          documentId: initialDocumentId ?? "",
        }),
      ),
    [initialDocumentId, sessionId, userId],
  );
  const selectedQuery = api.getDocument.useQuery({
    enabled: Boolean(initialDocumentId && organisationId),
    input: selectedInput,
    retry: false,
  });
  useEffect(() => {
    if (!initialDocumentId) {
      setLocating(false);
      return;
    }
    try {
      const retained = selectedQuery.data
        ? getDocumentCodec.decodeResponse(selectedQuery.data).document
        : undefined;
      if (retained?.id === initialDocumentId && retained.organisationId === organisationId) {
        setSelectedID(retained.id);
        setRetainedSelection(retained);
        setLocating(false);
        setSelectionDismissed(false);
      } else if (selectedQuery.isError) {
        setLocating(false);
        setError("This document could not be located in the current organisation.");
      }
    } catch {
      setLocating(false);
      setError("This document could not be located in the current organisation.");
    }
  }, [initialDocumentId, organisationId, selectedQuery.data, selectedQuery.isError]);
  const state = useMemo<DocumentState>(() => {
    if (!organisationId || documentsQuery.isError) return { status: "unavailable" };
    if (!documentsQuery.data) return { status: "loading" };
    try {
      const response = listCodec.decodeResponse(documentsQuery.data);
      return {
        documents: response.documents,
        nextCursor: response.page?.nextCursor ?? "",
        status: "ready",
      };
    } catch {
      return { status: "unavailable" };
    }
  }, [documentsQuery.data, documentsQuery.isError, organisationId]);
  const documents = state.status === "ready" ? state.documents : [];
  useEffect(() => {
    if (state.status !== "ready") return;
    const current = state.documents.find((item) => item.id === selectedID);
    if (current) {
      if (
        !retainedSelection ||
        retainedSelection.id !== current.id ||
        retainedSelection.organisationId !== current.organisationId ||
        current.version >= retainedSelection.version
      )
        setRetainedSelection(current);
      setLocating(false);
    } else if (locating) return;
    else if (!selectedID && !selectionDismissed) {
      const first = firstToReview(state.documents);
      if (!first) return;
      setSelectedID(first.id);
      setRetainedSelection(first);
    }
  }, [locating, retainedSelection, selectedID, selectionDismissed, state]);
  const effectiveSelectedID =
    selectedID ||
    (state.status === "ready" && !selectionDismissed
      ? firstToReview(state.documents)?.id
      : undefined);
  const currentSelection =
    state.status === "ready"
      ? state.documents.find((item) => item.id === effectiveSelectedID)
      : undefined;
  const retainedCurrent =
    retainedSelection &&
    effectiveSelectedID &&
    retainedSelection.id === effectiveSelectedID &&
    retainedSelection.organisationId === organisationId
      ? retainedSelection
      : undefined;
  const selected =
    currentSelection && (!retainedCurrent || currentSelection.version >= retainedCurrent.version)
      ? currentSelection
      : retainedCurrent;
  const reviewCount = documents.filter((item) => item.status !== DocumentStatus.REVIEWED).length;
  const visible = documents.filter((item) =>
    [item.sourceDisplayName, item.candidate?.supplierName, item.candidate?.invoiceNumber]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
  );
  const hasActiveFilters =
    statusFilter !== undefined || accountingFilter !== undefined || query.trim().length > 0;
  const refreshDocuments = async () => {
    const result = await documentsQuery.refetch();
    if (result.isError) throw new Error("document refresh failed");
    await onDocumentsChanged?.();
  };
  const refreshAfterSave = async () => {
    try {
      await refreshDocuments();
      setRefreshError(false);
    } catch {
      setRefreshError(true);
    }
  };
  const refresh = async () => {
    setRefreshError(false);
    try {
      await refreshDocuments();
    } catch {
      setRefreshError(true);
    }
  };

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !workspace?.organisationId || uploadActive.current) return;
    if (
      file.size < 1 ||
      file.size > MAX_DOCUMENT_ORIGINAL_BYTES ||
      !["application/pdf", "image/png", "image/jpeg"].includes(file.type)
    ) {
      setError(TOO_LARGE_MESSAGE);
      return;
    }
    uploadActive.current = true;
    setBusy(true);
    setError(undefined);
    let confirmed = false;
    try {
      const original = new Uint8Array(await file.arrayBuffer());
      const extractedText = file.type === "application/pdf" ? extractNativePdfText(original) : "";
      const response = ingestCodec.decodeResponse(
        await api.ingestDocument(
          ingestCodec.encodeRequest(
            create(IngestDocumentRequestSchema, {
              commandContext: create(CommandContextSchema, {
                authentication: { actorUserId: workspace.userId, sessionId: workspace.sessionId },
                idempotencyKey: uuidV7(),
              }),
              organisationId: workspace.organisationId,
              sourceDisplayName: file.name,
              mimeType: file.type,
              original,
              extractedText,
              candidate: inferCandidate(extractedText, file.name),
            }),
          ),
        ),
      );
      if (!response.document || response.document.organisationId !== workspace.organisationId)
        throw new Error("missing retained document");
      confirmed = true;
      const retained = response.document;
      setRetainedSelection(retained);
      setSelectedID(retained.id);
      setLocating(false);
      setSelectionDismissed(false);
      setCursors([""]);
      setAccountingFilter(undefined);
      setStatusFilter(undefined);
      setStatusChoice("all");
      setQuery("");
      void refreshAfterSave();
    } catch (caught) {
      if (!confirmed && isPayloadTooLarge(caught)) {
        setError(TOO_LARGE_MESSAGE);
      } else if (!confirmed) {
        setError("The document could not be retained. It has not left this device.");
      }
    } finally {
      uploadActive.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-[1120px] gap-6">
      <WorkHeading
        area="Documents"
        title="Documents"
        description="Keep each invoice and receipt, and check its details before you post it."
        action={
          <>
            <input
              ref={input}
              accept="application/pdf,image/png,image/jpeg"
              className="sr-only"
              aria-label="Choose local document"
              tabIndex={-1}
              onChange={upload}
              type="file"
            />
            <Button
              disabled={
                busy ||
                documentsQuery.isFetching ||
                state.status !== "ready" ||
                !workspace?.organisationId
              }
              onClick={() => input.current?.click()}
              type="button"
              variant={selected ? "outline" : "default"}
            >
              <Upload aria-hidden="true" className="size-4" />
              {busy ? "Retaining…" : "Upload document"}
            </Button>
          </>
        }
      />
      {error ? <WorkNotice>{error}</WorkNotice> : null}
      {refreshError ? (
        <WorkNotice>
          The last action was confirmed, but the latest document list could not be loaded. Refresh
          before continuing.
        </WorkNotice>
      ) : null}
      <section aria-label="Source documents" className="work-surface overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-border p-3">
          <WorkFilters
            label="Document status"
            value={statusChoice}
            onChange={(value) => {
              setStatusChoice(value);
              setStatusFilter(
                value === "review"
                  ? DocumentStatus.NEEDS_REVIEW
                  : value === "reviewed"
                    ? DocumentStatus.REVIEWED
                    : undefined,
              );
              setCursors([""]);
            }}
            options={[
              { value: "all", label: "All documents", count: documents.length },
              { value: "review", label: "Needs review", count: reviewCount },
              { value: "reviewed", label: "Reviewed", count: documents.length - reviewCount },
            ]}
          />
          <label className="block w-[180px] max-[700px]:w-full">
            <span className="sr-only">Accounting state</span>
            <select
              className="focus-ring h-11 w-full rounded-md border border-[var(--border-control)] bg-surface px-3 text-[13px]"
              value={accountingFilter ?? 0}
              onChange={(event) => {
                setAccountingFilter(Number(event.target.value) || undefined);
                setCursors([""]);
              }}
            >
              <option value={0}>All accounting states</option>
              <option value={DocumentAccountingFilter.UNPOSTED}>Not posted</option>
              <option value={DocumentAccountingFilter.POSTED}>Posted purchases</option>
              <option value={DocumentAccountingFilter.NEEDS_GST_REVIEW}>Needs GST review</option>
            </select>
          </label>
          <div className="ml-auto flex w-[270px] min-w-0 items-center gap-1 max-[700px]:w-full">
            <WorkSearch
              inputRef={searchInput}
              label="Search documents"
              value={query}
              onChange={setQuery}
            />
            <Button
              aria-label="Refresh documents"
              disabled={busy || documentsQuery.isFetching}
              onClick={() => void refresh()}
              type="button"
              variant="ghost"
            >
              <RefreshCw aria-hidden="true" className="size-4" />
            </Button>
          </div>
        </div>
        {state.status !== "ready" ? (
          <WorkState
            title={state.status === "loading" ? "Loading documents" : "Documents unavailable"}
            loading={state.status === "loading"}
            description={
              state.status === "loading"
                ? "Opening the source documents retained in this workspace."
                : "Your local documents could not be loaded. Try refreshing this view."
            }
            action={
              state.status === "unavailable" ? (
                <Button onClick={() => void refresh()} variant="outline">
                  Try again
                </Button>
              ) : undefined
            }
          />
        ) : visible.length === 0 ? (
          <WorkState
            title={
              documents.length || hasActiveFilters ? "No matching documents" : "No documents yet"
            }
            description={
              documents.length
                ? "Try a different name or status. Your retained documents are still here."
                : hasActiveFilters
                  ? "Try a different name or status, or clear filters to view all documents."
                  : "Upload an invoice or receipt to start. You check its details before anything is posted."
            }
          />
        ) : (
          <HorizontalScrollArea label="Scrollable retained documents">
            <table
              className="work-table document-index-table min-w-[650px] max-[900px]:min-w-[560px]"
              aria-label="Retained documents"
            >
              <thead>
                <tr>
                  <th>Document & supplier</th>
                  <th className="max-[900px]:hidden">Invoice</th>
                  <th>Date</th>
                  <th className="text-right">Total · AUD</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((document) => (
                  <tr
                    key={document.id}
                    className={
                      selected?.id === document.id ? "bg-forest-soft" : "hover:bg-background"
                    }
                  >
                    <td>
                      <button
                        ref={(node) => {
                          if (node) rowButtons.current.set(document.id, node);
                          else rowButtons.current.delete(document.id);
                        }}
                        aria-pressed={selected?.id === document.id}
                        className="focus-ring flex min-h-11 w-full items-center gap-3 rounded-lg text-left"
                        onClick={() => {
                          setSelectedID(document.id);
                          setRetainedSelection(document);
                          setLocating(false);
                          setSelectionDismissed(false);
                        }}
                        type="button"
                      >
                        <span
                          aria-hidden="true"
                          className="inline-flex h-6 w-10 shrink-0 items-center justify-center rounded-sm border border-border bg-muted font-mono text-[10px] font-medium"
                        >
                          {document.mimeType === "application/pdf"
                            ? "PDF"
                            : document.mimeType === "image/png"
                              ? "PNG"
                              : "JPEG"}
                        </span>
                        <span className="min-w-0">
                          <span className="block max-w-[260px] truncate font-semibold">
                            {document.sourceDisplayName}
                          </span>
                          <span className="block text-[12px] leading-5 text-muted-foreground">
                            {document.candidate?.supplierName || "Supplier to review"}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td className="whitespace-nowrap max-[900px]:hidden">
                      {document.candidate?.invoiceNumber || "—"}
                    </td>
                    <td className="whitespace-nowrap tabular-nums">
                      {formatDate(document.candidate?.documentDate)}
                    </td>
                    <td className="whitespace-nowrap text-right font-semibold tabular-nums">
                      {document.candidate?.total?.minorUnits
                        ? formatMoney(document.candidate.total.minorUnits)
                        : "—"}
                    </td>
                    <td>
                      <DocumentStatusLabel reviewed={document.status === DocumentStatus.REVIEWED} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </HorizontalScrollArea>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2 text-[12px] text-muted-foreground">
          <span>
            {state.status === "ready"
              ? `${visible.length} shown · ${documents.length} loaded (up to 200)`
              : "Local source documents"}{" "}
            · Files stay in this workspace
          </span>
          <div className="flex flex-wrap gap-2">
            <Button
              aria-label="Previous document page"
              className="min-h-11 text-[12px]"
              disabled={cursors.length < 2 || documentsQuery.isFetching}
              onClick={() => setCursors((current) => current.slice(0, -1))}
              type="button"
              variant="outline"
            >
              Previous
            </Button>
            <Button
              aria-label="Next document page"
              className="min-h-11 text-[12px]"
              disabled={state.status !== "ready" || !state.nextCursor || documentsQuery.isFetching}
              onClick={() => {
                if (state.status === "ready" && state.nextCursor)
                  setCursors((current) => [...current, state.nextCursor]);
              }}
              type="button"
              variant="outline"
            >
              Next
            </Button>
          </div>
        </div>
      </section>
      {locating ? (
        <p className="text-[14px] leading-6 text-muted-foreground" role="status">
          Locating selected document…
        </p>
      ) : null}
      <div className="grid min-w-0 content-start gap-4">
        <ReviewPanel
          key={
            selected
              ? `${selected.organisationId}:${selected.id}:${selected.version}`
              : "no-selection"
          }
          api={api}
          document={selected}
          empty={documents.length === 0}
          workspace={workspace}
          onClose={() => {
            const closedID = selected?.id;
            setSelectedID("");
            setSelectionDismissed(true);
            const row = closedID ? rowButtons.current.get(closedID) : undefined;
            if (row) row.focus();
            else searchInput.current?.focus();
          }}
          onSaved={(saved) => {
            setRetainedSelection(saved);
            setSelectedID(saved.id);
            void refreshAfterSave();
          }}
        />
        {selected && workspace?.organisationId && purchaseApi && accountingApi ? (
          <PurchaseAccountingPanel
            key={`${workspace.workspaceId}:${workspace.userId}:${workspace.sessionId}:${selected.id}`}
            api={purchaseApi}
            accountingApi={accountingApi}
            documentApi={api}
            document={selected}
            workspace={workspace}
            onChanged={refreshDocuments}
          />
        ) : null}
      </div>
    </div>
  );
}

// Open on the work: the first document that still needs a person, then the newest.
function firstToReview(documents: readonly Document[]) {
  return documents.find((item) => item.status !== DocumentStatus.REVIEWED) ?? documents[0];
}

function DocumentStatusLabel({ reviewed }: { readonly reviewed: boolean }) {
  return (
    <span className={`tm-chip ${reviewed ? "tm-chip-done" : "tm-chip-todo"}`}>
      {reviewed ? "Reviewed" : "Needs review"}
    </span>
  );
}

function ReviewPanel({
  api,
  document,
  empty,
  onSaved,
  onClose,
  workspace,
}: {
  readonly api: Pick<TammyConveyorModule<"documents">, "saveDocumentReview">;
  readonly document: Document | undefined;
  readonly empty: boolean;
  readonly onSaved: (document: Document) => void;
  readonly onClose: () => void;
  readonly workspace: AuthenticatedWorkspace | undefined;
}) {
  const initial = fieldsFor(document);
  const [fields, setFields] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const active = useRef(false);
  const attempt = useRef<{ signature: string; key: string } | undefined>(undefined);
  const reviewed = document?.status === DocumentStatus.REVIEWED;
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!workspace || !document || active.current || reviewed) return;
    active.current = true;
    setSaving(true);
    setError(undefined);
    const signature = JSON.stringify([document.id, document.version.toString(), fields]);
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: uuidV7() };
    try {
      const response = reviewCodec.decodeResponse(
        await api.saveDocumentReview(
          reviewCodec.encodeRequest(
            create(SaveDocumentReviewRequestSchema, {
              commandContext: create(CommandContextSchema, {
                authentication: { actorUserId: workspace.userId, sessionId: workspace.sessionId },
                idempotencyKey: attempt.current.key,
              }),
              documentId: document.id,
              expectedVersion: document.version,
              candidate: candidateFromFields(fields),
            }),
          ),
        ),
      );
      if (
        !response.document ||
        response.document.id !== document.id ||
        response.document.status !== DocumentStatus.REVIEWED
      )
        throw new Error("review failed");
      attempt.current = undefined;
      onSaved(response.document);
    } catch {
      setError(
        "The review could not be saved. Your changes are still here. Try again, or refresh the document list if it changed elsewhere.",
      );
    } finally {
      active.current = false;
      setSaving(false);
    }
  };
  if (!document)
    return empty ? null : (
      <WorkState
        title="No document selected"
        description="Choose a document above to check its details and post it."
      />
    );
  return (
    <section aria-label="Document review" className="work-surface overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <h2 className="break-words text-[14px] font-semibold leading-5">
            {document.sourceDisplayName}
          </h2>
          <p className="mt-1 text-[12px] leading-4 text-muted-foreground">
            {reviewed ? "Retained evidence" : "Review document"} ·{" "}
            {formatBytes(document.byteLength)} · retained locally
          </p>
        </div>
        <Button
          aria-label="Close review"
          disabled={saving}
          onClick={onClose}
          type="button"
          variant="ghost"
        >
          <X aria-hidden="true" className="size-4" />
        </Button>
      </div>
      <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(320px,1fr)] max-[1050px]:grid-cols-1">
        <div className="min-w-0 border-r border-border bg-background p-4 max-[1050px]:border-b max-[1050px]:border-r-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[14px] font-semibold">Extracted source text</h3>
            <span className="text-[12px] text-muted-foreground">
              {document.mimeType === "application/pdf" ? "Native PDF text" : "Image · manual entry"}
            </span>
          </div>
          <HorizontalScrollArea
            label="Retained source text"
            className="max-h-[420px] min-h-48 overflow-y-auto rounded-xl border border-border bg-surface p-4"
          >
            <pre className="whitespace-pre-wrap break-words font-sans text-[13px] leading-6 text-foreground">
              {document.extractedText ||
                "No native text was found. Enter the details from the source image manually."}
            </pre>
          </HorizontalScrollArea>
          <p className="mt-3 text-[12px] leading-5 text-muted-foreground">
            This is retained text, not an original-file preview. Check the source file when
            confirming details.
          </p>
        </div>
        <form className="grid min-w-0 content-start gap-3 p-4" onSubmit={save}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[14px] font-semibold">
              {reviewed ? "Reviewed details" : "Check the details"}
            </h3>
            <DocumentStatusLabel reviewed={reviewed} />
          </div>
          <p className="text-[12px] leading-5 text-muted-foreground">
            {reviewed
              ? "Your review is saved. No accounting entries were posted by this action."
              : "Suggestions need your confirmation. Saving a review does not post accounting entries."}
          </p>
          <Field
            label="Supplier"
            onChange={(value) => setFields({ ...fields, supplierName: value })}
            value={fields.supplierName}
            readOnly={reviewed || saving}
          />
          <div className="grid grid-cols-2 gap-3 max-[450px]:grid-cols-1">
            <Field
              label="Invoice number"
              onChange={(value) => setFields({ ...fields, invoiceNumber: value })}
              value={fields.invoiceNumber}
              readOnly={reviewed || saving}
            />
            <Field
              label="Date"
              type="date"
              onChange={(value) => setFields({ ...fields, date: value })}
              value={fields.date}
              readOnly={reviewed || saving}
            />
          </div>
          <div className="grid grid-cols-3 gap-3 max-[450px]:grid-cols-1">
            {(
              [
                ["Subtotal", "subtotal"],
                ["GST", "gst"],
                ["Total", "total"],
              ] as const
            ).map(([label, key]) => (
              <Field
                key={key}
                label={label}
                type="number"
                onChange={(value) => setFields({ ...fields, [key]: value })}
                value={fields[key]}
                readOnly={reviewed || saving}
              />
            ))}
          </div>
          {error ? <WorkNotice>{error}</WorkNotice> : null}
          <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <Button disabled={saving || reviewed} type="submit">
              {saving ? "Saving…" : reviewed ? "Review saved" : "Save review"}
            </Button>
            {!reviewed ? (
              <Button
                disabled={saving}
                onClick={() => {
                  setFields(initial);
                  setError(undefined);
                }}
                type="button"
                variant="ghost"
              >
                Cancel changes
              </Button>
            ) : null}
          </div>
        </form>
      </div>
    </section>
  );
}

function Field({
  label,
  onChange,
  type = "text",
  value,
  readOnly,
}: {
  readonly label: string;
  readonly onChange: (value: string) => void;
  readonly type?: string;
  readonly value: string;
  readonly readOnly: boolean;
}) {
  return (
    <label className="grid gap-1.5 text-[12px] font-semibold">
      {label}
      <input
        className={`focus-ring h-11 min-w-0 w-full rounded-md border border-[var(--border-control)] bg-surface px-3 text-[14px] font-normal read-only:bg-background ${type === "number" ? "tabular-nums" : ""}`}
        min={type === "number" ? "0" : undefined}
        step={type === "number" ? "0.01" : undefined}
        onChange={(event) => onChange(event.target.value)}
        readOnly={readOnly}
        type={type}
        value={value}
      />
    </label>
  );
}

function inferCandidate(text: string, fileName: string) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const supplierName =
    lines.find((line) => !/^(tax\s+)?invoice\b/i.test(line))?.slice(0, 256) ??
    fileName.replace(/\.[^.]+$/, "").slice(0, 256);
  const invoiceNumber =
    text
      .match(/invoice(?:\s+(?:number|no\.?))?\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{2,})/i)?.[1]
      ?.slice(0, 128) ?? "";
  const dateMatch = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/);
  const subtotal = labelledAmount(text, "subtotal");
  const gst = labelledAmount(text, "gst");
  const total = labelledAmount(text, "total");
  return create(DocumentCandidateSchema, {
    supplierName,
    invoiceNumber,
    ...(dateMatch
      ? {
          documentDate: create(CivilDateSchema, {
            year: Number(dateMatch[3]),
            month: Number(dateMatch[2]),
            day: Number(dateMatch[1]),
          }),
        }
      : {}),
    subtotal: create(MoneySchema, { currencyCode: "AUD", minorUnits: subtotal }),
    gst: create(MoneySchema, { currencyCode: "AUD", minorUnits: gst }),
    total: create(MoneySchema, { currencyCode: "AUD", minorUnits: total }),
  });
}

function labelledAmount(text: string, label: string): bigint {
  const match = text.match(
    new RegExp(`\\b${label}\\b[^$\\d]{0,16}\\$?\\s*([0-9][0-9,]*(?:\\.[0-9]{1,2})?)`, "i"),
  );
  return decimalToMinor(match?.[1] ?? "0");
}

function decimalToMinor(value: string): bigint {
  const normalized = value.replace(/,/g, "").trim();
  if (!/^\d+(?:\.\d{0,2})?$/.test(normalized)) return 0n;
  const [whole = "0", fraction = ""] = normalized.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

function candidateFromFields(fields: ReviewFields) {
  const parts = fields.date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return create(DocumentCandidateSchema, {
    supplierName: fields.supplierName.trim(),
    invoiceNumber: fields.invoiceNumber.trim(),
    ...(parts
      ? {
          documentDate: create(CivilDateSchema, {
            year: Number(parts[1]),
            month: Number(parts[2]),
            day: Number(parts[3]),
          }),
        }
      : {}),
    subtotal: create(MoneySchema, {
      currencyCode: "AUD",
      minorUnits: decimalToMinor(fields.subtotal),
    }),
    gst: create(MoneySchema, { currencyCode: "AUD", minorUnits: decimalToMinor(fields.gst) }),
    total: create(MoneySchema, { currencyCode: "AUD", minorUnits: decimalToMinor(fields.total) }),
  });
}

function fieldsFor(document: Document | undefined): ReviewFields {
  const candidate = document?.candidate;
  return {
    supplierName: candidate?.supplierName ?? "",
    invoiceNumber: candidate?.invoiceNumber ?? "",
    date: candidate?.documentDate
      ? `${candidate.documentDate.year.toString().padStart(4, "0")}-${candidate.documentDate.month.toString().padStart(2, "0")}-${candidate.documentDate.day.toString().padStart(2, "0")}`
      : "",
    subtotal: minorToDecimal(candidate?.subtotal?.minorUnits),
    gst: minorToDecimal(candidate?.gst?.minorUnits),
    total: minorToDecimal(candidate?.total?.minorUnits),
  };
}

function minorToDecimal(value: bigint | undefined): string {
  return `${((value ?? 0n) / 100n).toString()}.${((value ?? 0n) % 100n).toString().padStart(2, "0")}`;
}
function formatMoney(value: bigint | undefined): string {
  return aud(value);
}
function formatBytes(value: bigint): string {
  return value < 1024n ? `${value} B` : `${(Number(value) / 1024).toFixed(1)} KB`;
}
function formatDate(
  value: { readonly year: number; readonly month: number; readonly day: number } | undefined,
): string {
  return value
    ? `${value.day.toString().padStart(2, "0")}/${value.month.toString().padStart(2, "0")}/${value.year}`
    : "Date not detected";
}

function uuidV7(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let milliseconds = Date.now();
  for (let index = 5; index >= 0; index -= 1) {
    bytes[index] = milliseconds & 0xff;
    milliseconds = Math.floor(milliseconds / 256);
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
