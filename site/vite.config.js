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
     * npm links the tec-mapkit workspace as a symlink to packages/mapkit.
     * Without this, Vite resolves that symlink to its real path — which is
     * inside the repo but outside node_modules — and starts treating
     * dist/react.js as project source: it applies the React Fast Refresh
     * transform, finds the useMapEngine hook export "incompatible" with Fast
     * Refresh, and invalidates + remounts the whole tree on every HMR tick,
     * in a loop that never lets the map finish mounting. Keeping the symlink
     * path intact is what lets Vite treat it as an ordinary dependency —
     * which is what it is for a real consumer, whose copy is a plain
     * directory under node_modules with no symlink to resolve.
     */
    preserveSymlinks: true,
  },
  optimizeDeps: {
    /*
     * Without this, Vite pre-bundles tec-mapkit into .vite/deps once at
     * server startup and then keeps serving that frozen copy — so rebuilding
     * packages/mapkit/dist during development never reaches the browser
     * until the cache is cleared by hand. A real consumer never has their
     * node_modules rebuilt underneath them mid-session, so this exclusion is
     * specific to developing both halves in one repo.
     */
    exclude: ['tec-mapkit'],
  },
  server: {
    port: Number(process.env.PORT) || 5173,
  },
});
