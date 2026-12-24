import { create } from "@bufbuild/protobuf";
import {
  SecretInputSchema,
  TotpCodeInputSchema,
} from "@tammy/connect-client/tammy/v1/common_pb.js";
import {
  ConfirmTOTPRequestSchema,
  ConfirmTOTPResponseSchema,
  EnrolTOTPRequestSchema,
  EnrolTOTPResponseSchema,
  FactorState,
  GetCurrentUserRequestSchema,
  GetCurrentUserResponseSchema,
} from "@tammy/connect-client/tammy/v1/identity_pb.js";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";

import type { TammyConveyorModule } from "../../../conveyor/client";
import { createProtoMethodCodec } from "../../../shared/proto-ipc";
import { LoaderCircle, ShieldCheck } from "../../components/icons";
import { Button } from "../../components/ui/button";
import type { AuthenticatedWorkspace } from "../setup/setup-screen";
import {
  authentication,
  fieldClassName,
  isUuidV7,
  uuidV7,
  validTimestamp,
} from "./sbr-form-support";

const enrolCodec = createProtoMethodCodec({
  input: EnrolTOTPRequestSchema,
  maximumRequestBytes: 8_192,
  maximumResponseBytes: 8_192,
  output: EnrolTOTPResponseSchema,
});
const confirmCodec = createProtoMethodCodec({
  input: ConfirmTOTPRequestSchema,
  maximumRequestBytes: 8_192,
  maximumResponseBytes: 8_192,
  output: ConfirmTOTPResponseSchema,
});
const currentUserCodec = createProtoMethodCodec({
  input: GetCurrentUserRequestSchema,
  maximumRequestBytes: 8_192,
  maximumResponseBytes: 8_192,
  output: GetCurrentUserResponseSchema,
});

interface PrincipalSnapshot {
  readonly generation: number;
  readonly key: string;
  readonly userId: string;
}

