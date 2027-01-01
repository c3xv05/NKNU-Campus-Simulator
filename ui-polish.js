// Shared UI polish for Yanchao, Heping, and Drive pages:
// 1) Desktop sidebar collapse toggle so the 3D viewport can be viewed unobstructed.
// 2) Scannable keyboard & control shortcuts dialog accessible from any page (? key or button).

const STYLE = `
#toolsCollapse{position:absolute;left:16px;top:128px;z-index:5;display:inline-flex;align-items:center;gap:6px;
 background:#5f6b66e8;color:#f4f1ea;border:1px solid #d9d2c588;border-radius:11px;padding:6px 11px;min-height:34px;
 font:inherit;font-size:12px;font-weight:700;cursor:pointer;box-shadow:0 3px 12px #0003;transition:background .15s}
#toolsCollapse:hover{background:#6d7a74}
body.heping-page #toolsCollapse{left:12px;top:168px}
body.tools-open #tools{top:168px!important;max-height:calc(100dvh - 188px)}
body.heping-page.tools-open #tools{top:208px!important;max-height:calc(100dvh - 228px)}
body.tools-collapsed #tools{display:none!important}
body.phone-hud #toolsCollapse,body.photo-mode #toolsCollapse,body.touring #toolsCollapse{display:none!important}
body.phone-hud #tools{top:calc(max(10px,env(safe-area-inset-top)) + 54px)!important;max-height:calc(100dvh - max(10px,env(safe-area-inset-top)) - 66px)}

#shortcutsDialog{color:#f4f1ea;background:#56625d;border:1px solid #a39c8f;border-radius:20px;padding:18px 20px;
 width:min(600px,95vw);max-height:88dvh;overflow:auto;box-shadow:0 20px 70px #0008;font-family:inherit}
#shortcutsDialog::backdrop{background:#2a2f2cc8;backdrop-filter:blur(4px)}
#shortcutsDialog .sc-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}
#shortcutsDialog .sc-head h2{margin:0;font-size:19px}
#shortcutsDialog .sc-close{padding:7px 13px;min-height:38px;border-radius:10px;background:#b49c94;color:#fff;border:0;font:inherit;font-weight:700;cursor:pointer}
#shortcutsDialog .sc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}
#shortcutsDialog .sc-group{background:#626f69;border:1px solid #d9d2c544;border-radius:13px;padding:11px 13px}
#shortcutsDialog .sc-group h3{margin:0 0 8px;font-size:13px;color:#e8cfc2;letter-spacing:.03em}
#shortcutsDialog .sc-list{list-style:none;margin:0;padding:0;display:grid;gap:6px}
#shortcutsDialog .sc-list li{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px;line-height:1.4}
#shortcutsDialog kbd{display:inline-block;padding:2px 7px;border-radius:6px;background:#444e4a;border:1px solid #d9d2c566;
 color:#f4f1ea;font:700 12px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:nowrap}
#shortcutsDialog .sc-foot{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-top:14px;padding-top:10px;border-top:1px solid #d9d2c544;font-size:12px;color:#d8d2c6}
#shortcutsDialog .sc-replay{padding:7px 13px;min-height:36px;border-radius:10px;background:#6d7a74;color:#fff;border:1px solid #d9d2c566;font:inherit;font-size:12px;font-weight:700;cursor:pointer}

.start-guide-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;text-align:left;margin:10px 0 4px}
.start-guide-grid.phone-guide{display:none}
@media(pointer:coarse){.start-guide-grid.wide-guide{display:none}.start-guide-grid.phone-guide{display:grid}}
.start-guide-card{background:#4d5753cc;border:1px solid #d9d2c544;border-radius:12px;padding:9px 11px;font-size:12.5px;line-height:1.55;color:#ece6da}
.start-guide-card strong{display:block;font-size:12px;color:#e8cfc2;margin-bottom:4px}
.start-guide-card kbd{display:inline-block;padding:1px 5px;border-radius:5px;background:#3e4643;border:1px solid #d9d2c555;color:#fff;font:700 11px/1.25 ui-monospace,SFMono-Regular,Menlo,monospace}
@media(max-width:520px){.start-guide-grid{grid-template-columns:1fr}}

/* Plan C: Full-screen Cinematic Lobby Start Screen & Shimmer Loader */
@keyframes cinePulse{0%,100%{opacity:.45;transform:scale(.92)}50%{opacity:1;transform:scale(1.08)}}
@keyframes cineSpin{to{transform:rotate(360deg)}}
@keyframes cineShimmer{0%{transform:translateX(-110%)}100%{transform:translateX(260%)}}
body.cinematic-start.start-visible #top,
body.cinematic-start.start-visible #tools,
body.cinematic-start.start-visible #toolsCollapse,
body.cinematic-start.start-visible #hudMenuButton,
body.cinematic-start.start-visible #mapbox,
body.cinematic-start.start-visible #status,
body.cinematic-start.start-visible #info,
body.cinematic-start.start-visible #touch,
body.cinematic-start.start-visible #guide,
body.cinematic-start.start-visible #speed,
body.cinematic-start.start-visible #departHeping,
body.cinematic-start.start-visible #departBox{opacity:0!important;visibility:hidden!important;pointer-events:none!important}
@keyframes cineZoom{from{transform:scale(1.0)}to{transform:scale(1.06)}}
body.cinematic-start #start{position:fixed;inset:0;z-index:10;display:block;padding:0;overflow:hidden;
 background:#1d2624;backdrop-filter:none;-webkit-backdrop-filter:none}
.cine-bg{position:absolute;inset:0;z-index:0;overflow:hidden;pointer-events:none}
.cine-bg svg,.cine-bg .cine-photo{position:absolute;inset:0;width:100%;height:100%;display:block;object-fit:cover;object-position:center}
.cine-bg .cine-photo{animation:cineZoom 24s ease-out forwards;filter:saturate(.95) contrast(1.02)}
.cine-bg::after{content:'';position:absolute;inset:0;
 background:linear-gradient(180deg,rgba(18,24,22,.46) 0%,rgba(18,24,22,.10) 42%,rgba(16,22,20,.88) 100%)}
body.cinematic-start #panel{position:relative;z-index:1;width:100%;height:100%;max-width:none;border:0;border-radius:0;box-shadow:none;
 background:transparent;color:#f4f1ea;text-align:left;display:flex;flex-direction:column;justify-content:space-between;
 padding:max(20px,env(safe-area-inset-top)) max(26px,env(safe-area-inset-right)) max(18px,env(safe-area-inset-bottom)) max(26px,env(safe-area-inset-left));
 overflow:auto;gap:14px}
body.cinematic-start #panel>.cine-top{display:flex!important;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}
.cine-brand{display:inline-flex;align-items:center;gap:9px;font-size:12px;font-weight:800;letter-spacing:.12em;color:#f4f1ea;
 background:rgba(20,26,24,.52);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);
 border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:7px 14px}
.cine-dot{width:8px;height:8px;border-radius:50%;background:#e8cfc2;animation:cinePulse 2.2s ease-in-out infinite}
.cine-top-right{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
body.cinematic-start #panel .campus-switcher{margin:0;padding:3px;border-radius:999px;background:rgba(20,26,24,.54);
 backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.18);gap:3px}
body.cinematic-start #panel .campus-switcher a{min-height:34px;padding:5px 13px;border:0;border-radius:999px;
 background:transparent;color:rgba(244,241,234,.86);font-size:12px;font-weight:700}
body.cinematic-start #panel .campus-switcher a[aria-current]{background:#e8cfc2;color:#232926}
body.cinematic-start #developerEntry{margin:0;min-height:36px;padding:6px 13px;border-radius:999px;
 background:rgba(20,26,24,.52);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);
 border:1px solid rgba(255,255,255,.22);color:#e6dfd3;font-size:12px;font-weight:700}
body.cinematic-start #developerEntry:hover{background:rgba(255,255,255,.16)}

.cine-bottom{display:flex;flex-direction:column;gap:14px;width:100%;max-width:1120px;margin:0 auto}
.cine-hero{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:16px}
.cine-title-col{flex:1 1 320px;min-width:0}
.cine-eyebrow{font-size:12px;font-weight:700;letter-spacing:.08em;color:#e8cfc2;margin-bottom:4px;text-shadow:0 2px 8px rgba(0,0,0,.4)}
body.cinematic-start #panel h2{margin:0;font-size:clamp(28px,4.4vw,44px);font-weight:900;letter-spacing:.02em;line-height:1.12;
 text-shadow:0 4px 20px rgba(0,0,0,.5)}
.cine-tip{margin:8px 0 0;font-size:13.5px;line-height:1.55;color:rgba(244,241,234,.9);max-width:560px;min-height:1.55em;
 text-shadow:0 1px 6px rgba(0,0,0,.45);transition:opacity .25s ease}
.cine-tip.fading{opacity:0}
body.cinematic-start #startText{margin:8px 0 0;font-size:13.5px;line-height:1.6;color:rgba(244,241,234,.9);max-width:600px}

.cine-cta-col{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
body.cinematic-start #play{min-height:48px;padding:12px 28px;border-radius:999px;font-size:15px;font-weight:800;border:0;
 background:#e8cfc2;color:#232926;box-shadow:0 8px 26px rgba(0,0,0,.35);transition:transform .12s,background .15s,opacity .15s}
body.cinematic-start #play:not(:disabled):hover{background:#f2dfd4;transform:translateY(-1px)}
body.cinematic-start #play:disabled{background:rgba(20,26,24,.64);color:rgba(244,241,234,.82);
 border:1px solid rgba(255,255,255,.26);box-shadow:none;opacity:1;cursor:wait}
body.cinematic-start #tourStart{margin:0;min-height:48px;padding:11px 20px;border-radius:999px;font-size:14px;font-weight:700;
 background:rgba(20,26,24,.56);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);
 border:1px solid rgba(255,255,255,.26);color:#f4f1ea}
body.cinematic-start #tourStart:not(:disabled):hover{background:rgba(255,255,255,.16)}
body.cinematic-start #startActions{justify-content:flex-start}
body.cinematic-start #startActions button,body.cinematic-start #startActions a{border-radius:999px;padding:10px 22px}
body.cinematic-start #devPicker{margin-top:6px;background:rgba(20,26,24,.62);border:1px solid rgba(255,255,255,.2);
 border-radius:12px;max-width:460px}

body.cinematic-start #loadBox{margin:0;max-width:none;width:100%;text-align:left}
body.cinematic-start #loadBox .load-head{display:flex;justify-content:space-between;align-items:center;gap:10px;
 font-size:12.5px;color:rgba(244,241,234,.92);margin-bottom:7px}
.cine-load-left{display:inline-flex;align-items:center;gap:8px;min-width:0}
.cine-spinner{width:14px;height:14px;border-radius:50%;border:2px solid #e8cfc2;border-top-color:transparent;
 flex-shrink:0;animation:cineSpin .9s linear infinite}
body.cinematic-start #loadBox.ready .cine-spinner{animation:none;border-color:#9fc4a6;background:#9fc4a6;position:relative}
body.cinematic-start #loadBox.ready .cine-spinner::after{content:'';position:absolute;left:3px;top:1px;width:4px;height:7px;
 border:solid #1b2420;border-width:0 2px 2px 0;transform:rotate(45deg)}
body.cinematic-start #loadPct{font-size:13px;font-weight:800;color:#e8cfc2;font-variant-numeric:tabular-nums}
body.cinematic-start #loadBar{height:7px;background:rgba(255,255,255,.18);border:0;border-radius:999px;overflow:hidden}
body.cinematic-start #loadFill{position:relative;overflow:hidden;
 background:linear-gradient(90deg,#9aa89b 0%,#e8cfc2 65%,#ffffff 100%);transition:width .2s ease-out}
body.cinematic-start #loadBox:not(.ready):not(.error) #loadFill::after{content:'';position:absolute;inset:0;width:42%;
 background:linear-gradient(90deg,transparent,rgba(255,255,255,.65),transparent);animation:cineShimmer 1.6s ease-in-out infinite}

.cine-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 16px;
 padding-top:8px;border-top:1px solid rgba(255,255,255,.16);font-size:11.5px;color:rgba(244,241,234,.72)}
.cine-keys{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.cine-keys span{display:inline-flex;align-items:center;gap:4px;background:rgba(20,26,24,.48);
 border:1px solid rgba(255,255,255,.16);border-radius:999px;padding:3px 9px;font-size:11px;color:#e6dfd3}
.cine-keys kbd{font:700 10.5px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:#e8cfc2}
body.cinematic-start #notice,body.cinematic-start #panel .note{margin:0!important;font-size:11px!important;line-height:1.45;
 color:rgba(244,241,234,.68);opacity:1;max-width:620px;display:block!important}

@media(pointer:coarse){.cine-keys{display:none}}
@media(max-height:500px){
 body.cinematic-start #panel{padding:max(10px,env(safe-area-inset-top)) max(18px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left));gap:8px}
 body.cinematic-start #panel h2{font-size:24px}
 .cine-bottom{gap:8px}
 .cine-tip{font-size:12px;margin-top:4px}
 body.cinematic-start #play,body.cinematic-start #tourStart{min-height:40px;padding:8px 18px;font-size:13px}
 .cine-foot{display:none}
 #loadBox.error~.cine-foot{display:flex}   /* holds the error text and the 重新載入 button */
}

/* 1. Indoor Floor Badge & Compact Desktop Status Pill */
#floorBadge{position:fixed;top:max(16px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:4;
 display:inline-flex;align-items:center;gap:8px;padding:6px 12px 6px 14px;border-radius:999px;
 background:rgba(55,66,62,.92);border:1px solid rgba(232,207,194,.65);color:#f4f1ea;
 font-size:13px;font-weight:700;box-shadow:0 4px 16px rgba(0,0,0,.3);pointer-events:none;transition:top .18s ease}
#floorBadge .fb-floor{padding:2px 9px;border-radius:999px;background:#e8cfc2;color:#232926;font-size:12px;font-weight:800;font-variant-numeric:tabular-nums}
body.guide-active #floorBadge{top:calc(max(16px,env(safe-area-inset-top)) + 48px)}
body.phone-hud #floorBadge{top:calc(max(10px,env(safe-area-inset-top)) + 54px);font-size:12px;padding:5px 10px 5px 12px}
body.phone-hud.guide-active #floorBadge{top:calc(max(10px,env(safe-area-inset-top)) + 154px)}
body.photo-mode #floorBadge,body.touring #floorBadge,body.start-visible #floorBadge{display:none!important}
#status.status-compact{cursor:pointer;pointer-events:auto;border:1px solid #d9d2c566;border-radius:999px;padding:5px 12px;font-size:12px;text-align:center}
#status.status-compact:hover{background:#6d7a74}
#status.status-compact kbd{display:inline-block;padding:1px 5px;border-radius:5px;background:#444e4a;color:#e8cfc2;font:700 11px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;margin:0 2px}

/* 2. Room Search Quick Filter Chips & Unified Dark Input */
#roomDialog #roomQuery{background:#434d49!important;color:#f4f1ea!important;border:1px solid #d9d2c577!important}
#roomDialog #roomQuery::placeholder{color:#c9c3b8}
.room-chips{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}
.room-chips button{padding:5px 11px;min-height:30px;border-radius:999px;font-size:12px;font-weight:700;
 background:#64716c;color:#f4f1ea;border:1px solid #d9d2c544}
.room-chips button[aria-pressed=true]{background:#e8cfc2;color:#232926;border-color:#e8cfc2}
.room-dist{display:inline-block;margin-left:6px;padding:1px 6px;border-radius:999px;background:#444e4a;color:#e8cfc2;font-size:11px;font-weight:700;font-variant-numeric:tabular-nums}

/* 3. Large Map Exploration Progress & Guide Action (no teleport) */
.map-progress-box{margin:0 0 10px;padding:9px 11px;background:#626f69;border-radius:11px;border:1px solid #d9d2c544}
.map-progress-head{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;margin-bottom:6px}
.map-progress-bar{height:7px;border-radius:999px;background:#3f4945;overflow:hidden}
.map-progress-fill{display:block;height:100%;width:0;background:linear-gradient(90deg,#9aa89b,#e8cfc2);border-radius:999px;transition:width .25s ease}
.map-filter-row{display:flex;gap:6px;margin-top:8px}
.map-filter-row button{flex:1;min-height:30px;padding:4px 8px;font-size:12px;border-radius:999px;background:#4f5a55;color:#f4f1ea;border:1px solid #d9d2c544}
.map-filter-row button[aria-pressed=true]{background:#e8cfc2;color:#232926;border-color:#e8cfc2}
#mapGuideBtn{display:block;width:100%;margin-top:8px;min-height:38px;padding:7px 12px;border-radius:10px;background:#e8cfc2;color:#232926;font-size:13px;font-weight:800;border:0}

/* 4. Gate Departure Route Cards */
#departHeping,#departBox{width:min(350px,calc(100vw - 24px));gap:7px;padding:12px}
#departHeping button,#departBox button{width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;
 text-align:left;padding:9px 12px;background:#64716c;border:1px solid #d9d2c566;border-radius:12px;color:#f4f1ea}
#departHeping button:not(:disabled):hover,#departBox button:not(:disabled):hover{background:#72807a;border-color:#e8cfc2}
.route-main{display:grid;gap:2px}
.route-main strong{font-size:13.5px;line-height:1.25}
.route-main span{font-size:11px;color:#d8d2c6;font-weight:500}
.route-tag{flex-shrink:0;padding:3px 8px;border-radius:999px;font-size:10.5px;font-weight:800;background:#e8cfc2;color:#232926}
.route-tag.car-only{background:#8c5a52;color:#fff}

/* 5. Photo Mode Presets & Reset (shared Yanchao + Heping) */
#photoUI .ph-presets{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-top:6px}
#photoUI .ph-presets button{min-height:28px;padding:3px 2px;font-size:11px}
#photoUI .ph-reset{background:#56625d}

/* ---- Wave 3 MMORPG-inspired HUD (Discovery Banner & Contextual [E] Prompt) ---- */
#discoveryBanner{position:fixed;left:50%;top:max(62px,calc(env(safe-area-inset-top) + 54px));
 transform:translate(-50%,0) scale(1);z-index:12;width:min(440px,calc(100vw - 32px));
 text-align:center;pointer-events:none;opacity:0;transition:opacity .38s ease}
#discoveryBanner.db-show{opacity:1;animation:dbIn .38s cubic-bezier(.2,.8,.2,1)}
@keyframes dbIn{from{opacity:.35;transform:translate(-50%,-12px) scale(.96)}to{opacity:1;transform:translate(-50%,0) scale(1)}}
#discoveryBanner .db-eyebrow{display:inline-flex;align-items:center;gap:6px;padding:3px 13px;border-radius:999px;
 background:rgba(28,36,34,.86);border:1px solid rgba(240,207,133,.72);color:#ffe8b0;
 font-size:11px;font-weight:800;letter-spacing:.18em;box-shadow:0 4px 14px rgba(0,0,0,.35)}
#discoveryBanner .db-card{margin-top:7px;padding:11px 22px 12px;border-radius:14px;
 background:linear-gradient(90deg,rgba(28,36,34,0) 0%,rgba(28,36,34,.9) 18%,rgba(28,36,34,.9) 82%,rgba(28,36,34,0) 100%);
 border-top:1px solid rgba(240,207,133,.52);border-bottom:1px solid rgba(240,207,133,.52);
 backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
#discoveryBanner .db-title{font-size:22px;font-weight:900;letter-spacing:.16em;color:#fff8e8;
 text-shadow:0 2px 12px rgba(0,0,0,.5)}
#discoveryBanner .db-sub{margin-top:3px;font-size:12px;color:#e8cfc2;letter-spacing:.03em}
body.start-visible #discoveryBanner,body.photo-mode #discoveryBanner,body.touring #discoveryBanner{display:none!important}
@media (prefers-reduced-motion:reduce){#discoveryBanner.db-show{animation:none}}

#interactPrompt{position:fixed;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);
 z-index:6;display:inline-flex;align-items:center;gap:10px;padding:7px 16px 7px 8px;border-radius:999px;
 background:rgba(34,41,39,.88);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
 border:1px solid rgba(232,207,194,.46);box-shadow:0 10px 28px rgba(0,0,0,.38);
 color:#f4f1ea;cursor:pointer;max-width:min(360px,calc(100vw - 28px));text-align:left;
 transition:transform .16s ease,background .16s ease,border-color .16s ease}
#interactPrompt:hover{background:rgba(46,55,52,.94);border-color:#f0cf85;transform:translateX(-50%) translateY(-1px)}
#interactPrompt[hidden]{display:none!important}
#interactPrompt .ip-key{flex-shrink:0;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;
 background:#f0cf85;color:#1c2321;font-size:13px;font-weight:900;
 box-shadow:0 0 0 0 rgba(240,207,133,.5);animation:ipPulse 2s infinite}
@keyframes ipPulse{0%,100%{box-shadow:0 0 0 0 rgba(240,207,133,.45)}50%{box-shadow:0 0 0 8px rgba(240,207,133,0)}}
#interactPrompt .ip-body{display:grid;gap:1px;min-width:0}
#interactPrompt .ip-title{font-size:13px;font-weight:800;line-height:1.25;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#interactPrompt .ip-sub{font-size:11px;line-height:1.25;color:#e8cfc2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
body.has-interact-prompt #info{opacity:0!important;pointer-events:none!important}
body.phone-hud #interactPrompt{bottom:max(76px,calc(env(safe-area-inset-bottom) + 64px))}
body.start-visible #interactPrompt,body.photo-mode #interactPrompt,body.touring #interactPrompt{display:none!important}
@media (prefers-reduced-motion:reduce){#interactPrompt .ip-key{animation:none}}

/* ---- Wave 4: Campus Stamp Book Codex ---- */
#progress.stamp-trigger{display:inline-flex;align-items:center;gap:6px;margin-top:6px;padding:4px 10px;
 border-radius:999px;background:rgba(30,38,36,.42);border:1px solid rgba(232,207,194,.42);
 cursor:pointer;transition:background .15s,border-color .15s,transform .15s}
#progress.stamp-trigger:hover{background:rgba(30,38,36,.68);border-color:#f0cf85;transform:translateY(-1px)}
#progress.stamp-trigger::after{content:"📖";font-size:12px}
#stampBookDialog{width:min(680px,94vw);max-height:84vh;padding:0;border:1px solid #d9d2c588;border-radius:18px;
 background:#49544ff5;color:#f4f1ea;box-shadow:0 24px 64px rgba(0,0,0,.5);overflow:hidden}
#stampBookDialog::backdrop{background:rgba(20,26,24,.62);backdrop-filter:blur(4px)}
#stampBookDialog[open]{display:flex;flex-direction:column}
.sb-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:15px 18px 12px;border-bottom:1px solid #d9d2c533}
.sb-head h2{margin:0;font-size:18px;font-weight:800;letter-spacing:.02em}
.sb-close{min-width:34px;min-height:34px;border-radius:10px;background:#b49c94;color:#fff;font-weight:800;border:0;cursor:pointer}
.sb-summary{padding:12px 18px 10px;background:rgba(28,36,34,.35);border-bottom:1px solid #d9d2c522}
.sb-sum-row{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:13px;font-weight:700;margin-bottom:7px}
.sb-sum-pct{color:#f0cf85;font-variant-numeric:tabular-nums}
.sb-bar{height:8px;border-radius:999px;background:#2f3834;overflow:hidden}
.sb-fill{display:block;height:100%;width:0;border-radius:999px;background:linear-gradient(90deg,#9aa89b,#f0cf85);transition:width .25s ease}
.sb-tabs{display:flex;gap:6px;margin-top:10px}
.sb-tabs button{min-height:30px;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:700;
 background:#3c4642;color:#ece6da;border:1px solid #d9d2c544;cursor:pointer}
.sb-tabs button[aria-pressed=true]{background:#e8cfc2;color:#232926;border-color:#e8cfc2}
.sb-grid{padding:14px 18px 18px;display:grid;grid-template-columns:repeat(auto-fill,minmax(185px,1fr));gap:10px;overflow:auto}
.sb-card{display:flex;flex-direction:column;gap:6px;padding:11px 12px;border-radius:13px;
 background:rgba(30,38,36,.52);border:1px solid rgba(217,210,197,.22);transition:border-color .15s,background .15s}
.sb-card.unlocked{background:linear-gradient(155deg,rgba(240,207,133,.14),rgba(34,43,40,.72));border-color:rgba(240,207,133,.52)}
.sb-card-top{display:flex;align-items:center;justify-content:space-between;gap:6px}
.sb-icon{font-size:20px;line-height:1}
.sb-seal{font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.08);color:#c8c2b6}
.sb-card.unlocked .sb-seal{background:rgba(240,207,133,.24);color:#ffe8b0;border:1px solid rgba(240,207,133,.5)}
.sb-name{font-size:14px;font-weight:800;color:#fff}
.sb-desc{font-size:11.5px;line-height:1.45;color:#d8d2c6;flex:1}
.sb-guide{margin-top:4px;min-height:30px;padding:4px 10px;border-radius:9px;font-size:12px;font-weight:700;
 background:#66756e;color:#f4f1ea;border:1px solid #d9d2c544;cursor:pointer;align-self:flex-start}
.sb-guide:hover{background:#e8cfc2;color:#232926;border-color:#e8cfc2}

/* ---- Wave 5: Circular Stamina Ring & Weather Controls ---- */
#staminaRing{position:fixed;left:50%;bottom:max(82px,calc(env(safe-area-inset-bottom) + 74px));
 transform:translateX(-50%);z-index:7;width:54px;height:54px;pointer-events:none;
 display:grid;place-items:center;border-radius:50%;
 background:rgba(24,32,30,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);
 box-shadow:0 8px 22px rgba(0,0,0,.38);opacity:0;transition:opacity .22s ease}
#staminaRing.sr-visible{opacity:1}
#staminaRing[hidden]{display:none!important}
#staminaRing svg{width:54px;height:54px;transform:rotate(-90deg)}
#staminaRing .sr-bg{fill:none;stroke:rgba(255,255,255,.18);stroke-width:6}
#staminaRing .sr-arc{fill:none;stroke:#8ad49c;stroke-width:6;stroke-linecap:round;
 stroke-dasharray:150.8;stroke-dashoffset:0;transition:stroke .2s ease}
#staminaRing .sr-label{position:absolute;font-size:11px;font-weight:900;color:#fff;
 font-variant-numeric:tabular-nums;text-shadow:0 1px 4px rgba(0,0,0,.6)}
body.phone-hud #staminaRing{bottom:max(134px,calc(env(safe-area-inset-bottom) + 124px))}
body.start-visible #staminaRing,body.photo-mode #staminaRing,body.touring #staminaRing{display:none!important}

.weather-box{margin-top:6px;display:grid;gap:5px}
.weather-box .w-title{font-size:12px;color:#ece6da}
.weather-pills{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px}
.weather-pills button{min-width:0;min-height:30px;padding:4px 2px;border-radius:9px;font-size:11px;font-weight:700;
 background:#4f5a55;color:#f4f1ea;border:1px solid #d9d2c544;cursor:pointer;white-space:nowrap;overflow:hidden}
.weather-pills button[aria-pressed=true],#photoUI .weather-pills button[aria-pressed=true]{background:#e8cfc2;color:#232926;border-color:#e8cfc2}
`;

