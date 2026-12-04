import { beforeEach, describe, expect, it, vi } from "vitest";
import { Readable } from "readable-stream";
import readableToWeb from "readable-stream-node-to-web";
import streamToString from "stream-to-string";
import { readableFromWeb } from "../lib/ReadableFromWeb";

describe("readableToWeb", () => {
  const expectedError = new Error("Expected error");

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("should handle conversion", async () => {
    const originalStream = Readable.from("abc");
    vi.spyOn(originalStream, "_read");
    expect(originalStream._read).not.toHaveBeenCalled();
    await expect(streamToString(readableFromWeb(readableToWeb(originalStream)))).resolves.toBe(
      "abc",
    );
    expect(originalStream._read).toHaveBeenCalledOnce();
  });

  it("should forward errors from the original stream", async () => {
    const originalStream = Readable.from("abc");
    vi.spyOn(originalStream, "_read").mockThrow(expectedError);
    expect(originalStream._read).not.toHaveBeenCalled();
    await expect(streamToString(readableFromWeb(readableToWeb(originalStream)))).rejects.toThrow(
      expectedError.message,
    );
    expect(originalStream._read).toHaveBeenCalledOnce();
  });

  it("should destroy the original original stream", async () => {
    const originalStream = Readable.from("abc");
    const readableStreamReadable = readableFromWeb(readableToWeb(originalStream));
    vi.spyOn(originalStream, "destroy");
    vi.spyOn(readableStreamReadable, "destroy");
    expect(originalStream.destroy).not.toHaveBeenCalled();
    expect(readableStreamReadable.destroy).not.toHaveBeenCalled();
    readableStreamReadable.destroy();
    expect(originalStream.destroy).toHaveBeenCalledExactlyOnceWith();
    expect(readableStreamReadable.destroy).toHaveBeenCalledExactlyOnceWith();
  });

  it("should destroy the original original stream with provided error", async () => {
    const originalStream = Readable.from("abc");
    const readableStreamReadable = readableFromWeb(readableToWeb(originalStream));
    vi.spyOn(originalStream, "destroy");
    vi.spyOn(readableStreamReadable, "destroy");
    expect(originalStream.destroy).not.toHaveBeenCalled();
    expect(readableStreamReadable.destroy).not.toHaveBeenCalled();
    await expect(streamToString(readableStreamReadable.destroy(expectedError))).rejects.toThrow(
      expectedError.message,
    );
    expect(originalStream.destroy).toHaveBeenCalledExactlyOnceWith();
    expect(readableStreamReadable.destroy).toHaveBeenCalledExactlyOnceWith(expectedError);
  });

  it("should destroy the original original stream with provided message", async () => {
    const expectedMessage = "expected message";
    const originalStream = Readable.from("abc");
    const readableStreamReadable = readableFromWeb(readableToWeb(originalStream));
    vi.spyOn(originalStream, "destroy");
    vi.spyOn(readableStreamReadable, "destroy");
    expect(originalStream.destroy).not.toHaveBeenCalled();
    expect(readableStreamReadable.destroy).not.toHaveBeenCalled();
    await expect(
      streamToString(readableStreamReadable.destroy(expectedMessage as any)),
    ).rejects.toThrow(expectedMessage);
    expect(originalStream.destroy).toHaveBeenCalledExactlyOnceWith();
    expect(readableStreamReadable.destroy).toHaveBeenCalledExactlyOnceWith(expectedMessage);
  });

  it("should not push after the instance was closed", async () => {
    let readResolve!: (value: Readonly<ReadableStreamReadResult<string>>) => void;
    const readPromise = new Promise<Readonly<ReadableStreamReadResult<string>>>((resolve) => {
      readResolve = resolve;
    });
    const mockReader = {
      closed: new Promise(() => {}),
      read: vi.fn().mockReturnValue(readPromise),
      cancel: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReadableStreamDefaultReader<string>;
    const whatwgStream = new ReadableStream<string>();
    vi.spyOn(whatwgStream, "getReader").mockReturnValue(mockReader);
    const instance = readableFromWeb(whatwgStream);
    vi.spyOn(instance, "push");
    instance._read(16);
    expect(instance.push).not.toHaveBeenCalled();
    // Close the instance before the pending read of the mocked original stream resolves.
    // After this, the push to the instance stream should not happen, even though the read
    // promise resolves to a value that could have been pushed.
    instance.destroy();
    readResolve({ done: false, value: "abc" });
    expect(instance.push).not.toHaveBeenCalled();
  });

  it("should not push after the reader was closed", async () => {
    let readResolve!: (value: Readonly<ReadableStreamReadResult<string>>) => void;
    const readPromise = new Promise<Readonly<ReadableStreamReadResult<string>>>((resolve) => {
      readResolve = resolve;
    });
    let closeResolve!: () => void;
    const mockReader = {
      closed: new Promise<void>((resolve) => {
        closeResolve = resolve;
      }),
      read: vi.fn().mockReturnValue(readPromise),
      cancel: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReadableStreamDefaultReader<string>;
    const whatwgStream = new ReadableStream<string>();
    vi.spyOn(whatwgStream, "getReader").mockReturnValue(mockReader);
    const instance = readableFromWeb(whatwgStream);
    vi.spyOn(instance, "push");
    instance._read(16);
    expect(instance.push).not.toHaveBeenCalled();
    // Close the reader before the pending read of the mocked original stream resolves.
    // After this, the push to the instance stream should not happen, even though the read
    // promise resolves to a value that could have been pushed.
    closeResolve();
    readResolve({ done: false, value: "abc" });
    expect(instance.push).not.toHaveBeenCalled();
  });
});
