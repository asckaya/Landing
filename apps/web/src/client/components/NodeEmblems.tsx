import {
  BookOpen,
  Cloud,
  Database,
  Globe,
  KeyRound,
  type LucideIcon,
  Radio,
  Server,
  Terminal,
  Waypoints,
  Webhook,
} from "lucide-react";
import { cn } from "../utils/cn";

type CountryCode =
  | "US"
  | "SG"
  | "JP"
  | "HK"
  | "TW"
  | "KR"
  | "DE"
  | "GB"
  | "NL"
  | "FR"
  | "AU"
  | "CA"
  | "CN"
  | "CH"
  | "SE"
  | "FI"
  | "PL"
  | "ES"
  | "IT"
  | "IN"
  | "BR"
  | "AE"
  | "TR"
  | "MY"
  | "VN"
  | "TH";

const IATA_TO_COUNTRY: Record<string, CountryCode> = {
  LAX: "US",
  SJC: "US",
  SFO: "US",
  SEA: "US",
  JFK: "US",
  EWR: "US",
  LGA: "US",
  IAD: "US",
  ORD: "US",
  DFW: "US",
  IAH: "US",
  MIA: "US",
  ATL: "US",
  DEN: "US",
  PHX: "US",
  LAS: "US",
  BOS: "US",
  SLC: "US",
  PDX: "US",
  USA: "US",
  SIN: "SG",
  SGP: "SG",
  NRT: "JP",
  HND: "JP",
  KIX: "JP",
  TYO: "JP",
  OSA: "JP",
  FUK: "JP",
  JPN: "JP",
  HKG: "HK",
  TPE: "TW",
  KHH: "TW",
  ICN: "KR",
  GMP: "KR",
  SEL: "KR",
  PUS: "KR",
  FRA: "DE",
  MUC: "DE",
  BER: "DE",
  DUS: "DE",
  HAM: "DE",
  NUE: "DE",
  FSN: "DE",
  LHR: "GB",
  LGW: "GB",
  LON: "GB",
  MAN: "GB",
  AMS: "NL",
  RTM: "NL",
  CDG: "FR",
  ORY: "FR",
  PAR: "FR",
  MRS: "FR",
  SYD: "AU",
  MEL: "AU",
  BNE: "AU",
  PER: "AU",
  YYZ: "CA",
  YVR: "CA",
  YUL: "CA",
  YYC: "CA",
  SHA: "CN",
  PVG: "CN",
  PEK: "CN",
  PKX: "CN",
  BJS: "CN",
  SZX: "CN",
  CAN: "CN",
  HGH: "CN",
  ZRH: "CH",
  GVA: "CH",
  ARN: "SE",
  STO: "SE",
  HEL: "FI",
  WAW: "PL",
  MAD: "ES",
  BCN: "ES",
  MXP: "IT",
  MIL: "IT",
  FCO: "IT",
  BOM: "IN",
  DEL: "IN",
  MAA: "IN",
  BLR: "IN",
  GRU: "BR",
  GIG: "BR",
  DXB: "AE",
  AUH: "AE",
  IST: "TR",
  KUL: "MY",
  SGN: "VN",
  HAN: "VN",
  BKK: "TH",
};

function resolveCountry(iata: string, location?: string): CountryCode | null {
  const code = iata.trim().toUpperCase();
  if (code in IATA_TO_COUNTRY) return IATA_TO_COUNTRY[code];
  const loc = (location ?? "").toLowerCase();
  if (loc.includes("singapore") || loc.includes("新加坡")) return "SG";
  if (
    loc.includes("united states") ||
    loc.includes("us ") ||
    loc.includes("los angeles") ||
    loc.includes("san jose") ||
    loc.includes("new york") ||
    loc.includes("美国") ||
    loc.includes("洛杉矶")
  ) {
    return "US";
  }
  if (
    loc.includes("japan") ||
    loc.includes("tokyo") ||
    loc.includes("日本") ||
    loc.includes("东京")
  )
    return "JP";
  if (loc.includes("hong kong") || loc.includes("香港")) return "HK";
  if (loc.includes("taiwan") || loc.includes("台北") || loc.includes("台湾")) return "TW";
  if (
    loc.includes("korea") ||
    loc.includes("seoul") ||
    loc.includes("韩国") ||
    loc.includes("首尔")
  )
    return "KR";
  if (loc.includes("germany") || loc.includes("frankfurt") || loc.includes("德国")) return "DE";
  if (loc.includes("london") || loc.includes("uk") || loc.includes("英国")) return "GB";
  if (loc.includes("netherlands") || loc.includes("amsterdam") || loc.includes("荷兰")) return "NL";
  if (loc.includes("france") || loc.includes("paris") || loc.includes("法国")) return "FR";
  if (loc.includes("australia") || loc.includes("sydney") || loc.includes("澳洲")) return "AU";
  if (loc.includes("canada") || loc.includes("加拿大")) return "CA";
  if (loc.includes("china") || loc.includes("中国")) return "CN";
  return null;
}

