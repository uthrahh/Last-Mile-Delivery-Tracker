/**
 * Minimal inline line-icon set. Matches the stroke-only style already used
 * in StateScreen.tsx rather than pulling in an icon package.
 */
export type IconName =
  | "home"
  | "package"
  | "map"
  | "user"
  | "truck"
  | "clock"
  | "users"
  | "layers"
  | "sliders"
  | "bell"
  | "menu"
  | "close"
  | "chevron-down"
  | "logout"
  | "chevron-right";

const PATHS: Record<IconName, string> = {
  home: "M3 8.5 9 3l6 5.5M4.5 7.5V15h9V7.5",
  package: "M9 2.5 15 5.5v7L9 15.5 3 12.5v-7L9 2.5ZM3 5.5 9 8.5m0 0 6-3M9 8.5V15.5",
  map: "M6 3.5 2.5 5v10L6 13.5l6 2 3.5-1.5v-10L12 5.5l-6-2ZM6 3.5v10M12 5.5v10",
  user: "M9 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.5 16a5.5 5.5 0 0 1 11 0",
  truck: "M2.5 5.5h7v6h-7v-6ZM9.5 8.5h3l2 2.5v1h-5v-3.5ZM5 15a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8ZM12.7 15a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8Z",
  clock: "M9 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM9 5.5V9l2.5 1.5",
  users: "M6.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM1.8 15a4.7 4.7 0 0 1 9.4 0M12.5 4.3a2.5 2.5 0 0 1 0 4.9M15.2 15a4.5 4.5 0 0 0-3-4.3",
  layers: "M9 2.5 15.5 6 9 9.5 2.5 6 9 2.5ZM2.5 9.5 9 13l6.5-3.5M2.5 13 9 16.5 15.5 13",
  sliders: "M3 5h7M12.5 5h2.5M3 9h2.5M8 9h7M3 13h9M14.5 13H16M5.5 3v4M10 7v4M12 11v4",
  bell: "M5 7.2a4 4 0 0 1 8 0v3l1.3 2.3H3.7L5 10.2v-3ZM7.4 14.5a1.6 1.6 0 0 0 3.2 0",
  menu: "M2.5 5h13M2.5 9h13M2.5 13h13",
  close: "M4.5 4.5l9 9M13.5 4.5l-9 9",
  "chevron-down": "M4.5 6.5 9 11l4.5-4.5",
  "chevron-right": "M6.5 4.5 11 9l-4.5 4.5",
  logout: "M7 15.5H3.5v-13H7M11.5 12.5 15 9l-3.5-3.5M6.5 9H15",
};

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
