// 繪圖環境（WebGL context）被系統收回時（顯示卡記憶體不足、休眠喚醒、驅動重啟）的處理。
// 沒有這個模組時畫面會變成一片黑而沒有任何說明。瀏覽器通常會自動還原，three 會重新上傳資料；
// 還原前顯示提示並暫停遊戲迴圈，幾秒內沒有還原就提供重新載入按鈕。
const RELOAD_AFTER_MS = 5000;

/** @returns {{lost:()=>boolean}} 遊戲迴圈在 lost() 為 true 時不要更新或繪圖（繪圖會丟出例外）。 */
export function mountContextGuard(renderer) {
  const canvas = renderer.domElement;
  let lost = false, timer = 0, box = null;
  function show() {
    if (!box) {
      box = document.createElement('div');
      box.id = 'contextNotice'; box.setAttribute('role', 'alert');
      box.style.cssText = 'position:fixed;inset:0;z-index:9;display:grid;place-content:center;justify-items:center;gap:14px;padding:16px;text-align:center;background:#56625d;color:#f4f1ea;font:16px/1.6 system-ui,"Noto Sans TC",sans-serif';
      const text = document.createElement('p'), button = document.createElement('button');
      text.style.margin = '0'; button.type = 'button'; button.textContent = '重新載入';
      button.style.cssText = 'min-height:44px;padding:10px 22px;border:0;border-radius:12px;background:#b49c94;color:#fff;font:inherit;font-weight:700;cursor:pointer';
      button.onclick = () => location.reload();
      box.append(text, button); document.body.append(box);
    }
    box.firstChild.textContent = '畫面暫時中斷，正在恢復…';
    box.lastChild.hidden = true; box.lastChild.style.display = 'none'; box.hidden = false; box.style.display = 'grid';
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();   // 允許瀏覽器還原
    lost = true; show(); clearTimeout(timer);
    timer = setTimeout(() => {
      box.firstChild.textContent = '顯示卡資源不足，畫面沒有恢復。可以關掉其他分頁後重新載入。';
      box.lastChild.hidden = false; box.lastChild.style.display = '';
    }, RELOAD_AFTER_MS);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false; clearTimeout(timer);
    if (box) { box.hidden = true; box.style.display = 'none'; }
  });
  const gl = renderer.getContext();
  return { lost: () => lost || gl.isContextLost() };   // 事件晚一點才送到，所以也直接問 context
}
