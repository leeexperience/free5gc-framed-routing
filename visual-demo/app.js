/*
 * Offline teaching demo. Packet movement is Conceptual Simulation.
 * The evidence timeline is copied from docs/evidence/20261207-162044-full/trace-lan1-seq1.txt.
 */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
  const actual = { route: "192.168.10.0/24", ue: "10.60.0.1", pcA: "192.168.10.11", pcB: "192.168.10.12", dn: "10.100.0.2", ulTeid: "0x00000002", dlTeid: "0x00000001", mark: "0x80000018" };

  const scenarios = {
    framed: { title: "With Framed Routing", status: "one PDU session · no NAT", natLabel: "router · no NAT", routeLabel: "Framed Route lookup", markLabel: "DL mark: 0x80000018" },
    nat: { title: "Traditional CPE NAT", status: "one PDU session · source rewritten", natLabel: "NAT · source rewritten", routeLabel: "UE IP lookup", markLabel: "inbound mapping required" },
    noroute: { title: "No route · no NAT (lab contrast)", status: "UE session works · LAN path is absent", natLabel: "router · no NAT", routeLabel: "no route to upfgtp", markLabel: "DL cannot select LAN PDR" },
    mark: { title: "Mark failure & recovery", status: "toggle the conceptual DL lookup", natLabel: "router · no NAT", routeLabel: "route to upfgtp succeeds", markLabel: "PDR lookup depends on mark" },
    control: { title: "Control Plane: PDU Session setup", status: "WebConsole → SMF → PFCP → gtp5g", natLabel: "subscription-driven", routeLabel: "PDR / PDI / FAR", markLabel: "Netlink attributes" }
  };

  const nodes = {
    lan: { title: "LAN Bridge", body: "fr-br-lan is the bridge inside the CPE namespace. PC A and PC B are routed behind the CPE in the single framed prefix.", code: "fr-lan1  192.168.10.11\nfr-lan2  192.168.10.12\nCPE LAN 192.168.10.1" },
    "pc-a": { title: "PC A", body: "A branch device. In the framed scenario its original source address crosses the PDU session unchanged.", code: "source = 192.168.10.11\nroute = 192.168.10.0/24" },
    "pc-b": { title: "PC B", body: "A second branch device. It shares the same UL and DL TEID as PC A because both are carried by one PDU session.", code: "source = 192.168.10.12\nUL TEID = 0x00000002\nDL TEID = 0x00000001" },
    cpe: { title: "CPE / UE", body: "The CPE is the UE-side router. The lab intentionally uses routing without NAT; Traditional NAT is shown separately as a conceptual comparison.", code: "namespace = fr-cpe\nUE IP = 10.60.0.1\nueTun0 = PDU session" },
    gnb: { title: "gNB", body: "free-ran-ue provides the simulated radio path. N2 reaches AMF; N3 carries GTP-U between gNB and UPF.", code: "N2 = 127.0.0.2 → 127.0.0.18\nN3 = 127.0.0.2 ↔ 127.0.0.8" },
    upf: { title: "UPF / gtp5g", body: "UPF receives PFCP rules, forwards the Framed-Route information to gtp5g through Netlink, then encapsulates or decapsulates GTP-U.", code: "upfgtp\nPDR: route + UE address\nDL lookup requires mark 0x80000018" },
    dn: { title: "DN", body: "The data network / headquarters side. In the actual evidence it sees 192.168.10.11 and .12 rather than the UE address.", code: "namespace = fr-dn\nDN = 10.100.0.2\nN6 = plain IP" },
    webconsole: { title: "WebConsole", body: "The UI writes the subscriber's IPv4 framed route per DNN. V1 limits the UI to one IPv4 prefix per DNN.", code: "ipv4FrameRouteList:[\n  { ipv4Mask: \"192.168.10.0/24\" }\n]" },
    udr: { title: "UDM / UDR", body: "Subscription data travels through the SBI. The SMF obtains the DNN configuration and its ipv4FrameRouteList during session establishment.", code: "Nudm / Nudr sm-data\nipv4FrameRouteList → SMF" },
    smf: { title: "SMF", body: "SMF validates the V1 route, copies it into both uplink and downlink PDI structures, and builds the PFCP Framed-Route IE.", code: "PDI.FramedRoutes = [\"192.168.10.0/24\"]\nPFCP IE = \"192.168.10.0/24 0.0.0.0 1\"" },
    netlink: { title: "Netlink → gtp5g", body: "UPF converts the PFCP string to the kernel's CIDR-only ABI and sends a nested PDI_FRAMED_ROUTE attribute to gtp5g.", code: "PDI_FRAMED_ROUTE\n  └─ child type 1\n     \"192.168.10.0/24\"" }
  };

  // Eight rows copied from docs/evidence/20261207-162044-full/trace-lan1-seq1.txt.
  const actualEvidence = [
    ["cpe_fr-v-lan1.pcap", "1", 1796631653.849051, "192.168.10.11", "10.100.0.2", "8 request", "34577", "—", "PC A / CPE LAN"],
    ["cpe_ueTun0.pcap", "7", 1796631653.849065, "192.168.10.11", "10.100.0.2", "8 request", "34577", "—", "ueTun0"],
    ["n3.pcap", "7", 1796631653.849496, "192.168.10.11", "10.100.0.2", "8 request", "34577", "0x00000002", "N3 · UL GTP-U"],
    ["n6.pcap", "8", 1796631653.849556, "192.168.10.11", "10.100.0.2", "8 request", "34577", "—", "N6 · plain IP"],
    ["n6.pcap", "9", 1796631653.852339, "10.100.0.2", "192.168.10.11", "0 reply", "34577", "—", "N6 · plain IP"],
    ["n3.pcap", "8", 1796631653.852381, "10.100.0.2", "192.168.10.11", "0 reply", "34577", "0x00000001", "N3 · DL GTP-U"],
    ["cpe_ueTun0.pcap", "8", 1796631653.852716, "10.100.0.2", "192.168.10.11", "0 reply", "34577", "—", "ueTun0"],
    ["cpe_fr-v-lan1.pcap", "2", 1796631653.852746, "10.100.0.2", "192.168.10.11", "0 reply", "34577", "—", "PC A / CPE LAN"]
  ].map(([capture, frame, timestamp, source, destination, icmp, identifier, teid, hop]) => ({ capture, frame, timestamp, source, destination, icmp, identifier, teid, hop }));
  const evidenceDuration = (actualEvidence.at(-1).timestamp - actualEvidence[0].timestamp).toFixed(6);

  const guided = [
    { id: "intro", kind: "導覽", title: "先看問題：CPE 後方有兩台 LAN 裝置", desc: "同一個 CPE 後方有 PC A 與 PC B；展示數值以 repository 的 lab topology 為準。", type: "intro", scenario: "framed", node: "lan", reason: "兩台 LAN 裝置共享 192.168.10.0/24，但仍需要讓 DN 看見各自的原始 IP。" },
    { id: "nat", kind: "比較", title: "Traditional NAT：上行來源被改寫", desc: "概念情境：CPE 將 PC A 的 source 與 inner IP 改成 UE IP，DN 無法只靠 source IP 區分後方設備。", type: "ul", scenario: "nat", reason: "這是 NAT 的概念示意，不是本專案成功 evidence 的網路狀態。" },
    { id: "noroute", kind: "對照", title: "No route / no NAT：下行沒有 LAN 對應", desc: "實驗對照：移除 Framed Route 時 UE 本身仍可工作，但 LAN 流量被切斷。", type: "dl", scenario: "noroute", reason: "沒有 route to upfgtp，也沒有 Framed-Route PDR；封包在 UPF 停止。" },
    { id: "subscription", kind: "控制面", title: "WebConsole 寫入 Subscription", desc: "先把 192.168.10.0/24 設定在 subscriber 的 DNN framed route 欄位。", type: "control", scenario: "control", reason: "設定來源：WebConsole → subscriptionData.provisionedData.smData。" },
    { id: "validation", kind: "控制面", title: "SMF 取得並驗證 ipv4FrameRouteList", desc: "V1 要求 IPv4、恰好一個 prefix、單一 UPF，且不得包含 UE IP。", type: "control", scenario: "control", reason: "實作位置：NFs/smf/internal/context/datapath.go 的 ipv4FramedRoutes()。" },
    { id: "pfcp", kind: "控制面", title: "SMF 建立 PFCP Framed-Route IE", desc: "Framed Route 被放入 UL 與 DL PDI，PFCP builder 加上 gateway 0.0.0.0 與 metric 1。", type: "control", scenario: "control", reason: "wire value：192.168.10.0/24 0.0.0.0 1。" },
    { id: "netlink", kind: "控制面", title: "UPF 轉換 Netlink attributes", desc: "UPF 解析 IE，驗證格式，再建立巢狀 PDI_FRAMED_ROUTE attribute。", type: "control", scenario: "control", reason: "實作位置：NFs/upf/internal/forwarder/gtp5g.go 的 newPdi() / framedRouteCIDR()。" },
    { id: "uplink", kind: "上行", title: "Uplink：PC A 保留原始來源 IP", desc: "PC A → DN；CPE 不 NAT，gNB 封裝 GTP-U，UPF 解封裝後送出 plain IP。", type: "ul", scenario: "framed", reason: "同一組 UL TEID 同時承載 PC A 與 PC B。" },
    { id: "downlink", kind: "下行", title: "Downlink：DN 主動連到 PC B", desc: "DN → PC B；UPF 依 Framed Route 找到 session，再用 DL GTP-U 送回 gNB。", type: "dl", scenario: "framed", reason: "DL TEID 與 N4 PFCP Modification 的 outer header 對應。" },
    { id: "shared", kind: "共用 session", title: "PC A、PC B 共用一個 PDU session", desc: "兩個 LAN source 都穿過 ueTun0 與同一組 UL/DL TEID；差別只在 inner IP。", type: "ul", scenario: "framed", reason: "actual evidence：兩台設備相同 UL 0x00000002、DL 0x00000001。" },
    { id: "mark-failure", kind: "失敗", title: "移除 DL mark：route 成功、PDR 查表失敗", desc: "上行 request 仍可到 DN；下行 route to upfgtp 成功，但沒有 framed lookup mark，因此在 UPF DROP。", type: "dl", scenario: "mark", reason: "0x80000018 未存在；本 demo 只切換 UI 狀態，不會真的修改 iptables。" },
    { id: "mark-recovery", kind: "恢復", title: "恢復 mark：雙向通訊回來", desc: "恢復 0x80000018 後，目的地 /24 進入 framed-route lookup，DL PDR 與 GTP-U tunnel 再次命中。", type: "dl", scenario: "mark", reason: "0x80000000 啟用 framed lookup；低 6 bits 0x18 表示 /24。" }
  ];

  const narration = [
    "先看整個拓樸。CPE 後方有 PC A 與 PC B，兩台設備都位於 192.168.10.0/24，目標是讓它們共用同一個 PDU session，同時保留各自的原始 IP。",
    "先看 Traditional CPE NAT。PC A 的封包到達 CPE 時，source 與 inner IP 會被改寫成 UE 的 10.60.0.1。DN 只看見 UE IP，因此無法只靠來源位址區分 PC A 與 PC B；這是概念比較，不是本專案成功實驗的狀態。",
    "接著看 No Route、No NAT 的實驗對照。UE 本身的 session 仍然存在，但 LAN prefix 沒有 route to upfgtp，也沒有可命中的 Framed-Route PDR，所以從 DN 回到 LAN 的封包會在 UPF 停止。",
    "控制面第一步是 WebConsole。管理者把 192.168.10.0/24 寫入 subscriber 的 ipv4FrameRouteList，資料透過 UDM 與 UDR 保存並提供給後續的 PDU session 建立流程。",
    "SMF 取得 subscription 後執行 V1 驗證。這個版本要求 IPv4、恰好一個 prefix、單一 UPF，並且 route 不可以包含 UE 自己的 IP。驗證通過後，Framed Route 會放進上行與下行的 PDI。",
    "SMF 接著建立 PFCP。Create PDR 中的 Framed-Route IE 是 192.168.10.0/24、gateway 0.0.0.0、metric 1，經由 N4 傳給 UPF，讓 user plane 取得 LAN prefix 的辨識條件。",
    "UPF 解析 PFCP IE，轉成 gtp5g 使用的 nested Netlink attribute，也就是 PDI_FRAMED_ROUTE。這一步把控制面的文字 prefix 變成 kernel user plane 可以查詢的規則。",
    "現在看 Framed Routing 上行。PC A 的 source 192.168.10.11 經過 CPE 時不做 NAT；在 gNB 的 GTP-U 封裝階段，inner IP 保持不變，外層使用 N3 位址與 UL TEID 0x00000002。UPF 解封裝後，DN 在 N6 看見原始的 PC A IP。",
    "再看下行。DN 主動連到 PC B 的 192.168.10.12。UPF 依 Framed Route 找到同一個 PDU session，在 GTP-U 封裝階段使用 DL TEID 0x00000001，經過 gNB 和 CPE 後，LAN route 把封包送到 PC B。這就是無 NAT 的雙向通訊。",
    "PC A 與 PC B 都使用同一組 UL 與 DL TEID；差別只在 inner IP。既有 evidence 的逐跳 trace 也顯示同一個 PDU session 可以承載兩台 LAN 裝置，DN 仍能分辨 192.168.10.11 與 192.168.10.12。",
    "現在移除 downlink mark。注意 route to upfgtp 仍然成功，封包確實抵達 UPF；真正失敗的是 framed-route PDR lookup。沒有 0x80000018，UPF 找不到正確的下行 session，因此封包停在 UPF 並被 DROP，不會繼續到 CPE。",
    "最後恢復 mark。0x80000000 啟用 framed lookup，低 6 bits 的 0x18 對應 /24。下行 PDR 再次命中，DL TEID 0x00000001 被使用，PC B 收到回程封包，雙向通訊恢復。以上動畫是 Conceptual Simulation；實驗成果則可在 Actual Experiment Evidence timeline 中看到。"
  ];

  const glossary = [["PDR", "Packet Detection Rule：命中 PDI 後關聯 FAR。"], ["PDI", "Packet Detection Information：來源介面、UE address、SDF 與 framed route 等條件。"], ["FAR", "Forwarding Action Rule：決定 FORWARD、DROP 與 tunnel 外層標頭。"], ["PFCP", "N4 控制協定；SMF 用 Create PDR 下發 Framed-Route IE。"], ["Netlink", "UPF 與 Linux gtp5g kernel module 交換規則的通道。"], ["TEID", "GTP-U tunnel endpoint identifier；本 evidence 的 UL/DL 為 0x2/0x1。"], ["GTP-U", "N3 user-plane encapsulation；inner IP 仍可保留 LAN source/destination。"], ["DL mark", "0x80000018：bit 31 開 framed lookup，低 6 bits 表示 /24。"]];

  const state = { scenario: "framed", step: 0, playing: false, autoRunning: false, narrationRunning: false, speed: 1, mark: true, expanded: false, voiceEnabled: true, volume: 0.9, rate: 1, voices: [], selectedVoice: null, motionToken: 0, raf: null, motionReject: null, speechToken: 0, speechTimer: null, speechResolve: null };
  const scenarioStarts = { framed: 0, nat: 1, noroute: 2, control: 3, mark: 10 };
  const positions = { "pc-a": [195, 220], "pc-b": [195, 282], lan: [195, 220], cpe: [420, 220], gnb: [590, 220], upf: [837, 220], dn: [1135, 205], webconsole: [240, 530], udr: [455, 530], smf: [625, 530], netlink: [890, 530] };
  const links = { "lan-cpe": { id: "link-lan-cpe", direction: "forward" }, "cpe-gnb": { id: "link-cpe-gnb", direction: "forward" }, "gnb-upf": { id: "link-gnb-upf", direction: "forward" }, "upf-dn": { id: "link-upf-dn", direction: "forward" }, "wc-udr": { id: "link-wc-udr", direction: "forward" }, "udr-smf": { id: "link-udr-smf", direction: "forward" }, "smf-upf": { id: "link-smf-upf", direction: "forward" }, "upf-netlink": { id: "link-gtp", direction: "forward" } };
  const colors = { ul: "var(--orange)", dl: "var(--blue)", control: "var(--purple)" };
  let currentPacket = null;

  function setText(id, value) { const element = $(id); if (element) element.textContent = value; }
  function setHtml(id, value) { const element = $(id); if (element) element.innerHTML = value; }
  function setAttr(id, name, value) { const element = $(id); if (element) element.setAttribute(name, value); }
  function scenarioForStep(index) { return guided[index].scenario || "framed"; }
  function setScenarioTabs(name) { document.querySelectorAll(".scenario-tab").forEach((tab) => { const active = tab.dataset.scenario === name; tab.classList.toggle("active", active); tab.setAttribute("aria-selected", String(active)); }); }
  function updateScenarioChrome(name) { const scenario = scenarios[name]; setText("scenarioTitle", scenario.title); setText("scenarioStatus", name === "mark" ? (state.mark ? "mark enabled · DL lookup succeeds" : "mark disabled · route succeeds, PDR drops") : scenario.status); setText("cpeNatLabel", scenario.natLabel); setText("upfRouteLabel", scenario.routeLabel); setText("upfMarkLabel", scenario.markLabel); setText("pathCaption", name === "control" ? "紫色：Subscription / PFCP / Netlink control flow" : "橘色：上行 · 藍色：下行 · 紫色：控制面"); }

  function updatePlaybackControls() { setText("playBtn", state.autoRunning ? (state.playing ? "❚❚ 暫停" : "▶ 繼續") : "▶ 播放"); setText("narrationToggleBtn", state.narrationRunning ? (state.playing ? "❚❚ 語音暫停" : "▶ 語音繼續") : "▶ 語音播放"); }
  function setPlaying(playing) { state.playing = playing; if (state.narrationRunning && "speechSynthesis" in window) { if (playing) window.speechSynthesis.resume(); else window.speechSynthesis.pause(); } updatePlaybackControls(); }
  function cancelMotion() { state.motionToken += 1; const reject = state.motionReject; state.motionReject = null; if (state.raf) cancelAnimationFrame(state.raf); state.raf = null; if (reject) reject(new Error("cancelled")); clearLinks(); }
  function cancelSpeech(showStatus = false) { state.speechToken += 1; if (state.speechTimer) clearTimeout(state.speechTimer); state.speechTimer = null; const resolve = state.speechResolve; state.speechResolve = null; if ("speechSynthesis" in window) window.speechSynthesis.cancel(); if (resolve) resolve("cancelled"); if (showStatus) setText("speechStatus", "語音已停止；可繼續無聲展示。"); }
  function stopPlayback(options = {}) { state.autoRunning = false; state.playing = false; cancelMotion(); if (options.cancelSpeech !== false) { state.narrationRunning = false; cancelSpeech(false); } updatePlaybackControls(); }
  function clearLinks() { document.querySelectorAll(".link").forEach((link) => link.classList.remove("active-link")); }
  function setActiveNodes(nodeNames) { document.querySelectorAll(".node, .mini-host").forEach((node) => node.classList.toggle("active-node", nodeNames.includes(node.dataset.node))); }

  function applyHop(packet, hop) {
    currentPacket = { ...packet, ...hop };
    const color = colors[packet.type] || colors.ul;
    const direction = packet.type === "dl" ? "DOWNLINK" : packet.type === "control" ? "CONTROL PLANE" : "UPLINK";
    setActiveNodes(hop.node ? [hop.node] : []); setText("directionPill", direction); setText("packetProtocol", packet.type === "control" ? "SBI / PFCP / Netlink" : "ICMP Echo"); setText("packetAction", hop.action || "READY"); setText("fieldSource", hop.source || "—"); setText("fieldDestination", hop.destination || "—"); setText("fieldInner", hop.inner || "—"); setText("fieldOuter", hop.outer || "—"); setText("fieldTeid", hop.teid || "—"); setText("fieldNat", hop.nat || "—"); setText("fieldPdr", hop.pdr || "—"); setText("fieldRoute", hop.route || "—"); setText("fieldNode", hop.node || "—"); setText("inspectorTitle", hop.action === "DROP" ? "Packet stopped at UPF" : `${hop.node || "Path"} processing`); setText("inspectorNote", hop.reason || packet.reason || ""); setText("reasonText", hop.reason || packet.reason || "—"); $("reasonBox").classList.toggle("fail", hop.action === "DROP");
    const dot = $("packetDot"); const tag = $("packetTag"); dot.style.fill = color; tag.style.fill = color; dot.style.opacity = "1"; tag.style.opacity = "1"; tag.textContent = hop.action === "DROP" ? "DROP" : direction; if (hop.action === "DROP") dot.classList.add("drop-dot"); else dot.classList.remove("drop-dot");
  }
  function setDotAt(point) { $("packetDot").setAttribute("cx", point.x); $("packetDot").setAttribute("cy", point.y); $("packetTag").setAttribute("x", point.x); $("packetTag").setAttribute("y", point.y - 18); }
  function pointForNode(node) { const [x, y] = positions[node] || positions.upf; return { x, y }; }

  function animateSegment(linkKey, type, token) {
    const info = links[linkKey]; if (!info) return Promise.resolve();
    const path = $(info.id); const color = colors[type] || colors.ul; const length = typeof path.getTotalLength === "function" ? path.getTotalLength() : 1; let elapsed = 0; let previous = null; clearLinks(); path.classList.add("active-link");
    const reverse = type === "dl";
    return new Promise((resolve, reject) => {
      state.motionReject = reject;
      const finish = (error) => { if (state.motionReject === reject) state.motionReject = null; if (error) reject(error); else resolve(); };
      const frame = (now) => {
        if (token !== state.motionToken) { finish(new Error("cancelled")); return; }
        if (state.autoRunning && !state.playing) { previous = null; state.raf = requestAnimationFrame(frame); return; }
        if (previous !== null) elapsed += now - previous;
        previous = now;
        const duration = Math.max(240, 720 / state.speed); const t = Math.min(1, elapsed / duration); const eased = 1 - Math.pow(1 - t, 3); const point = path.getPointAtLength(reverse ? length * (1 - eased) : length * eased); setDotAt(point); $("packetDot").style.fill = color; $("packetTag").style.fill = color;
        if (t < 1) state.raf = requestAnimationFrame(frame); else { state.raf = null; finish(); }
      };
      state.raf = requestAnimationFrame(frame);
    });
  }
  function waitWhilePlaying(milliseconds, token) { return new Promise((resolve, reject) => { let elapsed = 0; let previous = null; state.motionReject = reject; const finish = (error) => { if (state.motionReject === reject) state.motionReject = null; if (error) reject(error); else resolve(); }; const check = (now) => { if (token !== state.motionToken) { finish(new Error("cancelled")); return; } if (state.autoRunning && !state.playing) { previous = null; state.raf = requestAnimationFrame(check); return; } if (previous !== null) elapsed += now - previous; previous = now; if (elapsed >= milliseconds / state.speed) { state.raf = null; finish(); return; } state.raf = requestAnimationFrame(check); }; state.raf = requestAnimationFrame(check); }); }

  async function animatePacket(packet) {
    const token = state.motionToken; const hops = packet.hops || []; if (!hops.length) return; applyHop(packet, hops[0]);
    if (packet.type === "intro") { $("packetDot").style.opacity = "0"; $("packetTag").style.opacity = "0"; return; }
    for (let i = 1; i < hops.length; i += 1) { const hop = hops[i]; await animateSegment(hop.link, packet.type, token); if (token !== state.motionToken) throw new Error("cancelled"); applyHop(packet, hop); if (hop.action === "DROP") { clearLinks(); setDotAt(pointForNode(hop.node)); $("packetDot").style.opacity = ".95"; return; } await waitWhilePlaying(260, token); }
    clearLinks();
  }

  function baseHop(node, fields = {}) { return { node, source: "—", destination: "—", inner: "—", outer: "—", teid: "—", nat: "N/A", pdr: "—", route: "—", action: "FORWARD", ...fields }; }
  function packetForStep(item, mark = state.mark) {
    const common = { type: item.type, reason: item.reason };
    if (item.id === "intro") return { ...common, type: "intro", hops: [baseHop("lan", { action: "READY", nat: "NO", reason: item.reason })] };
    if (item.id === "nat") { const d = actual.dn; return { ...common, hops: [baseHop("pc-a", { source: actual.pcA, destination: d, inner: `${actual.pcA} → ${d}`, nat: "NO · before CPE", reason: "PC A creates the original packet." }), baseHop("cpe", { source: actual.ue, destination: d, inner: `${actual.ue} → ${d}`, nat: `YES · ${actual.pcA} → ${actual.ue}`, pdr: "UE address", action: "NAT REWRITE", reason: item.reason }), baseHop("gnb", { source: actual.ue, destination: d, inner: `${actual.ue} → ${d}`, outer: "127.0.0.2 → 127.0.0.8", teid: actual.ulTeid, nat: "YES", pdr: "UE address", action: "GTP-U ENCAPSULATE", reason: "NAT result enters the radio tunnel." }), baseHop("upf", { source: actual.ue, destination: d, inner: `${actual.ue} → ${d}`, nat: "YES", pdr: "UE address", action: "DECAPSULATE", reason: "UPF removes the GTP-U outer header." }), baseHop("dn", { source: actual.ue, destination: d, inner: `${actual.ue} → ${d}`, nat: "YES", pdr: "UE address", reason: "DN sees the UE IP, not PC A's original IP." })] }; }
    if (item.id === "noroute") return { ...common, type: "dl", hops: [baseHop("dn", { source: actual.dn, destination: actual.pcA, inner: `${actual.dn} → ${actual.pcA}`, nat: "NO", reason: "DN starts a downlink packet." }), baseHop("upf", { source: actual.dn, destination: actual.pcA, inner: `${actual.dn} → ${actual.pcA}`, nat: "NO", route: "FAIL · no route to upfgtp", pdr: "NO MATCH", action: "DROP", reason: item.reason })] };
    if (item.type === "control") { const f = { source: "Control Plane", destination: "next component", inner: "ipv4FrameRouteList", nat: "N/A", action: "FORWARD", reason: item.reason }; const byId = { subscription: [baseHop("webconsole", { ...f, destination: "UDM / UDR", action: "STORE", inner: actual.route }), baseHop("udr", { ...f, source: "WebConsole", destination: "UDM / UDR", action: "SBI JSON" })], validation: [baseHop("udr", { ...f, destination: "SMF", inner: actual.route, action: "SBI RESPONSE" }), baseHop("smf", { ...f, source: "SMF", destination: "PDI", inner: actual.route, pdr: "V1 VALID", action: "ACCEPT" })], pfcp: [baseHop("smf", { ...f, destination: "UPF", inner: `PDI: ${actual.route}`, action: "BUILD PFCP", pdr: "Create PDR" }), baseHop("upf", { ...f, source: "SMF", destination: "UPF", inner: `${actual.route} 0.0.0.0 1`, action: "PFCP RX", pdr: "Framed-Route IE" })], netlink: [baseHop("upf", { ...f, destination: "Netlink", inner: `CIDR ${actual.route}`, action: "DECODE IE", pdr: "Framed-Route" }), baseHop("netlink", { ...f, source: "UPF", destination: "gtp5g", inner: `PDI_FRAMED_ROUTE ${actual.route}`, action: "INSTALL", pdr: "nested attribute" })] }; return { ...common, hops: byId[item.id] }; }
    if (item.id === "uplink" || item.id === "shared") { const source = item.id === "shared" ? actual.pcB : actual.pcA; return { ...common, type: "ul", hops: [baseHop(item.id === "shared" ? "pc-b" : "pc-a", { source, destination: actual.dn, inner: `${source} → ${actual.dn}`, nat: "NO", reason: "LAN source is preserved." }), baseHop("cpe", { source, destination: actual.dn, inner: `${source} → ${actual.dn}`, nat: "NO", pdr: "route to ueTun0", action: "ROUTE", reason: "CPE routes without NAT." }), baseHop("gnb", { source, destination: actual.dn, inner: `${source} → ${actual.dn}`, outer: "127.0.0.2 → 127.0.0.8", teid: actual.ulTeid, nat: "NO", pdr: "UL · Framed Route", action: "GTP-U ENCAPSULATE", reason: "N3 carries the original inner IP." }), baseHop("upf", { source, destination: actual.dn, inner: `${source} → ${actual.dn}`, nat: "NO", pdr: "UL · Framed Route", action: "DECAPSULATE", reason: "UPF removes the outer header and forwards plain IP." }), baseHop("dn", { source, destination: actual.dn, inner: `${source} → ${actual.dn}`, nat: "NO", pdr: "N6 plain IP", action: "DELIVER", reason: "DN receives the original LAN source." })] }; }
    if (item.id === "mark-failure") return { ...common, type: "dl", hops: [baseHop("dn", { source: actual.dn, destination: actual.pcB, inner: `${actual.dn} → ${actual.pcB}`, nat: "NO", reason: "DN sends the reply." }), baseHop("upf", { source: actual.dn, destination: actual.pcB, inner: `${actual.dn} → ${actual.pcB}`, nat: "NO", route: "SUCCESS · route to upfgtp", pdr: "NO MATCH · mark absent", action: "DROP", reason: item.reason })] };
    return { ...common, type: "dl", hops: [baseHop("dn", { source: actual.dn, destination: actual.pcB, inner: `${actual.dn} → ${actual.pcB}`, nat: "NO", reason: "DN initiates a packet to PC B." }), baseHop("upf", { source: actual.dn, destination: actual.pcB, inner: `${actual.dn} → ${actual.pcB}`, nat: "NO", route: "SUCCESS · route to upfgtp", pdr: "DL · Framed Route", action: "GTP-U ENCAPSULATE", outer: "127.0.0.8 → 127.0.0.2", teid: actual.dlTeid, reason: mark ? item.reason : "Mark disabled: route succeeds but PDR lookup fails." }), baseHop("gnb", { source: actual.dn, destination: actual.pcB, inner: `${actual.dn} → ${actual.pcB}`, nat: "NO", pdr: "DL · Framed Route", action: "GTP-U DECAPSULATE", reason: "gNB receives the DL tunnel." }), baseHop("cpe", { source: actual.dn, destination: actual.pcB, inner: `${actual.dn} → ${actual.pcB}`, nat: "NO", pdr: "LAN route", action: "ROUTE", reason: "CPE routes the original destination into the LAN." }), baseHop("pc-b", { source: actual.dn, destination: actual.pcB, inner: `${actual.dn} → ${actual.pcB}`, nat: "NO", pdr: "LAN delivery", action: "DELIVER", reason: "PC B receives the DN-initiated packet." })] };
  }
  function decorateHops(packet) { const pairLinks = { "pc-a>cpe": "lan-cpe", "pc-b>cpe": "lan-cpe", "cpe>gnb": "cpe-gnb", "gnb>upf": "gnb-upf", "upf>dn": "upf-dn", "dn>upf": "upf-dn", "upf>gnb": "gnb-upf", "gnb>cpe": "cpe-gnb", "cpe>pc-b": "lan-cpe", "cpe>pc-a": "lan-cpe", "webconsole>udr": "wc-udr", "udr>smf": "udr-smf", "smf>upf": "smf-upf", "upf>netlink": "upf-netlink" }; packet.hops = packet.hops.map((hop, index) => { const previous = packet.hops[index - 1]; const link = previous ? pairLinks[`${previous.node}>${hop.node}`] : null; return { ...hop, link }; }); return packet; }

  function renderCurrentStep(options = {}) { const item = guided[state.step]; updateScenarioChrome(state.scenario); setText("stepCounter", `${state.step + 1} / ${guided.length}`); setText("stepKind", item.kind); setText("stepNumber", String(state.step + 1).padStart(2, "0")); setText("stepHeading", item.title); setText("stepDescription", item.desc); $("stepDescription").setAttribute("aria-label", item.desc); $("progressFill").style.width = `${((state.step + 1) / guided.length) * 100}%`; document.querySelectorAll(".step-dot").forEach((dot, index) => dot.classList.toggle("current", index === state.step)); updateMarkPanel(); const packet = decorateHops(packetForStep(item, state.mark)); if (options.animate === false) { cancelMotion(); applyHop(packet, packet.hops[0]); return Promise.resolve(); } cancelMotion(); return animatePacket(packet).catch((error) => { if (error.message !== "cancelled") console.error(error); }); }
  function syncScenarioForStep() { const item = guided[state.step]; if (item.id === "mark-failure") state.mark = false; if (item.id === "mark-recovery") state.mark = true; state.scenario = scenarioForStep(state.step); setScenarioTabs(state.scenario); updateScenarioChrome(state.scenario); updateMarkPanel(); }
  function setScenario(name) { if (!scenarios[name]) return; stopPlayback(); state.scenario = name; state.step = name === "mark" && state.mark ? 11 : scenarioStarts[name]; setScenarioTabs(name); updateScenarioChrome(name); renderCurrentStep(); }
  function goToStep(index, options = {}) { state.step = (index + guided.length) % guided.length; syncScenarioForStep(); return renderCurrentStep(options); }

  async function runGuided() { if (state.autoRunning) { setPlaying(!state.playing); return; } cancelSpeech(false); state.autoRunning = true; state.narrationRunning = false; setPlaying(true); try { while (state.autoRunning) { await renderCurrentStep(); if (!state.autoRunning || state.step >= guided.length - 1) break; await waitWhilePlaying(850, state.motionToken); if (!state.autoRunning) break; state.step += 1; syncScenarioForStep(); } } catch (error) { if (error.message !== "cancelled") console.error(error); } finally { if (state.autoRunning) stopPlayback({ cancelSpeech: false }); } }

  function updateMarkPanel() { const enabled = state.mark; $("markToggle").classList.toggle("on", enabled); setAttr("markToggle", "aria-checked", String(enabled)); setText("markBadge", enabled ? "ENABLED" : "DISABLED"); ["markStepRoute", "markStepLookup", "markStepDelivery"].forEach((id) => $(id).classList.toggle("fail-state", !enabled && id !== "markStepRoute")); const routeText = $("markStepRoute").querySelector("small"); if (routeText) routeText.textContent = enabled ? "192.168.10.0/24 · route succeeds" : "192.168.10.0/24 · route still succeeds"; ["markStepRoute", "markStepLookup", "markStepDelivery"].forEach((id) => { const span = $(id).querySelector("span"); if (span) span.textContent = enabled || id === "markStepRoute" ? "✓" : "×"; }); setText("markFootnote", enabled ? "開啟時，下行目的地 192.168.10.x 會使用 framed-route lookup。" : "關閉時，route to upfgtp 仍成功，但沒有 framed lookup mark；PDR 查表在 UPF DROP。舊 mark 不會真的被移除。"); if (state.scenario === "mark") setText("scenarioStatus", enabled ? "mark enabled · DL lookup succeeds" : "mark disabled · route succeeds, PDR drops"); }
  function renderControlFlow() { const items = [["WebConsole", "set ipv4FrameRouteList"], ["UDM / UDR", "return SM subscription"], ["SMF", "validate + fill PDI"], ["PFCP", "Framed-Route IE"], ["UPF", "decode PDI"], ["Netlink", "nested kernel attrs"], ["gtp5g", "install PDR lookup"]]; setHtml("controlFlow", items.map((item, i) => `<button class="flow-item" type="button" data-flow="${i}"><span class="flow-number">0${i + 1}</span><span><strong>${esc(item[0])}</strong><small>${esc(item[1])}</small></span><span class="flow-arrow">${i === items.length - 1 ? "✓" : "→"}</span></button>`).join("")); const descriptions = ["WebConsole 將 route 寫到 subscriber DNN。", "UDM/UDR 經 SBI 將 sm-data 回傳給 SMF。", "SMF 做 V1 驗證並將 route 填入 UL/DL PDI。", "PFCP Create PDR 帶出 Framed-Route IE。", "UPF 解析 IE 並拒絕不支援的格式。", "UPF 建立 PDI_FRAMED_ROUTE 的 nested attributes。", "gtp5g 依 PDR / mark 進行 framed-route lookup。"]; document.querySelectorAll(".flow-item").forEach((button) => button.addEventListener("click", () => { const i = Number(button.dataset.flow); document.querySelectorAll(".flow-item").forEach((b) => b.classList.toggle("active", b === button)); setText("techTitle", items[i][0]); setText("techText", descriptions[i]); })); }
  function renderGlossary() { setHtml("glossaryGrid", glossary.map(([title, text]) => `<article class="glossary-item"><strong>${esc(title)}</strong><p>${esc(text)}</p></article>`).join("")); }
  function renderEvidenceTimeline() { setText("evidenceSummary", `Actual trace · ICMP id 34577 · seq 1 · ${evidenceDuration}s from first to last capture`); setHtml("actualEvidenceTimeline", actualEvidence.map((event, index) => `<article class="evidence-event"><span class="evidence-event-index">${String(index + 1).padStart(2, "0")}</span><div><strong>${esc(event.hop)}</strong><p><code>${esc(event.capture)} frame ${esc(event.frame)}</code> · ${event.timestamp.toFixed(6)}s</p><p>${esc(event.source)} → ${esc(event.destination)} · ${esc(event.icmp)} · ICMP id ${esc(event.identifier)} · TEID ${esc(event.teid)}</p></div></article>`).join("")); }
  function openNode(name) { const item = nodes[name]; if (!item) return; setText("modalTitle", item.title); setText("modalBody", item.body); setText("modalCode", item.code); $("nodeModal").classList.add("open"); $("nodeModal").setAttribute("aria-hidden", "false"); }
  function closeNode() { $("nodeModal").classList.remove("open"); $("nodeModal").setAttribute("aria-hidden", "true"); }

  function getVoices() { return "speechSynthesis" in window ? window.speechSynthesis.getVoices() : []; }
  function populateVoices() { const allVoices = getVoices(); const isChinese = (voice) => /zh[-_]TW|zh[-_]HK|zh[-_]CN|zh[-_]SG|中文|Chinese/i.test(`${voice.lang} ${voice.name}`); state.voices = allVoices.filter(isChinese).sort((a, b) => { const rank = (voice) => /zh[-_]TW/i.test(voice.lang) ? 0 : 1; return rank(a) - rank(b); }); const select = $("voiceSelect"); if (!select) return; const previous = select.value; select.innerHTML = ""; state.voices.forEach((voice) => { const option = document.createElement("option"); option.value = voice.name; option.textContent = `${voice.name} (${voice.lang})`; select.appendChild(option); }); if (state.voices.some((voice) => voice.name === previous)) select.value = previous; state.selectedVoice = state.voices.find((voice) => voice.name === select.value) || state.voices[0] || null; if (!state.voices.length) setText("speechStatus", "尚未偵測到中文語音；可先使用無聲展示，Chrome 載入語音後會自動更新。"); else setText("speechStatus", `已載入 ${state.voices.length} 個中文語音，優先使用 zh-TW。`); }
  function speakText(text, options = {}) {
    if (!state.voiceEnabled || !("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) return Promise.resolve("silent");
    if (!state.voices.length) { setText("speechStatus", "沒有可用中文語音，保留字幕與無聲動畫。"); return Promise.resolve("silent"); }
    cancelSpeech(false);
    const token = ++state.speechToken;
    const timeoutMs = options.timeoutMs || Math.max(15000, Math.min(60000, Math.round((text.length * 850) / Math.max(0.5, state.rate) + 5000)));
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "zh-TW";
    utterance.volume = state.volume;
    utterance.rate = state.rate;
    if (state.selectedVoice) utterance.voice = state.selectedVoice;
    setText("speechStatus", state.selectedVoice ? `語音播放中：${state.selectedVoice.name}` : "語音播放中：瀏覽器預設中文語音");
    return new Promise((resolve) => {
      const started = Date.now();
      let elapsed = 0;
      let previous = started;
      const finish = (result, message) => {
        if (token !== state.speechToken) { resolve("cancelled"); return; }
        if (state.speechTimer) clearTimeout(state.speechTimer);
        state.speechTimer = null;
        state.speechResolve = null;
        if (message) setText("speechStatus", message);
        resolve(result);
      };
      const checkTimeout = () => {
        if (token !== state.speechToken) { finish("cancelled"); return; }
        const now = Date.now();
        const paused = state.narrationRunning && !state.playing;
        if (!paused) elapsed += now - previous;
        previous = now;
        if (elapsed >= timeoutMs) { finish("timeout", "語音等待逾時，保留字幕與無聲動畫。"); return; }
        state.speechTimer = setTimeout(checkTimeout, 200);
      };
      state.speechResolve = (result) => finish(result || "cancelled");
      utterance.onend = () => finish("done", "語音段落完成");
      utterance.onerror = (event) => finish("error", `語音不可用（${event.error || "unknown"}），保留無聲展示。`);
      state.speechTimer = setTimeout(checkTimeout, 200);
      window.speechSynthesis.speak(utterance);
    });
  }
  async function runNarration() { if (state.narrationRunning) { setPlaying(!state.playing); return; } stopPlayback(); state.narrationRunning = true; state.autoRunning = true; state.step = 0; syncScenarioForStep(); setPlaying(true); try { while (state.narrationRunning) { const animation = renderCurrentStep(); const speech = speakText(narration[state.step]); await Promise.all([animation, speech]); if (!state.narrationRunning || state.step >= guided.length - 1) break; await waitWhilePlaying(320, state.motionToken); state.step += 1; syncScenarioForStep(); } } catch (error) { if (error.message !== "cancelled") console.error(error); } finally { if (state.narrationRunning) { state.narrationRunning = false; state.autoRunning = false; state.playing = false; updatePlaybackControls(); setText("speechStatus", "自動講解完成；可重播或切換 Manual Mode。"); } } }
  function toggleMark() { stopPlayback(); state.mark = !state.mark; if (state.scenario === "mark") state.step = state.mark ? 11 : 10; updateMarkPanel(); if (state.scenario === "mark") renderCurrentStep(); }
  function bindTopologyNodes() { document.querySelectorAll(".node, .mini-host").forEach((node) => { node.addEventListener("click", (event) => { if (node.classList.contains("mini-host")) event.stopPropagation(); openNode(node.dataset.node); }); node.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); openNode(node.dataset.node); } }); }); }
  function exposeTestApi() { window.__framedRoutingDemo = { actual, actualEvidence, evidenceDuration, guided, narration, scenarios, state, packetForStep: (index, mark = state.mark) => decorateHops(packetForStep(guided[index], mark)), setScenario, goToStep, toggleMark, renderCurrentStep, runGuided, runNarration, speakText, populateVoices, cancelSpeech, cancelMotion, setPlaying, animateSegmentForTest: (link, type) => { cancelMotion(); state.autoRunning = true; setPlaying(true); return animateSegment(link, type, state.motionToken); }, waitWhilePlayingForTest: (milliseconds) => waitWhilePlaying(milliseconds, state.motionToken), getState: () => ({ scenario: state.scenario, step: state.step, mark: state.mark, autoRunning: state.autoRunning, playing: state.playing, narrationRunning: state.narrationRunning }) }; }

  document.querySelectorAll(".scenario-tab").forEach((tab) => tab.addEventListener("click", () => setScenario(tab.dataset.scenario)));
  $("playBtn").addEventListener("click", runGuided); $("nextBtn").addEventListener("click", () => { stopPlayback(); goToStep(state.step + 1); }); $("prevBtn").addEventListener("click", () => { stopPlayback(); goToStep(state.step - 1); }); $("replayBtn").addEventListener("click", () => { stopPlayback(); state.step = 0; state.scenario = "framed"; setScenarioTabs("framed"); updateScenarioChrome("framed"); renderCurrentStep(); }); $("speedSelect").addEventListener("change", (event) => { state.speed = Number(event.target.value); }); $("markToggle").addEventListener("click", toggleMark); $("markToggle").addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggleMark(); } });
  $("techToggle").addEventListener("click", () => { state.expanded = !state.expanded; $("techText").style.display = state.expanded ? "block" : "none"; setText("techToggle", state.expanded ? "收合解釋 −" : "展開解釋 ＋"); }); $("fullscreenBtn").addEventListener("click", () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); });
  $("narrationStartBtn").addEventListener("click", () => { state.step = 0; state.scenario = "framed"; setScenarioTabs("framed"); updateScenarioChrome("framed"); runNarration(); }); $("narrationToggleBtn").addEventListener("click", runNarration); $("narrationResumeBtn").addEventListener("click", () => { if (state.narrationRunning) setPlaying(true); }); $("narrationReplayBtn").addEventListener("click", () => { cancelSpeech(false); state.narrationRunning = false; state.autoRunning = false; state.playing = false; state.step = 0; state.scenario = "framed"; setScenarioTabs("framed"); updateScenarioChrome("framed"); runNarration(); });
  $("voiceEnabled").addEventListener("change", (event) => { state.voiceEnabled = event.target.checked; if (!state.voiceEnabled) cancelSpeech(true); }); $("volumeRange").addEventListener("input", (event) => { state.volume = Number(event.target.value); setText("volumeValue", `${Math.round(state.volume * 100)}%`); }); $("rateSelect").addEventListener("change", (event) => { state.rate = Number(event.target.value); }); $("voiceSelect").addEventListener("change", (event) => { state.selectedVoice = state.voices.find((voice) => voice.name === event.target.value) || null; });
  document.querySelectorAll("[data-close-modal]").forEach((element) => element.addEventListener("click", closeNode)); document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeNode(); }); bindTopologyNodes();
  for (let i = 0; i < guided.length; i += 1) { const button = document.createElement("button"); button.className = "step-dot"; button.type = "button"; button.title = `${i + 1}. ${guided[i].title}`; button.setAttribute("aria-label", `第 ${i + 1} 步：${guided[i].title}`); button.addEventListener("click", () => { stopPlayback(); goToStep(i); }); $("stepDots").appendChild(button); }
  renderControlFlow(); renderGlossary(); renderEvidenceTimeline(); $("techText").style.display = "none"; setScenarioTabs("framed"); updateScenarioChrome("framed"); updateMarkPanel(); renderCurrentStep();
  if ("speechSynthesis" in window) { window.speechSynthesis.addEventListener?.("voiceschanged", populateVoices); populateVoices(); } else { setText("speechStatus", "此瀏覽器沒有 Web Speech API；保留無聲展示。"); $("voiceEnabled").checked = false; }
  exposeTestApi();
})();
