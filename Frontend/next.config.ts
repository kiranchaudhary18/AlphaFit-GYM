import type { NextConfig } from "next";

const adminAppUrl = (
  process.env.NEXT_PUBLIC_ADMIN_URL?.trim() || "http://localhost:3001"
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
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
