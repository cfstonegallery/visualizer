(function () {
  "use strict";
  const clean = value => String(value == null ? "" : value).trim();
  const number = (value, label, zero = false) => {
    if (!clean(value) || !Number.isFinite(Number(value)) || (zero ? Number(value) < 0 : Number(value) <= 0)) throw new Error(`Enter ${zero ? "zero or a positive number" : "a number greater than zero"} for ${label}.`);
    return Number(value);
  };
  const show = value => String(Math.round(value * 10000) / 10000);
  function calculateBand(values) {
    const wallHeight = number(values.wallHeight, "wall height");
    const pieceHeight = number(values.pieceHeight, "tile height");
    const rows = number(values.bandRows, "band rows");
    if (!Number.isInteger(rows)) throw new Error("Use a whole number of tile rows in the band.");
    const joint = number(values.joint, "joint width", true);
    const distance = number(values.bandDistance, "band distance", true);
    const height = rows * pieceHeight + (rows - 1) * joint;
    if (!["bottom-from-floor", "top-from-ceiling"].includes(values.bandMeasure)) throw new Error("Choose which edge of the band the distance measures.");
    const bottom = values.bandMeasure === "bottom-from-floor" ? distance : wallHeight - distance - height;
    const top = bottom + height;
    if (bottom < 0 || top > wallHeight) throw new Error("This band extends beyond the wall. Check the distance, row count and tile height.");
    return { wallHeight, pieceHeight, rows, joint, height, bottom, top, above: wallHeight - top, belowCourses: bottom / (pieceHeight + joint), aboveCourses: (wallHeight - top) / (pieceHeight + joint) };
  }
  function buildFinishInstructions(values) {
    if (!clean(values.material) || !clean(values.surface)) throw new Error("Name the material and the surface it covers.");
    const width = number(values.pieceWidth, "finished piece width");
    const height = number(values.pieceHeight, "finished piece height");
    const types = ["one tile", "paired pieces", "color sample", "full mosaic sheet"];
    if (!types.includes(values.referenceType)) throw new Error("Choose what the reference picture shows.");
    const lines = [`Material: ${clean(values.material)}.`, `Covered surface only: ${clean(values.surface)}.`,
      `Reference picture shows: ${values.referenceType}.`, `Installed individual piece: ${show(width)} by ${show(height)} inches. Do not use the outside shape of a reference picture as the installed tile shape.`];
    if (values.referenceType === "paired pieces") lines.push("The picture shows two pieces together. Keep their separate outlines and apply the maker's individual-piece measurements, not those of the combined picture.");
    if (values.referenceType === "color sample") lines.push("This reference controls color and surface only; the confirmed installed piece measurements control its shape and size.");
    if (values.referenceType === "full mosaic sheet") lines.push("The full maker sheet, its direction and decimal repeats control overall mosaic scale. Use the separate full-sheet checker; these individual-piece measurements are only a second check.");
    if (clean(values.parentWidth) || clean(values.parentHeight)) {
      const parentWidth = number(values.parentWidth, "original tile width");
      const parentHeight = number(values.parentHeight, "original tile height");
      if (!((width <= parentWidth && height <= parentHeight) || (width <= parentHeight && height <= parentWidth))) throw new Error("The finished cut does not fit inside the original tile in either direction. Check both sizes.");
      lines.push(`Original uncut tile: ${show(parentWidth)} by ${show(parentHeight)} inches. Finished cut: ${show(width)} by ${show(height)} inches. Show varied cropped portions of the original face. Do not shrink the complete original face into every smaller piece. This does not confirm cutting availability or an ordering quantity.`);
    }
    let band = null;
    if (values.hasBand) {
      if (!clean(values.bandSurface) || !clean(values.bandFinish)) throw new Error("State the band's finish and exactly which walls receive it.");
      band = calculateBand(values);
      lines.push(`Band location: ${clean(values.bandSurface)}. Stop the band and its edging at that boundary; do not carry them onto other walls or into mirror reflections of other walls.`,
        `Wall height: ${show(band.wallHeight)} inches. Band: exactly ${band.rows} rows of ${show(height)}-inch-high tile, ${show(band.height)} inches of tile and internal joints. Finish: ${clean(values.bandFinish)}.`,
        `BOTTOM of band is ${show(band.bottom)} inches above floor. TOP is ${show(band.top)} inches above floor, leaving ${show(band.above)} inches from its top to ceiling.`,
        `Approximate row check using the same tile height above and below: ${show(band.belowCourses)} courses below and ${show(band.aboveCourses)} courses above. ${band.joint === 0 ? "Nominal sizes only, with no allowance for grout." : `Internal joint width is ${show(band.joint)} inches; edge joints and cuts still need separate checking.`} Edging thickness is not included.`,
        clean(values.trim) ? `Edging: ${clean(values.trim)}.` : "Edging is not specified; do not invent it.");
    }
    if (clean(values.grout)) lines.push(`Grout for this surface only: ${clean(values.grout)}. Preserve the tile's own color and veining; change the filled joints rather than washing out the material.`);
    if (clean(values.keep)) lines.push(`Keep unchanged: ${clean(values.keep)}.`);
    lines.push("Check generated shape, size, row counts, placement and finish separately against the original. This note and its guide do not certify the generated picture's measurements.");
    return { instructions: lines.join("\n\n"), band };
  }
  function drawBand(svg, band) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.toggleAttribute("hidden", !band);
    if (!band) return;
    const ns = "http://www.w3.org/2000/svg";
    const add = (tag, attrs, text) => {
      const node = document.createElementNS(ns, tag);
      Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
      if (text) node.textContent = text;
      svg.appendChild(node);
    };
    const scale = 350 / band.wallHeight;
    const yTop = 30 + (band.wallHeight - band.top) * scale;
    add("rect", { x: 80, y: 30, width: 260, height: 350, fill: "#f5f3ed", stroke: "#555" });
    add("rect", { x: 80, y: yTop, width: 260, height: band.height * scale, fill: "#c8d6cd", stroke: "#45604c" });
    for (let row = 1; row < band.rows && band.rows <= 200; row++) {
      const y = yTop + (row * band.pieceHeight + (row - 0.5) * band.joint) * scale;
      add("line", { x1: 80, x2: 340, y1: y, y2: y, stroke: "#45604c" });
    }
    [ ["Ceiling", 380, 35], [`${show(band.above)}″ above band`, 380, Math.max(65, yTop - 15)],
      [`${band.rows} rows; ${show(band.height)}″ band`, 380, yTop + band.height * scale / 2 + 5],
      [`Bottom ${show(band.bottom)}″ above floor`, 380, Math.min(350, yTop + band.height * scale + 30)], ["Floor", 380, 385] ]
      .forEach(([label, x, y]) => add("text", { x, y, fill: "#242321", "font-size": 16 }, label));
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    const byId = id => document.getElementById(id);
    const ids = ["material", "surface", "referenceType", "pieceWidth", "pieceHeight", "parentWidth", "parentHeight", "wallHeight", "bandRows", "bandMeasure", "bandDistance", "joint", "bandFinish", "bandSurface", "trim", "grout", "keep"];
    function clear() { byId("instructions").value = ""; byId("message").textContent = ""; drawBand(byId("bandDiagram"), null); }
    ids.forEach(id => byId(id).addEventListener("input", clear));
    byId("hasBand").addEventListener("change", () => { byId("bandFields").hidden = !byId("hasBand").checked; clear(); });
    byId("check").addEventListener("click", () => {
      clear();
      try {
        const values = Object.fromEntries(ids.map(id => [id, byId(id).value])); values.hasBand = byId("hasBand").checked;
        const result = buildFinishInstructions(values);
        byId("instructions").value = result.instructions; drawBand(byId("bandDiagram"), result.band);
      } catch (error) { byId("message").textContent = error.message; }
    });
    byId("copy").addEventListener("click", async () => {
      if (!byId("instructions").value) return;
      try { await navigator.clipboard.writeText(byId("instructions").value); byId("message").textContent = "Finish directions copied."; }
      catch (_) { byId("instructions").focus(); byId("instructions").select(); }
    });
  });
  if (typeof module !== "undefined" && module.exports) module.exports = { calculateBand, buildFinishInstructions };
}());
