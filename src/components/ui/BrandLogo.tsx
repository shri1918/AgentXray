import Link from "next/link";

/** Two traces meeting at the point being examined. */
export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M4 4L12 12L20 4"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4 20L12 12L20 20"
        stroke="var(--examined)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandLogo({
  href = "/",
  compact = false,
}: {
  href?: string;
  compact?: boolean;
}) {
  return (
    <Link
      href={href}
      aria-label="AgentXray"
      className="inline-flex items-center gap-2.5 rounded text-fg"
    >
      <BrandMark size={20} />
      {!compact && <span className="text-[17px] font-medium leading-none">AgentXray</span>}
    </Link>
  );
}
