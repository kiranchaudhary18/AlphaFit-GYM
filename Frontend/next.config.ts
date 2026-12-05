import type { NextConfig } from "next";

const adminAppUrl = (
  process.env.NEXT_PUBLIC_ADMIN_URL?.trim() || "http://localhost:3001"
).replace(/\/+$/, "");
const configuredApiProxyTarget = process.env.API_PROXY_TARGET?.trim();
let apiProxyTarget: string | undefined;

if (configuredApiProxyTarget) {
  const apiProxyUrl = /^[a-z][a-z\d+.-]*:\/\//i.test(configuredApiProxyTarget)
    ? configuredApiProxyTarget
    : `https://${configuredApiProxyTarget}`;
  let target: URL;

  try {
    target = new URL(apiProxyUrl);
  } catch {
    throw new Error(
      "API_PROXY_TARGET must be a backend URL, for example https://api.example.com.",
    );
  }

  const targetPath = target.pathname.replace(/\/+$/, "");
  if (
    !["http:", "https:"].includes(target.protocol) ||
    (targetPath !== "" && targetPath !== "/api") ||
    target.search ||
    target.hash ||
    target.username ||
    target.password
  ) {
    throw new Error(
      "API_PROXY_TARGET must be a backend origin, optionally ending in /api, without credentials or query parameters.",
    );
  }

  apiProxyTarget = target.origin;
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  async rewrites() {
    if (!apiProxyTarget) return [];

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