function FlagSvg({ country, className }: { country: CountryCode; className?: string }) {
  const base = cn(
    "shrink-0 rounded-[3px] ring-1 ring-inset ring-black/10 dark:ring-white/15",
    className,
  );

  switch (country) {
    case "US":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#FFFFFF" />
          <path
            fill="#C83232"
            d="M0 0h24v1.45H0zm0 2.9h24v1.45H0zm0 2.9h24v1.45H0zm0 2.9h24v1.45H0zm0 2.9h24v1.45H0zm0 2.95h24V16H0z"
          />
          <rect width="10.5" height="8.7" fill="#23417B" />
          <g fill="#FFFFFF">
            <circle cx="2.1" cy="2" r="0.65" />
            <circle cx="5.2" cy="2" r="0.65" />
            <circle cx="8.3" cy="2" r="0.65" />
            <circle cx="3.6" cy="4.3" r="0.65" />
            <circle cx="6.8" cy="4.3" r="0.65" />
            <circle cx="2.1" cy="6.6" r="0.65" />
            <circle cx="5.2" cy="6.6" r="0.65" />
            <circle cx="8.3" cy="6.6" r="0.65" />
          </g>
        </svg>
      );
    case "SG":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="8" fill="#EF3340" />
          <rect y="8" width="24" height="8" fill="#FFFFFF" />
          <circle cx="6.2" cy="4.2" r="2.6" fill="#FFFFFF" />
          <circle cx="7.2" cy="4.2" r="2.2" fill="#EF3340" />
          <g fill="#FFFFFF">
            <circle cx="8.8" cy="2.6" r="0.55" />
            <circle cx="10.4" cy="3.6" r="0.55" />
            <circle cx="9.8" cy="5.5" r="0.55" />
            <circle cx="7.9" cy="5.5" r="0.55" />
            <circle cx="7.4" cy="3.6" r="0.55" />
          </g>
        </svg>
      );
    case "JP":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="4.5" fill="#BC002D" />
        </svg>
      );
    case "DE":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="5.33" fill="#1A1A1A" />
          <rect y="5.33" width="24" height="5.34" fill="#DD2026" />
          <rect y="10.67" width="24" height="5.33" fill="#F4C327" />
        </svg>
      );
    case "GB":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#1B3B82" />
          <path d="M0 0l24 16M24 0L0 16" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M0 0l24 16M24 0L0 16" stroke="#C8102E" strokeWidth="1.4" />
          <path d="M12 0v16M0 8h24" stroke="#FFFFFF" strokeWidth="4.6" />
          <path d="M12 0v16M0 8h24" stroke="#C8102E" strokeWidth="2.6" />
        </svg>
      );
    case "NL":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="5.33" fill="#AE1C28" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <rect y="10.67" width="24" height="5.33" fill="#21468B" />
        </svg>
      );
    case "FR":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="8" height="16" fill="#0038A8" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#CE1126" />
        </svg>
      );
    case "HK":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#DE2910" />
          <g fill="#FFFFFF" transform="translate(12 8)">
            <ellipse rx="1.4" ry="3.2" transform="rotate(0) translate(0 -2.1)" />
            <ellipse rx="1.4" ry="3.2" transform="rotate(72) translate(0 -2.1)" />
            <ellipse rx="1.4" ry="3.2" transform="rotate(144) translate(0 -2.1)" />
            <ellipse rx="1.4" ry="3.2" transform="rotate(216) translate(0 -2.1)" />
            <ellipse rx="1.4" ry="3.2" transform="rotate(288) translate(0 -2.1)" />
          </g>
        </svg>
      );
    case "KR":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#FFFFFF" />
          <path
            d="M12 4.2a3.8 3.8 0 0 1 0 7.6 1.9 1.9 0 0 1 0-3.8 1.9 1.9 0 0 0 0-3.8z"
            fill="#CD2E3A"
          />
          <path
            d="M12 11.8a3.8 3.8 0 0 1 0-7.6 1.9 1.9 0 0 1 0 3.8 1.9 1.9 0 0 0 0 3.8z"
            fill="#0047A0"
          />
          <path
            stroke="#1E1E1E"
            strokeWidth="1.2"
            d="M4.2 3.2l2.2 1.8M19.8 3.2l-2.2 1.8M4.2 12.8l2.2-1.8M19.8 12.8l-2.2-1.8"
          />
        </svg>
      );
    case "TW":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#FE0000" />
          <rect width="12" height="8" fill="#000095" />
          <circle cx="6" cy="4" r="2.2" fill="#FFFFFF" />
        </svg>
      );
    case "CN":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#DE2910" />
          <circle cx="5.2" cy="4.6" r="2" fill="#FFDE00" />
          <circle cx="9.2" cy="2.6" r="0.6" fill="#FFDE00" />
          <circle cx="10.4" cy="4.3" r="0.6" fill="#FFDE00" />
          <circle cx="10.2" cy="6.2" r="0.6" fill="#FFDE00" />
          <circle cx="8.9" cy="7.5" r="0.6" fill="#FFDE00" />
        </svg>
      );
    case "AU":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#012169" />
          <path d="M0 0l11 7.5M11 0L0 7.5" stroke="#FFFFFF" strokeWidth="1.5" />
          <path d="M5.5 0v7.5M0 3.75h11" stroke="#FFFFFF" strokeWidth="2.4" />
          <path d="M5.5 0v7.5M0 3.75h11" stroke="#C8102E" strokeWidth="1.3" />
          <circle cx="5.5" cy="12" r="1.4" fill="#FFFFFF" />
          <circle cx="17.5" cy="4.2" r="0.9" fill="#FFFFFF" />
          <circle cx="20.2" cy="7.6" r="0.9" fill="#FFFFFF" />
          <circle cx="16.2" cy="8.8" r="0.9" fill="#FFFFFF" />
          <circle cx="18" cy="12.2" r="1" fill="#FFFFFF" />
        </svg>
      );
    case "CA":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="6" height="16" fill="#D80621" />
          <rect x="6" width="12" height="16" fill="#FFFFFF" />
          <rect x="18" width="6" height="16" fill="#D80621" />
          <path
            d="M12 3.2l1.2 3.1 2.5-.6-1.4 2.4 1.6 1.2-2.7.5.3 1.7H12v1.6h-.7v-1.6H9.8l.3-1.7-2.7-.5 1.6-1.2-1.4-2.4 2.5.6z"
            fill="#D80621"
          />
        </svg>
      );
    case "CH":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#D52B1E" />
          <path d="M10.4 3.5h3.2v9h-3.2zM7.5 6.4h9v3.2h-9z" fill="#FFFFFF" />
        </svg>
      );
    case "SE":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#006AA7" />
          <path d="M7.5 0h3.2v16H7.5zM0 6.4h24v3.2H0z" fill="#FECC02" />
        </svg>
      );
    case "FI":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#FFFFFF" />
          <path d="M7.5 0h3.4v16H7.5zM0 6.3h24v3.4H0z" fill="#003580" />
        </svg>
      );
    case "PL":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="8" fill="#FFFFFF" />
          <rect y="8" width="24" height="8" fill="#DC143C" />
        </svg>
      );
    case "ES":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="4" fill="#AA151B" />
          <rect y="4" width="24" height="8" fill="#F1BF00" />
          <rect y="12" width="24" height="4" fill="#AA151B" />
        </svg>
      );
    case "IT":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="8" height="16" fill="#009246" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#CE2B37" />
        </svg>
      );
    case "IN":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="5.33" fill="#FF9933" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <rect y="10.67" width="24" height="5.33" fill="#138808" />
          <circle cx="12" cy="8" r="1.8" fill="none" stroke="#000080" strokeWidth="0.9" />
        </svg>
      );
    case "BR":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#009B3A" />
          <polygon points="12,2.2 21,8 12,13.8 3,8" fill="#FEDF00" />
          <circle cx="12" cy="8" r="3" fill="#002776" />
        </svg>
      );
    case "AE":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect x="6" width="18" height="5.33" fill="#00732F" />
          <rect x="6" y="5.33" width="18" height="5.34" fill="#FFFFFF" />
          <rect x="6" y="10.67" width="18" height="5.33" fill="#111111" />
          <rect width="6" height="16" fill="#FF0000" />
        </svg>
      );
    case "TR":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#E30A17" />
          <circle cx="9.6" cy="8" r="3.6" fill="#FFFFFF" />
          <circle cx="10.7" cy="8" r="2.9" fill="#E30A17" />
          <circle cx="14.5" cy="8" r="1.1" fill="#FFFFFF" />
        </svg>
      );
    case "MY":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#FFFFFF" />
          <path fill="#CC0001" d="M0 0h24v2H0zm0 4h24v2H0zm0 4h24v2H0zm0 4h24v2H0z" />
          <rect width="12" height="9" fill="#010066" />
          <circle cx="5.2" cy="4.5" r="2.6" fill="#FFCC00" />
          <circle cx="6.2" cy="4.5" r="2.1" fill="#010066" />
        </svg>
      );
    case "VN":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#DA251D" />
          <polygon
            points="12,3.4 13.3,7.1 17.2,7.1 14,9.3 15.2,13 12,10.7 8.8,13 10,9.3 6.8,7.1 10.7,7.1"
            fill="#FFFF00"
          />
        </svg>
      );
    case "TH":
      return (
        <svg viewBox="0 0 24 16" className={base} aria-hidden="true">
          <rect width="24" height="16" fill="#A51931" />
          <rect y="2.7" width="24" height="10.6" fill="#FFFFFF" />
          <rect y="5.3" width="24" height="5.4" fill="#2D2A4A" />
        </svg>
      );
  }
}

