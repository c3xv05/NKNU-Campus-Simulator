// 已上線事件的整理目錄（開發者頁 story-events.html「已上線總覽」用；2026-12-18 使用者要求依類別整理地點與大概故事）。
// 標題、描述、選項讀 docs/research/story-events-draft.json；這裡只放人看的分類、地點名稱、時段說明與一句話故事。
// map = 在該校區地圖上的大約位置（各校區自己的座標）；會移動的動物／NPC 用平常出沒的位置；null = 全校區或校外。
// 觸發條件以 data/story-event-triggers.js 為準，新增或移除事件時兩邊要同步（tests/story-events-runtime.mjs 會檢查）。
export const STORY_GROUPS=[
 {key:'commute',label:'通勤與校門',hint:'校車、機車、大門口的日常'},
 {key:'buildings',label:'校園建築與日常',hint:'走到某棟建築或校區某處時'},
 {key:'terrain',label:'山區地形與夜空',hint:'燕巢的坡和星星'},
 {key:'animals',label:'校園動物',hint:'只能遠看、不餵食'},
 {key:'people',label:'校園人物',hint:'固定時段站在固定地點的 NPC'},
 {key:'milkFrog',label:'奶蛙立牌',hint:'期末專案彩蛋，可以被搬走'},
 {key:'offCampus',label:'校外小故事',hint:'地點在校外，以文字事件呈現'},
 {key:'chat',label:'隨機閒聊',hint:'遊玩一段時間後隨機出現'},
];
export const STORY_EVENT_CATALOG=[
 // 通勤與校門
 {id:'YC_02',group:'commute',campus:'yanchao',place:'燕巢校區（第一次進入）',time:'第一次進燕巢時，只出現一次',map:[-279,505],story:'開學第一天看著四周環山的校園，終於懂了學長姐為什麼叫它「鬼山」。'},
 {id:'YC_03',group:'commute',campus:'yanchao',place:'燕巢大門',time:'騎機車到大門附近',map:[-279,512],story:'騎車上山一路髮夾彎和大車，每天上學都像在考路考。'},
 {id:'YC_05',group:'commute',campus:'yanchao',place:'高斯大樓前校車候車亭',time:'16:45–17:30',map:[-79,-184],story:'最後一堂課一結束，通勤生百米衝刺搶下山的校車。'},
 {id:'YC_13',group:'commute',campus:'yanchao',place:'燕巢大門',time:'22:00–02:00（大門有外送員）',map:[-279,512],story:'半夜想點外送，店少、運費高，外送員還可能迷路。'},
 {id:'HP_04',group:'commute',campus:'heping',place:'和平校門圓環校車上車處',time:'07:00–08:30',map:[-95,-28],story:'早上看著排到人行道盡頭、準備搭校車進燕巢的人龍。'},
 {id:'HP_21',group:'commute',campus:'heping',place:'和平校門',time:'22:30–24:00（校門有外送員）',map:[-138,-13],story:'晚上 11 點，穿睡衣下樓領宵夜的住宿生和一整排外送員無聲對望。'},
 // 校園建築與日常
 {id:'YC_11',group:'buildings',campus:'yanchao',place:'歸燕食巢門口',time:'11:30–13:30',map:[-226,-34],story:'燕巢「美食沙漠」每天的午餐靈魂拷問：吃學餐，還是揪團下山？'},
 {id:'YC_22',group:'buildings',campus:'yanchao',place:'致理／寰宇／高斯之間的中央廣場',time:'18:00–23:30',map:[-137,-219],story:'通勤生都撤離後，整座山安靜得像被你們包場。'},
 {id:'YC_23',group:'buildings',campus:'yanchao',place:'圖資大樓',time:'18:00–22:00',map:[45,-57],story:'平日晚上的圖書館不用搶位，整棟像你的私人書房。'},
 {id:'HP_06',group:'buildings',campus:'heping',place:'愛閱館',time:'13:00–17:30',map:[-59,29],story:'冷氣冷到像西伯利亞：披外套繼續拚，還是趴下冬眠？'},
 {id:'HP_17',group:'buildings',campus:'heping',place:'和平校區任何戶外（步行）',time:'11:00–14:00',map:null,story:'12 月的高雄中午太陽依然毒辣，撐陽傘的男同學隨處可見。'},
 // 山區地形與夜空
 {id:'YC_07',group:'terrain',campus:'yanchao',place:'燕巢任何上坡（步行）',time:'90 秒內步行爬升 10 公尺',map:null,story:'從宿舍走到教學區的坡和階梯，一學期練出運動員小腿。'},
 {id:'YC_24',group:'terrain',campus:'yanchao',place:'霽遠樓外',time:'00:00–04:00（步行）',map:[-302,32],story:'寫完報告出來透氣，山上光害少，抬頭就是滿天星星。'},
 // 校園動物
 {id:'YC_08',group:'animals',campus:'yanchao',place:'歸燕食巢前道路（校犬巡邏路線）',time:'18:00–06:00 校犬出沒，步行靠近',map:[-205,-118],story:'晚上回宿舍遇到巡邏的校犬，還有雨後散步的青蛙大軍。'},
 {id:'HP_15',group:'animals',campus:'heping',place:'文學大樓旁',time:'06:00–11:00（松鼠白天都在）',map:[-82,-104],story:'圓滾滾的松鼠擋在路中間盯著你的蛋餅；拍張照、保持距離繞過去。'},
 // 校園人物
 {id:'HP_03',group:'people',campus:'heping',place:'活動中心前「社團迎新」攤位',time:'16:00–21:00',map:[-26,114],story:'社團迎新認識新朋友，第一句話先確認：你是和平的還是燕巢的？'},
 {id:'HP_11',group:'people',campus:'heping',place:'行政大樓前（蓋章關主）',time:'09:00–17:00',map:[-58,-43],story:'關主發一張集章卡：到愛閱館、圖書館、活動中心各蓋一個章，蓋齊回來就過關。'},
 {id:'HP_26',group:'people',campus:'heping',place:'教育大樓前（白板旁的教程生）',time:'19:00–23:00',map:[-77,28],story:'穿著正式套裝的教程生拿著碼表，對著空氣激情演練試教。'},
 // 奶蛙立牌
 {id:'HP_13',group:'milkFrog',campus:'heping',place:'愛閱館門口（可能已被搬到活動中心）',time:'07:00–22:00',map:[-55,22],story:'流動奶蛙出現在愛閱館門口！合照發限動，或合力把它搬去活動中心藏起來（真的會搬）。'},
 {id:'YC_28',group:'people',campus:'yanchao',place:'S23 車棚南端（找安全帽的同學）',time:'08:00–18:00',map:[-345,78],story:'山風把沒扣好的安全帽吹到車棚另一頭，同學正東張西望地找。'},
 {id:'YC_29',group:'milkFrog',campus:'yanchao',place:'圖資大樓前',time:'07:00–22:00',map:[-17,-44],story:'奶蛙終於翻山越嶺來到燕巢；合照紀念，或幫它轉個角度免得被山風吹倒。'},
 // 校外小故事
 {id:'HP_01',group:'offCampus',campus:'heping',place:'和平校門（文化中心廣場）',time:'07:00–08:30',map:[-138,-13],story:'穿過文化中心廣場，精神奕奕打太極的長輩和厭世早八的你擦肩而過。'},
 {id:'HP_02',group:'offCampus',campus:'heping',place:'和平校門（捷運文化中心站）',time:'07:30–09:00',map:[-138,-13],story:'離打鐘只剩 5 分鐘，斜切廣場衝刺，還是繞林泉街買大冰奶？'},
 {id:'HP_19',group:'offCampus',campus:'heping',place:'和平校區（林泉街／同慶路）',time:'11:45–13:00',map:null,story:'午餐選擇困難症：今天吃林泉街還是同慶路？'},
 {id:'HP_20',group:'offCampus',campus:'heping',place:'和平校區（林泉街餐廳）',time:'12:00–13:45',map:null,story:'正想吐槽作業太多，一轉頭發現教授就坐在隔壁桌。'},
 {id:'YC_12',group:'offCampus',campus:'heping',place:'從燕巢抵達和平時',time:'從燕巢開車、騎車或搭校車抵達和平',map:[-138,-13],story:'在山上待滿一週，下山看到整排手搖飲和炸物，幸福感爆表。'},
 // 隨機閒聊
 {id:'YC_15',group:'chat',campus:'yanchao',place:'燕巢校區任何地方',time:'遊玩一段時間後隨機',map:null,story:'翻到學長姐留下的舊海報，燕巢被簡稱「高巢」。'},
 {id:'YC_20',group:'chat',campus:'yanchao',place:'燕巢校區任何地方',time:'遊玩一段時間後隨機',map:null,story:'花三分鐘跟外校朋友解釋：高師大也有理工和設計系。'},
 {id:'HP_25',group:'chat',campus:'heping',place:'和平校區任何地方',time:'遊玩一段時間後隨機',map:null,story:'每個人聽到你讀高師大的第一句話：「所以你以後要當老師喔？」'},
 {id:'HP_29',group:'chat',campus:'heping',place:'和平校區任何地方',time:'遊玩一段時間後隨機',map:null,story:'搜尋「高師」，前十張迷因全是附中學弟妹做的。'},
];
