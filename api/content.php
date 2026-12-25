<?php
/* =========================================================
 * 國家語言類別 & 關卡內容（依「母語積木城市採集 題目final」）
 * ---------------------------------------------------------
 * 這個檔案在伺服器上。answer（正確答案）與 explain（解說）不會事先傳給玩家，
 * 玩家答對之後才會拿到該關的解答與解說。
 *
 * 每一關的欄位：
 *   id        關卡編號（不可重複，上線後不要更改，否則已完成紀錄會對不上）
 *   lang      所屬類別（對應 languages 的 id）
 *   sub       細分語言（選填，例如原住民族語底下的泰雅族語）
 *   title     關卡名稱（顯示在關卡列表，這裡用景點名稱）
 *   place     景點：name 名稱、map Google 地圖連結
 *   hint      輔助提示（選填）
 *   question  題目
 *   image     題目圖片路徑（選填，例如 'images/tasks/10.jpg'；null = 待提供）
 *   options   選項；是非題固定為 ['○ 正確', '✕ 錯誤']
 *   optionImages 選項圖片路徑（選填，順序對應 options；全部提供後只顯示圖片不顯示文字）
 *   answer    正確選項是第幾個（從 1 開始數）
 *   explain   答對後顯示的解說，一行一個字串（空陣列 = 不顯示）
 * ========================================================= */
$TF = ['○ 正確', '✕ 錯誤'];

