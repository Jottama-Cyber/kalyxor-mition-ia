export type CreationMode = "automatic" | "assisted";
export type VideoFormat = "9:16" | "16:9";

/** Browser-safe contract for the future production service; no engine is connected. */
export interface VideoBrief {
  idea: string;
  mode: CreationMode;
  format: VideoFormat;
}

export const studioAvailability = {
  production: false,
  authentication: false,
  billing: false,
} as const;

export function studioHead(title: string, description: string) {
  const fullTitle = `${title} · KALYXOR MOTION IA`;
  return { meta: [
    { title: fullTitle },
    { name: "description", content: description },
    { property: "og:title", content: fullTitle },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] };
}