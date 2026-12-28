import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdf-parse"],
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "date-fns",
      "sonner",
      "@hookform/resolvers",
      "@base-ui/react",
      "react-hook-form",
      "zod",
    ],
  },
};

export default nextConfig;
