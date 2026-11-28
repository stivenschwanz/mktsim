import type { NextConfig } from "next";

const config: NextConfig = process.env.NEXT_PUBLIC_STATIC_SIMULATION === "1"
  ? { output: "export", basePath: process.env.PAGES_BASE_PATH ?? "" }
  : {
      async rewrites() {
        const api = (process.env.KARGUEIRO_API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
        return [
          { source: "/api/kargueiro/example", destination: api + "/example" },
          { source: "/api/kargueiro/simulate", destination: api + "/simulate" },
        ];
      },
    };

export default config;
