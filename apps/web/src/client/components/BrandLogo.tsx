export function BrandLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_1px_2px_rgba(14,19,24,0.06)]"
    >
      <circle
        cx="14"
        cy="14"
        r="12.75"
        fill="var(--bg-glass-chip)"
        stroke="var(--border-strong)"
        strokeWidth="1.2"
      />
      <path
        d="M10 8.5V18.2H19.2"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.6 14.6L18 10.2"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeOpacity="0.32"
      />
      <circle cx="18.4" cy="9.8" r="2.15" fill="var(--jade)" />
    </svg>
  );
}
