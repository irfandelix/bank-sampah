import type { MetadataRoute } from "next";
import { APP_CONFIG } from "@/lib/config";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_CONFIG.unitName,
    short_name: "Bank Sampah",
    description: `Buku digital tabungan sampah ${APP_CONFIG.institutionName}.`,
    start_url: "/",
    display: "standalone",
    background_color: "#f6f8f4",
    theme_color: "#487126",
    icons: [
      {
        src: "/logo-dlh.jpg",
        sizes: "512x512",
        type: "image/jpeg",
        purpose: "any",
      },
    ],
  };
}
