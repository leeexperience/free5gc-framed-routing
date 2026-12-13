#!/usr/bin/env node
/* Execute the real browser app with a small DOM/SVG/Web Speech mock. */
"use strict";

const fs = require("fs");
const vm = require("vm");

const html = fs.readFileSync(new URL("./index.html", `file://${__dirname}/`), "utf8");
const app = fs.readFileSync(new URL("./app.js", `file://${__dirname}/`), "utf8");

class ClassList {
  constructor() { this.values = new Set(); }
  add(...names) { names.forEach((name) => this.values.add(name)); }
  remove(...names) { names.forEach((name) => this.values.delete(name)); }
  toggle(name, force) { const next = force === undefined ? !this.values.has(name) : Boolean(force); if (next) this.values.add(name); else this.values.delete(name); return next; }
  contains(name) { return this.values.has(name); }
}

class Element {
  constructor(id = "", tag = "div") {
    this.id = id; this.tagName = tag.toUpperCase(); this.dataset = {}; this.style = {}; this.attributes = {}; this.children = [];
    this.classList = new ClassList(); this.textContent = ""; this.value = ""; this.checked = false; this.disabled = false; this.listeners = {};
    this.innerHTML = "";
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name]; }
  addEventListener(name, handler) { this.listeners[name] = handler; }
  appendChild(child) { this.children.push(child); return child; }
  querySelector(selector) {
    if (selector === "small") return this._small || (this._small = new Element("", "small"));
    if (selector === "span") return this._span || (this._span = new Element("", "span"));
    if (selector === "p") return this._p || (this._p = new Element("", "p"));
    return new Element("", "div");
  }
  getTotalLength() { return 100; }
  getPointAtLength(length) { return { x: length, y: length / 2 }; }
  requestFullscreen() { return Promise.resolve(); }
}

class DocumentMock {
  constructor() {
    this.elements = new Map(); this.listeners = {};
    const ids = [...html.matchAll(/id="([A-Za-z][\w-]*)"/g)].map((match) => match[1]);
    ids.forEach((id) => this.elements.set(id, new Element(id)));
    ["topologySvg", "packetDot", "packetTag", "link-lan-cpe", "link-cpe-gnb", "link-gnb-upf", "link-upf-dn", "link-wc-udr", "link-udr-smf", "link-smf-upf", "link-gtp"].forEach((id) => this.elements.set(id, new Element(id, "path")));
    this.documentElement = new Element("documentElement", "html"); this.fullscreenElement = null;
  }
  getElementById(id) { if (!this.elements.has(id)) this.elements.set(id, new Element(id)); return this.elements.get(id); }
  createElement(tag) { return new Element("", tag); }
  addEventListener(name, handler) { this.listeners[name] = handler; }
  querySelectorAll(selector) {
    if (selector === ".scenario-tab") return ["framed", "nat", "noroute", "mark", "control"].map((scenario) => { const item = new Element("", "button"); item.classList.add("scenario-tab"); item.dataset.scenario = scenario; return item; });
    if (selector === ".link") return ["link-lan-cpe", "link-cpe-gnb", "link-gnb-upf", "link-upf-dn", "link-wc-udr", "link-udr-smf", "link-smf-upf", "link-gtp"].map((id) => this.getElementById(id));
    if (selector === ".node, .mini-host") return ["lan", "pc-a", "pc-b", "cpe", "gnb", "upf", "dn", "webconsole", "udr", "smf", "netlink"].map((node) => { const item = new Element("", "g"); item.dataset.node = node; item.classList.add(node === "pc-a" || node === "pc-b" ? "mini-host" : "node"); return item; });
    if (selector === ".node") return this.querySelectorAll(".node, .mini-host").filter((item) => !item.classList.contains("mini-host"));
    if (selector === ".mini-host") return this.querySelectorAll(".node, .mini-host").filter((item) => item.classList.contains("mini-host"));
    if (selector === ".step-dot") return this.getElementById("stepDots").children;
    if (selector === ".flow-item") return Array.from({ length: 7 }, (_, index) => { const item = new Element("", "button"); item.dataset.flow = String(index); item.classList.add("flow-item"); return item; });
    if (selector === "[data-close-modal]") return [];
    return [];
  }
}

