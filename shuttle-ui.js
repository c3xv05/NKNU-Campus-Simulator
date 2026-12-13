// Shared NKNU inter-campus shuttle timetable & passenger-mode boarding UI for Yanchao and Heping.
import { CAMPUSES, OTHER, SHUTTLE_SCHEDULE } from './campus-link.js';

export function mountShuttleUI({ campus, onBoard }) {
  const dest = CAMPUSES[OTHER[campus]].label;
  const style = document.createElement('style');
  style.textContent = `
    #shuttlePrompt{position:fixed;left:50%;bottom:max(76px,calc(env(safe-area-inset-bottom) + 64px));transform:translateX(-50%);z-index:6;display:flex;align-items:center;gap:8px;background:#4e6b5cee;color:#f4f1ea;border:1px solid #d9d2c5aa;border-radius:14px;padding:8px 14px;box-shadow:0 4px 16px #0004}
    #shuttlePrompt[hidden]{display:none}
    #shuttlePrompt button{background:#e8cfc2;color:#2f3633;border:none;border-radius:10px;padding:8px 14px;font:inherit;font-weight:700;cursor:pointer;min-height:38px}
    #shuttleDialog{background:#5f6b66;color:#f4f1ea;border:1px solid #d9d2c5aa;border-radius:18px;padding:20px 22px;max-width:420px;width:calc(100vw - 32px);box-shadow:0 12px 36px #0007}
    #shuttleDialog::backdrop{background:#2d3431aa}
    #shuttleDialog h3{margin:0 0 6px;font-size:19px}
    #shuttleDialog p{margin:0 0 12px;font-size:13px;color:#e5dfd4;line-height:1.5}
    .shuttle-list{display:grid;gap:8px;margin-bottom:14px}
    .shuttle-list button{background:#4b5752;color:#f4f1ea;border:1px solid #d9d2c566;border-radius:10px;padding:10px 12px;font:inherit;font-size:14px;font-weight:700;text-align:left;cursor:pointer;min-height:42px}
    .shuttle-list button:hover{background:#6d7a74}
    #shuttleClose{width:100%;background:#7c6d67;color:#fff;border:none;border-radius:10px;padding:9px;font:inherit;font-weight:700;cursor:pointer;min-height:40px}
  `;
  document.head.append(style);

  const prompt = document.createElement('div');
  prompt.id = 'shuttlePrompt';
  prompt.hidden = true;
  prompt.innerHTML = `<span>🚌 校車刷卡機 · 要搭校車嗎？</span><button type="button" id="shuttleOpenBtn">刷卡搭乘往${dest}（E）</button>`;
  document.body.append(prompt);

  const dialog = document.createElement('dialog');
  dialog.id = 'shuttleDialog';
  dialog.innerHTML = `<h3>🚌 高師大校車時刻表</h3><p>往${dest}（國道路線 · 乘客窗邊視角＋車內廣播）<br>選擇班次立即刷卡上車出發：</p><div class="shuttle-list"></div><button type="button" id="shuttleClose">關閉</button>`;
  document.body.append(dialog);

  const list = dialog.querySelector('.shuttle-list');
  for (const slot of SHUTTLE_SCHEDULE) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.slot = slot.id;
    b.textContent = slot.label;
    b.onclick = () => { dialog.close(); onBoard(slot); };
    list.append(b);
  }
  dialog.querySelector('#shuttleClose').onclick = () => dialog.close();
  prompt.querySelector('#shuttleOpenBtn').onclick = () => dialog.showModal();

  return {
    setVisible(v) { prompt.hidden = !v; },
    isVisible() { return !prompt.hidden; },
    isOpen() { return dialog.open; },
    open() { if (!dialog.open) dialog.showModal(); },
  };
}
