# Framed Routing Interactive Demo

離線、純前端的期末報告教學展示。它把 repository 的實際拓樸、IP、TEID、PFCP 與 Downlink mark 概念整理成可以點擊與播放的 SVG 介面；不連接 free5GC，也不會修改 namespace、iptables 或路由。

## 啟動

最簡單的方式是直接用瀏覽器開啟 `index.html`。若瀏覽器限制 `file://`，在 repository root 執行：

```bash
python3 -m http.server 8000
```

再開啟 <http://127.0.0.1:8000/visual-demo/>。

## 離線靜態檢查

不需要安裝套件即可執行：

```bash
python3 visual-demo/test-static.py
node --check visual-demo/app.js
```

這些檢查驗證本地資源、關鍵展示資料、DOM 參照、響應式 CSS、SVG path animation、Web Speech API wiring、實際 trace timeline 與無外部網路相依；它們不把概念動畫當成真實網路測試。

功能測試（使用 Mock DOM、Mock SVG path 與 Mock SpeechSynthesis，不宣稱實際聽到聲音）：

```bash
node visual-demo/test-functional.js
```

功能測試也涵蓋快速情境切換、動畫取消與 Promise settle、pause/resume 不累積 elapsed、一般/語音播放狀態同步、zh-TW 優先、無中文 voice、speech `onerror`、speech timeout，以及旁白 pause 期間不消耗 timeout budget。

## 展示建議

1. 先按 **With Framed Routing**，播放 Guided Demo。
2. 在拓樸上點擊 `CPE / UE`、`SMF`、`UPF / gtp5g`，說明各角色。
3. 切換 **Traditional CPE NAT**，解釋 source rewrite；再切到 **No route · no NAT**，區分「NAT 概念」與實驗中的 no-route 對照。
4. 在 **Mark failure & recovery** 切換 DL mark，展示上行仍可能到 DN、下行查表失敗，以及恢復後的 DL TEID。
5. 以 **Repository evidence** 區塊說明哪些是實驗資料；動畫本身都標示為 `Conceptual Simulation`。
6. 在 **繁體中文自動講解** 區塊選擇 zh-TW voice、調整音量/語速，按「開始自動講解」；字幕、逐跳動畫與語音會等待同一個 Guided Demo step 完成。

## 技術來源與邊界

展示數值來自 `../framed-routing/lab.env`、`../README.md`、`../framed-routing/handover.md` 與 `../docs/evidence/`。SMF/UPF 的流程說明對應：

- `../NFs/smf/internal/context/datapath.go`：V1 subscription validation、UL/DL PDI。
- `../NFs/smf/internal/pfcp/message/build_establishment.go`：PFCP `Framed-Route` IE。
- `../NFs/upf/internal/forwarder/gtp5g.go`：PFCP IE 到 nested Netlink attributes 的轉換。
- `../webconsole/frontend/src/lib/dtos/framed-route.ts`：WebConsole 的 CIDR 與單一路由限制。
- `../docs/evidence/20261207-162044-full/`：成功實驗的 SBI、PFCP、N3、N6、CPE PCAP 與逐跳 trace。

本 Demo 不解析 PCAP、不宣稱動畫是 live packet，也不會偽造測試結果。下方的 Evidence 區塊只引用 repository 已保存的資料。

## 已知限制

- 目前展示的是專案的 framed-route V1：單一 IPv4 prefix、單一 UPF；IPv6、multi-prefix、dual connectivity 不在此版本。
- `0x80000018` 是概念開關，不會實際執行 `iptables`。
- Packet Inspector 使用教學資料模型；它不是 tshark、PFCP decoder 或 live monitor。
- `narration.md` 保存 12 個 Guided Demo steps 的完整中文講稿；語音依 Windows Chrome 當下提供的 Web Speech voices 而定。
- `Actual Experiment Evidence Timeline` 是從 `../docs/evidence/20261207-162044-full/trace-lan1-seq1.txt` 核對後嵌入的 8 筆資料，不是瀏覽器重新解析 PCAP。
- 動畫與 speech task 都有取消 token；取消會 settle 舊 Promise。動畫 pause 只保留 active elapsed，speech timeout 在旁白 pause 時停止計時。
- 所有資源為本地 HTML/CSS/JavaScript，沒有 CDN 或後端相依。
