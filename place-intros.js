// 建築探索介紹卡（按 E 查看），以 OSM id 對應 data/campus.json 的 places。2026-12-31 查校方資料。
// 使用者要的是：裡面有什麼系／處室、名稱或建物的故事；不要列房號與實驗室清單。
// 校方沒有公開各棟的命名理由：「名字典故」只解釋詞語本身，不可寫成學校取名的原因。
//   系所與處室：sso.nknu.edu.tw 各系網站；總務處 112 年 1–6 月工友配置表、實驗場所頁（PN=623）
//   工業設計系辦：id.nknu.edu.tw/contact-us（搜尋摘要）
//   工教系、電子系在科技大樓，軟工系仍在致理大樓：使用者 2026-12-31 確認
//   校區開發與撥地：c.nknu.edu.tw 影藏歲月 53 期（dbhp SN=127）
//   建物與宿舍：燕巢校區平面圖、新生住宿須知；窩聚：聯合新聞網 7759049
//   圖資大樓層數與 0／1 外牆：見 docs/research/buildings.md
export const PLACE_INTROS = {
  381961846: { tag: '科技學院', inside: '工業科技教育學系、工業設計學系、電子工程學系、電機工程學系，以及陶瓷、木工、模型等實習工場。' },
  444912221: { tag: '學生宿舍・餐廳', inside: '男舍與女舍（四人房），一樓是學生餐廳。', title: '名字小故事', story: '宿舍裡的自煮空間叫「窩聚」，取在燕「窩」相「聚」之意，由校長發想、同學票選勝出。' },
  444902482: { tag: '運動場地', inside: '田徑跑道、階梯看台、司令台與北側露天劇場。' },
  444867696: { tag: '理學院', inside: '生物科技系的研究實驗室。' },
  444867695: { tag: '理學院', inside: '生物科技系（系辦公室與實驗室）。' },
  444867693: { tag: '理學院・行政中心', inside: '數學系、軟體工程與管理學系、科學教育暨環境教育研究所；教務處、總務處、學務處等燕巢校區行政單位。', title: '燕巢校區的起點', story: '時任高雄縣長、本校校友蔡明耀將燕巢深水農場的土地無償撥給學校；1990 年前後大舉整地，才把山坡改造成可以蓋校舍的緩坡。' },
  444867692: { tag: '理學院', inside: '物理學系。', title: '名字典故', story: '高斯（C. F. Gauss）是德國數學家，也研究電磁學，磁感應強度的單位「高斯」就以他命名。' },
  444867694: { tag: '理學院', inside: '化學系、環境檢驗中心、環境教育中心。', title: '化學系小故事', story: '化學系 1970 年成立，原本在和平校區，2004 年搬到燕巢。' },
  381963953: { tag: '圖書與資訊服務', inside: '燕巢校區的圖書館與圖書資訊服務。', title: '外牆小故事', story: '外牆設計以 0 與 1 組成，呼應「資訊」的意象。' },
  381735221: { tag: '校園招待所', inside: '接待來賓住宿的燕巢校區招待所。', title: '名字典故', story: '「文萃」意指文采薈萃。' },
  381732645: { tag: '學生餐廳', inside: '學生餐廳。', title: '名字典故', story: '「歸燕食巢」像是燕子回巢吃飯，正好扣著「燕巢」這個地名。' },
  381731688: { tag: '學生宿舍・男舍', inside: '男生宿舍（四人房）。', title: '名字典故', story: '「霽」是雨後放晴，「霽遠」有天色開朗、視野遼遠的意思。' },
  381735423: { tag: '學生宿舍・女舍', inside: '女生宿舍（四人房）。', title: '名字典故', story: '「詠絮」出自《世說新語》：謝道韞以「未若柳絮因風起」形容飛雪，後來用來稱讚女子的才華。' },
};

const escape = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export function placeCardHTML(place, found, total) {
  const intro = PLACE_INTROS[place.osm];
  const story = intro?.story ? `<div class="intro-story"><b>${escape(intro.title)}</b>${escape(intro.story)}</div>` : '';
  return `${intro ? `<div class="intro-tag">${escape(intro.tag)}</div>` : ''}<strong>${escape(place.name)}</strong>`
    + `<div class="intro-inside">${escape(intro?.inside ?? place.desc)}</div>${story}<small>已解鎖地標 ${found} / ${total}</small>`;
}
