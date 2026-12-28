import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

/**
 * GitHub Pages 专用构建配置。
 * 说明：模板 src/main.tsx 使用未设 basename 的 BrowserRouter，src/App.tsx 只匹配 "/"，
 * 直接部署到 https://<user>.github.io/<repo>/ 子路径时会匹配不到路由而白屏。
 * 本配置在构建内存中把 App.tsx 的路由 path 替换为 "*"（不改任何磁盘上的模板源文件），
 * 并输出到独立的 dist-pages/ 目录（不触碰 dist/ 与 .game-build-files.json）。
 */
export default defineConfig({
  base: "./",
  plugins: [
    {
      name: "pages-wildcard-route",
      enforce: "pre",
      transform(code, id) {
        if (id.replace(/\\/g, "/").endsWith("src/App.tsx") && code.includes('<Route path="/"')) {
          return code.replace('<Route path="/"', '<Route path="*"');
        }
        return null;
      },
    },
    react(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(rootDir, "./src"),
    },
  },
  build: {
    outDir: "dist-pages",
    emptyOutDir: true,
  },
});