export function RegionBadge({
  iata,
  location,
  size = "md",
}: {
  iata: string;
  location?: string;
  size?: "md" | "sm";
}) {
  const country = resolveCountry(iata, location);
  const code = iata.trim().toUpperCase() || "VPS";

  if (size === "sm") {
    return (
      <span className="font-mono-num inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-2 py-0.5 text-[10.5px] font-semibold tracking-[0.03em] text-[var(--ink-secondary)]">
        {country ? (
          <FlagSvg country={country} className="h-[11px] w-[16px]" />
        ) : (
          <Globe size={11} className="text-[var(--ink-muted)]" />
        )}
        <span>{code}</span>
      </span>
    );
  }

  return (
    <div className="flex h-[42px] w-[46px] shrink-0 flex-col items-center justify-center gap-[3px] rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] shadow-2xs">
      {country ? (
        <FlagSvg country={country} className="h-[13px] w-[20px]" />
      ) : (
        <Globe size={13} className="text-[var(--ink-muted)]" />
      )}
      <span className="font-mono-num text-[9.5px] font-semibold leading-none tracking-[0.06em] text-[var(--ink-secondary)]">
        {code}
      </span>
    </div>
  );
}

interface OsMeta {
  label: string;
  color: string;
  glyph: "arch" | "cachy" | "ubuntu" | "debian" | "alpine" | "fedora" | "linux";
}

