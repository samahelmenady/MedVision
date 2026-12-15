import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useImageSlots } from "./useImageSlots";

interface DeferredImage {
  naturalWidth: number;
  naturalHeight: number;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  src: string;
}

describe("useImageSlots stale decode guards", () => {
  const originalImage = globalThis.Image;
  const originalCreateObjectUrl = URL.createObjectURL;
  const originalRevokeObjectUrl = URL.revokeObjectURL;

  let images: DeferredImage[] = [];
  let urlCounter = 0;
  let revokeSpy: ReturnType<typeof vi.fn<(url: string) => void>>;

  beforeEach(() => {
    images = [];
    urlCounter = 0;
    revokeSpy = vi.fn<(url: string) => void>();
    URL.createObjectURL = vi.fn(() => `blob:slot-${++urlCounter}`);
    URL.revokeObjectURL = revokeSpy;

    class DeferredMockImage implements DeferredImage {
      naturalWidth = 256;
      naturalHeight = 256;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      src = "";
      constructor() {
        images.push(this);
      }
    }
    vi.stubGlobal("Image", DeferredMockImage);
  });

  afterEach(() => {
    vi.stubGlobal("Image", originalImage);
    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
  });

  it("ignores stale onload callbacks when a newer file replaces the slot", () => {
    const { result } = renderHook(() => useImageSlots());
    const first = new File([new Uint8Array([1, 2])], "first.png", { type: "image/png" });
    const second = new File([new Uint8Array([3, 4])], "second.png", { type: "image/png" });

    act(() => {
      result.current.loadFile(first);
      result.current.loadFile(second);
    });
    expect(images).toHaveLength(2);

    // Second finishes first.
    act(() => {
      images[1].onload?.();
    });
    expect(result.current.loadedImage?.name).toBe("second.png");
    expect(result.current.loadedImage?.previewUrl).toBe("blob:slot-2");

    // Stale first finishes later — must be discarded and its object URL revoked.
    act(() => {
      images[0].onload?.();
    });
    expect(result.current.loadedImage?.name).toBe("second.png");
    expect(result.current.loadedImage?.previewUrl).toBe("blob:slot-2");
    expect(revokeSpy).toHaveBeenCalledWith("blob:slot-1");
  });

  it("prevents pending decodes from repopulating a cleared slot or firing errors after unmount", () => {
    const onValidationError = vi.fn();
    const { result, unmount } = renderHook(() => useImageSlots({ onValidationError }));
    const fileA = new File([new Uint8Array([1, 2])], "alpha.png", { type: "image/png" });
    const fileB = new File([new Uint8Array([3, 4])], "beta.png", { type: "image/png" });

    act(() => {
      result.current.loadFile(fileA);
      result.current.removeImage();
    });

    act(() => {
      images[0].onload?.();
    });
    expect(result.current.loadedImage).toBeNull();
    expect(revokeSpy).toHaveBeenCalledWith("blob:slot-1");

    act(() => {
      result.current.loadFile(fileB);
    });
    unmount();

    act(() => {
      images[1].onerror?.();
    });
    expect(revokeSpy).toHaveBeenCalledWith("blob:slot-2");
    expect(onValidationError).not.toHaveBeenCalled();
  });
});
