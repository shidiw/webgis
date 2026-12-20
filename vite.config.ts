import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// Vite 构建配置：前端工程化（对应招聘要求中的 Webpack/Vite 构建工具）
export default defineConfig({
  // 相对基础路径：GitHub Pages 项目站点部署在 /仓库名/ 子路径下也能正确加载资源
  base: './',
  plugins: [vue()],
  server: {
    port: 5173,
    open: true,
    proxy: {
      '/api': { target: 'http://localhost:3001', changeOrigin: true },
      '/geoserver': { target: 'http://localhost:8080', changeOrigin: true },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': { target: 'http://localhost:3001', changeOrigin: true },
      '/geoserver': { target: 'http://localhost:8080', changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          'openlayers': ['ol'],
        },
      },
    },
  },
})