function injectStyle() {
  if (document.getElementById('uiPolishStyle')) return;
  const style = document.createElement('style');
  style.id = 'uiPolishStyle';
  style.textContent = STYLE;
  document.head.append(style);
}

const SHORTCUTS = {
  yanchao: [
    {
      title: '移動與視角',
      items: [
        ['W A S D / 方向鍵', '移動'],
        ['滑鼠拖曳', '環顧四周'],
        ['Shift', '奔跑'],
        ['Space', '跳躍'],
        ['V', '第一／第三人稱'],
        ['C', '視角跟隨／自訂'],
      ],
    },
    {
      title: '探索與交通',
      items: [
        ['E', '互動／上下車／電梯'],
        ['R', '騎機車／下車'],
        ['T', '切換敞篷（ZX）'],
        ['M', '校園大地圖'],
        ['F', '找教室'],
        ['1 ～ 5', '快速傳送'],
      ],
    },
    {
      title: '導覽、拍照與空中',
      items: [
        ['G', '自動導覽'],
        ['P', '拍照模式'],
        ['Q / E', '空中觀察 降低／升高'],
        ['?', '開啟此快捷鍵表'],
        ['Esc', '關閉視窗／離開模式'],
      ],
    },
  ],
  heping: [
    {
      title: '移動與視角',
      items: [
        ['W A S D / 方向鍵', '移動'],
        ['滑鼠拖曳', '環顧四周'],
        ['Shift', '奔跑'],
        ['Space', '跳躍'],
        ['V', '第一／第三人稱'],
        ['C', '視角跟隨／自訂'],
      ],
    },
    {
      title: '探索與功能',
      items: [
        ['E', '互動／上下車'],
        ['R', '騎機車／下車'],
        ['T', '切換敞篷（ZX）'],
        ['M', '和平校園地圖'],
        ['F', '找教室與空間'],
        ['P', '拍照模式'],
        ['Q / E', '空中觀察 降低／升高'],
        ['?', '開啟此快捷鍵表'],
      ],
    },
  ],
  drive: [
    {
      title: '駕駛操作',
      items: [
        ['W / S', '油門／煞車（停下後倒車）'],
        ['A / D', '轉向（自駕時換車道）'],
        ['C', '開關自動駕駛'],
        ['L', '車道維持輔助'],
        ['B', '自動駕駛折返'],
        ['1 ～ 5', '自駕時間倍數'],
      ],
    },
    {
      title: '視角、地圖與其他',
      items: [
        ['V', '切換車內／車外視角'],
        ['T', '切換敞篷（ZX）'],
        ['M', '小地圖 全程／附近'],
        ['O', '空中觀察模式'],
        ['Q / E 或 滾輪', '空中觀察 降低／升高'],
        ['?', '開啟此快捷鍵表'],
        ['Esc', '關閉地圖或說明'],
      ],
    },
  ],
};

