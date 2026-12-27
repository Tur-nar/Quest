import { cn } from "cn";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="14"
          y="2"
          width="16.97"
          height="16.97"
          rx="4"
          transform="rotate(45 14 2)"
          className="fill-primary/15 stroke-primary"
          strokeWidth="1.75"
        />
        <path
          d="M14 8.5L16.2 12.8L20.5 14L16.2 15.2L14 19.5L11.8 15.2L7.5 14L11.8 12.8L14 8.5Z"
          className="fill-primary"
        />
      </svg>
      <span className="text-base font-semibold tracking-tight text-foreground">
        Quest
      </span>
    </span>
  );
}
