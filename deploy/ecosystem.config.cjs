// pm2 process for NeuroAI on the shared server (46.8.194.85).
// The active build is the `current` symlink; secrets come from /srv/neuroai/.env.
module.exports = {
  apps: [
    {
      name: "neuroai",
      cwd: "/srv/neuroai/current",
      script: "server.js",
      node_args: ["--env-file=/srv/neuroai/.env", "--max-old-space-size=384"],
      env: {
        NODE_ENV: "production",
        PORT: "3230",
        // Only nginx talks to the app; the port is not reachable from outside.
        HOSTNAME: "127.0.0.1",
        NEXT_TELEMETRY_DISABLED: "1",
      },
      // The server is shared with other projects: restart before NeuroAI can crowd them out.
      max_memory_restart: "600M",
      kill_timeout: 8000,
      exp_backoff_restart_delay: 200,
      time: true,
    },
  ],
};
