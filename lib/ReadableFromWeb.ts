import { Readable, type ReadableOptions } from "readable-stream";

/**
 * Wrapper for ReadableStream that converts it into a readable-stream Readable.
 * The implementation loosely follows the example laid out by Node's internal implementation:
 * https://github.com/nodejs/node/blob/0b676736a0e9ab4939c195a516aa7e82fcd839aa/lib/internal/webstreams/adapters.js#L512
 */
class ReadableFromWeb<T> extends Readable {
  private readonly reader: ReadableStreamDefaultReader<T>;
  private readerClosed: boolean;

  public constructor(stream: Readonly<ReadableStream<T>>, options?: Readonly<ReadableOptions>) {
    super(options);
    this.reader = stream.getReader();
    this.readerClosed = false;
    this.reader.closed
      .catch((error?: Error) => {
        this.destroy(error);
      })
      .finally(() => {
        this.readerClosed = true;
      });
  }

  public _read(): void {
    this.reader
      .read()
      .then((chunk: Readonly<ReadableStreamReadResult<T>>) => {
        if (!this.destroyed) {
          if (chunk.done) {
            this.push(null);
          } else if (!this.readerClosed) {
            this.push(chunk.value);
          }
        }
      })
      .catch((error?: Error) => {
        this.destroy(error);
      });
  }

  public destroy(error?: Error): this {
    if (!this.readerClosed) {
      this.reader.cancel(error).catch(() => {
        // Because this logic is synchronous, and the cancel method is not,
        // the error from cancel itself can never be propagated.
      });
    }
    return super.destroy(error);
  }
}

const readableFromWeb = <T>(
  stream: Readonly<ReadableStream<T>>,
  options?: Readonly<ReadableOptions>,
): Readable => new ReadableFromWeb<T>(stream, options);

export { ReadableFromWeb, readableFromWeb };
