(function () {
  "use strict";
  const reviews = ["Not checked", "Accepted", "Needs correction"];
  function imageSaveName(name, extension) {
    if (!name || !String(name).trim()) throw new Error("Enter the exact name Chrissy chose.");
    if (name !== name.trim() || /[<>:"/\\|?*\u0000-\u001f]/.test(name) || /[. ]$/.test(name)) {
      throw new Error("That name contains a character Windows cannot use, or a space at its edge. Ask Chrissy for a usable name; do not silently rename it.");
    }
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) throw new Error("Windows reserves that name. Ask Chrissy for another name.");
    if (!/^(png|jpg|jpeg|webp)$/i.test(extension)) throw new Error("Choose a PNG, JPEG or WebP source picture.");
    const requested = name.match(/\.(png|jpe?g|webp)$/i);
    const equivalent = value => value.toLowerCase().replace("jpeg", "jpg");
    if (requested && equivalent(requested[1]) !== equivalent(extension)) {
      throw new Error("The requested image ending differs from the source. The agent must convert the picture properly or ask which ending to use; renaming alone does not convert it.");
    }
    if (!requested && /\.[^.]+$/.test(name)) throw new Error("Use an image ending such as .png, or leave the ending out.");
    return requested ? name : `${name}.${extension}`;
  }
  function buildChoiceNote(values) {
    const candidate = values.candidate;
    if (!candidate || !candidate.id || !candidate.name || !/^[a-f0-9]{64}$/i.test(candidate.hash || "")) throw new Error("Choose a picture and wait for its file check to finish.");
    if (!String(values.job || "").trim()) throw new Error("Enter the confirmed job and room.");
    if (!["edit", "save", "replace"].includes(values.action)) throw new Error("Choose what should happen to this picture.");
    if (values.action === "replace" && !values.replaceApproved) throw new Error("Replacing needs Chrissy's specific instruction. A new save or picture choice does not grant it.");
    const checks = ["layout", "materials", "scale"];
    if (checks.some(key => !reviews.includes(values[key]))) throw new Error("Choose a review state for each check.");
    const lines = [
      "# Picture choice note", `Job and room: ${values.job.trim()}`,
      `Chosen picture number: ${candidate.id}`, `Original source file name: ${candidate.name}`,
      `Source file fingerprint (SHA256): ${candidate.hash}`, `Source size in bytes: ${candidate.size}`,
      `Action: ${values.action === "edit" ? "Use the chosen picture for the next change only" : values.action === "save" ? "Save the chosen picture as a new image" : "Replace the specifically named existing image"}`
    ];
    if (values.action !== "edit") {
      const extension = (candidate.name.match(/\.(png|jpe?g|webp)$/i) || [])[1];
      lines.push(`Exact save name: ${imageSaveName(values.saveName, extension)}`,
        values.action === "save" ? "If this name exists, do not overwrite it. Ask Chrissy what to do." : "Replacement explicitly requested for this exact name.",
        "Agent: locate the source by name and fingerprint, save this exact picture, then confirm the saved fingerprint matches. This page has not saved it.");
    } else lines.push("This choice is not a save request or approval of every detail. Keep the original plan and product references. Do not use a rejected picture unless Chrissy specifically selected that exact picture for this change.");
    lines.push(`Layout: ${values.layout}`, `Materials: ${values.materials}`, `Scale: ${values.scale}`,
      "Saving is separate from layout and measurement review. Unchecked details remain unchecked.");
    if (String(values.approvedDetails || "").trim()) lines.push(`Approved details only:\n${values.approvedDetails.trim()}`);
    return lines.join("\n\n");
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", function () {
    const byId = id => document.getElementById(id);
    const candidates = [];
    const urls = [];
    let selectedId = null;
    let adding = false;
    function invalidate() { byId("record").value = ""; byId("message").textContent = ""; }
    function showAction() {
      byId("namePanel").hidden = byId("action").value === "edit";
      byId("replacePanel").hidden = byId("action").value !== "replace";
      byId("replaceApproved").checked = false;
      invalidate();
    }
    async function addPictures(event) {
      if (adding) return;
      adding = true;
      byId("pictures").disabled = true;
      invalidate();
      selectedId = null;
      document.querySelectorAll('input[name="candidate"]').forEach(input => { input.checked = false; });
      byId("selected").textContent = "Checking files. Choose again when ready.";
      try {
        for (const file of event.target.files) {
          if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Choose PNG, JPEG or WebP pictures only.");
          const bytes = await file.arrayBuffer();
          const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), byte => byte.toString(16).padStart(2, "0")).join("");
          if (candidates.some(item => item.hash === hash && item.name === file.name)) continue;
          const candidate = { id: candidates.length + 1, name: file.name, size: file.size, hash };
          candidates.push(candidate);
          const card = document.createElement("div"); card.className = "card";
          const picture = document.createElement("img");
          const url = URL.createObjectURL(file); urls.push(url);
          picture.src = url; picture.alt = `Picture ${candidate.id}: ${candidate.name}`;
          const label = document.createElement("label");
          const radio = document.createElement("input"); radio.type = "radio"; radio.name = "candidate"; radio.value = candidate.id;
          label.append(radio, document.createTextNode(` Picture ${candidate.id}`));
          const name = document.createElement("p"); name.className = "small"; name.textContent = candidate.name;
          radio.addEventListener("change", () => { selectedId = candidate.id; invalidate(); byId("selected").textContent = `Chosen: Picture ${candidate.id} — ${candidate.name}`; });
          card.append(picture, label, name); byId("candidates").append(card);
        }
        byId("selected").textContent = "Choose the exact picture above.";
      } catch (error) { byId("message").textContent = error.message; }
      finally { adding = false; byId("pictures").disabled = false; byId("pictures").value = ""; }
    }
    byId("pictures").addEventListener("change", addPictures);
    byId("action").addEventListener("change", showAction);
    ["job", "saveName", "replaceApproved", "layout", "materials", "scale", "approvedDetails"].forEach(id => byId(id).addEventListener("input", invalidate));
    byId("prepare").addEventListener("click", () => {
      invalidate();
      try {
        if (adding) throw new Error("Wait for the file check to finish.");
        const values = Object.fromEntries(["job", "action", "saveName", "layout", "materials", "scale", "approvedDetails"].map(id => [id, byId(id).value]));
        values.candidate = candidates.find(candidate => candidate.id === selectedId);
        values.replaceApproved = byId("replaceApproved").checked;
        byId("record").value = buildChoiceNote(values);
      } catch (error) { byId("message").textContent = error.message; }
    });
    byId("copy").addEventListener("click", async () => {
      if (!byId("record").value) return;
      try { await navigator.clipboard.writeText(byId("record").value); byId("message").textContent = "Choice note copied. No image has been saved by this page."; }
      catch (_) { byId("record").focus(); byId("record").select(); }
    });
    window.addEventListener("beforeunload", () => urls.forEach(url => URL.revokeObjectURL(url)));
    showAction();
  });
  if (typeof module !== "undefined" && module.exports) module.exports = { imageSaveName, buildChoiceNote };
}());
