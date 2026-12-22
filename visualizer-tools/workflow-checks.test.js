"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { imageSaveName, buildChoiceNote } = require("./draft-chooser.js");
const { calculateBand, buildFinishInstructions } = require("./finish-details-check.js");
const { calculateScale } = require("./material-scale-check.js");
const { buildRevisionRequest } = require("./fresh-revision-builder.js");
const { buildDrawingCheck } = require("./drawing-type-check.js");
let passed = 0;
function check(name, run) { run(); passed++; console.log(`PASS ${name}`); }
const candidate = { id: 3, name: "source-picture.png", size: 1234, hash: "a".repeat(64) };
const choice = { candidate, job: "Example room", action: "save", saveName: "Chosen Room View", layout: "Accepted", materials: "Not checked", scale: "Needs correction" };
check("saving preserves exact name and does not approve unchecked scale", () => {
  const note = buildChoiceNote(choice);
  assert.match(note, /Exact save name: Chosen Room View.png/);
  assert.match(note, /Chosen picture number: 3/);
  assert.match(note, /Scale: Needs correction/);
  assert.match(note, /Materials: Not checked/);
  assert.match(note, /This page has not saved it/);
});
check("choosing an earlier base does not create a save request", () => {
  const note = buildChoiceNote({ ...choice, action: "edit", saveName: "" });
  assert.doesNotMatch(note, /Exact save name:/);
  assert.match(note, /not a save request/);
});
check("replacement requires an explicit instruction", () => {
  assert.throws(() => buildChoiceNote({ ...choice, action: "replace" }), /specific instruction/);
  assert.match(buildChoiceNote({ ...choice, action: "replace", replaceApproved: true }), /Replacement explicitly requested/);
});
check("wrong or missing source identity cannot become a save note", () => {
  assert.throws(() => buildChoiceNote({ ...choice, candidate: null }), /Choose a picture/);
  assert.throws(() => buildChoiceNote({ ...choice, candidate: { ...candidate, hash: "unknown" } }), /file check/);
});
check("Windows names and image type changes need a deliberate correction", () => {
  assert.equal(imageSaveName("My Room.PNG", "png"), "My Room.PNG");
  assert.equal(imageSaveName("My Room", "png"), "My Room.png");
  ["../other", "Room?", "CON", "name.", " name ", "Bath 4/5"].forEach(name => assert.throws(() => imageSaveName(name, "png")));
  assert.throws(() => imageSaveName("My Room.jpg", "png"), /convert/);
});
const tile = { material: "Example matte porcelain", surface: "Floor accent squares", referenceType: "one tile", pieceWidth: 6, pieceHeight: 6, parentWidth: 12, parentHeight: 12, grout: "Light ivory to blend with the field", keep: "The original plan and every tile cut" };
check("finished 6-inch cut stays distinct from original 12-inch tile", () => {
  const output = buildFinishInstructions(tile).instructions;
  assert.match(output, /Original uncut tile: 12 by 12 inches/);
  assert.match(output, /Finished cut: 6 by 6 inches/);
  assert.match(output, /Do not shrink/);
  assert.match(output, /Grout for this surface only/);
});
check("impossible cuts and missing original dimensions are rejected", () => {
  assert.throws(() => buildFinishInstructions({ ...tile, pieceWidth: 13, pieceHeight: 13 }), /does not fit/);
  assert.throws(() => buildFinishInstructions({ ...tile, parentHeight: "" }), /original tile height/);
});
check("paired picture is not mistaken for one installed piece", () => {
  assert.match(buildFinishInstructions({ ...tile, referenceType: "paired pieces" }).instructions, /two pieces together/);
});
const band = { ...tile, hasBand: true, pieceWidth: 16, pieceHeight: 4, parentWidth: "", parentHeight: "", wallHeight: 108, bandRows: 2, joint: 0, bandDistance: 48, bandMeasure: "bottom-from-floor", bandSurface: "Shower walls only", bandFinish: "Matte", trim: "Matching jolly above and below" };
check("9-foot wall checks 12 lower rows, 2 band rows and 13 upper rows", () => {
  const result = buildFinishInstructions(band);
  assert.equal(result.band.bottom, 48);
  assert.equal(result.band.top, 56);
  assert.equal(result.band.belowCourses, 12);
  assert.equal(result.band.aboveCourses, 13);
  assert.match(result.instructions, /Shower walls only/);
  assert.match(result.instructions, /mirror reflections/);
});
check("ceiling-to-top measurement is not treated as floor-to-bottom", () => {
  const result = calculateBand({ ...band, pieceHeight: 2.5, bandDistance: 30, bandMeasure: "top-from-ceiling" });
  assert.equal(result.top, 78);
  assert.equal(result.bottom, 73);
  assert.equal(result.height, 5);
});
check("joint allowance is explicit and impossible bands fail", () => {
  assert.equal(calculateBand({ ...band, joint: 0.125 }).height, 8.125);
  assert.throws(() => calculateBand({ ...band, bandDistance: 106 }), /beyond the wall/);
  assert.throws(() => calculateBand({ ...band, bandRows: 2.5 }), /whole number/);
  assert.throws(() => calculateBand({ ...band, wallHeight: "" }), /wall height/);
  assert.throws(() => buildFinishInstructions({ ...band, bandSurface: "" }), /exactly which walls/);
});
check("full mosaic sheet repeats remain exact and directional", () => {
  const result = calculateScale({ surfaceWidth: 48, surfaceDepth: 36, sheetWidth: 12.5, sheetDepth: 11, piecesAcross: 12, rowsDeep: 12 });
  assert.equal(result.sheetsAcross, 3.84);
  assert.equal(result.sheetsDeep, 36 / 11);
});
check("fresh request still blocks missing source, rejected references and excess pictures", () => {
  const request = { originalSources: "original-plan.png", appearanceSources: "tile.jpg", fullSpec: "Confirmed room description", change: "Light grout on floor only", noAiReference: true };
  assert.match(buildRevisionRequest(request), /Light grout on floor only/);
  assert.throws(() => buildRevisionRequest({ ...request, noAiReference: false }), /rejected/);
  assert.throws(() => buildRevisionRequest({ ...request, originalSources: "" }), /original/);
  assert.throws(() => buildRevisionRequest({ ...request, appearanceSources: "1\n2\n3\n4\n5" }), /6 pictures/);
});
check("room projection stays separate from main dimensions", () => {
  const note = buildDrawingCheck({ drawingType: "overhead floor plan", controls: "room outline", mainLength: "14 feet", mainWidth: "10 feet", attachedPart: "shower bay", attachedMeasure: "4 feet" });
  assert.match(note, /keep it out of the main length and width/);
});
check("local pages link to real files and have accessible control labels", () => {
  for (const filename of ["draft-chooser.html", "finish-details-check.html", "fresh-revision-builder.html", "material-scale-check.html"]) {
    const html = fs.readFileSync(path.join(__dirname, filename), "utf8");
    for (const match of html.matchAll(/(?:href|src)="([^"#]+\.(?:html|js))"/g)) assert.ok(fs.existsSync(path.join(__dirname, match[1])), `Missing ${match[1]}`);
    if (filename === "draft-chooser.html" || filename === "finish-details-check.html") {
      assert.match(html, /\[hidden\].*display: none/);
      assert.match(html, /role="alert"/);
    }
  }
});
// Exercise the actual page event handlers without an external browser service.
// These checks cover behavior, not browser rendering or operating-system dialogs.
function pageHarness(pageName) {
  const vm = require("node:vm");
  const elements = new Map();
  const nodes = [];
  const ready = [];
  class Element {
    constructor(tag = "div") { this.tagName = tag; this.value = ""; this.checked = false; this.hidden = false; this.disabled = false; this.children = []; this.events = {}; this.attributes = {}; this.textContent = ""; nodes.push(this); }
    addEventListener(event, handler) { (this.events[event] ||= []).push(handler); }
    async fire(event) { for (const handler of this.events[event] || []) await handler({ target: this }); }
    append(...children) { this.children.push(...children); }
    appendChild(child) { this.children.push(child); }
    get firstChild() { return this.children[0]; }
    removeChild(child) { this.children.splice(this.children.indexOf(child), 1); }
    setAttribute(key, value) { this.attributes[key] = String(value); }
    toggleAttribute(key, on) { if (on) this.attributes[key] = ""; else delete this.attributes[key]; }
    focus() {}
    select() {}
  }
  const html = fs.readFileSync(path.join(__dirname, `${pageName}.html`), "utf8");
  for (const match of html.matchAll(/id="([^"]+)"/g)) elements.set(match[1], new Element());
  const context = {
    document: { addEventListener: (_, callback) => ready.push(callback), getElementById: id => elements.get(id), createElement: tag => new Element(tag), createElementNS: (_, tag) => new Element(tag), createTextNode: text => ({ textContent: text }), querySelectorAll: () => nodes.filter(node => node.name === "candidate") },
    window: { addEventListener() {} }, crypto: require("node:crypto").webcrypto,
    URL: { createObjectURL: () => "blob:local-test", revokeObjectURL() {} },
    navigator: { clipboard: { writeText: async () => {} } }, console
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, `${pageName}.js`), "utf8"), context);
  ready.forEach(callback => callback());
  return { get: id => elements.get(id), nodes };
}
async function checkPageEvents() {
  const finish = pageHarness("finish-details-check");
  for (const [key, value] of Object.entries(band)) if (finish.get(key)) finish.get(key).value = String(value);
  finish.get("hasBand").checked = true;
  await finish.get("hasBand").fire("change");
  await finish.get("check").fire("click");
  assert.match(finish.get("instructions").value, /BOTTOM of band is 48/);
  assert.ok(finish.get("bandDiagram").children.length > 0);
  finish.get("bandDistance").value = "106";
  await finish.get("bandDistance").fire("input");
  assert.equal(finish.get("instructions").value, "");
  assert.ok("hidden" in finish.get("bandDiagram").attributes);
  await finish.get("check").fire("click");
  assert.match(finish.get("message").textContent, /beyond the wall/);
  passed++; console.log("PASS finish page builds guide, clears stale output and shows range error");

  const chooser = pageHarness("draft-chooser");
  const file = name => ({ name, type: "image/png", size: 3, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer });
  chooser.get("pictures").files = [file("earlier-view.png"), file("later-view.png")];
  await chooser.get("pictures").fire("change");
  const radios = () => chooser.nodes.filter(node => node.name === "candidate");
  assert.equal(radios().length, 2);
  chooser.get("job").value = "Example room";
  chooser.get("action").value = "save";
  await chooser.get("action").fire("change");
  chooser.get("saveName").value = "Exact Chosen Name";
  ["layout", "materials", "scale"].forEach(id => { chooser.get(id).value = "Not checked"; });
  await radios()[1].fire("change");
  await chooser.get("prepare").fire("click");
  assert.match(chooser.get("record").value, /Original source file name: later-view.png/);
  assert.match(chooser.get("record").value, /Exact save name: Exact Chosen Name.png/);
  chooser.get("pictures").files = [file("older-view.png")];
  await chooser.get("pictures").fire("change");
  assert.equal(chooser.get("record").value, "");
  assert.equal(radios().length, 3);
  await chooser.get("prepare").fire("click");
  assert.match(chooser.get("message").textContent, /Choose a picture/);
  passed++; console.log("PASS chooser keeps exact source mapping and clears selection when choices change");
  await radios()[2].fire("change");
  chooser.get("action").value = "replace";
  await chooser.get("action").fire("change");
  await chooser.get("prepare").fire("click");
  assert.match(chooser.get("message").textContent, /specific instruction/);
  chooser.get("replaceApproved").checked = true;
  await chooser.get("prepare").fire("click");
  assert.match(chooser.get("record").value, /Replacement explicitly requested/);
  chooser.get("action").value = "edit";
  await chooser.get("action").fire("change");
  assert.equal(chooser.get("replaceApproved").checked, false);
  assert.equal(chooser.get("record").value, "");
  passed++; console.log("PASS replacement consent cannot carry into another action");
  console.log(`${passed} workflow checks passed. Browser rendering is not covered by these tests.`);
}
checkPageEvents().catch(error => { console.error(error); process.exitCode = 1; });
