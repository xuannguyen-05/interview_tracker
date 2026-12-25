import { Link } from "react-router-dom";

export function BrandMark({ className = "h-9 w-9" }) {
  return (
    <div className="relative inline-flex items-center justify-center">
      {/* Ambient blue glow on hover */}
      <span
        className="pointer-events-none absolute inset-0 rounded-xl bg-blue-500/25 opacity-0 blur-md transition-opacity duration-300 group-hover:opacity-100"
        aria-hidden="true"
      />
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        className={`relative drop-shadow-sm transition-transform duration-300 group-hover:scale-105 ${className}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="it-brand-bg"
            x1="6"
            y1="4"
            x2="58"
            y2="60"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="55%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#0EA5E9" />
          </linearGradient>
          <linearGradient
            id="it-brand-sheen"
            x1="8"
            y1="4"
            x2="44"
            y2="40"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient
            id="it-brand-path"
            x1="28"
            y1="44"
            x2="49"
            y2="18"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#BAE6FD" />
          </linearGradient>
        </defs>

        <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#it-brand-bg)" />
        <rect
          x="5"
          y="5"
          width="54"
          height="54"
          rx="15"
          fill="url(#it-brand-sheen)"
          stroke="white"
          strokeOpacity="0.22"
          strokeWidth="1.5"
        />

        {/* Stylized "I" milestone pillar */}
        <rect x="17" y="24" width="6.5" height="21" rx="3.25" fill="white" fillOpacity="0.96" />
        <circle cx="20.25" cy="17.5" r="3.4" fill="#7DD3FC" />

        {/* Stylized "T" + Ascending Career Trajectory */}
        <path
          d="M32 23H46.5"
          stroke="white"
          strokeOpacity="0.94"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M29.5 42L38 26L47.5 19"
          stroke="url(#it-brand-path)"
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="transition-all duration-300 group-hover:translate-x-[0.5px] group-hover:-translate-y-[0.5px]"
        />

        {/* Live beacon node */}
        <circle
          cx="48"
          cy="18.5"
          r="4"
          fill="#38BDF8"
          stroke="white"
          strokeWidth="1.8"
          className="transition-transform duration-300 group-hover:scale-110"
        />
      </svg>
    </div>
  );
}

export default function Brand({ to = "/", size = "default", compact = false }) {
  const isLarge = size === "large";

  return (
    <Link
      to={to}
      className="group inline-flex items-center gap-2.5 select-none focus:outline-none"
    >
      <BrandMark className={isLarge ? "h-10 w-10" : "h-9 w-9"} />

      {!compact ? (
        <span
          className={
            isLarge
              ? "text-xl font-extrabold tracking-tight"
              : "text-[17px] font-extrabold tracking-tight"
          }
        >
          <span className="text-slate-900">Interview</span>{" "}
          <span className="bg-gradient-to-r from-blue-600 to-sky-500 bg-clip-text text-transparent transition-all duration-300 group-hover:from-blue-700 group-hover:to-sky-400">
            Tracker
          </span>
        </span>
      ) : null}
    </Link>
  );
}
