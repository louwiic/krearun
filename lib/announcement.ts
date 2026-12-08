export const announcementSpeeds = {
  slow: { label: "Lente", pixelsPerSecond: 20 },
  medium: { label: "Modérée", pixelsPerSecond: 32 },
  fast: { label: "Rapide", pixelsPerSecond: 48 },
} as const;

export function announcementSpeed(value: unknown): keyof typeof announcementSpeeds {
  return value === "medium" || value === "fast" ? value : "slow";
}
