module.exports = {
  apps: [
    {
      name: 'twitch-manifest-proxy',
      script: 'src/server.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '256M',
      env: {
        NODE_ENV: 'production'
      },
      time: true,
      merge_logs: true
    }
  ]
};
