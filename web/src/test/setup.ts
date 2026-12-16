import '@testing-library/jest-dom/vitest'

// jsdom has no ResizeObserver; Radix primitives (e.g. Checkbox) use it.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.test/prod/')

// jsdom has no media playback. Tests spy on these to see what was played.
Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, writable: true, value: () => Promise.resolve() })
Object.defineProperty(HTMLMediaElement.prototype, 'pause', { configurable: true, writable: true, value: () => {} })
