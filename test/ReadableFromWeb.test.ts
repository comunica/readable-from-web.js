import { describe, expect, it, vi } from "vitest";
import { Readable } from "readable-stream";
import readableToWeb from "readable-stream-node-to-web";
import streamToString from "stream-to-string";
import { readableFromWeb } from "../lib/ReadableFromWeb";

describe("readableToWeb", () => {
  const expectedError = new Error("Expected error");

  it("should handle conversion", async () => {
    const originalStream = Readable.from("abc");
    vi.spyOn(originalStream, "_read");
    await expect(streamToString(readableFromWeb(readableToWeb(originalStream)))).resolves.toBe(
      "abc",
    );
    expect(originalStream._read).toHaveBeenCalledOnce();
  });

  it("should forward errors from the original stream", async () => {
    const originalStream = Readable.from("abc");
    vi.spyOn(originalStream, "_read").mockThrow(expectedError);
    await expect(streamToString(readableFromWeb(readableToWeb(originalStream)))).rejects.toThrow(
      expectedError.message,
    );
    expect(originalStream._read).toHaveBeenCalledOnce();
  });

  it("should destroy the original stream", async () => {
    const originalStream = Readable.from("abc");
    vi.spyOn(originalStream, "destroy");
    readableFromWeb(readableToWeb(originalStream)).destroy();
    expect(originalStream.destroy).toHaveBeenCalledExactlyOnceWith();
  });

  it("should destroy the original stream with provided error", async () => {
    const originalStream = Readable.from("abc");
    vi.spyOn(originalStream, "destroy");
    await expect(
      streamToString(readableFromWeb(readableToWeb(originalStream)).destroy(expectedError)),
    ).rejects.toThrow(expectedError.message);
    expect(originalStream.destroy).toHaveBeenCalledExactlyOnceWith();
  });

  it("should not push after the instance was closed", () => {
    let readResolve!: (value: Readonly<ReadableStreamReadResult<string>>) => void;
    const mockReader = {
      closed: new Promise<void>(() => {}),
      read: vi.fn().mockReturnValue(
        new Promise<Readonly<ReadableStreamReadResult<string>>>((resolve) => {
          readResolve = resolve;
        }),
      ),
      cancel: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReadableStreamDefaultReader<string>;
    const whatwgStream = new ReadableStream<string>();
    vi.spyOn(whatwgStream, "getReader").mockReturnValue(mockReader);
    const instance = readableFromWeb(whatwgStream);
    vi.spyOn(instance, "push");
    instance._read(16);
    expect(instance.push).not.toHaveBeenCalled();
    // Close before the pending read resolves: a late chunk must not be pushed.
    instance.destroy();
    readResolve({ done: false, value: "abc" });
    expect(instance.push).not.toHaveBeenCalled();
  });

  it("should not push after the reader was closed", async () => {
    let readResolve!: (value: Readonly<ReadableStreamReadResult<string>>) => void;
    let closeResolve!: () => void;
    const mockReader = {
      closed: new Promise<void>((resolve) => {
        closeResolve = resolve;
      }),
      read: vi.fn().mockReturnValue(
        new Promise<Readonly<ReadableStreamReadResult<string>>>((resolve) => {
          readResolve = resolve;
        }),
      ),
      cancel: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReadableStreamDefaultReader<string>;
    const whatwgStream = new ReadableStream<string>();
    vi.spyOn(whatwgStream, "getReader").mockReturnValue(mockReader);
    const instance = readableFromWeb(whatwgStream);
    vi.spyOn(instance, "push");
    instance._read(16);
    expect(instance.push).not.toHaveBeenCalled();
    // Close the reader before the pending read resolves: a late chunk must not be pushed.
    closeResolve();
    // Let the close callback fire, which seems to happen slower in browsers
    await new Promise((resolve) => setTimeout(resolve));
    readResolve({ done: false, value: "abc" });
    expect(instance.push).not.toHaveBeenCalled();
  });
});
