/* NAVA cover guard, second opinion: NSFWJS (MIT, https://github.com/infinitered/nsfwjs, model by GantMan,
   https://github.com/GantMan/nsfw_model, MIT) InceptionV3, five classes (Drawing, Hentai, Neutral, Porn, Sexy).
   Runs on the WebAssembly backend, so no native TensorFlow build is needed.
   Usage: node tools/cover_nsfwjs.cjs list.json out.json   (list.json = ["path/a.jpg", ...], RGB JPEGs)
   Needs: npm i --no-save nsfwjs@4.3.0 @tensorflow/tfjs@4.22.0 @tensorflow/tfjs-backend-wasm@4.22.0 jpeg-js@0.4.4 */
const fs = require("fs");
const tf = require("@tensorflow/tfjs");
require("@tensorflow/tfjs-backend-wasm");
const nsfw = require("nsfwjs");
const jpeg = require("jpeg-js");

(async () => {
  const [listF, outF] = process.argv.slice(2);
  const files = JSON.parse(fs.readFileSync(listF, "utf8"));
  await tf.setBackend("wasm"); await tf.ready();
  const model = await nsfw.load("InceptionV3", { size: 299 });
  const out = {};
  for (const f of files) {
    try {
      const j = jpeg.decode(fs.readFileSync(f), { useTArray: true, formatAsRGBA: false, maxMemoryUsageInMB: 256 });
      const img = tf.tensor3d(j.data, [j.height, j.width, 3], "int32");
      const p = await model.classify(img, 5); img.dispose();
      out[f] = Object.fromEntries(p.map((x) => [x.className, +x.probability.toFixed(5)]));
    } catch (e) { out[f] = { error: String(e).slice(0, 200) }; }
  }
  fs.writeFileSync(outF, JSON.stringify(out));
  console.log("nsfwjs: classified", Object.keys(out).length);
})().catch((e) => { console.error(e); process.exit(1); });
