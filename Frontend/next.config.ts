import type { NextConfig } from "next";

const adminAppUrl = (
  process.env.NEXT_PUBLIC_ADMIN_URL?.trim() || "http://localhost:3001"
).replace(/\/+$/, "");
const apiProxyTarget = process.env.API_PROXY_TARGET?.trim().replace(/\/+$/, "");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  async rewrites() {
    if (!apiProxyTarget) return [];

    const target = new URL(apiProxyTarget);
    if (!["http:", "https:"].includes(target.protocol) || target.pathname !== "/") {
      throw new Error("API_PROXY_TARGET must be a backend origin without a path.");
    }

    return [
      {
        source: "/api/:path*",
        destination: `${apiProxyTarget}/api/:path*`,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/admin",
        destination: `${adminAppUrl}/admin`,
        permanent: false,
      },
      {
        source: "/admin/:path*",
        destination: `${adminAppUrl}/admin/:path*`,
        permanent: false,
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
