module.exports = {
  apps: [{
    name: 'gamehouse-dashboard-coverage',
    script: 'scripts/refresh-dashboard-coverage.mjs',
    cwd: __dirname,
    node_args: '--dns-result-order=ipv4first',
    cron_restart: '15 * * * *',
    autorestart: false,
    watch: false,
    time: true,
    env: { NODE_ENV: 'production' },
  }],
};
