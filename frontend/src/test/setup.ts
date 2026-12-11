import "@testing-library/jest-dom";
import { vi } from "vitest";

// jsdom does not implement canvas 2D context, URL.createObjectURL, or anchor download navigation
HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
HTMLAnchorElement.prototype.click = vi.fn();
URL.createObjectURL = vi.fn(() => "blob:mock-preview-url");
URL.revokeObjectURL = vi.fn();
