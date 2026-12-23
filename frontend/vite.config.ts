import path from 'path';
import type { ProxyOptions } from 'vite';
import { createLogger, defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const PROXY_TARGET = process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:5000';
const CONNECTION_ERROR_CODES = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH']);

function isConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; errors?: unknown[] };
  if (typeof record.code === 'string' && CONNECTION_ERROR_CODES.has(record.code)) {
    return true;
  }
  if (Array.isArray(record.errors)) {
    return record.errors.some((inner) => isConnectionError(inner));
  }
  return false;
}

function createProxyLogger() {
  const baseLogger = createLogger();
  let lastOfflineWarningAt = 0;

  return {
    ...baseLogger,
    error(msg: string, options?: Parameters<typeof baseLogger.error>[1]) {
      if (msg.includes('http proxy error:') && isConnectionError(options?.error)) {
        const now = Date.now();
        if (now - lastOfflineWarningAt > 15000) {
          lastOfflineWarningAt = now;
          baseLogger.warn(
            `Backend API is not reachable at ${PROXY_TARGET} yet — start the backend server whenever ready (waiting for connection...)`,
            { timestamp: true }
          );
        }
        return;
      }
      baseLogger.error(msg, options);
    },
  };
}

type HttpProxyServer = Parameters<NonNullable<ProxyOptions['configure']>>[0];

function attachProxyErrorHandler(proxy: HttpProxyServer, isApi: boolean) {
  proxy.on('error', (err, _req, res) => {
    if (!res || !('writeHead' in res) || res.headersSent || res.writableEnded) {
      return;
    }

    const unavailable = isConnectionError(err);
    const status = unavailable ? 503 : 502;
    if (isApi) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          success: false,
          error: {
            code: unavailable ? 'BACKEND_UNAVAILABLE' : 'BAD_GATEWAY',
            message: unavailable
              ? `Backend server is not running (${PROXY_TARGET}). Start the backend server and try again.`
              : 'Unable to reach the backend server.',
          },
        })
      );
      return;
    }

    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(unavailable ? 'Backend server unavailable' : 'Bad gateway');
  });
}

export default defineConfig({
  plugins: [react()],
  customLogger: createProxyLogger(),
  envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom', 'zustand'],
          'vendor-motion': ['framer-motion'],
          'vendor-icons': ['lucide-react'],
        },
      },
    },
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: PROXY_TARGET,
        changeOrigin: true,
        ws: true,
        configure(proxy) {
          attachProxyErrorHandler(proxy, true);
        },
      },
      '/ws': {
        target: PROXY_TARGET,
        changeOrigin: true,
        ws: true,
        configure(proxy) {
          attachProxyErrorHandler(proxy, false);
        },
      },
      '/uploads': {
        target: PROXY_TARGET,
        changeOrigin: true,
        configure(proxy) {
          attachProxyErrorHandler(proxy, false);
        },
      },
    },
  },
});
