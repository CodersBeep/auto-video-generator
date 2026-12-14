/** How a person without a picture is drawn (Silhouette.tsx): facing the viewer, side-on, or with a covered face. */
export const SILHOUETTE_POSES = ["front", "profile", "masked"] as const;
export type SilhouettePose = typeof SILHOUETTE_POSES[number];