function detectOs(os: string): OsMeta {
  const lower = os.toLowerCase();
  if (lower.includes("cachy")) return { label: "CachyOS", color: "#00BFA5", glyph: "cachy" };
  if (lower.includes("arch")) return { label: "Arch", color: "#1793D1", glyph: "arch" };
  if (lower.includes("ubuntu")) return { label: "Ubuntu", color: "#E95420", glyph: "ubuntu" };
  if (lower.includes("debian")) return { label: "Debian", color: "#D70A53", glyph: "debian" };
  if (lower.includes("alpine")) return { label: "Alpine", color: "#0D597F", glyph: "alpine" };
  if (
    lower.includes("fedora") ||
    lower.includes("rocky") ||
    lower.includes("alma") ||
    lower.includes("centos")
  ) {
    const label = lower.includes("rocky")
      ? "Rocky"
      : lower.includes("alma")
        ? "Alma"
        : lower.includes("centos")
          ? "CentOS"
          : "Fedora";
    return { label, color: "#3C6EB4", glyph: "fedora" };
  }
  const short = os.split(/\s+/).slice(0, 1).join("") || "Linux";
  return { label: short.slice(0, 10), color: "var(--ink-muted)", glyph: "linux" };
}

export function OsBadge({ os, arch }: { os: string; arch?: string }) {
  const meta = detectOs(os);

  return (
    <span
      title={arch ? `${os} (${arch})` : os}
      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] px-1.5 py-[2px] text-[10.5px] font-medium text-[var(--ink-secondary)]"
    >
      <svg viewBox="0 0 12 12" className="h-[10px] w-[10px] shrink-0" aria-hidden="true">
        {meta.glyph === "arch" && (
          <path d="M6 1.2L10.6 10.6 7.8 9.2 6 5.6 4.2 9.2 1.4 10.6z" fill={meta.color} />
        )}
        {meta.glyph === "cachy" && (
          <path
            d="M3.2 2.2h5.8L7.4 4.8H4.9L3.5 7.2l1.4 2.4h3.9l-1.4 1.6H3.2L1.1 7.2z"
            fill={meta.color}
          />
        )}
        {meta.glyph === "ubuntu" && (
          <g fill={meta.color}>
            <circle cx="6" cy="6" r="3.4" fill="none" stroke={meta.color} strokeWidth="1.5" />
            <circle cx="9.6" cy="6" r="1.2" />
            <circle cx="4.2" cy="2.9" r="1.2" />
            <circle cx="4.2" cy="9.1" r="1.2" />
          </g>
        )}
        {meta.glyph === "debian" && (
          <path
            d="M6.8 2.2A3.9 3.9 0 1 0 9.6 8.3a2.4 2.4 0 1 1-3.3-3.5"
            fill="none"
            stroke={meta.color}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        )}
        {meta.glyph === "alpine" && (
          <path d="M1 9.5L4.8 3.2 7.2 7l1.3-2L11 9.5z" fill={meta.color} />
        )}
        {meta.glyph === "fedora" && (
          <circle cx="6" cy="6" r="4.2" fill="none" stroke={meta.color} strokeWidth="1.8" />
        )}
        {meta.glyph === "linux" && (
          <rect
            x="1.8"
            y="2.4"
            width="8.4"
            height="7.2"
            rx="1.6"
            fill="none"
            stroke={meta.color}
            strokeWidth="1.4"
          />
        )}
      </svg>
      <span>{meta.label}</span>
    </span>
  );
}

