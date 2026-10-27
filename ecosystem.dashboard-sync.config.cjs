module.exports = {
  apps: [
    {
      name: "gamehouse-dashboard-sync",
      script: "scripts/process-dashboard-sync.mjs",
      cwd: __dirname,
      cron_restart: "* * * * *",
      autorestart: false,
      watch: false,
      time: true,
    },
  ],
};
