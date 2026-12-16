// PM2: roda o Next direto (sem o wrapper do npm), na porta 4009, ao lado do Quadrante (4008).
module.exports = {
  apps: [
    {
      name: "quadrante-nucleos",
      cwd: __dirname,
      script: "node_modules/next/dist/bin/next",
      args: "start -p 4009",
      env: { NODE_ENV: "production" },
      autorestart: true,
      max_memory_restart: "400M",
      max_restarts: 10,
      min_uptime: "15s",
      restart_delay: 3000,
      kill_timeout: 8000,
    },
  ],
};
