module.exports = {
  apps: [{
    name: 'gamehouse-dashboard-slots',
    script: 'scripts/capture-dashboard-slots.mjs',
    cwd: __dirname,
    node_args: '--dns-result-order=ipv4first',
    // Check hourly; MySQL checkpoints limit the full calendar search to once/day.
    cron_restart: '5 * * * *',
    autorestart: false,
    watch: false,
    time: true,
    env: { NODE_ENV: 'production' },
  }],
};
