import '@testing-library/jest-dom/vitest'

// jsdom has no ResizeObserver; Radix primitives (e.g. Checkbox) use it.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.test/prod/')