export function TotpSetup({
  api,
  onEnabled,
  workspace,
}: {
  readonly api: Pick<
    TammyConveyorModule<"organisation">,
    "confirmTotp" | "enrolTotp" | "getCurrentUser"
  >;
  readonly onEnabled: () => void;
  readonly workspace: AuthenticatedWorkspace & { readonly userFactorState?: FactorState };
}) {
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [pending, setPending] = useState<{
    factorId: string;
    material: string;
    principalKey: string;
  }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [factorState, setFactorState] = useState(workspace.userFactorState);
  const [outcomeLocked, setOutcomeLocked] = useState(false);
  const materialBytes = useRef<Uint8Array | undefined>(undefined);
  const inFlight = useRef(false);
  const refreshInFlight = useRef(false);
  const mounted = useRef(true);
  const { sessionId, userId } = workspace;
  const principalKey = `${userId}\u0000${sessionId}`;
  const currentUserInput = useMemo(
    () =>
      currentUserCodec.encodeRequest(
        create(GetCurrentUserRequestSchema, {
          authentication: authentication({ sessionId, userId }),
        }),
      ),
    [sessionId, userId],
  );
  const currentUserQuery = api.getCurrentUser.useQuery({
    enabled: false,
    input: currentUserInput,
    retry: false,
  });
  const factorPrincipal = useRef(principalKey);
  const principalGeneration = useRef(0);
  const mutationOperation = useRef(0);
  const refreshOperation = useRef(0);
  if (factorPrincipal.current !== principalKey) {
    factorPrincipal.current = principalKey;
    principalGeneration.current += 1;
    mutationOperation.current += 1;
    refreshOperation.current += 1;
  }

  const capturePrincipal = (): PrincipalSnapshot => ({
    generation: principalGeneration.current,
    key: principalKey,
    userId: workspace.userId,
  });
  const isCurrentPrincipal = (principal: PrincipalSnapshot) =>
    mounted.current &&
    factorPrincipal.current === principal.key &&
    principalGeneration.current === principal.generation;
  const isCurrentMutation = (principal: PrincipalSnapshot, operation: number) =>
    isCurrentPrincipal(principal) && mutationOperation.current === operation;
  const visiblePending = pending?.principalKey === principalKey ? pending : undefined;

  const clearProvisioning = () => {
    materialBytes.current?.fill(0);
    materialBytes.current = undefined;
    setPending(undefined);
    setCode("");
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      materialBytes.current?.fill(0);
      materialBytes.current = undefined;
    };
  }, []);
  useEffect(() => {
    factorPrincipal.current = principalKey;
    mutationOperation.current += 1;
    refreshOperation.current += 1;
    inFlight.current = false;
    refreshInFlight.current = false;
    materialBytes.current?.fill(0);
    materialBytes.current = undefined;
    setPassword("");
    setPending(undefined);
    setCode("");
    setBusy(false);
    setFactorState(workspace.userFactorState);
    setOutcomeLocked(false);
    setError(undefined);
  }, [principalKey, workspace.userFactorState]);

  const refreshFactorFor = async (principal: PrincipalSnapshot) => {
    if (!isCurrentPrincipal(principal) || refreshInFlight.current) return;
    const operation = refreshOperation.current + 1;
    refreshOperation.current = operation;
    refreshInFlight.current = true;
    try {
      await api.getCurrentUser.invalidate(currentUserInput);
      const refreshed = await currentUserQuery.refetch();
      if (refreshed.error || !refreshed.data) throw new Error("current user unavailable");
      const response = currentUserCodec.decodeResponse(refreshed.data);
      if (!isCurrentPrincipal(principal) || refreshOperation.current !== operation) return;
      const state = response.user?.factorState;
      if (
        !response.user ||
        response.user.id !== principal.userId ||
        (state !== undefined &&
          state !== FactorState.PENDING_CONFIRMATION &&
          state !== FactorState.ENABLED &&
          state !== FactorState.DISABLED)
      )
        throw new Error("invalid current user");
      setFactorState(state);
      setOutcomeLocked(false);
      if (state === FactorState.ENABLED) {
        onEnabled();
      } else if (state === FactorState.PENDING_CONFIRMATION) {
        setError("A pending setup was found. Restart setup to invalidate it and create a new key.");
      } else {
        setError("No pending setup was found. You can begin setup again.");
      }
    } catch {
      if (isCurrentPrincipal(principal) && refreshOperation.current === operation) {
        setOutcomeLocked(true);
        setError("Security status is unavailable. Refresh security status before retrying.");
      }
    } finally {
      if (refreshOperation.current === operation) refreshInFlight.current = false;
    }
  };
  const refreshFactor = () => refreshFactorFor(capturePrincipal());

  const enrol = async (event: FormEvent) => {
    event.preventDefault();
    if (inFlight.current || outcomeLocked) return;
    const principal = capturePrincipal();
    const operation = mutationOperation.current + 1;
    mutationOperation.current = operation;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const passwordBytes = new TextEncoder().encode(password);
      const request = create(EnrolTOTPRequestSchema, {
        commandContext: { authentication: authentication(workspace), idempotencyKey: uuidV7() },
        currentPassword: create(SecretInputSchema, { utf8: passwordBytes }),
        restartPending: factorState === FactorState.PENDING_CONFIRMATION,
      });
      setPassword("");
      const frame = enrolCodec.encodeRequest(request);
      const response = await (async () => {
        try {
          const responseFrame = await api.enrolTotp(frame);
          try {
            return enrolCodec.decodeResponse(responseFrame);
          } finally {
            responseFrame.fill(0);
          }
        } finally {
          frame.fill(0);
          passwordBytes.fill(0);
          request.currentPassword?.utf8.fill(0);
        }
      })();
      const responseSecret = response.provisioningSecret?.utf8;
      try {
        if (!isCurrentMutation(principal, operation)) return;
        if (
          !response.factor ||
          !isUuidV7(response.factor.id) ||
          response.factor.userId !== principal.userId ||
          response.factor.version < 1n ||
          response.factor.state !== FactorState.PENDING_CONFIRMATION ||
          !validTimestamp(response.factor.createdAt) ||
          !responseSecret?.length
        )
          throw new Error("invalid enrolment response");
        const bytes = new Uint8Array(responseSecret);
        const material = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        if (!/^[A-Z2-7]{32}$/.test(material)) throw new Error("invalid provisioning secret");
        if (!isCurrentMutation(principal, operation)) {
          bytes.fill(0);
          return;
        }
        materialBytes.current = bytes;
        setPending({ factorId: response.factor.id, material, principalKey: principal.key });
      } finally {
        responseSecret?.fill(0);
      }
    } catch {
      if (isCurrentMutation(principal, operation)) {
        clearProvisioning();
        setOutcomeLocked(true);
        setError("TOTP setup outcome is unknown. Refresh security status before retrying.");
        await refreshFactorFor(principal);
      }
    } finally {
      if (mutationOperation.current === operation) {
        inFlight.current = false;
        if (isCurrentPrincipal(principal)) setBusy(false);
      }
    }
  };

  const confirm = async (event: FormEvent) => {
    event.preventDefault();
    if (inFlight.current || outcomeLocked || !visiblePending || !/^\d{6}$/.test(code)) return;
    const principal = capturePrincipal();
    const operation = mutationOperation.current + 1;
    mutationOperation.current = operation;
    const confirmingFactor = visiblePending.factorId;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const request = create(ConfirmTOTPRequestSchema, {
        authentication: authentication(workspace),
        factorId: confirmingFactor,
        code: create(TotpCodeInputSchema, { value: code }),
      });
      setCode("");
      const frame = confirmCodec.encodeRequest(request);
      const response = await (async () => {
        try {
          return confirmCodec.decodeResponse(await api.confirmTotp(frame));
        } finally {
          frame.fill(0);
        }
      })();
      if (!isCurrentMutation(principal, operation)) return;
      if (
        !response.factor ||
        !isUuidV7(response.factor.id) ||
        response.factor.id !== confirmingFactor ||
        response.factor.userId !== principal.userId ||
        response.factor.version < 1n ||
        response.factor.state !== FactorState.ENABLED ||
        !validTimestamp(response.factor.createdAt)
      )
        throw new Error("invalid confirmation response");
      clearProvisioning();
      onEnabled();
    } catch {
      if (isCurrentMutation(principal, operation)) {
        clearProvisioning();
        setCode("");
        setOutcomeLocked(true);
        setError("Confirmation outcome is unknown. Refresh security status before retrying.");
        await refreshFactorFor(principal);
      }
    } finally {
      if (mutationOperation.current === operation) {
        inFlight.current = false;
        if (isCurrentPrincipal(principal)) setBusy(false);
      }
    }
  };

  return (
    <section aria-labelledby="totp-setup-heading" className="work-surface p-5">
      <div className="flex items-start gap-3">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 text-forest" />
        <div className="min-w-0 flex-1">
          <h2 id="totp-setup-heading" className="text-[16px] font-semibold">
            Set up a security code
          </h2>
          <p className="mt-2 text-[14px] leading-6 text-muted-foreground">
            Protected actions require a fresh six-digit code and the appropriate role.
          </p>
          {!visiblePending ? (
            <form
              className="mt-4 grid max-w-[420px] gap-4 rounded-xl border border-border bg-background p-4"
              onSubmit={enrol}
            >
              <label className="grid gap-2 text-[13px] font-medium">
                Current account password
                <input
                  autoComplete="current-password"
                  className={fieldClassName}
                  maxLength={1024}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  type="password"
                  value={password}
                />
              </label>
              <Button className="h-11 w-fit text-[13px]" disabled={busy} type="submit">
                {busy ? (
                  <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
                ) : null}
                {factorState === FactorState.PENDING_CONFIRMATION
                  ? "Restart TOTP setup"
                  : "Begin TOTP setup"}
              </Button>
            </form>
          ) : (
            <form
              className="mt-4 grid max-w-[520px] gap-4 rounded-xl border border-border bg-background p-4"
              onSubmit={confirm}
            >
              <div className="grid gap-2 rounded-xl border border-warning-border bg-warning-soft p-4">
                <p className="text-[12px] font-semibold">Provisioning material — shown once</p>
                <code
                  className="block break-all text-[13px]"
                  data-testid="totp-provisioning-material"
                >
                  {visiblePending.material}
                </code>
              </div>
              <label className="grid max-w-[220px] gap-2 text-[13px] font-medium">
                Six-digit code
                <input
                  autoComplete="one-time-code"
                  className={fieldClassName}
                  inputMode="numeric"
                  maxLength={6}
                  onChange={(event) => setCode(event.target.value)}
                  pattern="[0-9]{6}"
                  required
                  value={code}
                />
              </label>
              <Button className="h-11 w-fit text-[13px]" disabled={busy} type="submit">
                Confirm security code
              </Button>
            </form>
          )}
          <p className={error ? "mt-3 text-[12px] text-destructive" : "sr-only"} role="alert">
            {error ?? ""}
          </p>
          {outcomeLocked ? (
            <Button
              className="mt-3 h-11 w-fit text-[13px]"
              disabled={busy}
              onClick={refreshFactor}
              type="button"
              variant="outline"
            >
              Refresh security status
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
