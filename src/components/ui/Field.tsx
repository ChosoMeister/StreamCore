import { useId, type ComponentProps, type ReactNode } from "react";
import { twMerge } from "tailwind-merge";

type ControlProps = {
  id: string;
  className: string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
};

type FieldProps = {
  id?: string;
  label: string;
  hint?: string;
  error?: string;
  className?: string;
  controlClassName?: string;
};

export function Field({
  id: explicitId, label, hint, error, className, controlClassName, children,
}: FieldProps & { children: (props: ControlProps) => ReactNode }) {
  const generatedId = useId();
  const id = explicitId ?? generatedId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className={twMerge("min-w-0 space-y-2", className)}>
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      {children({
        id,
        className: twMerge(
          "min-h-11 w-full rounded-xl border border-[var(--control-border)] bg-[var(--bg)] px-3 py-2 text-sm placeholder:text-[var(--muted)] aria-invalid:border-[var(--error-fg)]",
          controlClassName,
        ),
        "aria-invalid": error ? true : undefined,
        "aria-describedby": [hintId, errorId].filter(Boolean).join(" ") || undefined,
      })}
      {hint && <p id={hintId} className="text-sm text-[var(--muted)]">{hint}</p>}
      {error && <p id={errorId} role="alert" className="text-sm text-[var(--error-fg)]">{error}</p>}
    </div>
  );
}

export function TextField({
  id, label, hint, error, className, controlClassName, ...input
}: FieldProps & Omit<ComponentProps<"input">, "className" | "id">) {
  return (
    <Field {...{ id, label, hint, error, className, controlClassName }}>
      {(control) => <input {...input} {...control} />}
    </Field>
  );
}
