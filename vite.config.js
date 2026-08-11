// vite.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Example: Create a 'vendor' chunk for commonly used libraries
          if (id.includes('node_modules')) {
            // Group specific node_modules into a single vendor chunk
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router-dom')) {
              return 'vendor-react';
            }
            // You can create other vendor chunks if desired, e.g., 'vendor-firebase'
            if (id.includes('firebase')) {
              return 'vendor-firebase';
            }
            // Default vendor chunk for other node_modules
            return 'vendor';
          }
        }
      }
    },
    // Optional: Adjust the warning limit if you have specific reasons to have larger chunks
    // chunkSizeWarningLimit: 1000 // Increase to 1000 KiB (1MB) if needed, but try to optimize first
  },
});