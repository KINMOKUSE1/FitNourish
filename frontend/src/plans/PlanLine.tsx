import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";

// Keep the controls mounted so that partial inputs survive switching dates.
export function PlanLine({
  name,
  label,
  initiallyOpen = false,
  children,
  summary,
  variant = "",
}: {
  name: string;
  label: string;
  initiallyOpen?: boolean;
  children: ReactNode;
  summary: ReactNode;
  variant?: string;
}) {
  const [open, toggle] = useState(initiallyOpen);
  return (
    <details
      className={"plan-line " + variant}
      open={open}
      onToggle={(event) => toggle(event.currentTarget.open)}
    >
      <summary aria-label={label}>
        <span className="object-name">{name}</span>
        {summary}
        <ChevronDown aria-hidden />
      </summary>
      <div className="object-content">{children}</div>
    </details>
  );
}
export function togglePlanLines(root: HTMLElement) {
  const items = Array.from(
    root.querySelectorAll<HTMLDetailsElement>(
      ".plan-session:not([hidden]) details.plan-line",
    ),
  );
  const open = items.some((el) => !el.open);
  for (const item of items) item.open = open;
}
