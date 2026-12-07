// Image decoder for formats the browser can't draw itself (TIFF): ffmpeg
// compiled to WebAssembly, running in a worker in this browser tab. The
// engine (~31 MB) is fetched once from jsDelivr the first time a TIFF is
// opened; files are never uploaded anywhere.
import { extOf, mimeFor } from "../kinds";

const CORE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm";

let ready = null;
let queue = Promise.resolve();

async function engine(status) {
  if (!ready) {
    ready = (async () => {
      const [{ FFmpeg }, { toBlobURL }] = await Promise.all([import("@ffmpeg/ffmpeg"), import("@ffmpeg/util")]);
      const ff = new FFmpeg();
      status?.("Getting the image decoder ready (one time, about 31 MB)…");
      const coreURL = await toBlobURL(`${CORE}/ffmpeg-core.js`, "text/javascript");
      const wasmURL = await toBlobURL(`${CORE}/ffmpeg-core.wasm`, "application/wasm", true, ({ received, total }) => {
        if (total > 0) status?.(`Getting the image decoder ready… ${Math.round((received / total) * 100)}%`);
      });
      await ff.load({ coreURL, wasmURL });
      return ff;
    })().catch((err) => {
      ready = null;
      throw new Error("The image decoder couldn't load. Check the internet connection and try again.", { cause: err });
    });
  }
  return ready;
}

// One ffmpeg run at a time: inputs in, `args`, one output file back
function exec(inputs, args, outFile, { progress, status } = {}) {
  const job = queue.then(async () => {
    const ff = await engine(status);
    status?.("Working on it…");
    const logs = [];
    const onLog = ({ message }) => { logs.push(message); if (logs.length > 40) logs.shift(); };
    const onProgress = ({ progress: p }) => { if (p >= 0 && p <= 1) progress?.(p); };
    ff.on("log", onLog);
    ff.on("progress", onProgress);
    const names = [];
    try {
      for (const [i, file] of inputs.entries()) {
        const name = `in${i}.${extOf(file.name) || "bin"}`;
        await ff.writeFile(name, new Uint8Array(await file.arrayBuffer()));
        names.push(name);
      }
      const code = await ff.exec(args(names));
      if (code !== 0) {
        const why = logs.reverse().find((l) => /error|invalid|not supported|unknown|no such/i.test(l));
        throw new Error(why ? `The file couldn't be converted: ${why.trim()}` : "The file couldn't be converted.");
      }
      const data = await ff.readFile(outFile);
      return new Blob([data], { type: mimeFor(extOf(outFile)) });
    } catch (err) {
      if (/memory|out of bounds|abort/i.test(err?.message || "")) {
        // A crashed engine can't be reused; start a fresh one next time
        ff.terminate();
        ready = null;
        throw new Error("That image is too large to convert in the browser.", { cause: err });
      }
      throw err;
    } finally {
      ff.off("log", onLog);
      ff.off("progress", onProgress);
      for (const n of [...names, outFile]) { try { await ff.deleteFile(n); } catch { /* not there */ } }
    }
  });
  queue = job.catch(() => {});
  return job;
}

// TIFF and other images the browser can't draw -> PNG (for the image engine)
export async function decodeToPng(file) {
  return exec([file], ([i]) => ["-i", i, "-frames:v", "1", "out.png"], "out.png");
}