export function mountDesktopCollapse({ tools, storageKey = 'nknu-tools-collapsed', pageClass = '' } = {}) {
  injectStyle();
  if (pageClass) document.body.classList.add(pageClass);
  const btn = document.createElement('button');
  btn.id = 'toolsCollapse';
  btn.type = 'button';
  btn.setAttribute('aria-controls', tools.id);
  tools.before(btn);

  let collapsed = false;
  try { collapsed = localStorage.getItem(storageKey) === '1'; } catch {}

  function apply() {
    document.body.classList.toggle('tools-collapsed', collapsed);
    document.body.classList.toggle('tools-open', !collapsed);
    btn.setAttribute('aria-expanded', String(!collapsed));
    btn.textContent = collapsed ? '☰ 展開選單' : '◂ 收合選單';
    btn.title = collapsed ? '展開左側工具列' : '收合左側工具列以加大視野';
  }
  btn.addEventListener('click', () => {
    collapsed = !collapsed;
    try { localStorage.setItem(storageKey, collapsed ? '1' : '0'); } catch {}
    apply();
  });
  apply();
  return {
    button: btn,
    setCollapsed(v) { collapsed = !!v; apply(); },
    isCollapsed: () => collapsed,
  };
}

export function mountShortcutsModal({ mode = 'yanchao', trigger = null, onReplayOnboarding = null } = {}) {
  injectStyle();
  let dialog = document.getElementById('shortcutsDialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'shortcutsDialog';
    dialog.setAttribute('aria-labelledby', 'shortcutsTitle');
    const groups = SHORTCUTS[mode] || SHORTCUTS.yanchao;
    const groupsHtml = groups.map(g =>
      `<section class="sc-group"><h3>${g.title}</h3><ul class="sc-list">` +
      g.items.map(([k, v]) => `<li><span>${v}</span><kbd>${k}</kbd></li>`).join('') +
      `</ul></section>`
    ).join('');
    dialog.innerHTML =
      `<div class="sc-head"><h2 id="shortcutsTitle">⌨ 快捷鍵與操作一覽</h2><button type="button" class="sc-close" aria-label="關閉">✕</button></div>` +
      `<div class="sc-grid">${groupsHtml}</div>` +
      `<div class="sc-foot"><span>提示：隨時按 <kbd>?</kbd> 可開啟本視窗</span>` +
      (onReplayOnboarding ? `<button type="button" class="sc-replay">🧭 重新播放新手引導</button>` : '') +
      `</div>`;
    document.body.append(dialog);
    dialog.querySelector('.sc-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
    if (onReplayOnboarding) {
      dialog.querySelector('.sc-replay').addEventListener('click', () => {
        dialog.close();
        onReplayOnboarding();
      });
    }
  }

  const open = () => {
    document.body.classList.remove('hud-open');
    if (!dialog.open) dialog.showModal();
  };
  if (trigger) trigger.addEventListener('click', open);

  addEventListener('keydown', e => {
    if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    e.preventDefault();
    if (dialog.open) dialog.close();
    else open();
  });

  return { dialog, open, close: () => { if (dialog.open) dialog.close(); } };
}

const CINE_META = {
  yanchao: {
    brand: 'NKNU CAMPUS SIMULATOR',
    eyebrow: '高雄師範大學 · 3D 校園探索',
    title: '燕巢山坡校園',
    keys: [['WASD', '移動'], ['M', '地圖'], ['F', '找教室'], ['R', '騎車'], ['?', '快捷鍵']],
    tips: [
      '小提示：進入致理大樓或霽遠樓會自動切換為第一人稱視角。',
      '小提示：按 F 可直接搜尋教室房號或廁所，並開啟方向導引。',
      '小提示：騎車或開車到校門口，可沿國道或平面道路直達和平校區。',
      '小提示：隨時按 ? 開啟快捷鍵一覽，或點擊左上「◂ 收合選單」獲得完整視野。',
    ],
  },
  heping: {
    brand: 'NKNU CAMPUS SIMULATOR',
    eyebrow: '高雄師範大學 · 3D 校園探索',
    title: '和平城市校園',
    keys: [['WASD', '移動'], ['M', '地圖'], ['F', '找教室'], ['R', '騎車'], ['?', '快捷鍵']],
    tips: [
      '小提示：行政大樓、圖書館與教育大樓之間可走 2F–4F 及 B1 連通空橋。',
      '小提示：按 F 可直接搜尋辦公室、會議室或圖書館各樓層。',
      '小提示：按 Q / E 可在空中觀察模式自由調整飛行高度。',
      '小提示：隨時按 ? 可開啟完整快捷鍵與操作一覽表。',
    ],
  },
  drive: {
    brand: 'NKNU 校際路程',
    eyebrow: '燕巢 ⇄ 和平 · 實景路網',
    title: null, // keeps #startTitle text set dynamically by drive.js
    keys: [['W / S', '油門煞車'], ['A / D', '轉向'], ['C', '自動駕駛'], ['V', '視角'], ['?', '快捷鍵']],
    tips: [
      '小提示：按 C 可開啟自動駕駛，並用 1–5 調整模擬倍數。',
      '小提示：按 O 可切換空中觀察，以 Q / E 或滾輪調整高度俯瞰交流道。',
      '小提示：手機與平板可點擊左上「⚙ 工具」展開完整駕駛設定。',
    ],
  },
};

function cineBackdropSvg(mode) {
  if (mode === 'yanchao') {
    return `<img src="./assets/loading-yanchao.jpg" alt="" class="cine-photo" decoding="async" fetchpriority="high">`;
  }
  if (mode === 'heping') {
    return `<img src="./assets/loading-heping.jpg" alt="" class="cine-photo" decoding="async" fetchpriority="high">`;
  }
  // Drive mode: twilight expressway backdrop
  return `<svg viewBox="0 0 1440 810" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="cbSkyD" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#192329"/>
        <stop offset="46%" stop-color="#31434b"/>
        <stop offset="76%" stop-color="#62706d"/>
        <stop offset="100%" stop-color="#1f2726"/>
      </linearGradient>
      <radialGradient id="cbGlowD" cx="56%" cy="46%" r="44%">
        <stop offset="0%" stop-color="#efc9ad" stop-opacity=".46"/>
        <stop offset="52%" stop-color="#b49c94" stop-opacity=".16"/>
        <stop offset="100%" stop-color="#192329" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="1440" height="810" fill="url(#cbSkyD)"/>
    <rect width="1440" height="810" fill="url(#cbGlowD)"/>
    <path d="M0 470 Q260 390 540 435 T1080 410 T1440 445 L1440 810 L0 810 Z" fill="#2d3b3a"/>
    <path d="M0 530 Q360 475 740 505 T1440 490 L1440 810 L0 810 Z" fill="#222d2c"/>
    <path d="M320 810 Q560 615 765 495 L815 495 Q745 630 890 810 Z" fill="#1b2221"/>
    <path d="M565 810 Q665 620 790 495" stroke="#e8cfc2" stroke-width="3" stroke-dasharray="18 16" fill="none" opacity=".75"/>
    <g fill="#f6dec9" opacity=".7">
      <circle cx="742" cy="485" r="3"/><circle cx="705" cy="515" r="4"/><circle cx="655" cy="555" r="5"/><circle cx="585" cy="615" r="6"/><circle cx="835" cy="485" r="3"/><circle cx="868" cy="520" r="4"/><circle cx="912" cy="568" r="5"/>
    </g>
  </svg>`;
}

export function mountCinematicStart({ mode = 'yanchao' } = {}) {
  injectStyle();
  const start = document.getElementById('start');
  const panel = document.getElementById('panel');
  if (!start || !panel || document.body.classList.contains('cinematic-start')) return;
  document.body.classList.add('cinematic-start');
  if (!start.querySelector('.cine-bg')) {
    const bg = document.createElement('div');
    bg.className = 'cine-bg';
    bg.innerHTML = cineBackdropSvg(mode);
    start.prepend(bg);
  }
  const syncStartVisible = () => {
    const visible = !start.hidden && start.style.display !== 'none';
    document.body.classList.toggle('start-visible', visible);
  };
  syncStartVisible();
  if (typeof MutationObserver === 'function') {
    new MutationObserver(syncStartVisible).observe(start, { attributes: true, attributeFilter: ['hidden', 'style'] });
  }

  const meta = CINE_META[mode] || CINE_META.yanchao;

  // Build top bar
  const top = document.createElement('div');
  top.className = 'cine-top';
  top.innerHTML = `<div class="cine-brand"><span class="cine-dot" aria-hidden="true"></span><span>${meta.brand}</span></div><div class="cine-top-right"></div>`;
  const topRight = top.querySelector('.cine-top-right');

  // Build bottom hero + loader + footer
  const bottom = document.createElement('div');
  bottom.className = 'cine-bottom';
  const hero = document.createElement('div');
  hero.className = 'cine-hero';
  const titleCol = document.createElement('div');
  titleCol.className = 'cine-title-col';
  const ctaCol = document.createElement('div');
  ctaCol.className = 'cine-cta-col';
  const foot = document.createElement('div');
  foot.className = 'cine-foot';

  const eyebrow = document.createElement('div');
  eyebrow.className = 'cine-eyebrow';
  eyebrow.textContent = meta.eyebrow;
  titleCol.append(eyebrow);

  const heading = panel.querySelector('h2');
  if (heading) {
    if (meta.title) heading.textContent = meta.title;
    titleCol.append(heading);
  }

  const startText = panel.querySelector('#startText');
  if (startText) titleCol.append(startText);

  const tipEl = document.createElement('p');
  tipEl.className = 'cine-tip';
  tipEl.textContent = meta.tips[0];
  titleCol.append(tipEl);

  const playBtn = panel.querySelector('#play');
  const tourBtn = panel.querySelector('#tourStart');
  const startActions = panel.querySelector('#startActions');
  const devPicker = panel.querySelector('#devPicker');
  if (playBtn) ctaCol.append(playBtn);
  if (tourBtn) ctaCol.append(tourBtn);
  if (startActions) ctaCol.append(startActions);

  hero.append(titleCol, ctaCol);
  bottom.append(hero);
  if (devPicker) bottom.append(devPicker);

  // Enhance #loadBox with spinning indicator + auto-ready checkmark
  const loadBox = panel.querySelector('#loadBox');
  if (loadBox) {
    const loadHead = loadBox.querySelector('.load-head');
    const loadLabel = loadBox.querySelector('#loadLabel');
    if (loadHead && loadLabel) {
      const left = document.createElement('span');
      left.className = 'cine-load-left';
      const spin = document.createElement('span');
      spin.className = 'cine-spinner';
      spin.setAttribute('aria-hidden', 'true');
      left.append(spin, loadLabel);
      loadHead.prepend(left);
    }
    bottom.append(loadBox);
    const bar = loadBox.querySelector('#loadBar');
    if (bar && typeof MutationObserver === 'function') {
      const syncReady = () => {
        const val = Number(bar.getAttribute('aria-valuenow') || 0);
        loadBox.classList.toggle('ready', val >= 100 && !loadBox.classList.contains('error'));
      };
      new MutationObserver(syncReady).observe(bar, { attributes: true, attributeFilter: ['aria-valuenow'] });
      syncReady();
    }
  }

  const notice = panel.querySelector('#notice') || panel.querySelector('.note');
  if (notice) foot.append(notice);
  if (meta.keys?.length) {
    const keysBar = document.createElement('div');
    keysBar.className = 'cine-keys';
    keysBar.innerHTML = meta.keys.map(([k, v]) => `<span><kbd>${k}</kbd> ${v}</span>`).join('');
    foot.append(keysBar);
  }
  bottom.append(foot);

  // Move existing campus switcher / developer entry into topRight
  const relocateTopControls = () => {
    for (const sel of ['.campus-switcher', '#developerEntry']) {
      const el = panel.querySelector(sel);
      if (el && el.parentElement !== topRight) topRight.append(el);
    }
  };
  relocateTopControls();

  // Replace old center-card filler nodes (emoji icon, old dense guide blocks) cleanly
  panel.replaceChildren(top, bottom);

  // Catch async appends to #panel (e.g. developer.js appending #developerEntry)
  if (typeof MutationObserver === 'function') {
    new MutationObserver(relocateTopControls).observe(panel, { childList: true });
  }

  // Rotate campus tips gently while start overlay is visible
  let tipIndex = 0;
  const tipTimer = setInterval(() => {
    if (start.hidden || !document.body.contains(start)) {
      clearInterval(tipTimer);
      return;
    }
    tipEl.classList.add('fading');
    setTimeout(() => {
      tipIndex = (tipIndex + 1) % meta.tips.length;
      tipEl.textContent = meta.tips[tipIndex];
      tipEl.classList.remove('fading');
    }, 240);
  }, 4200);
}

export function mountFloorBadge() {
  injectStyle();
  let el = document.getElementById('floorBadge');
  if (!el) {
    el = document.createElement('div');
    el.id = 'floorBadge';
    el.hidden = true;
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = `<span class="fb-name"></span><span class="fb-floor"></span>`;
    document.body.append(el);
  }
  const guide = document.getElementById('guide');
  if (guide && typeof MutationObserver === 'function') {
    const syncGuide = () => document.body.classList.toggle('guide-active', !guide.hidden);
    new MutationObserver(syncGuide).observe(guide, { attributes: true, attributeFilter: ['hidden'] });
    syncGuide();
  }
  let lastKey = '';
  return {
    element: el,
    set(building, floor) {
      const key = building ? `${building}|${floor || ''}` : '';
      if (key === lastKey) return;
      lastKey = key;
      if (!building) { el.hidden = true; return; }
      el.querySelector('.fb-name').textContent = `🏢 ${building}`;
      const flEl = el.querySelector('.fb-floor');
      flEl.textContent = floor || '';
      flEl.hidden = !floor;
      el.hidden = false;
    },
  };
}

export function mountRoomChips({ input, chips = [], onChange }) {
  injectStyle();
  if (!input || input.parentElement?.querySelector('.room-chips')) return null;
  const bar = document.createElement('div');
  bar.className = 'room-chips';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', '快速篩選');
  for (const item of chips) {
    const label = typeof item === 'string' ? item : item.label;
    const query = typeof item === 'string' ? item : item.query;
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.chipQuery = query;
    b.setAttribute('aria-pressed', 'false');
    b.textContent = label;
    bar.append(b);
  }
  input.after(bar);
  const sync = () => {
    const v = input.value.trim();
    for (const b of bar.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(v === b.dataset.chipQuery));
    }
  };
  bar.addEventListener('click', e => {
    const b = e.target.closest('button[data-chip-query]');
    if (!b) return;
    const q = b.dataset.chipQuery;
    input.value = input.value.trim() === q ? '' : q;
    sync();
    onChange?.();
    input.focus();
  });
  input.addEventListener('input', sync);
  return { element: bar, sync };
}

