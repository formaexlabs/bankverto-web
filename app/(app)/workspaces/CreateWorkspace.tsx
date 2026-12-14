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
    <form className="workspace-create" onSubmit={create} noValidate style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label htmlFor={fieldId} style={{ fontSize: 14, fontWeight: 600, color: "var(--color-ink)" }}>
          Practice or firm name
        </label>
        <input
          id={fieldId}
          type="text"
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
          style={{
            width: "100%",
            minHeight: 44,
            padding: "10px 14px",
            fontSize: 16,
            borderRadius: "var(--radius-input)",
            border: visibleError ? "1.5px solid var(--color-danger)" : "var(--border-strong)",
            background: "#ffffff",
            color: "var(--color-ink)",
          }}
        />
        <span style={{ fontSize: 12, color: "var(--color-muted)" }}>
          2–100 characters. You can rename your practice later in CA settings.
        </span>
      </div>

      {visibleError ? (
        <p
          id={errorId}
          className="status warn"
          role="alert"
          style={{ margin: 0, fontSize: 13, color: "var(--color-danger)", fontWeight: 500 }}
        >
          {visibleError}
        </p>
      ) : null}

      <button
        className="capsule-btn capsule-primary"
        disabled={loading}
        aria-disabled={loading}
        type="submit"
        style={{ minHeight: 44, alignSelf: "flex-start", gap: 8 }}
      >
        {loading ? "Creating workspace…" : "Create CA workspace"}
        <ActionIcon name="external" />
      </button>
    </form>
  );
}
