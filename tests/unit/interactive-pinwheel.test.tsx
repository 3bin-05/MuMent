import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { InteractivePinwheel } from "@/components/home/InteractivePinwheel";

function parseRotateDeg(transformValue: string): number {
  const match = /rotate\(([-\d.]+)deg\)/.exec(transformValue);
  return match?.[1] ? Number.parseFloat(match[1]) : 0;
}

function getLayerImgs(container: HTMLElement): [HTMLImageElement, HTMLImageElement, HTMLImageElement] {
  const imgs = Array.from(container.querySelectorAll("img"));
  expect(imgs).toHaveLength(3);
  const [standImg, bladesImg, pivotImg] = imgs;
  if (!standImg || !bladesImg || !pivotImg) {
    throw new Error("Expected 3 layered pinwheel images");
  }
  return [standImg, bladesImg, pivotImg];
}

function mockMatchMedia(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)" ? matches : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe("InteractivePinwheel", () => {
  let rafCallbacks: Map<number, FrameRequestCallback>;
  let nextRafId: number;
  let currentNow: number;

  const advanceFrames = (count: number, stepMs = 16) => {
    for (let i = 0; i < count; i += 1) {
      currentNow += stepMs;
      const pending = Array.from(rafCallbacks.entries());
      rafCallbacks.clear();
      for (const [, cb] of pending) {
        cb(currentNow);
      }
    }
  };

  beforeEach(() => {
    if (typeof window.PointerEvent === "undefined") {
      class MockPointerEvent extends MouseEvent {
        readonly pointerId: number;
        readonly pointerType: string;

        constructor(type: string, params: PointerEventInit = {}) {
          super(type, params);
          this.pointerId = params.pointerId ?? 0;
          this.pointerType = params.pointerType ?? "";
        }
      }
      Object.defineProperty(window, "PointerEvent", {
        writable: true,
        configurable: true,
        value: MockPointerEvent,
      });
    }

    mockMatchMedia(false);
    rafCallbacks = new Map();
    nextRafId = 1;
    currentNow = 1000;

    vi.spyOn(performance, "now").mockImplementation(() => currentNow);
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      const id = nextRafId;
      nextRafId += 1;
      rafCallbacks.set(id, cb);
      return id;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
      rafCallbacks.delete(id);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders separated stand, rotating blades, and pivot layers with exact pivot origin", () => {
    const { container } = render(<InteractivePinwheel />);
    const control = screen.getByRole("button", {
      name: /Interactive µMENT pinwheel/i,
    });
    expect(control.className).toContain("cursor-grab");

    const [standImg, bladesImg, pivotImg] = getLayerImgs(container);
    expect(standImg.getAttribute("src")).toContain("pinwheel-stand");
    expect(bladesImg.getAttribute("src")).toContain("pinwheel-blades");
    expect(pivotImg.getAttribute("src")).toContain("pinwheel-pivot");

    expect(bladesImg.style.transformOrigin).toBe("49.9512% 50.1465%");
    expect(standImg.style.transform).toBe("");
    expect(pivotImg.style.transform).toBe("");
  });

  it("accelerates on repeated clicks and slows down via friction to a full stop", () => {
    const { container } = render(<InteractivePinwheel />);
    const control = screen.getByRole("button", {
      name: /Interactive µMENT pinwheel/i,
    });
    const [, bladesImg] = getLayerImgs(container);

    fireEvent.click(control);
    act(() => {
      advanceFrames(2, 20);
    });
    const afterOneClick = parseRotateDeg(bladesImg.style.transform);
    expect(afterOneClick).toBeGreaterThan(0);

    fireEvent.click(control);
    act(() => {
      advanceFrames(2, 20);
    });
    const afterTwoClicks = parseRotateDeg(bladesImg.style.transform);
    const secondClickStep = afterTwoClicks - afterOneClick;
    expect(secondClickStep).toBeGreaterThan(afterOneClick);

    // Let friction bring the blades cleanly to rest and stop rAF
    act(() => {
      advanceFrames(300, 40);
    });
    expect(rafCallbacks.size).toBe(0);
  });

  it("spins gently on mouse hover and coasts down on mouse leave", () => {
    const { container } = render(<InteractivePinwheel />);
    const control = screen.getByRole("button", {
      name: /Interactive µMENT pinwheel/i,
    });
    const [, bladesImg] = getLayerImgs(container);

    fireEvent.pointerEnter(control, { pointerType: "mouse" });
    act(() => {
      advanceFrames(20, 25);
    });
    const hoverDeg = parseRotateDeg(bladesImg.style.transform);
    expect(hoverDeg).toBeGreaterThan(5);

    fireEvent.pointerLeave(control, { pointerType: "mouse" });
    act(() => {
      advanceFrames(250, 40);
    });
    expect(rafCallbacks.size).toBe(0);
  });

  it("rotates in either direction on drag, toggles grab/grabbing cursor, and coasts with momentum", () => {
    const { container } = render(<InteractivePinwheel />);
    const control = screen.getByRole("button", {
      name: /Interactive µMENT pinwheel/i,
    });
    const [, bladesImg] = getLayerImgs(container);

    vi.spyOn(control, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 176,
      height: 176,
      right: 176,
      bottom: 176,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // Pivot is at (88, 88). Dragging from top (88, 20) to right (140, 88) is +90 deg clockwise.
    fireEvent.pointerDown(control, {
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      clientX: 88,
      clientY: 20,
    });
    expect(control.className).toContain("cursor-grabbing");

    currentNow += 20;
    fireEvent.pointerMove(control, {
      pointerId: 1,
      pointerType: "mouse",
      clientX: 140,
      clientY: 88,
    });
    const draggedClockwise = parseRotateDeg(bladesImg.style.transform);
    expect(draggedClockwise).toBeGreaterThan(45);

    // Drag counter-clockwise back past the top toward left (30, 88)
    currentNow += 20;
    fireEvent.pointerMove(control, {
      pointerId: 1,
      pointerType: "mouse",
      clientX: 88,
      clientY: 20,
    });
    currentNow += 20;
    fireEvent.pointerMove(control, {
      pointerId: 1,
      pointerType: "mouse",
      clientX: 30,
      clientY: 88,
    });
    const draggedCcw = parseRotateDeg(bladesImg.style.transform);
    expect(draggedCcw).toBeLessThan(0);

    fireEvent.pointerUp(control, {
      pointerId: 1,
      pointerType: "mouse",
      clientX: 30,
      clientY: 88,
    });
    expect(control.className).toContain("cursor-grab");
    expect(control.className).not.toContain("cursor-grabbing");

    // Momentum continues spinning counter-clockwise before friction stops it
    act(() => {
      advanceFrames(5, 20);
    });
    const coastedCcw = parseRotateDeg(bladesImg.style.transform);
    expect(coastedCcw).toBeLessThan(draggedCcw);
  });

  it("respects prefers-reduced-motion by avoiding continuous rAF loops", () => {
    mockMatchMedia(true);
    const { container } = render(<InteractivePinwheel />);
    const control = screen.getByRole("button", {
      name: /Interactive µMENT pinwheel/i,
    });
    const [, bladesImg] = getLayerImgs(container);

    fireEvent.pointerEnter(control, { pointerType: "mouse" });
    expect(rafCallbacks.size).toBe(0);

    fireEvent.click(control);
    expect(rafCallbacks.size).toBe(0);
    expect(parseRotateDeg(bladesImg.style.transform)).toBe(30);
  });
});
