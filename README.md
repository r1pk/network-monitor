<div align="center">
  <h1>Network Monitor</h1>
  <p>Lightweight, self-hosted monitoring of internet connection stability, with a history of speed, latency and packet loss.</p>
  <p>
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white">
    <img alt="Nest.js" src="https://img.shields.io/badge/Nest.js-E0234E?style=for-the-badge&logo=nestjs&logoColor=white">
    <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind%20CSS-38B2AC?style=for-the-badge&logo=tailwindcss&logoColor=white">
    <img alt="SQLite" src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white">
    <img alt="Docker ready" src="https://img.shields.io/badge/Docker-ready-2496ED?style=for-the-badge&logo=docker&logoColor=white">
    <img alt="License MIT" src="https://img.shields.io/badge/License-MIT-42b883?style=for-the-badge">
  </p>
</div>

## Overview

Network Monitor is a small application for tracking the quality of an internet connection over time. It runs a speed test (the [Ookla Speedtest CLI](https://www.speedtest.net/apps/cli) or Cloudflare) on a configurable schedule (by default every 30 minutes), stores the results in a local SQLite database and presents them on a dashboard with charts and averages for a selected time range. It's designed to be minimal and easy to run in a container.

- Measures download speed, upload speed and ping, plus packet loss with the Ookla provider.
- Keeps the full measurement history in a local SQLite database.
- Provides a simple dashboard for browsing the collected data.

## Preview

![Network Monitor Dashboard](./PREVIEW.png)

## Getting started

### 1. Run with Docker

For the fastest setup, run the prebuilt Docker image:

```bash
docker run -d \
  --name network-monitor \
  -p 8080:8080 \
  -v network-monitor-storage:/app/storage \
  ghcr.io/r1pk/network-monitor:latest
```

Once launched, the application is available on the host's port `8080`, with one named volume that keeps the collected data intact between restarts:

- `network-monitor-storage` - stores the application's SQLite database.

### 2. Open the dashboard

Once the container is running, the dashboard becomes available at [http://127.0.0.1:8080](http://127.0.0.1:8080).

> [!NOTE]
> The first data point appears after the first scheduled measurement, which takes up to 30 minutes.

## Configuration

Everything is set through environment variables. Each variable has a sensible default, so no further configuration is typically required.

| Variable             | Default                          | Description                                                                                                                                                                                                                                                                                  |
| -------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SPEEDTEST_PROVIDER` | `ookla` | Measurement provider: `ookla` (Ookla Speedtest CLI) or `cloudflare` (HTTP speed test against `speed.cloudflare.com`). With `cloudflare`, `SPEEDTEST_CLI_ARGS` is ignored and packet loss is not measured (stored as empty). An invalid value stops the application at startup. |
| `SPEEDTEST_CRON_EXPRESSION` | `0 */30 * * * *` | Cron expression (6-field, seconds first) that decides how often the speed test runs. Defaults to every 30 minutes. An invalid expression stops the application at startup instead of silently skipping measurements. |
| `SPEEDTEST_CLI_ARGS` | `--accept-license --accept-gdpr` | Arguments passed to the Speedtest CLI (only used with the `ookla` provider). Defaults to accepting the license and GDPR prompts, which the CLI requires on first run. Once accepted, the choice is stored and these flags are no longer needed, so you can override the variable with your own arguments, e.g. `--server-id=1234`. |
| `SPEEDTEST_DOWNLOAD_BYTES` | `7000000` | Bytes requested per download stream (only used with the `cloudflare` provider). Two streams run in parallel, so the total download is twice this value. Must be a positive integer. |
| `SPEEDTEST_UPLOAD_BYTES` | `8000000` | Bytes uploaded per stream (only used with the `cloudflare` provider). Two streams run in parallel, so the total upload is twice this value. Must be a positive integer. |

## Development

The repository includes a Docker Compose configuration with live reload for both the server and the client.

1. Clone the repository:

   ```bash
   git clone https://github.com/r1pk/network-monitor.git
   cd network-monitor
   ```

2. Create the `.env` files from the templates:

   ```bash
   cp server/.env.default server/.env
   cp client/.env.default client/.env
   ```

3. Build and start the containers:

   ```bash
   docker compose up -d --build
   ```

Once it's running, the application is available at [http://127.0.0.1:3000](http://127.0.0.1:3000).

## License

Licensed under the [MIT License](LICENSE.md).

## Author

**Patryk Krawczyk** - [@r1pk](https://github.com/r1pk)
