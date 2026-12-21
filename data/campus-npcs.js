// 校園 NPC 名冊（2026-12-21，使用者：「接著新增 npc」，選了：校園日常路人、可接事件的 NPC、會對話的同學 NPC、朋友 NPC）。
// 全部是虛構角色：沒有真人姓名、照片或肖像；台詞是日常閒聊，不寫成學校規定或查證過的事實。位置是「找附近可站的空地」的
// 起點（at／search），由各校區頁面依自己的地形與鋪面挑實際站點；時段是模型近似。
//
// kind：ambient 校園日常路人／talk 會對話的同學／quest 小任務關主／event 帶出事件卡的 NPC／friend 朋友 NPC。
// status：live 上線；pending 待本人確認（不會在遊戲出現，只在開發者頁名冊列出）；hidden 暫停。
// 朋友 NPC 一律先填 pending，依「角色設定卡」流程給本人確認（外型、地點時段、台詞、同意以暱稱上線且可撤下）後才改 live。
// behaviour：stand 站著／sweep 掃地／jog 沿操場跑步／ball 打球／look 東張西望／read 看書／notes 拿稿子練習／wave 揮手招呼。
export const NPC_KINDS={ambient:'校園日常路人',talk:'會對話的同學',quest:'小任務',event:'事件 NPC',friend:'朋友 NPC'};
export const NPC_STATUS={live:'上線',pending:'待本人確認',hidden:'暫停'};