export function mountDiscoveryBanner() {
  injectStyle();
  let el = document.getElementById('discoveryBanner');
  if (!el) {
    el = document.createElement('div');
    el.id = 'discoveryBanner';
    el.hidden = true;
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML =
      `<div class="db-eyebrow">✦ 發現新地標 ✦</div>` +
      `<div class="db-card"><div class="db-title"></div><div class="db-sub"></div></div>`;
    document.body.append(el);
  }
  const titleEl = el.querySelector('.db-title');
  const subEl = el.querySelector('.db-sub');
  let hideTimer = null, outTimer = null;
  function show({ name, count, total, detail = '' }) {
    if (!name) return;
    clearTimeout(hideTimer);
    clearTimeout(outTimer);
    titleEl.textContent = name;
    subEl.textContent = `探索進度 ${count} / ${total}${detail ? ' · ' + detail : ''}`;
    el.hidden = false;
    el.classList.remove('db-show');
    void el.offsetWidth;
    el.classList.add('db-show');
    hideTimer = setTimeout(() => {
      el.classList.remove('db-show');
      outTimer = setTimeout(() => { el.hidden = true; }, 420);
    }, 4800);
  }
  return { element: el, show };
}

export function mountInteractPrompt({ onActivate = null, touch = null } = {}) {
  injectStyle();
  let el = document.getElementById('interactPrompt');
  if (!el) {
    el = document.createElement('button');
    el.id = 'interactPrompt';
    el.type = 'button';
    el.hidden = true;
    el.innerHTML =
      `<span class="ip-key" aria-hidden="true">E</span>` +
      `<span class="ip-body"><strong class="ip-title"></strong><small class="ip-sub"></small></span>`;
    document.body.append(el);
  }
  if (onActivate) {
    el.addEventListener('click', () => onActivate());
  }
  const keyEl = el.querySelector('.ip-key');
  const titleEl = el.querySelector('.ip-title');
  const subEl = el.querySelector('.ip-sub');
  let lastSig = '';
  return {
    element: el,
    set(spec) {
      const isTouch = typeof touch === 'function' ? touch() : matchMedia('(pointer:coarse)').matches;
      const sig = spec ? `${spec.key || (isTouch ? '👆' : 'E')}|${spec.title || ''}|${spec.sub || ''}` : '';
      if (sig === lastSig) return;
      lastSig = sig;
      if (!spec) {
        el.hidden = true;
        document.body.classList.remove('has-interact-prompt');
        return;
      }
      keyEl.textContent = spec.key || (isTouch ? '👆' : 'E');
      titleEl.textContent = spec.title || '';
      subEl.textContent = spec.sub || '';
      subEl.hidden = !spec.sub;
      el.hidden = false;
      document.body.classList.add('has-interact-prompt');
    },
  };
}

