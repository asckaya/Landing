export function BrandLogo({ size = 26 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_1px_2px_rgba(14,19,24,0.06)]"
    >
      <rect
        x="1.25"
        y="1.25"
        width="25.5"
        height="25.5"
        rx="7.5"
        fill="var(--bg-surface)"
        stroke="var(--border-strong)"
        strokeWidth="1.2"
      />
      <path
        d="M9.5 8V18.5H19.5"
        stroke="currentColor"
        strokeWidth="2.15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 14.5L18.1 9.9"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeOpacity="0.32"
      />
      <circle cx="18.6" cy="9.4" r="2.25" fill="var(--jade)" />
    </svg>
  );
}
