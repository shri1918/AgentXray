"use client";

export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<readonly [T, string]>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex h-9 items-center gap-0.5 rounded-lg border border-line bg-sunken p-[3px]"
    >
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`h-full rounded-[5px] border px-2.5 text-[13px] tabular-nums transition-colors ${
            value === key
              ? "border-line bg-card text-fg"
              : "border-transparent text-fg-2 hover:text-fg"
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
