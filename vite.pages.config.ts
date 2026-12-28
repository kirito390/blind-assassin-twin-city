import baseConfig from "./vite.config";

// Unified with the default build: HashRouter in src/main.tsx handles GitHub Pages subpaths,
// so `npm run build` and `npm run build:pages` produce the exact same dist/ artifact.
export default baseConfig;
