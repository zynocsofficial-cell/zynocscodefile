import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleApiRequest } from './server/api';
import { scanSystemArchitecture } from './server/architectureScanner';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VIRTUAL_ARCH_ID = 'virtual:zynocs-architecture';
const RESOLVED_VIRTUAL_ARCH_ID = '\0' + VIRTUAL_ARCH_ID;

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'zynocs-architecture-autogen',
      resolveId(id) {
        if (id === VIRTUAL_ARCH_ID) {
          return RESOLVED_VIRTUAL_ARCH_ID;
        }
      },
      load(id) {
        if (id === RESOLVED_VIRTUAL_ARCH_ID) {
          const snapshot = scanSystemArchitecture(__dirname);
          return `export default ${JSON.stringify(snapshot)};`;
        }
      },
      handleHotUpdate({ file, server }) {
        if (
          file.includes('/src/modules/') ||
          file.includes('/src/services/') ||
          file.includes('/src/db/') ||
          file.includes('/server/') ||
          file.includes('/api/') ||
          file.endsWith('package.json') ||
          file.endsWith('vercel.json')
        ) {
          const mod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_ARCH_ID);
          if (mod) {
            server.moduleGraph.invalidateModule(mod);
          }
        }
      }
    },
    {
      name: 'zynocs-api-backend',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (req.url && req.url.startsWith('/api')) {
            try {
              const handled = await handleApiRequest(req, res);
              if (handled) return;
            } catch (err: any) {
              console.error('API Error:', err);
              res.statusCode = 500;
              res.end(JSON.stringify({ error: err?.message || 'Internal Server Error' }));
              return;
            }
          }
          next();
        });
      }
    }
  ],
  server: {
    host: true,
    port: 5173
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  },
  build: {
    outDir: 'dist',
    sourcemap: false
  }
});
