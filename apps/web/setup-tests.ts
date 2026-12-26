import * as matchers from '@testing-library/jest-dom/matchers';

import { server } from '@/mocks/server';

expect.extend(matchers);

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

class VisualViewportStub {
  height = 768;
  width = 1024;
  offsetLeft = 0;
  offsetTop = 0;
  pageLeft = 0;
  pageTop = 0;
  scale = 1;
  addEventListener() {}
  removeEventListener() {}
  dispatchEvent() {
    return true;
  }
}

window.ResizeObserver = window.ResizeObserver || ResizeObserverStub;
window.visualViewport =
  window.visualViewport ||
  (new VisualViewportStub() as unknown as VisualViewport);

beforeAll(() => server.listen());

afterEach(() => server.resetHandlers());

afterAll(() => server.close());
