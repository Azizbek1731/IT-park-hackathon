import type { NextConfig } from "next";
import { DEFAULT_LANG, LANG_COOKIE, LANGS } from "./src/i18n/config";

/** A page URL without a language: not /ru/…, the API, Next's own files, or a file in public/. */
const PAGE = `/:page((?!(?:${LANGS.join("|")})(?:/|$)|api/|_next/|audio/|icons/|mediapipe/|.*\\.[a-zA-Z0-9]+$).+)`;

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Self-contained server bundle in .next/standalone, deployed by scripts/deploy.sh.
  output: "standalone",
  // `npm run dev:phone`: a phone on the same Wi-Fi opens the dev server by its LAN address.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  partialPrefetching: true,
  // Every page lives under app/[lang]: /panel shows /<lang>/panel, the language from the `lang`
  // cookie (Uzbek by default). Not done in src/proxy.ts: behind nginx a rewrite from there points
  // at https://localhost, which Next takes for another site and fails to reach (500).
  rewrites: async () => ({
    beforeFiles: [...LANGS.filter((lang) => lang !== DEFAULT_LANG), DEFAULT_LANG].flatMap((lang) => {
      const has = lang === DEFAULT_LANG ? undefined : [{ type: "cookie" as const, key: LANG_COOKIE, value: lang }];
      return [
        { source: "/", has, destination: `/${lang}` },
        { source: PAGE, has, destination: `/${lang}/:page` },
      ];
    }),
  }),
  // PGlite loads its own WASM and data files at runtime, so it must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  // SQL migrations are read from disk on first request (see src/db/index.ts).
  outputFileTracingIncludes: {
    "/*": ["./drizzle/**/*"],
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
