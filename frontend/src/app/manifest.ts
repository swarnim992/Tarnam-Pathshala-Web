import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "तारणम् पाठशाला, शिरपुर",
    short_name: "तारणम्",
    description: "रोज़ का स्वाध्याय प्रश्नोत्तरी / Daily swadhyay quizzes",
    start_url: "/",
    scope: "/",
    display: "standalone",
    lang: "hi",
    background_color: "#FFF8EC",
    theme_color: "#7A1F1F",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