export const CAMPUS_NPCS=[
 // ---------- 燕巢 ----------
 {id:'yc-guard',campus:'yanchao',kind:'ambient',status:'live',name:'警衛伯伯',role:'大門警衛',place:'大門警衛室旁',at:[-264,520],search:8,hours:[0,24],behaviour:'wave',
  look:{shirt:0x4d5a6a,pants:0x2f3540,hair:0x8a8f93,cap:0x2f3540},lines:['騎車進出記得放慢一點喔。','山上晚上比較暗，回宿舍路上小心。','有東西掉了可以來警衛室問問看。']},
 {id:'yc-cleaner',campus:'yanchao',kind:'ambient',status:'live',name:'清潔阿姨',role:'清潔人員',place:'致理／寰宇／高斯中間的廣場',at:[-137,-219],search:14,hours:[7,10],behaviour:'sweep',
  look:{shirt:0x94a397,pants:0x5d6472,hair:0x3a2720,hat:0xe8e2d6},lines:['早安！葉子掃完又被風吹回來了。','走路看地上，剛拖過有點滑。']},
 {id:'yc-ballers',campus:'yanchao',kind:'ambient',status:'live',name:'打球的同學',role:'籃球場',place:'籃球場',court:'籃球場',hours:[16,21],behaviour:'ball',count:3,
  lines:['要不要一起打？我們缺一個！','這球場晚上風好大，投籃都會飄。']},
 {id:'yc-studier',campus:'yanchao',kind:'talk',status:'live',name:'小晴',role:'在圖資大樓自習的同學',place:'圖資大樓前扇形廣場',at:[-12,-50],search:12,min:3,hours:[18,22.5],behaviour:'read',
  look:{shirt:0xc4a69b,pants:0x4a4f5a,hair:0x1f1a17},lines:['期末報告還差一半……再讀一小時就回宿舍。','圖書館晚上好安靜，連翻書聲都聽得到。','你也來趕報告嗎？加油！']},
 {id:'yc-canteen',campus:'yanchao',kind:'talk',status:'live',name:'阿哲',role:'在食巢門口猶豫的同學',place:'歸燕食巢門口',at:[-228,-30],search:8,hours:[11.5,13.5],behaviour:'look',
  look:{shirt:0x8e9aaf,pants:0x3a3f48,hair:0x2a1d18},lines:['今天要吃什麼……每天都在選一樣的。','下午還有課，先吃飽再說。','山上要吃好一點，只能靠食巢了。']},
 {id:'yc-senior',campus:'yanchao',kind:'talk',status:'live',name:'學長',role:'在霽遠樓前散步的學長',place:'霽遠樓前',at:[-290,20],search:12,hours:[20,24],behaviour:'stand',
  look:{shirt:0x6f7d8c,pants:0x2f3540,hair:0x1d1d1b},lines:['晚上的燕巢超安靜，抬頭可以看到很多星星。','大一的嗎？住久了會喜歡這座山的。','明天早八，今天要早點睡……大概吧。']},
 {id:'yc-presenter',campus:'yanchao',kind:'talk',status:'live',name:'小羽',role:'練習報告的同學',place:'致理／寰宇／高斯中間的廣場',at:[-130,-212],search:14,hours:[13,17],behaviour:'notes',
  look:{shirt:0xd2b8a3,pants:0x4a4f5a,hair:0x3a2720},lines:['「各位老師、同學大家好……」啊，被你聽到了。','下一堂要上台報告，緊張到一直忘詞。','你覺得十分鐘講得完二十頁投影片嗎？']},
 {id:'yc-helmet',campus:'yanchao',kind:'event',status:'live',name:'找安全帽的同學',role:'車棚旁東張西望',place:'S23 車棚南端',at:[-345,78],search:10,hours:[8,18],behaviour:'look',anchor:'helmetSeeker',event:'YC_28',
  look:{shirt:0xa8b5a2,pants:0x3a3f48,hair:0x1f1a17},prop:'helmet',lines:['我的安全帽呢？剛剛明明放在坐墊上……','山風也太強了吧，帽子會不會被吹走了？']},
 // ---------- 和平 ----------
 {id:'hp-cleaner',campus:'heping',kind:'ambient',status:'live',name:'清潔阿姨',role:'清潔人員',place:'教育大樓前',near:'教育大樓',search:20,hours:[7,10],behaviour:'sweep',
  look:{shirt:0x94a397,pants:0x5d6472,hair:0x3a2720,hat:0xe8e2d6},lines:['早安！今天落葉特別多。','走廊剛拖過，慢慢走喔。']},
 {id:'hp-joggers',campus:'heping',kind:'ambient',status:'live',name:'慢跑的人',role:'操場跑道',place:'操場跑道',hours:[[6,8],[17,21]],behaviour:'jog',count:3,
  lines:['（邊跑邊喘）再一圈就好……']},
 {id:'hp-ballers',campus:'heping',kind:'ambient',status:'live',name:'打球的同學',role:'籃排球場',place:'籃排球場',court:'籃排球場',hours:[16,21],behaviour:'ball',count:4,
  lines:['要不要來鬥牛？','傳球！傳球！']},
 {id:'hp-aiyue',campus:'heping',kind:'talk',status:'live',name:'小芸',role:'在愛閱館外休息的同學',place:'愛閱館前',near:'愛閱館',search:18,hours:[9,21],behaviour:'read',
  look:{shirt:0xb49c94,pants:0x4a4f5a,hair:0x1f1a17},lines:['出來透透氣，裡面冷氣好強。','下午在這邊讀書效率最好了。','你也是來找位子的嗎？']},
 {id:'hp-edu',campus:'heping',kind:'talk',status:'live',name:'阿誠',role:'改教案的同學',place:'教育大樓旁',near:'教育大樓',search:22,hours:[10,17],behaviour:'notes',
  look:{shirt:0xe8e2d6,pants:0x2f3540,hair:0x2a1d18},lines:['教案改了第三版，學習目標還是寫不好……','下週要去試教，希望小朋友不要太皮。','當老師真的要準備好多東西。']},
 {id:'hp-lit',campus:'heping',kind:'talk',status:'live',name:'詩詩',role:'在文學大樓旁寫東西的同學',place:'文學大樓旁',near:'文學大樓',search:22,hours:[14,18],behaviour:'read',
  look:{shirt:0x9c8f9e,pants:0x4a4f5a,hair:0x3a2720},lines:['在想下一句要寫什麼，你有靈感嗎？','鴿子一直走過來，好像也想讀詩。','下午的光線最適合寫東西了。']},
 {id:'hp-gate',campus:'heping',kind:'talk',status:'live',name:'阿凱',role:'在大門等朋友的同學',place:'和平大門內',at:[-128,-18],search:12,hours:[17,19.5],behaviour:'look',
  look:{shirt:0x7c8a8f,pants:0x3a3f48,hair:0x1d1d1b},lines:['在等朋友一起去吃晚餐，他又遲到了。','等等要去吃什麼好呢……','你要出去嗎？路上小心車喔。']},
 {id:'hp-stamp',campus:'heping',kind:'quest',status:'live',name:'蓋章關主',role:'行政大樓前的大地遊戲',place:'行政大樓前',near:'行政大樓',search:20,hours:[9,17],behaviour:'wave',event:'HP_11',
  look:{shirt:0xc9a46a,pants:0x4a4f5a,hair:0x2a1d18},prop:'clipboard',
  quest:{id:'hp11-stamps',stations:['愛閱館','圖書館','活動中心'],
   intro:'來玩蓋章大地遊戲！到愛閱館、圖書館、活動中心各蓋一個章，蓋齊再回來找我。',
   progress:'還差：{left}。蓋章桌就在建築旁邊！',done:'全部蓋齊了，太厲害了！來，這是你的完成證明。',after:'今天的章已經蓋完囉，明天再來玩！'}},
 // ---------- 朋友 NPC（填表後依角色設定卡流程加入；目前沒有收到表單）----------
 // 範例格式（status 一律先 pending）：
 // {id:'friend-xxx',campus:'yanchao',kind:'friend',status:'pending',name:'暱稱',role:'身份（例：資工系大二）',place:'主要地點',at:[x,z],search:10,
 //  hours:[12,18],behaviour:'stand',look:{shirt:0x...,pants:0x...,hair:0x...},lines:['台詞一','台詞二'],
 //  consent:{appearance:false,placeTime:false,lines:false,nickname:false}},
];
export const npcsFor=(campus,{includePending=false}={})=>CAMPUS_NPCS.filter(n=>n.campus===campus&&(n.status==='live'||(includePending&&n.status==='pending')));
