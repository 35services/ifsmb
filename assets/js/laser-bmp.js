/*
 * Anycubic Mega Pro laser BMP converter — JavaScript port of to_laser_bmp.py.
 *
 * The laser firmware only parses the classic BMP flavour the factory samples use:
 *   - 40-byte BITMAPINFOHEADER (Windows 3.x), pixel data at offset 54
 *   - 24 bits per pixel, uncompressed (BI_RGB)
 *   - bottom-up rows (positive height), rows padded to 4 bytes
 *
 * Pure functions, no DOM: works in the browser (window.LaserBMP) and in Node (require).
 */
(function (root) {
  "use strict";

  /** Flatten RGBA onto white in place (white = laser off). Returns the same array. */
  function flattenOnWhite(rgba) {
    for (let i = 0; i < rgba.length; i += 4) {
      const a = rgba[i + 3];
      if (a !== 255) {
        for (let c = 0; c < 3; c++) {
          rgba[i + c] = Math.round((rgba[i + c] * a + 255 * (255 - a)) / 255);
        }
        rgba[i + 3] = 255;
      }
    }
    return rgba;
  }

  /** Same luminance formula Pillow uses for convert("L"). */
  function luma(r, g, b) {
    return (r * 19595 + g * 38470 + b * 7471 + 0x8000) >> 16;
  }

  /**
   * Cut mode: pixels with brightness below `threshold` become black, the rest white.
   * threshold 255 (default) = anything that is not pure white is black.
   */
  function applyCut(rgba, threshold) {
    if (threshold === undefined) threshold = 255;
    for (let i = 0; i < rgba.length; i += 4) {
      const v = luma(rgba[i], rgba[i + 1], rgba[i + 2]) < threshold ? 0 : 255;
      rgba[i] = rgba[i + 1] = rgba[i + 2] = v;
    }
    return rgba;
  }

  /** Encode top-down RGBA pixels as a firmware-compatible 24-bit BMP. Returns Uint8Array. */
  function encodeBMP24(rgba, width, height) {
    const rowSize = (width * 3 + 3) & ~3;
    const imageSize = rowSize * height;
    const buf = new Uint8Array(54 + imageSize);
    const dv = new DataView(buf.buffer);

    // BITMAPFILEHEADER
    buf[0] = 0x42; buf[1] = 0x4d;                // "BM"
    dv.setUint32(2, buf.length, true);           // file size
    dv.setUint32(10, 54, true);                  // pixel data offset
    // BITMAPINFOHEADER
    dv.setUint32(14, 40, true);                  // header size
    dv.setInt32(18, width, true);
    dv.setInt32(22, height, true);               // positive = bottom-up
    dv.setUint16(26, 1, true);                   // planes
    dv.setUint16(28, 24, true);                  // bits per pixel
    dv.setUint32(30, 0, true);                   // BI_RGB
    dv.setUint32(34, imageSize, true);
    dv.setInt32(38, 3780, true);                 // 96 dpi, like the samples
    dv.setInt32(42, 3780, true);

    for (let y = 0; y < height; y++) {
      const src = (height - 1 - y) * width * 4;  // bottom row first
      let dst = 54 + y * rowSize;
      for (let x = 0; x < width; x++) {
        const s = src + x * 4;
        buf[dst++] = rgba[s + 2];                // B
        buf[dst++] = rgba[s + 1];                // G
        buf[dst++] = rgba[s];                    // R
      }
    }
    return buf;
  }

  /**
   * Full pipeline. `rgba` is top-down RGBA (e.g. ImageData.data); it is modified in place.
   * options: { cut: boolean, threshold: 0..255 }
   */
  function convert(rgba, width, height, options) {
    const opts = options || {};
    flattenOnWhite(rgba);
    if (opts.cut) applyCut(rgba, opts.threshold);
    return encodeBMP24(rgba, width, height);
  }

  /** Output file name, matching the Python script: spaces -> "_", suffix _cut / _laser. */
  function outputName(inputName, cut) {
    const stem = inputName.replace(/\.[^.]+$/, "").replace(/ /g, "_");
    return stem + (cut ? "_cut" : "_laser") + ".bmp";
  }

  const api = { flattenOnWhite, applyCut, encodeBMP24, convert, outputName, luma };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LaserBMP = api;
})(typeof self !== "undefined" ? self : this);
