import type { MetadataRoute } from "next";

// Lets groomers add Routemaster to their phone's home screen and open it
// full screen, like an app. Without signal, only the next stops are shown
// (public/offline.html).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Routemaster",
    short_name: "Routemaster",
    description:
      "Rebooking, repeat appointments, route planning and getting paid for mobile groomers.",
    // Signed-out visitors are sent to /login by proxy.ts.
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
