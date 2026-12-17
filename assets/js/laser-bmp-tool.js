/*
 * Page glue for /laser-bmp-konverter/: reads dropped/chosen images through a canvas, converts them with
 * LaserBMP (assets/js/laser-bmp.js) and shows a preview plus download per file.
 * Contains no visible text: labels come from the page (template, data-* attributes).
 */
(function () {
  "use strict";
  const root = document.getElementById("laser-bmp");
  if (!root || !window.LaserBMP) return;

  const q = (sel) => root.querySelector(sel);
  const drop = q("[data-drop]"), fileInput = q("[data-file]"), results = q("[data-results]");
  const threshold = q("#laser-bmp-threshold"), thresholdValue = q("[data-threshold-value]");
  const thresholdBox = q("[data-threshold-box]"), pixel = q("#laser-bmp-pixel");
  const template = q("[data-result-template]");
  let lastFiles = [];
  let objectUrls = [];

  const isCut = () => q('input[name="laser-bmp-mode"]:checked').value === "cut";

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(root.dataset.errorLoad)); };
      img.src = url;
    });
  }

  async function convertFile(file, cut, thr) {
    const img = await loadImage(file);
    const w = img.naturalWidth, h = img.naturalHeight;
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, w, h).data;
    const bmp = LaserBMP.convert(data, w, h, { cut, threshold: thr });
    return { bmp, w, h, name: LaserBMP.outputName(file.name, cut) };
  }

  // The page text is German (content, not UI), so numbers are formatted German too.
  function formatNumber(n, digits) {
    return n.toLocaleString("de-DE", { maximumFractionDigits: digits });
  }

  function resultCard(out) {
    const card = template.content.firstElementChild.cloneNode(true);
    const url = URL.createObjectURL(new Blob([out.bmp], { type: "image/bmp" }));
    objectUrls.push(url);
    const px = parseFloat(pixel.value) || 0.1;
    card.querySelector("img").src = url;
    card.querySelector("[data-name]").textContent = out.name;
    card.querySelector("[data-px]").textContent = out.w + " × " + out.h;
    card.querySelector("[data-mm]").textContent = formatNumber(out.w * px, 1) + " × " + formatNumber(out.h * px, 1);
    card.querySelector("[data-pixel]").textContent = formatNumber(px, 2);
    card.querySelector("[data-kb]").textContent = formatNumber(out.bmp.length / 1024, 0);
    const link = card.querySelector("[data-download]");
    link.href = url;
    link.download = out.name;
    if (out.w > 2000 || out.h > 2000) {
      const warn = card.querySelector("[data-warn]");
      warn.textContent = root.dataset.warnLarge;
      warn.hidden = false;
    }
    return card;
  }

  function errorCard(file, err) {
    const card = document.createElement("article");
    card.className = "laser-bmp-card laser-bmp-error";
    const h = document.createElement("h3"); h.textContent = file.name;
    const p = document.createElement("p"); p.textContent = err.message;
    card.append(h, p);
    return card;
  }

  async function run(files) {
    lastFiles = files;
    objectUrls.forEach(URL.revokeObjectURL);
    objectUrls = [];
    results.replaceChildren();
    const cut = isCut(), thr = parseInt(threshold.value, 10);
    for (const file of files) {
      try { results.append(resultCard(await convertFile(file, cut, thr))); }
      catch (e) { results.append(errorCard(file, e)); }
    }
  }

  const rerun = () => { if (lastFiles.length) run(lastFiles); };

  root.querySelectorAll('input[name="laser-bmp-mode"]').forEach((radio) => radio.addEventListener("change", () => {
    const cut = isCut();
    thresholdBox.hidden = !cut;
    q("[data-hint-engrave]").hidden = cut;
    q("[data-hint-cut]").hidden = !cut;
    rerun();
  }));
  threshold.addEventListener("input", () => { thresholdValue.textContent = threshold.value; });
  threshold.addEventListener("change", rerun);
  pixel.addEventListener("change", rerun);

  drop.addEventListener("click", () => fileInput.click());
  drop.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); }
  });
  fileInput.addEventListener("change", () => {
    if (fileInput.files.length) run([...fileInput.files]);
    fileInput.value = "";
  });
  ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("is-over"); }));
  ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove("is-over"); }));
  drop.addEventListener("drop", (e) => {
    const files = [...e.dataTransfer.files];
    if (files.length) run(files);
  });
})();
