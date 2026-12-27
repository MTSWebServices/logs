
# Logs Microservice

[![Docker Pulls](https://img.shields.io/docker/pulls/mtsrus/logs)](https://hub.docker.com/r/mtsrus/logs)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![NestJS](https://img.shields.io/badge/Built%20with-NestJS-E0234E?logo=nestjs)](https://nestjs.com/)

A stateless microservice for forwarding browser logs to server-side log aggregation systems (ELK, Loki, Splunk, etc.).

## Overview

The Logs microservice provides a REST API that accepts JSON log objects from browser applications and outputs them to stdout. When combined with Docker logging drivers, this enables seamless integration with enterprise log aggregation systems without requiring client-side configuration of log collectors.

### Key Features

- **Universal Integration**: Works with any log aggregation system via Docker logging drivers
- **Zero Client Dependencies**: No need for browser-side log shipping libraries
- **Deployment**: Non-root Docker image, liveness and readiness endpoints, and NestJS shutdown hooks
- **Observability**: Built-in Prometheus metrics for monitoring
- **Flexible Log Levels**: Support for debug, verbose, info, warn, and error levels
- **Structured JSON**: Client data is separated from server metadata

## Table of Contents

- [Quick Start](#quick-start)
- [Installation](#installation)
- [API Reference](#api-reference)
- [Configuration](#configuration)
- [Client Integration](#client-integration)
- [Monitoring](#monitoring)
- [Architecture](#architecture)
- [Contributing](#contributing)
- [License](#license)

## Quick Start

Run the microservice locally for testing:

```bash
docker run -it --rm -p 3000:3000 mtsrus/logs
```

Test the endpoint:

```bash
curl -i -d '{"message": "Sample log", "timestamp": "2025-12-23T10:30:00Z"}' \
     -H "Content-Type: application/json" \
     -X POST http://localhost:3000/logs/log
```

Expect `201 Created` with an empty body. The service writes one enriched JSON line to stdout. This does not confirm delivery to the downstream collector.

## Installation

### Docker

To run the current checkout rather than a published release, build with Docker BuildKit:

```bash
docker build --load -t logs:local .
docker run --rm -p 3000:3000 logs:local
```

The build runs the type checker and existing test suites. The production stage runs as `node`. For local development outside Docker, use Node.js 26, `npm ci` and `npm run start:dev`.

For production deployment:

```bash
docker run -d \
  --name logs \
  --restart always \
  -p 3000:3000 \
  --log-driver=fluentd \
  --log-opt fluentd-address=localhost:24224 \
  mtsrus/logs
```

### Docker Compose

```yaml
version: '3.8'
services:
  logs:
    image: mtsrus/logs:latest
    ports:
      - "3000:3000"
    restart: always
    logging:
      driver: fluentd
      options:
        fluentd-address: localhost:24224
        tag: browser.logs
```

### Kubernetes

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: logs-microservice
spec:
  replicas: 2
  selector:
    matchLabels:
      app: logs
  template:
    metadata:
      labels:
        app: logs
    spec:
      containers:
      - name: logs
        image: mtsrus/logs:latest
        ports:
        - containerPort: 3000
        readinessProbe:
          httpGet:
            path: /health/ready
            port: 3000
        livenessProbe:
          httpGet:
            path: /health/live
            port: 3000
        resources:
          requests:
            memory: "128Mi"
            cpu: "100m"
          limits:
            memory: "256Mi"
            cpu: "200m"
```

## API Reference

Submit one event per POST with `Content-Type: application/json`. The legacy `/log/*` prefix supports the same five routes as `/logs/*`.

### Endpoints

| Endpoint | Log Level | Description |
|----------|-----------|-------------|
| `/logs/debug` | DEBUG (20) | Detailed debugging information |
| `/logs/verbose` | TRACE (10) | Verbose/trace level logs |
| `/logs/log` | INFO (30) | General informational messages |
| `/logs/warn` | WARN (40) | Warning messages for potential issues |
| `/logs/error` | ERROR (50) | Error messages for failures |

### Request Format

```json
{
  "message": "User action completed",
  "timestamp": "2025-12-23T10:30:00Z",
  "userId": "user-123",
  "location": "https://example.com/dashboard",
  "context": {
    "feature": "checkout",
    "sessionId": "session-abc"
  }
}
```

All fields are optional. The body must be a JSON object (`{}` is valid); an empty body, a top-level array, `null` or a scalar is not an event. If present, `message` and `traceId` must be strings. Other fields may contain nested objects or arrays. Numbers must be finite in JavaScript.

Limits per event: **100 KiB** after decompression, **10** levels of objects and arrays (root = 1), **1,000** object properties and array elements combined across the whole event. These checks also apply to the legacy routes.

### Response

| Status | Meaning |
|--------|---------|
| `201 Created` | Accepted; the response body is empty. Do not call `response.json()` on success. |
| `400 Bad Request` | Malformed JSON, invalid event shape, field type, count or nesting depth. |
| `413 Payload Too Large` | The decoded JSON body exceeds 100 KiB. |
| `415 Unsupported Media Type` | Missing or unsupported content type, charset or encoding. |

Example error:

```json
{
  "statusCode": 400,
  "message": "Invalid JSON body"
}
```

### Stdout contract

For `POST /logs/log` with `{"message":"Opened","page":"home"}`, `User-Agent: example` and `X-Trace-Id: abc`, the service writes one structured JSON line:

```json
{"message":"Opened","source":"browser","traceId":"abc","client":{"userAgent":"example","ip":"not set"},"data":{"page":"home"},"time":1798378508462,"level":30,"service":"front-logs"}
```

- `time` is the server's Unix time in milliseconds, `level` comes from the route and `service` is `front-logs`. The client cannot override these fields.
- `message` defaults to `Client log`. `X-Trace-Id` takes precedence over the body's `traceId`; if both are absent the field is omitted.
- `User-Agent` and `X-Real-IP` supply the client metadata. Missing values become `not set`. Only trust the IP if a trusted reverse proxy overwrites `X-Real-IP`.
- Every body property except `message` and `traceId` goes into `data`, including names that match server fields. When upgrading, update collector mappings and queries to use `client.userAgent`, `client.ip` and `data.*` instead of top-level fields.
- Internal NestJS logs share stdout but do not use the browser envelope.

## Configuration

### Environment Variables

The microservice can be configured using the following environment variables:

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP server port |
| `NODE_ENV` | `production` in Docker | Node.js environment |

### Docker Logging Drivers

Configure your Docker logging driver to forward stdout to your log aggregation system. Examples:

#### Fluentd
```bash
docker run -d \
  --log-driver=fluentd \
  --log-opt fluentd-address=localhost:24224 \
  --log-opt tag="browser.{{.Name}}" \
  mtsrus/logs
```

#### Syslog
```bash
docker run -d \
  --log-driver=syslog \
  --log-opt syslog-address=tcp://192.168.0.1:514 \
  mtsrus/logs
```

#### AWS CloudWatch
```bash
docker run -d \
  --log-driver=awslogs \
  --log-opt awslogs-region=us-east-1 \
  --log-opt awslogs-group=browser-logs \
  mtsrus/logs
```

## Client Integration

### JavaScript/TypeScript

```typescript
class LogService {
  private readonly endpoint: string;

  constructor(endpoint: string = '/logs') {
    this.endpoint = endpoint;
  }

  async log(level: 'debug' | 'verbose' | 'log' | 'warn' | 'error', data: Record<string, any>) {
    try {
      const response = await fetch(`${this.endpoint}/${level}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          timestamp: new Date().toISOString(),
          userAgent: navigator.userAgent,
          location: window.location.href,
          ...data
        })
      });
      if (!response.ok) throw new Error(`Log rejected: HTTP ${response.status}`);
    } catch (error) {
      console.error('Failed to send log:', error);
    }
  }

  info(message: string, context?: Record<string, any>) {
    return this.log('log', { message, ...context });
  }

  warn(message: string, context?: Record<string, any>) {
    return this.log('warn', { message, ...context });
  }

  error(message: string, error?: Error, context?: Record<string, any>) {
    return this.log('error', {
      message,
      error: error?.message,
      stack: error?.stack,
      ...context
    });
  }
}

// Usage
const logger = new LogService(); // Same-origin proxy to the logs service
logger.info('User logged in', { userId: '123' });
logger.error('Payment failed', new Error('Timeout'), { orderId: 'order-456' });
```

### React Integration

```typescript
import { useEffect } from 'react';

export function useErrorLogger(logEndpoint: string) {
  useEffect(() => {
    const errorHandler = (event: ErrorEvent) => {
      fetch(`${logEndpoint}/error`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: event.message,
          filename: event.filename,
          lineno: event.lineno,
          colno: event.colno,
          error: event.error?.stack,
          timestamp: new Date().toISOString(),
          userAgent: navigator.userAgent,
          location: window.location.href
        })
      });
    };

    window.addEventListener('error', errorHandler);
    return () => window.removeEventListener('error', errorHandler);
  }, [logEndpoint]);
}
```

## Monitoring

`GET /health/live` and `GET /health/ready` return `200` with `{"status":"ok"}` during normal operation. Readiness switches to `503` during shutdown before the HTTP listener closes. Neither probe checks the external logging driver or collector.

### Prometheus Metrics

`GET /metrics` exposes Node.js and process metrics plus these application metrics:

| Metric | Type | Labels and meaning |
|--------|------|--------------------|
| `logs_received_total` | Counter | Accepted events by `level` (`trace`, `debug`, `info`, `warn`, `error`) |
| `logs_rejected_total` | Counter | Failed submissions by `reason` (`invalid_body`, `too_large`, `unsupported_media_type`, `other`) |
| `logs_received_bytes_total` | Counter | Decoded body bytes of accepted events |
| `logs_payload_bytes` | Histogram | Decoded body size of accepted events |
| `http_requests_total` | Counter | Completed requests by `route` and `status` |
| `http_request_duration_seconds` | Histogram | Request duration including body parsing by `route` |

Unknown paths share the `other` route. Log counters cover POSTs to the ten ingestion routes, not probes or unknown paths. Import [the Grafana dashboard](monitoring/grafana.json) and select the Prometheus data source and scrape job.

**Example Prometheus Configuration:**

```yaml
scrape_configs:
  - job_name: 'logs-microservice'
    static_configs:
      - targets: ['logs:3000']
    metrics_path: '/metrics'
```

**Security Note**: Restrict access to `/metrics` via your reverse proxy if exposing the service publicly.

## Architecture

### How It Works

```
┌─────────────┐      HTTP POST      ┌──────────────┐      stdout      ┌─────────────┐
│   Browser   │ ─────────────────> │ Logs Service │ ───────────────> │   Docker    │
│ Application │  JSON Payload       │  (NestJS)    │  Structured Log  │   Logging   │
└─────────────┘                     └──────────────┘                  │   Driver    │
                                                                       └──────┬──────┘
                                                                              │
                                                                              ▼
                                                                    ┌──────────────────┐
                                                                    │  Log Aggregation │
                                                                    │  (ELK/Loki/etc)  │
                                                                    └──────────────────┘
```

### Design Principles

1. **Simplicity**: Single responsibility - accept logs and output to stdout
2. **Scalability**: Stateless design enables horizontal scaling
3. **Reliability**: Built on NestJS with production-grade error handling
4. **Flexibility**: Agnostic to log aggregation backend

### Technology Stack

- **Framework**: [NestJS](https://nestjs.com/) - Enterprise-grade Node.js framework
- **Runtime**: Node.js 26 LTS
- **Containerization**: Docker
- **Monitoring**: Prometheus metrics

## Security Considerations

- **Input Validation**: The service checks the event envelope and limits described above. Senders are responsible for excluding sensitive information; the service does not redact fields.
- **No Data Storage**: Logs are immediately output to stdout, no persistence
- **CORS**: Configure CORS headers in your reverse proxy
- **Rate Limiting**: Implement rate limiting at proxy/ingress level
- **Authentication**: Add authentication via reverse proxy if needed

## Contributing

We welcome contributions! Please see our [Contributing Guide](CONTRIBUTING.md) for details.

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'feat: add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Support

- **Issues**: [GitHub Issues](https://github.com/MobileTeleSystems/logs/issues)
- **Security**: See [SECURITY.md](SECURITY.md) for reporting vulnerabilities

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for a list of changes.

---

**Maintained by**: [MobileTeleSystems](https://github.com/MobileTeleSystems)
**Contributors**: [LabEG](https://github.com/LabEG)
