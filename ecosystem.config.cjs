// PM2: roda o Next direto (sem o wrapper do npm), na porta 4009, ao lado do Quadrante (4008).
// eslint-disable-next-line @typescript-eslint/no-require-imports -- arquivo CommonJS, lido pelo pm2
const os = require("node:os");

// Memória (mesma lógica do Quadrante): no pico, o processo pode passar do limite fixo antigo (400 MB) só com memória
// que o coletor de lixo ainda não recolheu, e o pm2 reiniciava o app no meio do uso (502 para todo mundo). O Node ganha
// um teto para o heap (o coletor trabalha antes) e o pm2 só reinicia bem acima dele, contra vazamento: 40% da RAM,
// entre 600 MB e 1 GB, e o heap 400 MB abaixo disso, no mínimo 320 MB. Divide a máquina com o Quadrante.
// MALLOC_ARENA_MAX=2: a memória fora do heap fica em 2 áreas em vez de uma por linha de execução (no Quadrante, o
// pico caiu de 600-690 MB para 480-560 MB). Vale depois de: pm2 startOrReload ecosystem.config.cjs --update-env
const ramMB = Math.floor(os.totalmem() / 1024 / 1024);
const reiniciarMB = Math.min(1024, Math.max(600, Math.floor(ramMB * 0.4)));
const heapMB = Math.max(320, Math.min(768, reiniciarMB - 400));

module.exports = {
  apps: [
    {
      name: "quadrante-nucleos",
      cwd: __dirname,
      script: "node_modules/next/dist/bin/next",
      args: "start -p 4009",
      node_args: `--max-old-space-size=${heapMB}`,
      env: { NODE_ENV: "production", MALLOC_ARENA_MAX: "2" },
      autorestart: true,
      max_memory_restart: `${reiniciarMB}M`,
      max_restarts: 10,
      min_uptime: "15s",
      restart_delay: 3000,
      kill_timeout: 8000,
    },
  ],
};