function landmarkIcon(name = '') {
  if (/圖書|圖資|愛閱/.test(name)) return '📚';
  if (/食巢|餐廳|燕窩|宿舍|霽遠|飛燕|詠絮/.test(name)) return '🏠';
  if (/操場|體育|泳|球場|運動/.test(name)) return '🏃';
  if (/藝術|音樂|美術/.test(name)) return '🎨';
  if (/生科|科學|科技|物理|化學|高斯/.test(name)) return '🔬';
  if (/活動/.test(name)) return '🎭';
  return '🏢';
}

export function mountStampBook({ campusLabel = '燕巢校區', trigger = null, getPlaces, getVisited, onGuide = null } = {}) {
  injectStyle();
  let dialog = document.getElementById('stampBookDialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'stampBookDialog';
    dialog.setAttribute('aria-labelledby', 'stampBookTitle');
    dialog.innerHTML =
      `<div class="sb-head"><h2 id="stampBookTitle">📖 ${campusLabel}地標集章冊</h2><button type="button" class="sb-close" aria-label="關閉">✕</button></div>` +
      `<div class="sb-summary"><div class="sb-sum-row"><span class="sb-sum-text"></span><span class="sb-sum-pct"></span></div><div class="sb-bar"><span class="sb-fill"></span></div>` +
      `<div class="sb-tabs" role="group" aria-label="篩選地標"><button type="button" data-sb-f="all" aria-pressed="true">全部</button><button type="button" data-sb-f="done" aria-pressed="false">已蓋章</button><button type="button" data-sb-f="todo" aria-pressed="false">未探索</button></div></div>` +
      `<div class="sb-grid"></div>`;
    document.body.append(dialog);
    dialog.querySelector('.sb-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  }
  let filter = 'all';
  const sumText = dialog.querySelector('.sb-sum-text');
  const sumPct = dialog.querySelector('.sb-sum-pct');
  const fill = dialog.querySelector('.sb-fill');
  const grid = dialog.querySelector('.sb-grid');
  const tabs = dialog.querySelector('.sb-tabs');

  function render() {
    const places = getPlaces?.() || [];
    const visited = getVisited?.() || new Set();
    const total = places.length;
    const isHit = p => visited.has(p.key ?? p.name);
    const doneCount = places.filter(isHit).length;
    const pct = total ? Math.round((doneCount / total) * 100) : 0;
    sumText.textContent = `已解鎖 ${doneCount} / ${total} 個校園地標`;
    sumPct.textContent = `${pct}%`;
    fill.style.width = `${pct}%`;
    for (const b of tabs.querySelectorAll('button')) {
      const f = b.dataset.sbF;
      b.setAttribute('aria-pressed', String(f === filter));
      if (f === 'all') b.textContent = `全部 (${total})`;
      else if (f === 'done') b.textContent = `已蓋章 (${doneCount})`;
      else b.textContent = `未探索 (${total - doneCount})`;
    }
    const list = places.filter(p => filter === 'all' ? true : filter === 'done' ? isHit(p) : !isHit(p));
    grid.replaceChildren();
    if (!list.length) {
      const empty = document.createElement('p');
      empty.style.cssText = 'grid-column:1/-1;text-align:center;color:#d8d2c6;font-size:13px;padding:18px 0;margin:0';
      empty.textContent = filter === 'done' ? '還沒有蓋章地標，靠近建築互動即可解鎖！' : '🎉 恭喜！這個校區的地標已全部探索完成！';
      grid.append(empty);
      return;
    }
    for (const p of list) {
      const hit = isHit(p);
      const card = document.createElement('article');
      card.className = 'sb-card' + (hit ? ' unlocked' : '');
      const top = document.createElement('div');
      top.className = 'sb-card-top';
      top.innerHTML = `<span class="sb-icon" aria-hidden="true">${hit ? landmarkIcon(p.name) : '🔒'}</span><span class="sb-seal">${hit ? '✓ 已蓋章' : '未探索'}</span>`;
      const title = document.createElement('div');
      title.className = 'sb-name';
      title.textContent = p.name;
      const desc = document.createElement('div');
      desc.className = 'sb-desc';
      desc.textContent = p.desc || (hit ? '已到訪此校園地標' : '前往建築附近即可蓋章解鎖');
      card.append(top, title, desc);
      if (onGuide) {
        const gBtn = document.createElement('button');
        gBtn.type = 'button';
        gBtn.className = 'sb-guide';
        gBtn.textContent = '🧭 導引前往';
        gBtn.onclick = () => { dialog.close(); onGuide(p); };
        card.append(gBtn);
      }
      grid.append(card);
    }
  }

  tabs.addEventListener('click', e => {
    const b = e.target.closest('button[data-sb-f]');
    if (!b) return;
    filter = b.dataset.sbF;
    render();
  });

  const open = () => {
    document.body.classList.remove('hud-open');
    render();
    if (!dialog.open) dialog.showModal();
  };

  if (trigger) {
    trigger.classList.add('stamp-trigger');
    trigger.setAttribute('role', 'button');
    trigger.setAttribute('tabindex', '0');
    trigger.title = '點擊開啟地標集章冊';
    trigger.addEventListener('click', open);
    trigger.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  }

  return { dialog, open, render };
}

export function mountStaminaRing() {
  injectStyle();
  let el = document.getElementById('staminaRing');
  if (!el) {
    el = document.createElement('div');
    el.id = 'staminaRing';
    el.hidden = true;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML =
      `<svg viewBox="0 0 64 64"><circle class="sr-bg" cx="32" cy="32" r="24"/><circle class="sr-arc" cx="32" cy="32" r="24"/></svg>` +
      `<span class="sr-label"></span>`;
    document.body.append(el);
  }
  const arc = el.querySelector('.sr-arc');
  const label = el.querySelector('.sr-label');
  const CIRC = 2 * Math.PI * 24;
  let shown = false;

  return {
    element: el,
    update({ ratio = 1, resting = false, restSec = 0, restTotal = 5, active = true } = {}) {
      const clamped = Math.max(0, Math.min(1, ratio));
      const wantShow = active && (resting || clamped < 0.999);
      if (!wantShow) {
        if (shown) {
          shown = false;
          el.classList.remove('sr-visible');
          el.hidden = true;
        }
        return;
      }
      if (!shown) {
        shown = true;
        el.hidden = false;
        el.classList.add('sr-visible');
      }
      const fill = resting ? Math.max(0, Math.min(1, 1 - restSec / Math.max(0.1, restTotal))) : clamped;
      arc.style.strokeDashoffset = (CIRC * (1 - fill)).toFixed(1);
      arc.style.stroke = resting || clamped < 0.22 ? '#e57c6a' : clamped < 0.5 ? '#f0cf85' : '#8ad49c';
      label.textContent = resting ? `${Math.ceil(restSec)}s` : `${Math.round(clamped * 100)}%`;
    },
  };
}

export function mountWeatherControls({ container, weather, onSelect = null } = {}) {
  injectStyle();
  if (!container || !weather || container.querySelector('.weather-box')) return null;
  const box = document.createElement('div');
  box.className = 'weather-box';
  box.innerHTML =
    `<span class="w-title">天氣氛圍</span>` +
    `<div class="weather-pills" role="group" aria-label="天氣氛圍">` +
    `<button type="button" data-weather="clear" aria-pressed="true">☀️晴朗</button>` +
    `<button type="button" data-weather="rain" aria-pressed="false">🌦陣雨</button>` +
    `<button type="button" data-weather="mist" aria-pressed="false">🌫薄霧</button>` +
    `</div>`;
  const anchor = container.querySelector('#soundToggle');
  if (anchor) container.insertBefore(box, anchor);
  else container.append(box);

  const sync = () => {
    for (const b of box.querySelectorAll('[data-weather]')) {
      b.setAttribute('aria-pressed', String(b.dataset.weather === weather.state.mode));
    }
  };
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-weather]');
    if (!b) return;
    weather.setMode(b.dataset.weather);
    onSelect?.(weather.state.mode);
    sync();
  });
  weather.onChange(sync);
  sync();
  return { element: box, sync };
}




