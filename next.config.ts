import type { NextConfig } from "next";

// Mesmos cabeçalhos de segurança do Quadrante. O Quadrante é chamado só pelo servidor.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=15552000" },
];

const nextConfig: NextConfig = {
  // O install.sh, ao atualizar, compila em outra pasta (NUCLEOS_DIST_DIR=.next-novo) enquanto o app segue no ar com a
  // .next atual; no fim as pastas são trocadas e o app reinicia. Sem a variável, usa .next.
  distDir: process.env.NUCLEOS_DIST_DIR || ".next",
  // nesse build, a checagem de tipos não pode ler a .next da versão no ar (ver tsconfig.atualizacao.json)
  typescript: { tsconfigPath: process.env.NUCLEOS_DIST_DIR ? "tsconfig.atualizacao.json" : "tsconfig.json" },
  // No servidor quem compila é o install.sh, sem ninguém no terminal: o lembrete de atualização de segurança do Next
  // travaria o build. Ele marca NUCLEOS_BUILD_SERVIDOR=1; no computador de desenvolvimento o lembrete continua.
  experimental: { agentUpgrade: process.env.NUCLEOS_BUILD_SERVIDOR === "1" ? false : "security" },
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // ficha pública: a selfie pode ser tirada pela webcam (só esta página usa a câmera)
      { source: "/ficha/:path*", headers: [{ key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" }] },
    ];
  },
};

export default nextConfig;