function pickServiceIcon(
  url: string,
  proto: "HTTPS" | "HTTP" | "WSS" | "TCP",
  category?: "api" | "site",
): LucideIcon {
  const lower = url.toLowerCase();
  if (
    lower.includes("pg") ||
    lower.includes("postgres") ||
    lower.includes("mysql") ||
    lower.includes("redis") ||
    lower.includes("db.")
  ) {
    return Database;
  }
  if (lower.includes("auth") || lower.includes("sso") || lower.includes("oidc")) return KeyRound;
  if (lower.includes("cdn") || lower.includes("static") || lower.includes("assets")) return Cloud;
  if (lower.includes("docs") || lower.includes("wiki") || lower.includes("blog")) return BookOpen;
  if (lower.includes("hook") || lower.includes("relay") || lower.includes("ingest")) return Webhook;
  if (lower.includes("proxy") || lower.includes("sub") || lower.includes("clash")) return Waypoints;
  if (proto === "WSS") return Radio;
  if (proto === "TCP") return Server;
  if (category === "api") return Terminal;
  return Globe;
}

export function ServiceFavicon({
  url,
  proto,
  category,
  status,
}: {
  url: string;
  proto: "HTTPS" | "HTTP" | "WSS" | "TCP";
  category?: "api" | "site";
  status: "ok" | "warn" | "down";
}) {
  const toneClass =
    status === "down"
      ? "border-[var(--carmine-border)] bg-[var(--carmine-soft)] text-[var(--carmine)]"
      : status === "warn"
        ? "border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]"
        : category === "api"
          ? "border-[var(--violet-border)] bg-[var(--violet-soft)] text-[var(--violet)]"
          : "border-[var(--cobalt-border)] bg-[var(--cobalt-soft)] text-[var(--cobalt)]";

  const Icon = pickServiceIcon(url, proto, category);

  return (
    <div
      title={url}
      className={cn(
        "relative flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full border",
        toneClass,
      )}
    >
      <Icon size={15} strokeWidth={1.85} />
      <span
        className="absolute right-0 bottom-0 h-[9px] w-[9px] rounded-full border-2 border-[var(--bg-surface)]"
        style={{
          backgroundColor:
            status === "down"
              ? "var(--carmine)"
              : status === "warn"
                ? "var(--amber)"
                : "var(--jade)",
        }}
      />
    </div>
  );
}

const SECTION_TONE = {
  cobalt: "border-[var(--cobalt-border)] bg-[var(--cobalt-soft)] text-[var(--cobalt)]",
  violet: "border-[var(--violet-border)] bg-[var(--violet-soft)] text-[var(--violet)]",
  jade: "border-[var(--jade-border)] bg-[var(--jade-soft)] text-[var(--jade)]",
  amber: "border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]",
} as const;

export function SectionIcon({
  icon: Icon,
  tone,
}: {
  icon: LucideIcon;
  tone: keyof typeof SECTION_TONE;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border",
        SECTION_TONE[tone],
      )}
    >
      <Icon size={14} strokeWidth={1.9} />
    </span>
  );
}
