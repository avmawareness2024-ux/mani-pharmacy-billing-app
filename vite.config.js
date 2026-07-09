import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/mani-pharmacy-billing-app/',
  plugins: [react()],
});
