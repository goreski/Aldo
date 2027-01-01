import tok from "readable-stream";

const t = tok as any;
t.Readable.toWeb = (r: AsyncIterable<Uint8Array>) => {
  const i = r[Symbol.asyncIterator]();
  return new ReadableStream({
    async pull(k) { const { done, value } = await i.next(); if (done) k.close(); else k.enqueue(new Uint8Array(value)); },
    async cancel() { await i.return?.(); },
  });
};
t.Readable.fromWeb = (w: ReadableStream<Uint8Array>) => t.Readable.from((async function* () {
  const c = w.getReader();
  for (let x = await c.read(); !x.done; x = await c.read()) yield Buffer.from(x.value);
})(), { objectMode: false });
export default t;
export const { Readable, Writable, Transform, PassThrough, Duplex, Stream } = t;
export const { pipeline, finished } = t.promises;
