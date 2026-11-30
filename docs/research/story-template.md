# 地標故事與 NPC 模板（填寫用，尚未加入遊戲）

建立日：2026-11-30。依 `AGENTS.md`：故事種子只是筆記，不代表核准加入玩法；
每一欄都要標示資料等級，避免把模型推測寫成事實。

資料等級標記（每條事實後面加一個）：
- 【查證】有可公開核對的來源（新聞、校方公告、官方文件），附網址與查核日。
- 【現地】使用者本人在校園的觀察，註明日期。
- 【貼文】Dcard／PTT／個人部落格，只能證明「有人這樣寫過」。
- 【虛構】為遊戲新創的內容，不對應真實人物或事件。

共通原則：不使用真人姓名、照片、肖像或貼文原句；不寫色情、獵奇、仇恨、人身攻擊；
動物情節一律「保持距離、不餵食、不追逐」；安全事件只能改寫成一般性防範提醒，不重演受害過程。

---

## 一、地標故事模板

```yaml
landmark:
  id: library-west-fan            # 小寫 kebab-case，唯一
  campus: yanchao                 # yanchao | heping（兩校區不可混用座標）
  name: 圖資大樓西側扇形廣場
  anchor:
    building: library             # buildings/<id>，無對應建築時填 null
    position: [x, z]              # 遊戲座標（開發者座標回報取得），未定填 null
    level: 1F                     # 遊戲樓層，戶外填 ground
  facts:                          # 真實背景，每條附等級
    - text: 圖資大樓 1F 會議室 B 曾作為社團迎新場地
      grade: 貼文
      source: https://www.dcard.tw/f/nknu/p/259719966
      checked: 2026-11-10
  story:
    title: 迷路的新生
    summary: 一兩句話講完故事
    tone: 溫馨 | 幽默 | 生態 | 懷舊 | 微懸疑（不恐怖）
    season: 不限 | 開學 | 校慶(11月) | 畢業季(6月) | 花季(春)
    time_of_day: 不限 | 清晨 | 白天 | 傍晚 | 夜間
  trigger:                        # 玩家怎麼遇到
    type: 進入範圍 | 對話 | 撿到物品 | 時間/季節
    radius_m: 8
    repeatable: false
  interaction:                    # 互動內容（純構想）
    - 步驟一
    - 步驟二
  reward: 地圖筆記 | 照片點 | 稱號 | 無
  linked_npcs: [freshman-lost]
  status: 種子                    # 種子 → 使用者確認 → 實作中 → 完成
  user_notes: ""                  # 使用者意見、修正與日期
```

## 二、NPC 模板

```yaml
npc:
  id: freshman-lost
  campus: yanchao
  display_name: 迷路的新生小燕   # 一律虛構名字
  role: 學生 | 學長姐 | 職員 | 校友 | 訪客 | 動物
  department: null               # 可填系所類型，但不暗示特定真人
  appearance: 背著新書包、手拿紙本地圖
  personality: [緊張, 有禮貌]
  inspired_by:                   # 靈感來源；不得是可識別的真人
    text: 新生在社群詢問迎新場地路線的常見情境
    grade: 貼文
    source: https://www.dcard.tw/f/nknu/p/259719966
  schedule:                      # 何時在何處
    - when: 開學週 白天
      where: { building: library, position: null, level: 1F }
    - when: 其他時間
      where: 不出現
  dialogue:                      # 對話節點；全部【虛構】
    greet: 「請問……圖資大樓會議室 B 要從哪裡進去？」
    accept: 「真的嗎？謝謝你！」
    done: 「原來從西側扇形廣場上來就到了！」
    idle: 「燕巢校區好大喔。」
  quest: library-west-fan         # 對應地標 id，沒有就 null
  movement: 站立 | 固定路線 | 跟隨玩家
  avoid:                          # 這個 NPC 不可做的事
    - 不提及真實人名或貼文原文
  status: 種子
  user_notes: ""
```

## 三、事件（多 NPC／多地標）模板

```yaml
event:
  id: anniversary-sports-day
  campus: yanchao
  name: 校慶運動會
  basis: { text: 每年 11 月校慶在燕巢校區操場辦運動會, grade: 查證, source: "", checked: "" }
  when: 校慶週
  locations: [playground]
  npcs: [cheer-captain, relay-runner]
  flow: [報到, 小遊戲, 結算]
  status: 種子
```

## 四、填寫檢查表

- [ ] 每條事實都有等級；【查證】有網址與查核日
- [ ] 座標與樓層屬於正確校區（燕巢不可用和平資料，反之亦然）
- [ ] 沒有真人姓名、肖像、貼文原句
- [ ] 動物／安全題材符合共通原則
- [ ] 已列入 `story-seeds.md`，並等使用者確認情緒、地點、頻率與互動方式
