import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The site is also served through peaktube.pages.dev, which forwards to the Worker.
  experimental: { serverActions: { allowedOrigins: ["peaktube.pages.dev"] } },
};

export default nextConfig;
