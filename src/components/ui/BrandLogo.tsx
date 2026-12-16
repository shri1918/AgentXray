import Link from "next/link";

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="40" height="40" rx="11" fill="#1b274a" />
      <rect
        x="1.25"
        y="1.25"
        width="37.5"
        height="37.5"
        rx="9.75"
        stroke="#f38c2b"
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />
      {/* X-ray aperture / trace rays */}
      <path
        d="M11 12L20 20L29 12"
        stroke="#f38c2b"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11 28L20 20L29 28"
        stroke="#f5ebd8"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Scanning ring + center focal node */}
      <circle
        cx="20"
        cy="20"
        r="9.5"
        stroke="#f38c2b"
        strokeOpacity="0.45"
        strokeWidth="1.25"
        strokeDasharray="3 3"
      />
      <circle cx="20" cy="20" r="3.4" fill="#f38c2b" />
      <circle cx="11" cy="12" r="2.2" fill="#f5ebd8" />
      <circle cx="29" cy="12" r="2.2" fill="#f5ebd8" />
      <circle cx="11" cy="28" r="2.2" fill="#f38c2b" />
      <circle cx="29" cy="28" r="2.2" fill="#f38c2b" />
    </svg>
  );
}

export function BrandLogo({
  href = "/",
  compact = false,
  showTagline = false,
}: {
  href?: string;
  compact?: boolean;
  showTagline?: boolean;
}) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5">
      <BrandMark size={compact ? 30 : 36} />
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="text-[15px] font-extrabold tracking-tight text-[#1b274a] transition group-hover:text-[#f38c2b]">
            Agent<span className="text-[#f38c2b]">Xray</span>
          </span>
          {showTagline && (
            <span className="mt-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-widest text-[#1b274a]/60">
              AI DevTools
            </span>
          )}
        </div>
      )}
    </Link>
  );
}
