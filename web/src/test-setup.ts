// SPDX-License-Identifier: AGPL-3.0-only
import '@testing-library/jest-dom/vitest';

// jsdom has no ResizeObserver; the uPlot wrapper observes its container.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
}
