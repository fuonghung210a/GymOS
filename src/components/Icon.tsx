const paths = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  dumbbell: <path d="M3 9.5v5M6.5 6.5v11m11-11v11M21 9.5v5M6.5 12h11" />,
  chart: (
    <>
      <path d="M3 3v18h18M7 16l5-5 4 3 5-8" />
    </>
  ),
  food: (
    <>
      <path d="M3 2v7a4 4 0 0 0 8 0V2M7 2v20M17 22V3c5 3 5 10 0 10" />
    </>
  ),
  wallet: (
    <>
      <rect x="3" y="5" width="18" height="15" rx="3" />
      <path d="M3 7l13-4M21 10h-6a3 3 0 0 0 0 6h6" />
    </>
  ),
  pill: (
    <>
      <path d="m7 20-3-3a5 5 0 0 1 0-7l6-6a5 5 0 0 1 7 0l3 3a5 5 0 0 1 0 7l-6 6a5 5 0 0 1-7 0ZM8 8l8 8" />
    </>
  ),
  minus: <path d="M5 12h14" />,
  left: <path d="m14 6-6 6 6 6" />,
  right: <path d="m10 6 6 6-6 6" />,
  down: <path d="m6 10 6 6 6-6" />,
  up: <path d="m6 14 6-6 6 6" />,
  hide: (
    <>
      <path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c5 0 9 5 10 7a16 16 0 0 1-3 4M6.5 6.6A16 16 0 0 0 2 12c1 2 5 7 10 7a10 10 0 0 0 5-1.4" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M19 5l-1.4 1.4M6.4 17.6 5 19" />
    </>
  ),
  moon: (
    <>
      <path d="M20.9 13.3A9 9 0 1 1 10.7 3.1a7 7 0 0 0 10.2 10.2Z" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14M5 12h14" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4m10-4v4M3 11h18" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  zap: (
    <>
      <path d="m13 2-9 12h7l-1 8 10-12h-7z" />
    </>
  ),
  menu: (
    <>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </>
  ),
  x: (
    <>
      <path d="m6 6 12 12M18 6 6 18" />
    </>
  ),
  check: (
    <>
      <path d="m5 12 5 5L20 7" />
    </>
  ),
  trash: (
    <>
      <path d="M3 6h18M8 6V3h8v3m3 0-1 15H6L5 6m5 4v7m4-7v7" />
    </>
  ),
  edit: (
    <>
      <path d="m4 16-1 5 5-1L21 7l-4-4Z M14 6l4 4" />
    </>
  ),
  scale: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M7 9a6 6 0 0 1 10 0m-5 3 2-4" />
    </>
  ),
  camera: (
    <>
      <path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13" r="4" />
    </>
  ),
  chat: (
    <>
      <path d="M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z" />
      <path d="M8 10.5h.01m4 0h.01m4 0h.01" />
    </>
  ),
  bot: (
    <>
      <rect x="3" y="6" width="18" height="14" rx="4" />
      <path d="M12 2v4M8 12h.01m8 0h.01M9 16h6" />
    </>
  ),
};

export type IconName = keyof typeof paths;

export function Icon({ name }: { name: IconName }) {
  return (
    <span className="icon">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {paths[name]}
      </svg>
    </span>
  );
}
