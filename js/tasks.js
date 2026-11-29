/* =========================================================
 * 五大國家語言類別 & 10 個關卡（每個類別 2 關，皆為選擇題）
 * ---------------------------------------------------------
 * 目前內容皆為【範例】，請替換為正式內容，母語用字請由語言專家確認。
 *
 * 每一關的欄位：
 *   id       關卡編號（1–10，不可重複）
 *   lang     所屬類別（對應下方 languages 的 id）
 *   title    關卡名稱
 *   place    景點名稱與地址（用於 Google Maps 導航）
 *   hint     輔助提示
 *   question 現場觀察線索題目
 *   options  選項（建議 4 個）
 *   answer   正確選項是第幾個（從 1 開始數）
 *   learn    答對後顯示的母語詞彙小知識
 *
 * ※ 串接資料庫後，answer 應改放在後端，不要留在這個檔案。
 * ========================================================= */
window.MLB = window.MLB || {};

MLB.languages = [
  { id: 'tw', name: '臺灣台語',   short: '台', color: '#E5483B', dark: '#A42A1F', light: '#FFE3DE' },
  { id: 'hk', name: '臺灣客語',   short: '客', color: '#2F7BE0', dark: '#1B4E9C', light: '#DDEBFF' },
  { id: 'in', name: '原住民族語', short: '原', color: '#F2A516', dark: '#A86C00', light: '#FFF0CC' },
  { id: 'mz', name: '馬祖語',     short: '馬', color: '#12A38A', dark: '#0A6A59', light: '#D6F5EE' },
  { id: 'sl', name: '臺灣手語',   short: '手', color: '#8A55D6', dark: '#5A2F9C', light: '#EEE3FF' },
];

MLB.tasks = [
  /* ---------- 類別 1：臺灣台語 ---------- */
  {
    id: 1, lang: 'tw',
    title: '美術館的大秘密',
    place: { name: '國立臺灣美術館', address: '臺中市西區五權西路一段2號' },
    hint: '走到美術館正門前的草地，找找那組紅色的方塊裝置，數一數。',
    question: '【範例】國美館前的紅色方塊裝置有幾個？請選出正確的台語漢字。',
    options: ['兩个', '三个', '四个', '五个'],
    answer: 2,
    learn: { word: '三个', roman: 'sann ê', meaning: '三個。台語的量詞「个」讀作 ê。' },
  },
  {
    id: 2, lang: 'tw',
    title: '州廳的顏色',
    place: { name: '臺中州廳', address: '臺中市西區民權路99號' },
    hint: '站在州廳正面，抬頭看看建築外牆的主要顏色。',
    question: '【範例】臺中州廳的外牆是什麼顏色？請選出正確的台語漢字。',
    options: ['紅色', '烏色', '白色', '青色'],
    answer: 3,
    learn: { word: '白色', roman: 'pe̍h-sik', meaning: '白色。' },
  },

  /* ---------- 類別 2：臺灣客語 ---------- */
  {
    id: 3, lang: 'hk',
    title: '新村裡的謝謝',
    place: { name: '審計新村', address: '臺中市西區民生路368巷' },
    hint: '在新村入口的客語看板上，找到表達感謝的那句話。',
    question: '【範例】看板上哪一句是客語的「謝謝你」？',
    options: ['食飽吂', '承蒙你', '正來尞', '恁早'],
    answer: 2,
    learn: { word: '承蒙你', roman: 'sṳ̀n-mùng ngì', meaning: '謝謝你。' },
  },
  {
    id: 4, lang: 'hk',
    title: '文學館的問候',
    place: { name: '臺中文學館', address: '臺中市西區樂群街38號' },
    hint: '老榕樹旁的木牌上，寫著一句客家人見面時常說的問候語。',
    question: '【範例】木牌上哪一句是客語的「吃飽了沒？」',
    options: ['承蒙你', '恁早', '正來尞', '食飽吂'],
    answer: 4,
    learn: { word: '食飽吂', roman: 'sṳ̍t-páu-màng', meaning: '吃飽了沒？是客家人見面時的問候。' },
  },

  /* ---------- 類別 3：原住民族語 ---------- */
  {
    id: 5, lang: 'in',
    title: '科博館的招呼',
    place: { name: '國立自然科學博物館', address: '臺中市北區館前路1號' },
    hint: '科博館前廣場的立牌上，有一句阿美族語的問候。',
    question: '【範例】立牌上哪一句是阿美族語的「你好」？',
    options: ["nga'ay ho", 'masalu', "lokah su'", 'uninang'],
    answer: 1,
    learn: { word: "nga'ay ho", roman: '阿美族語', meaning: '你好。' },
  },
  {
    id: 6, lang: 'in',
    title: '歌劇院的感謝',
    place: { name: '臺中國家歌劇院', address: '臺中市西屯區惠來路二段101號' },
    hint: '歌劇院一樓的展示牆上，寫著排灣族語的感謝。',
    question: '【範例】展示牆上哪一句是排灣族語的「謝謝」？',
    options: ["nga'ay ho", "lokah su'", 'masalu', 'uninang'],
    answer: 3,
    learn: { word: 'masalu', roman: '排灣族語', meaning: '謝謝。' },
  },

  /* ---------- 類別 4：馬祖語 ---------- */
  {
    id: 7, lang: 'mz',
    title: '眼科前的問候',
    place: { name: '宮原眼科', address: '臺中市中區中山路20號' },
    hint: '店門口的馬祖語小卡上，寫著一句打招呼的話。',
    question: '【範例】小卡上哪一句是馬祖語的「你好」？',
    options: ['食飽未', '汝好', '慢行', '多謝'],
    answer: 2,
    learn: { word: '汝好', roman: '馬祖語', meaning: '你好。（範例，讀音與說明待語言專家提供）' },
  },
  {
    id: 8, lang: 'mz',
    title: '車站的鐘塔',
    place: { name: '臺中車站（舊站）', address: '臺中市中區臺灣大道一段172號' },
    hint: '繞舊站鐘塔走一圈，數數看共有幾面時鐘。',
    question: '【範例】舊站鐘塔有幾面時鐘？',
    options: ['三面', '四面', '五面', '六面'],
    answer: 2,
    learn: { word: '四', roman: '馬祖語', meaning: '數字「四」。（範例，讀音與說明待語言專家提供）' },
  },

  /* ---------- 類別 5：臺灣手語 ---------- */
  {
    id: 9, lang: 'sl',
    title: '柳川的手勢',
    place: { name: '柳川水岸步道', address: '臺中市中區柳川西路' },
    hint: '步道旁的手語看板上畫著一個手勢，對照旁邊的說明猜猜它的意思。',
    question: '【範例】看板上的手語代表哪個詞？',
    options: ['你好', '再見', '謝謝', '朋友'],
    answer: 3,
    learn: { word: '謝謝', roman: '臺灣手語', meaning: '（範例，手勢說明與示範圖待手語專家提供）' },
  },
  {
    id: 10, lang: 'sl',
    title: '湖心亭的招手',
    place: { name: '臺中公園', address: '臺中市北區公園路37之1號' },
    hint: '湖心亭前的告示牌上，有兩個人用手語互相介紹。',
    question: '【範例】告示牌上的手語代表哪個詞？',
    options: ['朋友', '謝謝', '再見', '你好'],
    answer: 1,
    learn: { word: '朋友', roman: '臺灣手語', meaning: '（範例，手勢說明與示範圖待手語專家提供）' },
  },
];
