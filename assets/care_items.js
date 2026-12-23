/*
 * ERAS 團隊：職類、測試密碼與照護項目清單
 *
 * 照護項目依「全民健康保險術後加速康復推廣計畫」（115 年 8 月 4 日健保醫字第 1150115782 號公告修正）
 * 附件七「ERAS 個案照護執行項目清單：一、關節置換術」建立，項目名稱與勾選選項照原文。
 * ※ 各項目的「負責職類」(roles) 是暫定分工，公告清單本身沒有指定職類，請 ERAS 團隊確認。
 * ※ 收案版：各職類密碼與管理權限改存於後台 Google 試算表「帳號密碼」工作表，由後台驗證，本檔不含密碼。
 *
 * 每個項目：
 *   opts   ＝ 已執行時可勾選的內容（照公告「已執行」欄）
 *   fields ＝ 需填寫的數值或日期（照公告括號內的欄位）
 *   未執行／未達成時必須填寫「說明」（照公告「說明」欄）
 */
window.ERAS_PHASES = ['門診', '住院當天', '手術當天', '手術中', '手術後', '出院當天', '出院追蹤'];

window.ERAS_ROLES = [
  { id: 'admin',  name: '後台管理者' },
  { id: 'cm',     name: '術後加速康復個管師' },
  { id: 'anesmd', name: '麻醉科醫師' },
  { id: 'anesnp', name: '麻醉專科護理師' },
  { id: 'ortho',  name: '骨科醫師' },
  { id: 'ward',   name: '病房護理師' },
  { id: 'pt',     name: '物理治療師' },
  { id: 'diet',   name: '營養師' },
  { id: 'pharm',  name: '藥師' }
];

window.ERAS_CHECKLIST_SOURCE = '健保署術後加速康復推廣計畫附件七（115/8/4 修正）關節置換術';
window.ERAS_PAY_THRESHOLD = 0.6; // 支付規範：執行項目清單執行率須達 60% 以上

