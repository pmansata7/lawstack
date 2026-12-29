import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: [
    "pdf-parse",
    "twilio",
    "@aws-sdk/client-bedrock-runtime",
    "@aws-sdk/credential-providers",
  ],
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "sonner",
      "@base-ui/react",
      "zod",
    ],
  },
  async headers() {
    return [
      {
        source: "/marketing/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/brand/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