return [
    'languages' => [
        ['id' => 'tw', 'name' => '臺灣台語',         'short' => '台', 'color' => '#5BBDAB', 'dark' => '#2E7F70', 'light' => '#E0F4F0'],
        ['id' => 'hk', 'name' => '臺灣客語',         'short' => '客', 'color' => '#EC787B', 'dark' => '#BC4D56', 'light' => '#FDE6E6'],
        ['id' => 'in', 'name' => '臺灣原住民族語言', 'short' => '原', 'color' => '#F2A05A', 'dark' => '#B4683A', 'light' => '#FDEBDB'],
        ['id' => 'mz', 'name' => '馬祖語',           'short' => '馬', 'color' => '#EFD73D', 'dark' => '#8F7D12', 'light' => '#FBF5CF'],
        ['id' => 'sl', 'name' => '臺灣手語',         'short' => '手', 'color' => '#309BD7', 'dark' => '#174F88', 'light' => '#DDEFFA'],
        ['id' => 'km', 'name' => '金門話',           'short' => '金', 'color' => '#44AD5F', 'dark' => '#2E7A41', 'light' => '#E1F3E5'],
    ],

    'tasks' => [
        /* ---------- 臺灣台語 ---------- */
        [
            'id' => 1, 'lang' => 'tw',
            'title' => '國家漫畫博物館',
            'place' => ['name' => '國家漫畫博物館', 'map' => 'https://share.google/NIdx0RUQzssZsDNQd'],
            'question' => '觀察日式建築的屋頂，找出屋瓦的主要顏色，並選出對應的臺灣台語詞彙。',
            'options' => ['烏色 oo-sik', '鳥鼠仔色 niáu-tshí-á-sik', '塗色 thôo-sik'],
            'answer' => 1,
            'explain' => [
                '烏色 oo-sik：黑色。像煤或墨一樣深暗的顏色。',
                '鳥鼠仔色 niáu-tshí-á-sik：灰色。介於黑與白之間的顏色。',
                '塗色 thôo-sik：土色、咖啡色。',
            ],
        ],
        [
            'id' => 2, 'lang' => 'tw',
            'title' => '國立臺灣美術館',
            'place' => ['name' => '國立臺灣美術館', 'map' => 'https://share.google/MzulzUVkXSt3HjWKe'],
            'question' => '尋找一件有動物的戶外雕塑，並選出該動物正確的臺灣台語讀音。',
            'options' => ['gû', 'ti-á', 'iûnn'],
            'answer' => 1,
            'explain' => ['gû：牛', 'ti-á：豬', 'iûnn：羊'],
        ],

        /* ---------- 臺灣客語 ---------- */
        [
            'id' => 3, 'lang' => 'hk',
            'title' => '宮原眼科',
            'place' => ['name' => '宮原眼科', 'map' => 'https://share.google/Q8JYSRNhfijtDp5XN'],
            'question' => '宮原眼科的外觀是一棟「白雪雪仔（pag xiedˋ xiedˋ eˋ）」的建築，裡面專門幫客人檢查「目珠（mugˋ zuˊ）」。請問以上敘述，是正確的嗎？',
            'options' => $TF,
            'answer' => 2,
            'explain' => ['宮原眼科的外觀是「紅冬冬（fungˇ dungˊ dungˊ）」的紅磚建築，而且現在已經轉型成伴手禮與冰淇淋店。'],
        ],
        [
            'id' => 4, 'lang' => 'hk',
            'title' => '臺中公園',
            'place' => ['name' => '臺中公園', 'map' => 'https://share.google/QxEB5vlxvSXnGqcpG'],
            'question' => '「有兩頂細帽仔，企在水中央，聽講當靚！」請問這句客語指的是現場的哪一個建築？',
            'options' => ['望月樓', '放送局', '湖心亭'],
            'answer' => 3,
            'explain' => ['這一句話的意思是：有兩頂小帽子，站在水中央，聽說很漂亮！因此答案是湖心亭。'],
        ],

        /* ---------- 原住民族語 ---------- */
        [
            'id' => 5, 'lang' => 'in', 'sub' => '泰雅族語',
            'title' => '東海大學路思義教堂',
            'place' => ['name' => '東海大學路思義教堂', 'map' => 'https://share.google/wy5vS1DQW0088TdX2'],
            'question' => '找到路思義教堂，觀察建築正面呈現的外觀，是哪一個形狀？請選擇正確的泰雅族語來形容。',
            'options' => ['cyugal hkuy', 'mtumaw', 'payat hkuy'],
            'answer' => 1,
            'explain' => ['cyugal hkuy：三角形', 'mtumaw：圓形', 'payat hkuy：正方形'],
        ],
        [
            'id' => 6, 'lang' => 'in', 'sub' => '阿美族語',
            'title' => '國立自然科學博物館',
            'place' => ['name' => '國立自然科學博物館', 'map' => 'https://share.google/QrdjS2V85d5HWl17W'],
            'question' => '找到植物園溫室大門口指定的動物展示，該動物的阿美族語名稱為「tomay」。請問以上敘述，是正確的嗎？',
            'options' => $TF,
            'answer' => 2,
            'explain' => ['tomay 在阿美族語中是黑熊的意思。植物園溫室大門口的是蝴蝶，阿美族語的名稱為 adipangpang。'],
        ],

        /* ---------- 馬祖語 ---------- */
        [
            'id' => 7, 'lang' => 'mz',
            'title' => '柳川水岸景觀步道',
            'place' => ['name' => '柳川水岸景觀步道', 'map' => 'https://share.google/66aPnObu5TgvKK5VB'],
            'question' => '觀察現場有什麼，選出馬祖語中最能代表這個景觀的詞彙。',
            'options' => ['tsui+', 'hui+', 'sang'],
            'answer' => 1,
            'explain' => [
                'tsui+：水（發音近似華語的「嘴」，聲調為平穩的中調）',
                'hui+：火（發音近似「灰」）',
                'sang：山（發音近似「桑」）',
            ],
        ],
        [
            'id' => 8, 'lang' => 'mz',
            'title' => '臺中國家歌劇院',
            'place' => ['name' => '臺中國家歌劇院', 'map' => 'https://share.google/n5rDVAyKPjNLlrjKT'],
            'question' => '請站在歌劇院 1 樓大廳中央環顧四周，觀察支撐整棟建築的牆面，應該怎麼用馬祖語形容這些牆面呢？',
            'options' => ['sĭ sĭ huong huong', 'uang uang kuh kóuh', 'tih tih tĭ'],
            'answer' => 2,
            'explain' => ['sĭ sĭ huong huong：四四方方的', 'uang uang kuh kóuh：彎曲的', 'tih tih tĭ：直直的'],
        ],

        /* ---------- 臺灣手語 ---------- */
        [
            'id' => 9, 'lang' => 'sl',
            'title' => '中央公園',
            'place' => ['name' => '中央公園', 'map' => 'https://share.google/ZAx8JxkEe7Hi3EToZ'],
            'question' => '以下手語示範圖片，選出符合地點的手語動作。',
            'options' => ['動物園', '公園', '菜市場'],
            // 手語示範圖片待提供，例如 ['images/tasks/09-1.jpg', 'images/tasks/09-2.jpg', 'images/tasks/09-3.jpg']
            'optionImages' => null,
            'answer' => 2,
            'explain' => [],
        ],
        [
            'id' => 10, 'lang' => 'sl',
            'title' => '臺中國家歌劇院',
            'place' => ['name' => '臺中國家歌劇院', 'map' => 'https://share.google/nD8ZvVaTrI9Yj9iqp'],
            'question' => '是非題：來到臺中國家歌劇院看演出，圖片中的臺灣手語動作代表「拍手（鼓掌）」，用來表達對表演者的讚美。',
            'image' => null, // 手語示範圖片待提供，例如 'images/tasks/10.jpg'
            'options' => $TF,
            'answer' => 1,
            'explain' => [],
        ],

        /* ---------- 金門話 ---------- */
        [
            'id' => 11, 'lang' => 'km',
            'title' => '文化部文化資產園區',
            'place' => ['name' => '文化部文化資產園區', 'map' => 'https://share.google/n54hywt5i0ILcAzmW'],
            'question' => '走到文化部文化資產園區的「鍋爐室」旁，抬頭看一看，旁邊矗立著一個高聳的東西，請問這個東西在金門話裡怎麼說？',
            'options' => ['煙筒管（ian-tâng-kóng）', '水龍頭（tsuí-liông-thâu）', '電火柱（tiān-hué-thiāu）'],
            'answer' => 1,
            'explain' => [
                '煙筒管（ian-tâng-kóng）：煙囪',
                '水龍頭（tsuí-liông-thâu）：水龍頭',
                '電火柱（tiān-hué-thiāu）：電線桿',
            ],
        ],
    ],
];