(function () {
  function I(id, phase, roles, label, opts, fields, notify) {
    return { id: id, phase: phase, roles: roles, label: label, opts: opts || [], fields: fields || [], notify: !!notify };
  }
  var NUM = function (k, label, unit, min, max, step) { return { k: k, label: label, type: 'number', unit: unit, min: min, max: max, step: step || 1 }; };
  var DATE = function (k, label) { return { k: k, label: label, type: 'date' }; };
  var TXT = function (k, label, req) { return { k: k, label: label, type: 'text', req: !!req }; };
  var PONV = function (k, label) { return { k: k, label: label, type: 'select', options: ['無', '噁心', '嘔吐', '噁心＋嘔吐'] }; };
  var EVENT = [DATE('date', '日期'), TXT('dx', '診斷'), TXT('hosp', '處理醫院')];
  /* 2026-12-23：健保署 QRS 申報格式（關節置換 UploadFormat 1151110）需要、附件七沒有的勾選項與欄位，加在各項目後面。
     公告原有選項不改名；拆細的選項（例：術前檢驗逐項、術前沐浴肥皂／抗菌劑）照 QRS 欄位名稱。 */
  var DT = function (k, label) { return { k: k, label: label, type: 'datetime' }; };
  var CX = window.ERAS_CX_CATS = ['呼吸相關', '感染相關', '心血管相關', '內臟功能相關', '手術相關', '區域麻醉相關', '麻醉相關', '其他併發症'];
  var CD = window.ERAS_CD_GRADES = ['Grade I', 'Grade II', 'Grade IIIa', 'Grade IIIb', 'Grade IVa', 'Grade IVb', 'Grade V'];
  var GRADE = { k: 'grade', label: '併發症程度（Clavien-Dindo）', type: 'select', options: CD };

  window.ERAS_CARE_LIST = [
    /* ◎門診 */
    /* op1 的姓名、手術部位、手術醫師為院內收案通知所需，公告清單沒有這三欄 */
    I('op1',  '門診', ['ortho'],  '1.醫師說明術後加速康復療程', ['說明解釋', '手術風險評估'],
      [TXT('pname', '病人姓名', true), { k: 'site', label: '手術部位', type: 'select', options: ['右邊', '左邊', '雙邊'], req: true }, TXT('surgeon', '手術醫師', true)], true),
    I('op2',  '門診', ['cm'],     '2.ERAS 個管師教育與諮詢', ['完成說明流程']),
    I('op3',  '門診', ['ortho'],  '3.術前心肺功能評估', ['CxR', 'EKG']),
    I('op4',  '門診', ['ortho'],  '4.術前檢驗', ['CBC', 'BCS', 'PT', 'PTT', 'Albumin', 'HbA1C', 'UA', 'HIV']),
    I('op5',  '門診', ['pt'],     '5.復健諮詢', ['術前物理治療諮詢衛教', '術前物理治療介入']),
    I('op6',  '門診', ['diet'],   '6.營養諮詢', ['營養諮詢衛教'],
      [NUM('h', '身高', 'cm', 100, 220, 0.1), NUM('w', '體重', 'kg', 20, 250, 0.1), NUM('bmi', 'BMI', 'kg/m²', 10, 80, 0.1), NUM('alb', 'Albumin', 'g/dL', 1, 6, 0.1)]),
    I('op7',  '門診', ['pharm'],  '7.藥物諮詢', ['無長期用藥', '用藥諮詢衛教', '用藥評估', '糖尿病用藥評估（GLP-1、SGLT-2 等）', '抗凝血用藥評估']),
    I('op8',  '門診', ['cm'],     '8.戒菸諮詢', ['無抽菸', '戒菸諮詢衛教', '行為介入治療', '尼古丁替代']),
    I('op9',  '門診', ['cm'],     '9.戒酒諮詢', ['無酗酒', '戒酒諮詢衛教', '轉介身心科']),
    I('op10', '門診', ['ortho'],  '10.術前貧血評估', ['Hb 檢驗'], [NUM('hb', 'Hb', 'g/dL', 3, 20, 0.1)]),
    I('op11', '門診', ['anesmd'], '11.麻醉醫師術前訪視', ['麻醉風險評估', '術前 PONV 評估', '多模止痛計畫'],
      [{ k: 'asa', label: 'ASA', type: 'select', options: ['I', 'II', 'III', 'IV', 'V'] }]),
    /* ◎住院當天 */
    I('ad1', '住院當天', ['ortho'],  '1.術前貧血評估及處置', ['Hb 檢驗', '無需處置', '補充鐵劑', '轉介專科', '處置（血品）'],
      [NUM('hb', 'Hb', 'g/dL', 3, 20, 0.1), TXT('tx', '處置（血品）')]),
    I('ad2', '住院當天', ['ward'],   '2.術前沐浴', ['使用肥皂', '使用抗菌劑']),
    I('ad3', '住院當天', ['anesmd'], '3.術前避免使用 BZDs', ['避免常規使用 BZDs']),
    I('ad4', '住院當天', ['anesmd'], '4.體液電解質治療', ['避免常規術前輸液']),
    I('ad5', '住院當天', ['ward'],   '5.護理照護及術前準備', ['入院護理衛教', '術前護理衛教', '關懷陪伴']),
    /* ◎手術當天 */
    I('sd1', '手術當天', ['anesnp'], '1.術前禁食', ['澄清液體禁食兩小時'], [DT('lastMeal', '最後進食時間')]),
    I('sd2', '手術當天', ['anesnp'], '2.術前預防性抗生素', ['劃刀前 60 分鐘內投予']),
    I('sd3', '手術當天', ['anesmd'], '3.術前止痛', ['止痛口服藥', '止痛針劑', '施打神經阻斷', '施打 Epidural']),
    I('sd4', '手術當天', ['anesmd'], '4.術前 PONV', ['PONV 風險／用藥評估']),
    /* ◎手術中 */
    I('io1', '手術中', ['anesmd'], '1.麻醉止痛', ['止痛針劑', 'PCEA', 'PCA', 'nerve block', 'LIA']),
    I('io2', '手術中', ['anesmd'], '2.術中 PONV', ['至少 2 類具實證效果止吐藥', 'TIVA', '未給予長效型鴉片藥']),
    I('io3', '手術中', ['anesnp'], '3.術中保溫（體溫維持 36 度以上）', ['體溫量測', '主動保溫', '術前預保溫', '輸血加溫器']),
    I('io4', '手術中', ['anesmd'], '4.術中輸液控制', ['避免過度輸液', 'Balanced crystalloids 優於 0.9% normal saline', '因低血管張力造成低血壓，使用 vasopressors', 'Limited amount of fluid']),
    I('io5', '手術中', ['anesmd'], '5.避免使用 BZDs', ['避免常規使用 BZDs']),
    I('io6', '手術中', ['ortho'],  '6.手術失血預防', ['術中 Tranexamic acid 使用']),
    /* ◎手術後 */
    I('po1',  '手術後', ['anesnp'], '1.術後藥物止痛', ['口服止痛藥', 'PCEA', 'PCA', 'nerve block']),
    /* 2026-11-28：加分數欄位（選填），供研究分析暈吐與疼痛 */
    I('po2',  '手術後', ['ward'],   '2.手術後暈吐評估', ['OP Day', 'POD1'],
      [PONV('ponv0', 'OP Day 暈吐'), PONV('ponv1', 'POD1 暈吐')]),
    I('po3',  '手術後', ['ward'],   '3.手術後疼痛指數評估', ['OP Day', 'POD1', 'POD2', 'POD3'],
      [NUM('pain0', 'OP Day 疼痛（最高）', '分', 0, 10), NUM('pain1', 'POD1 疼痛（最高）', '分', 0, 10),
       NUM('pain2', 'POD2 疼痛（最高）', '分', 0, 10), NUM('pain3', 'POD3 疼痛（最高）', '分', 0, 10)]),
    I('po4',  '手術後', ['ortho'],  '4.拔除尿管', ['未放置', '預立 order', '術後該術式手術醫師每日評估拔除尿管時機'], [DT('rm', '拔除尿管時間')]),
    I('po5',  '手術後', ['ortho'],  '5.拔除引流管', ['未放置', '術後該術式手術醫師每日評估拔除引流管時機'], [DT('rm', '最後拔除引流管時間')]),
    I('po6',  '手術後', ['ortho'],  '6.減少術後過多輸液', ['可以喝水則不給常規點滴']),
    I('po7',  '手術後', ['pt'],     '7.術後物理治療介入', ['物理治療師術後訪視', '協助下床']),
    I('po8',  '手術後', ['diet'],   '8.術後營養照護', ['術後及早進食', '術後營養師評估及介入'], [DT('eat', '術後最早進食時間')]),
    I('po9',  '手術後', ['ward'],   '9.術後 24 小時內離床活動', ['床邊站立', '下床走動'], [DT('first', '術後第一次離床時間'), NUM('pain', '第一次離床疼痛指數', '分', 0, 10)]),
    I('po10', '手術後', ['ortho'],  '10.血栓預防', ['及早下床活動', '抗血栓藥物', '機械式預防措施']),
    /* ◎出院當天 */
    I('dc1', '出院當天', ['ward'], '1.出院傷口護理衛教', ['傷口護理衛教']),
    I('dc2', '出院當天', ['ward'], '2.疼痛控制', ['疼痛指數≤3 分'], [NUM('pain', '出院當天疼痛指數', '分', 0, 10)]),
    I('dc3', '出院當天', ['ward'], '3.返診時間安排', ['返診時間'], [DATE('date', '返診日期')]),
    I('dc4', '出院當天', ['cm'],   '4.出院病人滿意度', ['滿意度填寫']),
    I('dc5', '出院當天', ['cm'],   '5.住院天數統計', ['住院天數'], [NUM('los', '住院天數', '天', 0, 365, 1)]),
    I('dc6', '出院當天', ['cm'],   '6.住院中術後併發症紀錄', ['無住院中併發症', '住院中術後併發症'].concat(CX), [TXT('cx', '併發症症狀說明'), GRADE]),
    /* ◎出院追蹤 */
    I('fu1', '出院追蹤', ['cm'], '1.術後門診追蹤 2 次', ['門診追蹤 2 次'], [DATE('d1', '第 1 次日期'), DATE('d2', '第 2 次日期')]),
    I('fu2', '出院追蹤', ['cm'], '2.出院 30 天內併發症紀錄', ['無出院 30 天內併發症', '出院 30 天內術後併發症'].concat(CX), [TXT('cx', '併發症症狀說明'), GRADE]),
    I('fu3', '出院追蹤', ['cm'], '3.出院 30 天內再次入院', ['無 30 天再次入院', '30 天再次入院', '經門診入院', '經急診入院', '因再次手術入院'], EVENT),
    I('fu4', '出院追蹤', ['cm'], '4.出院 30 天內再次手術', ['無 30 天內手術', '30 天內手術'], EVENT),
    I('fu5', '出院追蹤', ['cm'], '5.出院 30 天內再次急診就醫', ['無 30 天內急診就醫', '30 天內急診就醫'], EVENT)
  ];

  // 舊版相容：依職類分組（個管師可看全部）
  var by = {};
  window.ERAS_ROLES.forEach(function (r) { by[r.id] = []; });
  window.ERAS_CARE_LIST.forEach(function (it) { it.roles.forEach(function (r) { (by[r] = by[r] || []).push(it); }); });
  window.ERAS_CARE_ITEMS = by;
})();
