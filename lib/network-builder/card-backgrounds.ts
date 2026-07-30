import type { CSSProperties } from "react";

export type CardBackgroundStyle =
  | "aurora"
  | "blue-glow"
  | "violet-token"
  | "violet-token-dark"
  | "pink-haze"
  | "pink-haze-dark"
  | "white-mark"
  | "slate-mark";

export const cardBackgroundPresets: {
  id: CardBackgroundStyle;
  label: string;
  card: string;
  cardGlow: string;
  preview: string;
}[] = [
  {
    id: "aurora",
    label: "Aurora",
    card: "#edf4ff",
    cardGlow: "#1e40af",
    preview:
      "radial-gradient(circle at 88% 80%, #173b9b 0 16%, transparent 42%), linear-gradient(135deg, #edf4ff 0%, #f8fbff 52%, #2448ad 100%)",
  },
  {
    id: "blue-glow",
    label: "Blue glow",
    card: "#82acf4",
    cardGlow: "#153b9b",
    preview:
      "linear-gradient(135deg, #82acf4 0%, #8ab5f6 58%, #173b9b 100%)",
  },
  {
    id: "violet-token",
    label: "Violet token",
    card: "#eeeaff",
    cardGlow: "#a855f7",
    preview:
      "radial-gradient(circle at 59% 18%, #ffffff 0 7%, #d9d7db 7.5% 10%, transparent 10.5%), radial-gradient(circle at 92% 60%, rgba(255,255,255,0.18) 0 13%, transparent 13.5%), linear-gradient(150deg, #f2efff 0%, #eeeaff 58%, #c084fc 58.5%, #9c4dcc 100%)",
  },
  {
    id: "violet-token-dark",
    label: "Purple token",
    card: "#a78bfa",
    cardGlow: "#7e22ce",
    preview:
      "radial-gradient(circle at 59% 18%, #ffffff 0 7%, #d9d7db 7.5% 10%, transparent 10.5%), radial-gradient(circle at 92% 60%, rgba(255,255,255,0.16) 0 13%, transparent 13.5%), linear-gradient(150deg, #a78bfa 0%, #a78bfa 58%, #9b5bd4 58.5%, #7730aa 100%)",
  },
  {
    id: "pink-haze",
    label: "Pink haze",
    card: "#fff1f5",
    cardGlow: "#ec4899",
    preview:
      "radial-gradient(circle at 92% 32%, rgba(217,70,239,0.62) 0 16%, transparent 38%), linear-gradient(135deg, #fff1f5 0%, #fff8fb 46%, #f472b6 100%)",
  },
  {
    id: "pink-haze-dark",
    label: "Rose glow",
    card: "#f093bc",
    cardGlow: "#d9468d",
    preview:
      "radial-gradient(circle at 72% 40%, #e879f9 0 4%, transparent 30%), linear-gradient(135deg, #f093bc 0%, #ee8ab8 58%, #d9468d 100%)",
  },
  {
    id: "white-mark",
    label: "White mark",
    card: "#f9fafb",
    cardGlow: "#e5e7eb",
    preview:
      "radial-gradient(circle at 0% 62%, rgba(229,231,235,0.8) 0 22%, transparent 22.5%), linear-gradient(135deg, #ffffff 0%, #f9fafb 74%, #eceff4 100%)",
  },
  {
    id: "slate-mark",
    label: "Slate mark",
    card: "#a3a3a3",
    cardGlow: "#737373",
    preview:
      "radial-gradient(circle at 0% 62%, rgba(229,231,235,0.26) 0 22%, transparent 22.5%), linear-gradient(135deg, #b8b8b8 0%, #a3a3a3 72%, #8a8a8a 100%)",
  },
];

export type CardSurfaceDesign = {
  gradientFrom: string;
  gradientMiddle?: string | null;
  gradientTo: string;
  backgroundStyle?: CardBackgroundStyle;
  backgroundImageUrl?: string | null;
};

const lightBackgrounds: CardBackgroundStyle[] = [
  "aurora",
  "violet-token",
  "pink-haze",
  "white-mark",
];

export function cardSurfaceStyle(
  design: CardSurfaceDesign
): CSSProperties {
  if (design.backgroundImageUrl) {
    return {
      backgroundColor: design.gradientFrom,
      backgroundImage: `linear-gradient(135deg, rgba(0, 0, 0, 0.16), rgba(0, 0, 0, 0.04)), url(${JSON.stringify(
        design.backgroundImageUrl
      )})`,
      backgroundPosition: "center",
      backgroundSize: "cover",
    };
  }

  const preset = cardBackgroundPresets.find(
    (candidate) => candidate.id === design.backgroundStyle
  );
  if (preset) {
    return {
      backgroundColor: preset.card,
      backgroundImage: preset.preview,
    };
  }

  const gradientStops = design.gradientMiddle
    ? `${design.gradientFrom} 0%, ${design.gradientMiddle} 52%, ${design.gradientTo} 100%`
    : `${design.gradientFrom} 0%, ${design.gradientTo} 100%`;
  return {
    backgroundColor: design.gradientFrom,
    backgroundImage: `radial-gradient(circle at 35% 30%, rgba(255,255,255,0.2), transparent 30%), linear-gradient(135deg, rgba(255,255,255,0.12), transparent 48%), linear-gradient(135deg, ${gradientStops})`,
  };
}

export function isLightCardSurface(design: CardSurfaceDesign) {
  return (
    !design.backgroundImageUrl &&
    Boolean(
      design.backgroundStyle &&
        lightBackgrounds.includes(design.backgroundStyle)
    )
  );
}