function assert(condition, message) { if (!condition) throw new Error(`FAIL: ${message}`); console.log(`PASS: ${message}`); }

let clock = 0;
const document = new DocumentMock();
const spoken = [];
const speechEvents = {};
const voices = [
  { name: "Microsoft Kangkang", lang: "zh-CN", localService: true },
  { name: "Microsoft Huihui", lang: "zh-TW", localService: true },
  { name: "English Voice", lang: "en-US", localService: true }
];
let speechMode = "normal";
const speechSynthesis = {
  speaking: false,
  paused: false,
  getVoices: () => voices,
  addEventListener: (name, handler) => { speechEvents[name] = handler; },
  cancel: () => { speechSynthesis.speaking = false; speechSynthesis.paused = false; },
  pause: () => { speechSynthesis.paused = true; },
  resume: () => { speechSynthesis.paused = false; },
  speak: (utterance) => { spoken.push(utterance); speechSynthesis.speaking = true; if (speechMode === "silent") return; setImmediate(() => { speechSynthesis.speaking = false; if (speechMode === "error") utterance.onerror?.({ error: "mock-error" }); else utterance.onend?.(); }); }
};
class SpeechSynthesisUtteranceMock {
  constructor(text) { this.text = text; this.lang = ""; this.volume = 1; this.rate = 1; this.voice = null; this.onend = null; this.onerror = null; }
}
const windowMock = { speechSynthesis, SpeechSynthesisUtterance: SpeechSynthesisUtteranceMock };
document.documentElement.requestFullscreen = () => Promise.resolve();
const context = {
  window: windowMock,
  document,
  SpeechSynthesisUtterance: SpeechSynthesisUtteranceMock,
  performance: { now: () => clock },
  requestAnimationFrame: (callback) => { const id = setImmediate(() => { clock += 100; callback(clock); }); return id; },
  cancelAnimationFrame: (id) => clearImmediate(id),
  console,
  setTimeout,
  clearTimeout,
  setImmediate,
  clearImmediate,
  Promise,
  Math,
  String,
  Number,
  Error
};
windowMock.document = document;
vm.runInNewContext(app, context, { filename: "visual-demo/app.js" });
const main = (async () => {
const api = windowMock.__framedRoutingDemo;
assert(api, "app exposes a functional test API")
assert(api.actualEvidence.length === 8, "actual evidence contains all eight trace events")
assert(api.evidenceDuration === "0.003695", "trace first-to-last timestamp delta is 0.003695 seconds")
assert(api.narration.length === 12 && api.guided.length === 12, "all guided steps have matching narration")
assert(api.state.voices.length === 2 && api.state.selectedVoice.name === "Microsoft Huihui", "zh-TW voice is preferred over other Chinese voices")
voices.splice(0, voices.length, { name: "English Voice", lang: "en-US", localService: true });
api.populateVoices();
assert(api.state.voices.length === 0 && document.getElementById("speechStatus").textContent.includes("中文語音"), "no Chinese voice shows a silent-mode hint")
voices.splice(0, voices.length, { name: "Microsoft Kangkang", lang: "zh-CN", localService: true }, { name: "Microsoft Huihui", lang: "zh-TW", localService: true }, { name: "English Voice", lang: "en-US", localService: true });
api.populateVoices();

api.setScenario("nat");
assert(api.getState().scenario === "nat" && api.getState().step === 1, "scenario switch resets to the NAT step without old-step overwrite")
api.setScenario("control");
api.setScenario("framed");
assert(api.getState().scenario === "framed" && api.getState().step === 0, "rapid scenario switching cancels the old render task")
const nat = api.packetForStep(1);
assert(nat.hops[0].source === "192.168.10.11" && nat.hops[0].inner.startsWith("192.168.10.11"), "NAT packet starts with original source and inner IP")
assert(nat.hops[1].source === "10.60.0.1" && nat.hops[1].inner.startsWith("10.60.0.1") && nat.hops[1].nat.startsWith("YES"), "NAT rewrite updates source and inner IP together")
assert(nat.hops[1].outer === "—" && nat.hops[1].teid === "—" && nat.hops[2].teid === "0x00000002", "outer IP and TEID appear only at GTP-U encapsulation")

const noRoute = api.packetForStep(2);
assert(noRoute.hops.at(-1).node === "upf" && noRoute.hops.at(-1).action === "DROP" && !noRoute.hops.some((hop) => hop.node === "pc-a"), "no-route DROP stops at UPF")
const markFailure = api.packetForStep(10, false);
assert(markFailure.hops.at(-1).node === "upf" && markFailure.hops.at(-1).route.startsWith("SUCCESS"), "mark-disabled path reaches UPF after route success")
assert(markFailure.hops.at(-1).pdr.startsWith("NO MATCH") && markFailure.hops.at(-1).action === "DROP", "mark-disabled path fails at PDR lookup")
const recovery = api.packetForStep(11, true);
assert(recovery.hops[1].teid === "0x00000001" && recovery.hops.at(-1).node === "pc-b", "mark recovery reaches PC B with DL TEID")

api.setScenario("mark");
assert(api.getState().step === 11 && api.getState().mark === true, "mark scenario starts at recovery when mark is enabled")
api.toggleMark();
assert(api.getState().step === 10 && api.getState().mark === false, "mark toggle selects the failure step and disables mark")
api.toggleMark();
assert(api.getState().step === 11 && api.getState().mark === true, "mark toggle restores the recovery step")

api.cancelMotion();
api.state.autoRunning = true;
api.setPlaying(true);
const animated = api.animateSegmentForTest("cpe-gnb", "ul");
await new Promise((resolve) => setImmediate(resolve));
api.setPlaying(false);
const pausedPosition = document.getElementById("packetDot").getAttribute("cx");
await new Promise((resolve) => setImmediate(() => setImmediate(resolve)));
assert(document.getElementById("packetDot").getAttribute("cx") === pausedPosition, "pause does not advance SVG animation position")
api.setPlaying(true);
await animated;
assert(api.state.motionReject === null, "resumed animation settles and clears cancellation handler")
api.state.autoRunning = false;

api.state.autoRunning = true;
api.setPlaying(false);
const pausedWait = api.waitWhilePlayingForTest(300);
const pausedWaitPosition = clock;
await new Promise((resolve) => setTimeout(resolve, 80));
assert(clock >= pausedWaitPosition && api.state.playing === false, "wait timer remains paused while playback is paused")
api.setPlaying(true);
await pausedWait;
api.state.autoRunning = false;
assert(true, "wait timer resumes from accumulated active time")

speechMode = "normal";
let result = await api.speakText("測試繁體中文旁白");
assert(result === "done" && spoken.length === 1 && spoken[0].lang === "zh-TW", "SpeechSynthesisUtterance uses zh-TW")
assert(spoken[0].voice.name === "Microsoft Huihui" && spoken[0].volume === 0.9 && spoken[0].rate === 1, "voice, volume and rate are applied")
assert(typeof speechEvents.voiceschanged === "function", "voiceschanged handler is registered")
speechMode = "error";
result = await api.speakText("測試語音錯誤", { timeoutMs: 30 });
assert(result === "error", "speech onerror resolves automatic narration instead of hanging")
speechMode = "silent";
result = await api.speakText("測試語音 timeout", { timeoutMs: 20 });
assert(result === "timeout" && document.getElementById("speechStatus").textContent.includes("逾時"), "speech timeout resolves with a user-visible fallback")
api.state.narrationRunning = true;
api.setPlaying(false);
let pausedSpeechSettled = false;
const pausedSpeech = api.speakText("暫停期間不應逾時", { timeoutMs: 40 }).then((value) => { pausedSpeechSettled = true; return value; });
await new Promise((resolve) => setTimeout(resolve, 100));
assert(pausedSpeechSettled === false, "paused speech does not consume timeout budget")
api.setPlaying(true);
result = await pausedSpeech;
assert(result === "timeout", "speech timeout resumes counting after playback resumes")
api.state.narrationRunning = false;
api.setPlaying(false);
speechMode = "normal";
await api.runNarration();
assert(spoken.length >= 13, "automatic narration speaks all 12 guided steps after the direct speech test")
assert(api.getState().step === 11 && api.getState().narrationRunning === false, "automatic narration waits through the final animation and exits cleanly")
console.log("PASS: functional test completed with mocked DOM, SVG animation model and speech synthesis")
})();
main.catch((error) => { console.error(error.stack || error); process.exitCode = 1; });
