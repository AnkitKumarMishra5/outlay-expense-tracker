import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Outlay",
    short_name: "Outlay",
    description: "All your credit cards in one place: what you owe, when it is due and where your money went.",
    start_url: "/",
    display: "standalone",
    background_color: "#080d15",
    theme_color: "#080d15",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
