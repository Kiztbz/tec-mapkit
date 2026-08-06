import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/*
 * Nothing tec-mapkit-specific here on purpose. This is a stock Vite React
 * app that happens to depend on tec-mapkit — see README.md for why, and for
 * the one thing that *is* specific to developing inside this monorepo
 * (rebuilding the parent package after a source change).
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    /*
     * tec-mapkit is linked in via "file:.." (see package.json), which npm
     * implements as a symlink. Without this, Vite resolves that symlink to
     * its real path — which lives *outside* node_modules from Vite's point
     * of view — and starts treating dist/react.js as project source: it
     * tries to apply the React Fast Refresh transform to it, finds the
     * useMapEngine hook export "incompatible" with Fast Refresh, and
     * invalidates + remounts the whole tree every time, in a loop that never
     * lets the map finish mounting. Keeping the symlink path intact is what
     * lets Vite recognize it as a normal (excluded-from-HMR) dependency —
     * exactly like it would for a real `npm install`, which never goes
     * through this symlink-resolution path at all.
     */
    preserveSymlinks: true,
  },
  optimizeDeps: {
    /*
     * Without this, Vite pre-bundles tec-mapkit into .vite/deps once at
     * server startup and then serves that frozen copy — so rebuilding
     * ../dist during development never reaches the browser until the cache
     * is manually cleared. A real npm install doesn't hit this (nothing
     * rebuilds node_modules/tec-mapkit/dist under a consumer's feet), so
     * this exclusion is specific to developing inside this monorepo.
     */
    exclude: ['tec-mapkit'],
  },
  server: {
    port: Number(process.env.PORT) || 5173,
  },
});
