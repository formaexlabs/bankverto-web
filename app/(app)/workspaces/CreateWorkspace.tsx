"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import ActionIcon from "@/app/components/ActionIcon";

export default function CreateWorkspace({
  onBusyChange,
  onCreated,
}: {
  onBusyChange?: (busy: boolean) => void;
  onCreated?: () => void;
} = {}) {
  const fieldId = useId();
  const errorId = useId();
  const router = useRouter();
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const trimmed = name.trim();
  const validationError =
    touched && trimmed.length < 2
      ? "Enter a practice or firm name (at least 2 characters)."
      : trimmed.length > 100
        ? "Practice name must be 100 characters or fewer."
        : "";
  const visibleError = error || validationError;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setTouched(true);
    if (trimmed.length < 2 || trimmed.length > 100) {
      return;
    }

    setLoading(true);
    onBusyChange?.(true);
    setError("");
    try {
      const r = await fetch("/api/ca/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || typeof data.workspaceId !== "string") {
        throw new Error(
          data.error ||
            "We could not confirm workspace creation. Check All workspaces before retrying to avoid a duplicate."
        );
      }
      document.cookie = `bankverto_ca_workspace=${encodeURIComponent(data.workspaceId)}; Path=/; SameSite=Lax; Secure`;
      onCreated?.();
      router.push(`/ca/clients?workspaceId=${encodeURIComponent(data.workspaceId)}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "We could not confirm workspace creation. Check All workspaces before retrying."
      );
      setLoading(false);
      onBusyChange?.(false);
    }
  }

  return (
    <form className="workspace-create ws-create-form" onSubmit={create} noValidate>
      <div className="ws-create-field">
        <label htmlFor={fieldId}>
          Practice or firm name
        </label>
        <input
          id={fieldId}
          type="text"
          className={`ws-create-input${visibleError ? " is-invalid" : ""}`}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError("");
          }}
          onBlur={() => setTouched(true)}
          placeholder="e.g. Sharma & Associates"
          required
          minLength={2}
          maxLength={100}
          aria-invalid={Boolean(visibleError)}
          aria-describedby={visibleError ? errorId : undefined}
          disabled={loading}
        />
        <span className="ws-create-hint">
          2–100 characters. You can rename your practice later in CA settings.
        </span>
      </div>

      {visibleError ? (
        <p id={errorId} className="status warn ws-create-error" role="alert">
          {visibleError}
        </p>
      ) : null}

      <button
        className="capsule-btn capsule-primary ws-create-submit"
        disabled={loading}
        aria-disabled={loading}
        type="submit"
      >
        {loading ? "Creating workspace…" : "Create CA workspace"}
        <ActionIcon name="external" />
      </button>
    </form>
  );
}
