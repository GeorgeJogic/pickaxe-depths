import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@core': path.resolve(__dirname, 'src/core'),
      '@ecs': path.resolve(__dirname, 'src/ecs'),
      '@data': path.resolve(__dirname, 'src/data'),
      '@render': path.resolve(__dirname, 'src/render'),
      '@physics': path.resolve(__dirname, 'src/physics'),
      '@ui': path.resolve(__dirname, 'src/ui'),
      '@audio': path.resolve(__dirname, 'src/audio'),
      '@ai': path.resolve(__dirname, 'src/ai'),
      '@gameplay': path.resolve(__dirname, 'src/gameplay'),
      '@save': path.resolve(__dirname, 'src/save'),
      '@net': path.resolve(__dirname, 'src/net'),
      '@tools': path.resolve(__dirname, 'src/tools'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/tests/**/*.test.ts'],
  },
});
