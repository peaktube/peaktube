import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The site is also served through peaktube.pages.dev, which forwards to the Worker.
  experimental: {
    serverActions: { allowedOrigins: ["peaktube.pages.dev"] },
    // Keep visited and prefetched pages in the browser briefly so going back and forth is instant.
    staleTimes: { dynamic: 30, static: 60 },
  },
};

export default nextConfig;
