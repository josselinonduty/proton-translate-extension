import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

// The plugin stands a fake in for the browser's APIs.
export default defineConfig({ plugins: [WxtVitest()], test: { include: ['tests/**/*.test.ts'] } });
