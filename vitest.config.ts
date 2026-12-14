import { defineConfig } from 'vitest/config';

// Engine tests only (ported from madinat-aspace-ultimate); the gateway keeps its own node:test suite.
export default defineConfig({ test: { environment: 'node', include: ['tests/engine/**/*.test.ts'] } });
