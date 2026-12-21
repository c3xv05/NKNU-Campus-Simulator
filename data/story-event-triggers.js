// 已上線事件的觸發條件（2026-12-17 使用者：容易做的先做；校外地點做文字事件；
// 不做日曆、選課學分、待查證或和平宿舍室內的事件；2026-12-18 加入動物與固定站點 NPC）。
// 事件文字與選項讀 docs/research/story-events-draft.json，這裡只放「在哪裡、幾點、怎麼移動時」出現。
// at = [x, z]（各校區自己的座標，不可混用），r = 半徑 m，hours = [開始, 結束)（可跨午夜，如 [22, 2]），
// mode = 'walk' | 'scooter' | 'car'（省略 = 任何移動方式），offCampus = 地點在校外，以文字事件呈現。
// kind：'place'（預設，到達地點）、'time'（該校區任何地方，限時段）、'random'（隨機閒聊）、
// 'first'（第一次進入該校區）、'climb'（步行連續爬升）、'arrival'（從另一校區抵達）。
// quest = 小任務完成時由 NPC 叫出（不會自動觸發）。
// anchor = campus-life.js 的動物／NPC／立牌名稱：只在牠／他出現時、靠近 r 公尺內觸發（位置會移動）。
// 2026-12-18 使用者：動物與固定站點 NPC 上線；奶蛙立牌（HP_13、YC_29）雖未查證，照使用者要求做出來（期末專案）。
const YC_GATE=[-279,512],HP_GATE=[-138,-13];
export const STORY_TRIGGERS={
 yanchao:[
  {id:'YC_02',kind:'first'},
  {id:'YC_03',at:YC_GATE,r:45,mode:'scooter'},
  {id:'YC_05',at:[-79.05,-183.79],r:14,hours:[16.75,17.5]},          // 高斯大樓前校車候車亭刷卡機
  {id:'YC_07',kind:'climb',mode:'walk',rise:10,seconds:90},
  {id:'YC_11',at:[-225.76,-33.59],r:18,hours:[11.5,13.5]},           // 歸燕食巢門口
  {id:'YC_13',at:YC_GATE,r:30,hours:[22,2]},
  {id:'YC_15',kind:'random'},
  {id:'YC_20',kind:'random'},
  {id:'YC_22',at:[-137,-219],r:40,hours:[18,23.5]},                  // 致理／寰宇／高斯之間的中央廣場
  {id:'YC_23',at:[45,-57],r:38,hours:[18,22]},                       // 圖資大樓
  {id:'YC_24',at:[-302,32],r:70,hours:[0,4],mode:'walk'},           // 霽遠樓外（配合星空）
  {id:'YC_08',anchor:'dog',r:6,mode:'walk'},                         // 夜間巡邏的校犬
  {id:'YC_29',anchor:'milkFrog',r:5,hours:[7,22]},                   // 圖資大樓前的奶蛙立牌
  {id:'YC_28',anchor:'helmetSeeker',r:5,hours:[8,18],mode:'walk'},  // 2026-12-21 S23 車棚旁找安全帽的同學（data/campus-npcs.js）
 ],
 heping:[
  {id:'HP_01',at:HP_GATE,r:30,hours:[7,8.5],offCampus:true},
  {id:'HP_02',at:HP_GATE,r:30,hours:[7.5,9],offCampus:true},
  {id:'HP_04',at:[-95.22,-27.86],r:26,hours:[7,8.5]},               // 圓環校車上車處
  {id:'HP_06',at:[-58.6,29.4],r:24,hours:[13,17.5]},                // 愛閱館
  {id:'HP_17',kind:'time',hours:[11,14],mode:'walk'},
  {id:'HP_19',kind:'time',hours:[11.75,13],offCampus:true},
  {id:'HP_20',kind:'time',hours:[12,13.75],offCampus:true},
  {id:'HP_21',at:HP_GATE,r:30,hours:[22.5,24]},
  {id:'HP_25',kind:'random'},
  {id:'HP_29',kind:'random'},
  {id:'HP_03',anchor:'clubBooth',r:6,hours:[16,21]},                 // 活動中心前社團迎新攤位
  {id:'HP_13',anchor:'milkFrog',r:5,hours:[7,22]},                   // 愛閱館門口的奶蛙立牌
  {id:'HP_15',anchor:'squirrel',r:7,hours:[6,11]},                   // 文學大樓旁的松鼠（早上）
  {id:'HP_26',anchor:'teacherTrainee',r:7,hours:[19,23]},            // 教育大樓前練試教的教程生
  {id:'HP_11',kind:'quest',hours:[9,17]},                            // 2026-12-21 行政大樓前蓋章關主：集齊三個章回來才出現（npc-actors.js）
  {id:'YC_12',kind:'arrival',from:'yanchao',offCampus:true},         // 從燕巢下山抵達和平
 ],
};
export const STORY_TIMING={startDelay:25,gap:120,randomAfter:240};   // 秒：開場延遲、兩張卡最短間隔、隨機事件需距上一張卡多久
export const IMPLEMENTED_IDS=Object.values(STORY_TRIGGERS).flat().map(t=>t.id);
