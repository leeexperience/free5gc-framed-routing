# Framed Routing Demo 語音旁白稿

本稿對應 `app.js` 的 12 個 Guided Demo steps。瀏覽器使用 Web Speech API，以 `zh-TW` 為優先語系；實際可用 voice 由 Windows Chrome 提供。語音內容與動畫都標示為 Conceptual Simulation，實驗數值只引用 repository 已保存的 evidence。

## 01 — 先看問題

先看整個拓樸。CPE 後方有 PC A 與 PC B，兩台設備都位於 `192.168.10.0/24`，目標是讓它們共用同一個 PDU session，同時保留各自的原始 IP。

## 02 — Traditional CPE NAT

先看 Traditional CPE NAT。PC A 的封包到達 CPE 時，source 與 inner IP 會被改寫成 UE 的 `10.60.0.1`。DN 只看見 UE IP，因此無法只靠來源位址區分 PC A 與 PC B；這是概念比較，不是本專案成功實驗的狀態。

## 03 — No Route / No NAT

接著看 No Route、No NAT 的實驗對照。UE 本身的 session 仍然存在，但 LAN prefix 沒有 route to upfgtp，也沒有可命中的 Framed-Route PDR，所以從 DN 回到 LAN 的封包會在 UPF 停止。

## 04 — WebConsole Subscription

控制面第一步是 WebConsole。管理者把 `192.168.10.0/24` 寫入 subscriber 的 `ipv4FrameRouteList`，資料透過 UDM 與 UDR 保存並提供給後續的 PDU session 建立流程。

## 05 — SMF V1 validation

SMF 取得 subscription 後執行 V1 驗證。這個版本要求 IPv4、恰好一個 prefix、單一 UPF，並且 route 不可以包含 UE 自己的 IP。驗證通過後，Framed Route 會放進上行與下行的 PDI。

## 06 — PFCP Framed-Route IE

SMF 接著建立 PFCP。Create PDR 中的 Framed-Route IE 是 `192.168.10.0/24 0.0.0.0 1`，經由 N4 傳給 UPF，讓 user plane 取得 LAN prefix 的辨識條件。

## 07 — UPF / Netlink / gtp5g

UPF 解析 PFCP IE，轉成 gtp5g 使用的 nested Netlink attribute，也就是 `PDI_FRAMED_ROUTE`。這一步把控制面的文字 prefix 變成 kernel user plane 可以查詢的規則。

## 08 — Framed Routing Uplink

現在看 Framed Routing 上行。PC A 的 source `192.168.10.11` 經過 CPE 時不做 NAT；在 gNB 的 GTP-U 封裝階段，inner IP 保持不變，外層使用 N3 位址與 UL TEID `0x00000002`。UPF 解封裝後，DN 在 N6 看見原始的 PC A IP。

## 09 — Framed Routing Downlink

再看下行。DN 主動連到 PC B 的 `192.168.10.12`。UPF 依 Framed Route 找到同一個 PDU session，在 GTP-U 封裝階段使用 DL TEID `0x00000001`，經過 gNB 和 CPE 後，LAN route 把封包送到 PC B。這就是無 NAT 的雙向通訊。

## 10 — Shared PDU session

PC A 與 PC B 都使用同一組 UL 與 DL TEID；差別只在 inner IP。既有 evidence 的逐跳 trace 也顯示同一個 PDU session 可以承載兩台 LAN 裝置，DN 仍能分辨 `192.168.10.11` 與 `192.168.10.12`。

## 11 — Downlink mark failure

現在移除 downlink mark。注意 route to upfgtp 仍然成功，封包確實抵達 UPF；真正失敗的是 framed-route PDR lookup。沒有 `0x80000018`，UPF 找不到正確的下行 session，因此封包停在 UPF 並被 DROP，不會繼續到 CPE。

## 12 — Mark recovery and result

最後恢復 mark。`0x80000000` 啟用 framed lookup，低 6 bits 的 `0x18` 對應 `/24`。下行 PDR 再次命中，DL TEID `0x00000001` 被使用，PC B 收到回程封包，雙向通訊恢復。以上動畫是 Conceptual Simulation；實驗成果則可在 Actual Experiment Evidence timeline 中看到。

## 語音操作備註

- `開始自動講解` 會讓每一步等待動畫與語音段落都完成後才進入下一步。
- `語音播放` 可暫停；`語音繼續` 呼叫 `speechSynthesis.resume()`；`語音重播` 從第一步重新開始。
- 語音開關關閉、沒有中文 voice、或 speech API 回報錯誤時，頁面保留字幕與無聲動畫，不會卡住。
- 這份旁白沒有背景音樂，也不會改動任何核心網路設定。
