import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'url';

export default defineConfig({
  // Matches the depth-independent specifier utils/build.js resolves for the
  // library (socle/core/... instead of ../../_lib/core/...). Additive —
  // existing relative _lib/ imports keep working. Added by hand because
  // vitest.config.js is app-owned; see socle 1.6.0's update notes.
  resolve: { alias: { socle: fileURLToPath(new URL('./_lib', import.meta.url)) } },
  define: { __BASE_PATH__: '"/"', __APP_VERSION__: '"0.0.0-test"' },
  server: {
    fs: { allow: ['..'] },
  },
  test: {
    include: ['tests/unit/**/*.test.js', '_lib/**/*.test.js'],
    environment: 'node',
    setupFiles: ['./_lib/core/test-setup.js'],
    // Reuse workers across files — per-file worker setup (fake-indexeddb +
    // happy-dom) dominates suite time. Safe because files reset shared state
    // (store reset(), _resetToast(), strings reset()).
    isolate: false,
  },
});
