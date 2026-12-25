/* =========================================================
 * 前台顯示用設定：名稱、期間、兌換資訊、主辦單位等都在這裡修改
 *
 * ※ 遊戲規則（集滿幾點、答錯等待秒數、紀念品總數）與關卡內容
 *   改由後端提供：規則在 api/config.php，關卡在 api/content.php，
 *   紀念品總數在資料庫 stock 資料表。
 * ========================================================= */
window.MLB = window.MLB || {};

MLB.config = {
  /** 活動名稱（依架構說明書） */
  eventName: '母語積木城市採集',
  /** 首頁大標分成兩行顯示 */
  titleLines: ['母語積木', '城市採集'],
  eventSubtitle: '2027 世界母語日',

  /** 活動期間 */
  playPeriod: '116/01/01 – 116/01/31',
  /** 期間備註，確定後改成空字串 '' 即可 */
  periodNote: '暫定',

  /** 現場兌換資訊 */
  redeem: {
    date: '116/01/30（六）– 01/31（日）',
    place: '國立臺灣美術館 活動服務台',
    time: '', // 例如 '10:00 – 17:00'，留空則不顯示
  },

  /** 主辦單位 */
  organizer: '文化部',

  /** 主活動導流卡：url 留空時按鈕會顯示「網址待提供」 */
  mainSite: {
    name: '2027 世界母語日－國家語言生活節',
    url: 'https://2027twml-festival.com.tw',
  },

  /** 客服聯絡方式（留空的項目不顯示） */
  contact: {
    email: 'muu202701@gmail.com',
    hours: '週一至週五 10:30-17:30',
  },

  /** 兌換 QR Code 內容前綴（需與後端 parse_code 一致） */
  qrPrefix: 'MLB2027:',

  /* 以下由後端 content 自動填入，不需要修改：
     requiredPoints, wrongCooldownSec, prizeTotal */
};
