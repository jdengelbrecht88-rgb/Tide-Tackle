import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative asset paths, so the same build works at the site root or under a
  // sub-path such as GitHub Pages' /Tide-Tackle/. Routing uses the URL hash,
  // so no server rewrites are needed either way.
  base: './',
  plugins: [react()],
  test: { environment: 'node' },
} as never);
