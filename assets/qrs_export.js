/*
 * 健保署 QRS 申報檔（JSON 批次上傳）：關節置換個案照護執行項目
 *
 * 依據：健保署「關節置換個案照護執行項目－治療階段」與「－術後追蹤」JSON 批次上傳格式說明（UploadFormat_1151110）。
 *   檔名：TKR_醫事機構代號(10)_上傳月份(民國 YYYMM)_流水號(001).json
 *         TKR_TRACE_醫事機構代號(10)_上傳月份(民國 YYYMM)_流水號(001).json
 *   內容：{ "HOSPID": "…", "CASE": [ { "ID", "NAME", "BIRTHDAY", "D001"… } ] }，值一律為字串。
 *
 * 原則（申報資料）：
 *   ・App 沒有紀錄的欄位不補值、不預設為「已執行」→ 列為缺漏，該病人不匯出，補齊後再匯出。
 *   ・「未執行」時子欄位留空白、原因帶入該項目的「說明」。
 *   ・格式說明與健保署範例檔不一致處（見 QRS.PENDING）先照格式說明，待向健保署確認。
 */
(function () {
  var EMPTY = ' ';                 // 格式說明範例的空值為一個半形空白
  var LAB_NO = '2';                // 術前檢驗逐項 D034～D039：格式說明為「1:有；2:無」（健保署範例檔用 0，待確認）
  var SCHEMA_DATE = '2026-12-23';  // 這天起 App 加入申報用勾選項；之前儲存的下列項目需重新確認
  var OPT_CHANGED = { ad1: '貧血處置（無需處置／補充鐵劑／轉介專科）', ad2: '肥皂／抗菌劑分開勾選', io4: 'Limited amount of fluid',
    po4: '預立 order' };   // 併發症類別（dc6、fu2）與再次入院途徑（fu3）缺少時另有檢查
  var CX = window.ERAS_CX_CATS || [], CD = window.ERAS_CD_GRADES || [];
  var ROMAN = { I: '1', II: '2', III: '3', IV: '4', V: '5', VI: '6' };
  var SIDE = { '右膝': 'R', '左膝': 'L', '雙膝': 'B', '右邊': 'R', '左邊': 'L', '雙邊': 'B' };

  function s(x) { return x == null ? '' : String(x).trim(); }
  function d8(x) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(x)); return m ? m[1] + m[2] + m[3] : ''; }
  function dt13(x) { var m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(s(x)); return m ? m[1] + m[2] + m[3] + ' ' + m[4] + m[5] : ''; }
  function num1(x) { var n = Number(x); return s(x) === '' || isNaN(n) ? '' : String(Math.round(n * 10) / 10); }

  /* 身分證／居留證檢查碼（新式居留證第 2 碼 8、9 同一算法；舊式居留證第 2 碼 A～D） */
  function idCheck(id) {
    var L = 'ABCDEFGHJKLMNPQRSTUVXYWZIO';
    if (/^[A-Z][1289]\d{8}$/.test(id)) {
      var a = L.indexOf(id[0]) + 10, sum = Math.floor(a / 10) + (a % 10) * 9, w = [8, 7, 6, 5, 4, 3, 2, 1];
      for (var i = 1; i < 9; i++) sum += Number(id[i]) * w[i - 1];
      return (sum + Number(id[9])) % 10 === 0;
    }
    return /^[A-Z][A-D]\d{8}$/.test(id) ? true : null;
  }

  function Out(spec) { this.d = {}; this.errs = []; this.warns = []; this.spec = spec; }
  Out.prototype.set = function (k, v) { this.d[k] = v; };
  Out.prototype.err = function (k, msg) { this.errs.push({ code: k, label: this.spec.label(k), msg: msg }); };
  Out.prototype.warn = function (k, msg) { this.warns.push({ code: k, label: this.spec.label(k), msg: msg }); };
  /* 必填值：有就寫入，沒有就記缺漏 */
  Out.prototype.need = function (k, v, msg) { if (s(v) === '') this.err(k, msg || '未填寫'); else this.set(k, s(v)); };

  /* 一般照護項目：狀態（1 已執行／2 未執行）、勾選子欄位（1 有／0 無）、未執行原因 */
  function group(o, last, id, st, subs, reason, noVal) {
    var r = last[id], done = r && r.status === 'done';
    if (!r) { o.err(st, '尚未紀錄（App 項目 ' + itemLabel(id) + '）'); return null; }
    if (OPT_CHANGED[id] && s(r.recordedAt).slice(0, 10) < SCHEMA_DATE && done)
      o.err(st, '此紀錄儲存於申報欄位新增（' + OPT_CHANGED[id] + '）之前，請重新確認後再儲存一次');
    var opts = r.opts || [];
    o.set(st, done ? '1' : '2');
    subs.forEach(function (x) {
      var on = typeof x[1] === 'function' ? x[1](opts) : opts.indexOf(x[1]) >= 0;
      o.set(x[0], done ? (on ? '1' : (noVal || '0')) : EMPTY);
    });
    if (reason) {
      if (done) o.set(reason, EMPTY);
      else if (!s(r.note)) o.err(reason, '未執行但沒有填寫說明');
      else if (s(r.note).length > 150) o.err(reason, '說明超過 150 字');
      else o.set(reason, s(r.note));
    }
    return { r: r, done: done, opts: opts, f: r.fields || {} };
  }
  function has(opts, list) { return list.some(function (x) { return opts.indexOf(x) >= 0; }); }
  function itemLabel(id) {
    var L = window.ERAS_CARE_LIST || [];
    for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i].phase + ' ' + L[i].label;
    return id;
  }

  /* 共用基本資料（ID、姓名、生日） */
  function head(o, c) {
    var p = c.prof, id = s(p.nid).toUpperCase();
    if (!id) o.err('ID', '未填身分證號（病人手術資料 › 健保 QRS 申報欄位）');
    else if (id.length > 10) o.err('ID', '超過 10 碼');
    else if (idCheck(id) === false) o.err('ID', '身分證／居留證號檢查碼不符，請核對');
    else if (idCheck(id) === null) o.warn('ID', '不是本國身分證或居留證格式；若為護照號碼請忽略');
    o.set('ID', id || EMPTY);
    var nm = s(c.name);
    if (!nm) o.err('NAME', '未填姓名'); else if (nm.length > 20) o.err('NAME', '超過 20 字');
    o.set('NAME', nm || EMPTY);
    o.need('BIRTHDAY', d8(p.dob), '未填出生年月日');
  }

  /* ───────── 治療階段 ───────── */
  var T_LABEL = {
    ID: '身份證號', NAME: '姓名', BIRTHDAY: '生日', D001: '出院日期', D002: '個案性別', D003: '術式名稱', D004: '側性', D005: '決定手術門診日期',
    D006: '住院日期', D007: '手術日期', D008: 'ASA 麻醉風險等級', D009: '查爾森共病指數(CCI)', D010: '自費金額',
    D011: '醫師說明 ERAS 療程及手術風險評估', D014: '醫師說明-未執行原因', D015: '麻醉師術前訪視', D019: '麻醉師訪視-未執行原因',
    D020: '個管師教育說明', D021: '個管師收案時間', D022: '個管師教育-未執行原因', D023: '營養師術前衛教', D024: '身高', D025: '體重', D026: 'BMI', D027: 'Albumin',
    D028: '營養師衛教-未執行原因', D029: '物治師術前諮詢', D032: '物治師諮詢-未執行原因', D033: '術前檢驗', D040: '術前檢驗-未執行原因',
    D041: '術前心肺功能評估', D044: '心肺評估-未執行原因', D045: '藥物諮詢', D050: '藥物諮詢-未執行原因', D051: '戒菸諮詢', D056: '戒菸諮詢-未執行原因',
    D057: '戒酒諮詢', D061: '戒酒諮詢-未執行原因', D062: '術前貧血評估', D063: '血紅素值', D068: '貧血處置-其它說明', D069: '貧血評估-未執行原因',
    D070: '術前沐浴', D073: '術前沐浴-未執行原因', D074: '術前避免使用 BZDs', D075: '避免 BZDs-未執行原因', D076: '體液電解質治療', D078: '體液電解質-未執行原因',
    D079: '護理照護', D083: '護理照護-未執行原因', D084: '術前禁食', D085: '最後進食時間', D086: '術前禁食-未執行原因', D087: '術前預防性抗生素',
    D089: '預防抗生素-未執行原因', D090: '術前止痛', D095: '術前止痛-未執行原因', D096: '術前 PONV 風險評估', D097: '術前 PONV-未執行原因',
    D098: '手術開始時間-執行狀態', D099: '手術開始時間', D101: '手術結束時間-執行狀態', D102: '手術結束時間', D104: '麻醉止痛', D110: '麻醉止痛-未執行原因',
    D111: '術中 PONV 預防', D115: '術中 PONV-未執行原因', D116: '保溫措施', D121: '保溫措施-未執行原因', D122: '輸液控制', D127: '輸液控制-未執行原因',
    D128: '避免使用 BZDs（術中）', D129: '避免使用 BZDs-未執行原因', D130: '失血預防', D132: '失血預防-未執行原因', D133: '術後藥物止痛', D138: '藥物止痛-未執行原因',
    D139: '暈吐評估', D142: '暈吐評估-未執行原因', D143: '疼痛指數評估', D148: '疼痛指數評估-未執行原因', D149: '拔除尿管評估', D152: '拔除尿管時間',
    D153: '拔除尿管-未放置／未評估原因', D154: '拔除引流管評估', D156: '最後拔除引流管時間', D157: '拔除引流管-未放置／未執行原因', D158: '減少術後輸液',
    D160: '減少術後輸液-未執行原因', D161: '物理治療介入', D164: '物理治療師評估時間', D165: '物理治療-未執行原因', D166: '營養照護', D168: '營養師評估時間',
    D169: '術後最早進食時間', D170: '營養照護-未執行原因', D171: '術後 24H 離床活動', D174: '術後第一次離床時間', D175: '術後第一次離床疼痛指數',
    D176: '離床活動-未執行原因', D177: '血栓預防', D181: '血栓預防-未執行原因', D182: '傷口護理衛教', D183: '傷口護理-未執行原因', D184: '疼痛控制分數',
    D185: '安排返診', D186: '返診日期', D187: '安排返診-未執行原因', D188: '病人滿意度', D189: '病人滿意度-未執行原因', D190: '住院天數統計',
    D191: '本次住院天數', D192: '住院天數-未執行原因', D193: '術後併發症紀錄', D194: '是否有併發症', D203: '併發症狀說明', D204: '併發症程度',
    D205: '併發症紀錄-未執行原因'
  };
  var T_KEYS = ['ID', 'NAME', 'BIRTHDAY'];
  /* D206～D217：健保署範例檔有、格式說明（1151110）與操作手冊都沒有定義。coco 2026-12-23 決定要輸出；
     因意義不明，不照抄範例的 1／0，一律輸出空字串，匯出畫面提示需人工確認。 */
  var UNDEF = []; for (var u = 206; u <= 217; u++) UNDEF.push('D' + u);
  for (var i = 1; i <= 217; i++) { var k = 'D' + ('00' + i).slice(-3); if (k === 'D048') T_KEYS.push('D048-1'); T_KEYS.push(k); }

  function treatment(c) {
    var o = new Out({ label: function (k) { return T_LABEL[k] || ''; } }), p = c.prof, L = c.last;
    head(o, c);
    o.need('D001', d8(p.dcDate), '未填出院日期');
    o.need('D002', { '男': '1', '女': '2' }[p.sex], '未填性別');
    o.set('D003', 'TKR');
    o.need('D004', SIDE[p.side], '未填手術側');
    o.need('D005', d8(c.clinicDate), '沒有門診日期');
    if (c.clinicDate && !c.clinicConfirmed) o.warn('D005', '門診日期尚未確認（觀看紀錄 › 病人明細），請確認是「決定手術」的門診日期');
    o.need('D006', d8(p.admDate), '未填入院日期');
    o.need('D007', d8(p.surgDate), '未填手術日期');
    var asa = s(p.asa) || ROMAN[s(((L.op11 || {}).fields || {}).asa)] || '';
    o.need('D008', /^[1-6]$/.test(asa) ? asa : '', '未填 ASA');
    var cci = s(p.cci);
    if (cci === '') o.err('D009', '未填 CCI'); else if (!/^\d{1,3}$/.test(cci) || +cci > 100) o.err('D009', '需為 0～100 整數'); else o.set('D009', cci);
    var pay = s(p.selfPay);
    if (pay === '') o.err('D010', '未填自費金額（沒有自費請填 0）'); else if (!/^\d{1,10}$/.test(pay)) o.err('D010', '需為整數'); else o.set('D010', pay);

    group(o, L, 'op1', 'D011', [['D012', '說明解釋'], ['D013', '手術風險評估']], 'D014');
    group(o, L, 'op11', 'D015', [['D016', '麻醉風險評估'], ['D017', '術前 PONV 評估'], ['D018', '多模止痛計畫']], 'D019');
    var g = group(o, L, 'op2', 'D020', [], 'D022');
    o.set('D021', EMPTY); if (g && g.done) o.need('D021', dt13(g.r.execAt), '沒有執行時間');
    g = group(o, L, 'op6', 'D023', [], 'D028');
    ['D024', 'D025', 'D026', 'D027'].forEach(function (k) { o.set(k, EMPTY); });
    if (g && g.done) {
      var h = g.f.h, w = g.f.w, bmi = g.f.bmi || (h && w ? (w / Math.pow(h / 100, 2)).toFixed(2) : '');
      o.need('D024', num1(h), '營養諮詢已執行，未填身高'); o.need('D025', num1(w), '營養諮詢已執行，未填體重');
      o.need('D026', s(bmi), '營養諮詢已執行，未填 BMI'); o.need('D027', num1(g.f.alb), '營養諮詢已執行，未填 Albumin');
    }
    group(o, L, 'op5', 'D029', [['D030', '術前物理治療諮詢衛教'], ['D031', '術前物理治療介入']], 'D032');
    var OLD_LAB = 'CBC、BCS、PT、PTT、Albumin、HbA1C';
    g = group(o, L, 'op4', 'D033', ['CBC', 'BCS', 'PT', 'PTT', 'Albumin', 'HbA1C'].map(function (t, i) {
      return ['D0' + (34 + i), function (op) { return op.indexOf(t) >= 0 || op.indexOf(OLD_LAB) >= 0; }]; }), 'D040', LAB_NO);
    if (g && g.done && g.opts.indexOf(OLD_LAB) >= 0) o.warn('D034', '舊版紀錄勾的是「' + OLD_LAB + '」合併一格，已視為六項都有做；如有未做的項目請重新勾選儲存');
    group(o, L, 'op3', 'D041', [['D042', 'CxR'], ['D043', 'EKG']], 'D044');
    group(o, L, 'op7', 'D045', [['D046', '無長期用藥'], ['D047', '用藥諮詢衛教'], ['D048-1', '用藥評估'],
      ['D048', '糖尿病用藥評估（GLP-1、SGLT-2 等）'], ['D049', '抗凝血用藥評估']], 'D050');
    g = group(o, L, 'op8', 'D051', [['D053', '戒菸諮詢衛教'], ['D054', '行為介入治療'], ['D055', '尼古丁替代']], 'D056');
    o.set('D052', g && g.done ? (g.opts.indexOf('無抽菸') >= 0 ? '0' : '1') : EMPTY);
    g = group(o, L, 'op9', 'D057', [['D059', '戒酒諮詢衛教'], ['D060', '轉介身心科']], 'D061');
    o.set('D058', g && g.done ? (g.opts.indexOf('無酗酒') >= 0 ? '0' : '1') : EMPTY);

    g = group(o, L, 'ad1', 'D062', [['D064', '無需處置'], ['D065', '補充鐵劑'], ['D066', '轉介專科'], ['D067', '處置（血品）']], 'D069');
    o.set('D063', EMPTY); o.set('D068', EMPTY);
    if (g && g.done) {
      o.need('D063', num1(g.f.hb || (((L.op10 || {}).fields) || {}).hb), '貧血評估已執行，未填 Hb 值');
      if (!has(g.opts, ['無需處置', '補充鐵劑', '轉介專科', '處置（血品）'])) o.err('D064', '未勾選貧血處置（無需處置／補充鐵劑／轉介專科／處置（血品））');
      if (g.opts.indexOf('處置（血品）') >= 0) o.set('D068', ('血品' + (s(g.f.tx) ? '：' + s(g.f.tx) : '')).slice(0, 150));
    }
    g = group(o, L, 'ad2', 'D070', [['D071', '使用肥皂'], ['D072', '使用抗菌劑']], 'D073');
    group(o, L, 'ad3', 'D074', [], 'D075');
    group(o, L, 'ad4', 'D076', [['D077', '避免常規術前輸液']], 'D078');
    group(o, L, 'ad5', 'D079', [['D080', '入院護理衛教'], ['D081', '術前護理衛教'], ['D082', '關懷陪伴']], 'D083');
    g = group(o, L, 'sd1', 'D084', [], 'D086');
    o.set('D085', EMPTY); if (g && g.done) o.need('D085', dt13(g.f.lastMeal), '術前禁食已執行，未填最後進食時間');
    group(o, L, 'sd2', 'D087', [['D088', '劃刀前 60 分鐘內投予']], 'D089');
    group(o, L, 'sd3', 'D090', [['D091', '止痛口服藥'], ['D092', '止痛針劑'], ['D093', '施打神經阻斷'], ['D094', '施打 Epidural']], 'D095');
    group(o, L, 'sd4', 'D096', [], 'D097');
    [['D098', 'D099', 'D100', p.opStart, '手術開始時間'], ['D101', 'D102', 'D103', p.opEnd, '手術結束時間']].forEach(function (x) {
      var v = dt13(x[3]); o.set(x[0], v ? '1' : EMPTY); o.set(x[2], EMPTY);
      if (v) o.set(x[1], v); else { o.set(x[1], EMPTY); o.err(x[1], '未填' + x[4] + '（病人手術資料 › 健保 QRS 申報欄位）'); }
    });
    if (p.opStart && p.opEnd && dt13(p.opEnd) <= dt13(p.opStart)) o.err('D102', '手術結束時間早於或等於開始時間');
    group(o, L, 'io1', 'D104', [['D105', '止痛針劑'], ['D106', 'nerve block'], ['D107', 'PCEA'], ['D108', 'PCA'], ['D109', 'LIA']], 'D110');
    group(o, L, 'io2', 'D111', [['D112', '至少 2 類具實證效果止吐藥'], ['D113', 'TIVA'], ['D114', '未給予長效型鴉片藥']], 'D115');
    group(o, L, 'io3', 'D116', [['D117', '體溫量測'], ['D118', '主動保溫'], ['D119', '術前預保溫'], ['D120', '輸血加溫器']], 'D121');
    group(o, L, 'io4', 'D122', [['D123', '避免過度輸液'], ['D124', 'Balanced crystalloids 優於 0.9% normal saline'],
      ['D125', '因低血管張力造成低血壓，使用 vasopressors'], ['D126', 'Limited amount of fluid']], 'D127');
    group(o, L, 'io5', 'D128', [], 'D129');
    group(o, L, 'io6', 'D130', [['D131', '術中 Tranexamic acid 使用']], 'D132');
    group(o, L, 'po1', 'D133', [['D134', '口服止痛藥'], ['D135', 'PCEA'], ['D136', 'PCA'], ['D137', 'nerve block']], 'D138');
    group(o, L, 'po2', 'D139', [['D140', 'OP Day'], ['D141', 'POD1']], 'D142');
    group(o, L, 'po3', 'D143', [['D144', 'OP Day'], ['D145', 'POD1'], ['D146', 'POD2'], ['D147', 'POD3']], 'D148');
    /* 尿管、引流管：未放置 → 執行狀態填 0、原因欄寫未放置（格式說明 D153／D157 的寫法，待確認） */
    [['po4', 'D149', [['D150', '預立 order'], ['D151', '術後該術式手術醫師每日評估拔除尿管時機']], 'D152', 'D153', '尿管'],
     ['po5', 'D154', [['D155', '術後該術式手術醫師每日評估拔除引流管時機']], 'D156', 'D157', '引流管']].forEach(function (x) {
      var r = L[x[0]];
      if (r && r.status === 'done' && (r.opts || []).indexOf('未放置') >= 0) {
        o.set(x[1], '0'); x[2].forEach(function (y) { o.set(y[0], EMPTY); }); o.set(x[3], EMPTY);
        o.set(x[4], ('未放置' + x[5] + (s(r.note) ? '；' + s(r.note) : '')).slice(0, 150));
        return;
      }
      var gg = group(o, L, x[0], x[1], x[2], x[4]);
      o.set(x[3], EMPTY);
      if (gg && gg.done) o.need(x[3], dt13(gg.f.rm), '已執行，未填拔除' + x[5] + '時間');
    });
    group(o, L, 'po6', 'D158', [['D159', '可以喝水則不給常規點滴']], 'D160');
    g = group(o, L, 'po7', 'D161', [['D162', '物理治療師術後訪視'], ['D163', '協助下床']], 'D165');
    o.set('D164', g && g.done ? dt13(g.r.execAt) || EMPTY : EMPTY);
    g = group(o, L, 'po8', 'D166', [], 'D170');
    ['D167', 'D168', 'D169'].forEach(function (k) { o.set(k, EMPTY); });
    if (g && g.done) {
      var inv = g.opts.indexOf('術後營養師評估及介入') >= 0;
      o.set('D167', inv ? '1' : '0');
      if (inv) o.need('D168', dt13(g.r.execAt), '沒有營養師評估時間');
      o.need('D169', dt13(g.f.eat), '營養照護已執行，未填術後最早進食時間');
    }
    g = group(o, L, 'po9', 'D171', [['D172', '床邊站立'], ['D173', '下床走動']], 'D176');
    o.set('D174', EMPTY); o.set('D175', EMPTY);
    if (g && g.done) {
      o.need('D174', dt13(g.f.first), '離床活動已執行，未填第一次離床時間');
      o.need('D175', /^(10|\d)$/.test(s(g.f.pain)) ? s(g.f.pain) : '', '離床活動已執行，未填第一次離床疼痛指數（0～10）');
    }
    group(o, L, 'po10', 'D177', [['D178', '及早下床活動'], ['D179', '抗血栓藥物'], ['D180', '機械式預防措施']], 'D181');
    group(o, L, 'dc1', 'D182', [], 'D183');
    var dc2 = L.dc2, pn = dc2 && s((dc2.fields || {}).pain);
    if (!dc2) o.err('D184', '尚未紀錄（App 項目 ' + itemLabel('dc2') + '）');
    else if (pn !== '') o.set('D184', +pn <= 3 ? '0' : '1');
    else if (dc2.status === 'done' && (dc2.opts || []).indexOf('疼痛指數≤3 分') >= 0) o.set('D184', '0');
    else o.err('D184', '出院當天疼痛控制「未達成」但沒有疼痛分數，無法判斷是否 4 分以上，請填出院當天疼痛指數');
    g = group(o, L, 'dc3', 'D185', [], 'D187');
    o.set('D186', EMPTY); if (g && g.done) o.need('D186', d8(g.f.date), '已安排返診，未填返診日期');
    group(o, L, 'dc4', 'D188', [], 'D189');
    g = group(o, L, 'dc5', 'D190', [], 'D192');
    o.set('D191', EMPTY);
    if (g && g.done) {
      var los = s(g.f.los);
      if (los === '' && p.admDate && p.dcDate) {
        los = String(Math.round((new Date(p.dcDate) - new Date(p.admDate)) / 864e5));
        o.warn('D191', '住院天數未填，依入院／出院日期推算為 ' + los + ' 天（出院日－入院日），請確認院內計算方式');
      }
      if (los === '') o.err('D191', '住院天數未填'); else if (!/^\d+$/.test(los) || +los > 100) o.err('D191', '需為 0～100'); else o.set('D191', los);
    }
    UNDEF.forEach(function (k) { o.set(k, ''); });
    cx(o, L, 'dc6', 'D193', 'D194', ['D195', 'D196', 'D197', 'D198', 'D199', 'D200', 'D201', 'D202'], 'D203', 'D204', 'D205', '住院中術後併發症', '無住院中併發症');
    var out = {}; T_KEYS.forEach(function (k) { out[k] = o.d[k] == null ? EMPTY : o.d[k]; });
    return { data: out, errs: o.errs, warns: o.warns };
  }

  /* 併發症群組（治療階段 dc6 與術後追蹤 fu2 共用） */
  function cx(o, L, id, st, any, cats, desc, grade, reason, posOpt, negOpt, yesNo, noVal) {
    var g = group(o, L, id, st, [], reason);
    [any, desc, grade].concat(cats).forEach(function (k) { if (k) o.set(k, EMPTY); });
    if (!g || !g.done) return;
    var catOn = CX.map(function (c) { return g.opts.indexOf(c) >= 0; });
    var pos = g.opts.indexOf(posOpt) >= 0 || catOn.some(Boolean), neg = g.opts.indexOf(negOpt) >= 0;
    if (pos && neg) { o.err(any, '同時勾了「' + negOpt + '」和併發症，請更正'); return; }
    if (!pos && !neg) { o.err(any, '未勾選有無併發症'); return; }
    o.set(any, pos ? (yesNo || '1') : (noVal || '0'));
    cats.forEach(function (k, i) { o.set(k, pos ? (catOn[i] ? '1' : '0') : '0'); });
    if (!pos) return;
    if (!catOn.some(Boolean)) o.err(cats[0], '有併發症但未勾選類別（呼吸、感染、心血管…）');
    var gi = CD.indexOf(s(g.f.grade));
    if (gi < 0) o.err(grade, '有併發症但未選併發症程度（Clavien-Dindo）'); else o.set(grade, String(gi + 1));
    if (s(g.f.cx)) o.set(desc, s(g.f.cx).slice(0, 150));
    else if (catOn[catOn.length - 1]) o.err(desc, '勾了「其他併發症」，請填症狀說明');
  }

  /* ───────── 術後追蹤 ───────── */
  var R_LABEL = { ID: '身份證號', NAME: '姓名', BIRTHDAY: '生日', D001: '出院日期', D002: '術後門診追蹤 2 次', D003: '第一次返診日期', D004: '第二次返診日期',
    D005: '門診追蹤-未執行原因', D006: '出院 30 天內併發症紀錄', D007: '術後併發症', D016: '術後併發症症狀', D017: '術後併發症程度', D018: '是否再次入院',
    D019: '再次入院日期', D020: '再次入院診斷', D021: '未執行原因', D022: '個管師最後聯絡病人', D023: '聯絡病人時間', D024: '個管師尚未聯絡病人之原因' };
  var R_KEYS = ['ID', 'NAME', 'BIRTHDAY'];
  for (var j = 1; j <= 24; j++) { var q = 'D' + ('00' + j).slice(-3); R_KEYS.push(q); if (q === 'D018') R_KEYS.push('D018-1', 'D018-2', 'D018-3'); }

  function trace(c) {
    var o = new Out({ label: function (k) { return R_LABEL[k] || ''; } }), p = c.prof, L = c.last;
    head(o, c);
    o.need('D001', d8(p.dcDate), '未填出院日期');
    var g = group(o, L, 'fu1', 'D002', [], 'D005');
    o.set('D003', EMPTY); o.set('D004', EMPTY);
    if (g && g.done) { o.need('D003', d8(g.f.d1), '未填第一次返診日期'); o.need('D004', d8(g.f.d2), '未填第二次返診日期'); }
    var reasons = [];
    cx(o, L, 'fu2', 'D006', 'D007', ['D008', 'D009', 'D010', 'D011', 'D012', 'D013', 'D014', 'D015'], 'D016', 'D017', null,
      '出院 30 天內術後併發症', '無出院 30 天內併發症', '1', '2');
    if (L.fu2 && L.fu2.status !== 'done') { if (s(L.fu2.note)) reasons.push('併發症紀錄：' + s(L.fu2.note)); else o.err('D021', '併發症紀錄未執行但沒有填寫說明'); }
    var r = L.fu3, ro = (r && r.opts) || [];
    ['D018-1', 'D018-2', 'D018-3', 'D019', 'D020'].forEach(function (k) { o.set(k, EMPTY); });
    if (!r) o.err('D018', '尚未紀錄（App 項目 ' + itemLabel('fu3') + '）');
    else if (r.status !== 'done') { o.err('D018', '再次入院未確認（App 紀錄為未執行），格式規定此欄必填 1 或 0'); if (s(r.note)) reasons.push('再次入院：' + s(r.note)); }
    else {
      var pos = ro.indexOf('30 天再次入院') >= 0, neg = ro.indexOf('無 30 天再次入院') >= 0;
      if (pos === neg) o.err('D018', pos ? '同時勾了有、無再次入院' : '未勾選有無再次入院');
      else {
        o.set('D018', pos ? '1' : '0');
        [['D018-1', '經門診入院'], ['D018-2', '因再次手術入院'], ['D018-3', '經急診入院']].forEach(function (x) { o.set(x[0], pos ? (ro.indexOf(x[1]) >= 0 ? '1' : '0') : '0'); });
        if (pos) {
          if (s(r.recordedAt).slice(0, 10) < SCHEMA_DATE) o.err('D018-1', '此紀錄儲存於「再次入院途徑」新增之前，請重新確認後再儲存一次');
          else if (!has(ro, ['經門診入院', '因再次手術入院', '經急診入院'])) o.err('D018-1', '有再次入院但未勾選途徑（門診／急診／再次手術）');
          o.need('D019', d8((r.fields || {}).date), '有再次入院，未填日期'); o.need('D020', s((r.fields || {}).dx).slice(0, 150), '有再次入院，未填診斷');
        }
      }
    }
    o.set('D021', reasons.length ? reasons.join('；').slice(0, 150) : EMPTY);
    var lc = dt13(p.lastContact);
    o.set('D023', lc || EMPTY); o.set('D024', EMPTY);
    if (lc) o.set('D022', '1');
    else if (s(p.noContact)) { o.set('D022', '2'); o.set('D024', s(p.noContact).slice(0, 150)); }
    else { o.set('D022', EMPTY); o.err('D023', '未填個管師最後聯絡病人時間（或尚未聯絡原因）'); }
    var out = {}; R_KEYS.forEach(function (k) { out[k] = o.d[k] == null ? EMPTY : o.d[k]; });
    return { data: out, errs: o.errs, warns: o.warns };
  }

  /* ───────── 匯出視窗 ───────── */
  var LS_HOSP = 'eras_qrs_hospid', LS_SEQ = 'eras_qrs_seq';
  function rocMonth(d) { d = d || new Date(); return ('00' + (d.getFullYear() - 1911)).slice(-3) + ('0' + (d.getMonth() + 1)).slice(-2); }
  function get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function el(tag, attrs, text) { var e = document.createElement(tag); for (var a in attrs || {}) e.setAttribute(a, attrs[a]); if (text != null) e.textContent = text; return e; }
  function download(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  /* opts：{ mrns: [...], ctxOf: function(mrn) → { mrn, name, prof, last, clinicDate, clinicConfirmed }, kind: 'tkr'|'trace' } */
  function open(opts) {
    var old = document.getElementById('qrsDlg'); if (old) old.remove();
    var kind = opts.kind || 'tkr';
    var wrap = el('div', { id: 'qrsDlg', class: 'qrs-overlay', role: 'dialog', 'aria-modal': 'true' });
    var box = el('div', { class: 'qrs-box' }); wrap.appendChild(box);
    document.body.appendChild(wrap);
    function render() {
      box.innerHTML = '';
      box.appendChild(el('h3', null, '健保署 QRS 申報檔（JSON 批次上傳）'));
      var tabs = el('div', { class: 'qrs-tabs' });
      [['tkr', '治療階段（TKR）'], ['trace', '術後追蹤（TKR_TRACE）']].forEach(function (x) {
        var b = el('button', { type: 'button', class: 'btn' + (kind === x[0] ? '' : ' ghost') }, x[1]);
        b.addEventListener('click', function () { kind = x[0]; render(); });
        tabs.appendChild(b);
      });
      box.appendChild(tabs);
      var form = el('div', { class: 'qrs-form' });
      function fld(label, input) { var l = el('label', null, label); l.appendChild(input); form.appendChild(l); return input; }
      var hosp = fld('醫事機構代號（10 碼）', el('input', { type: 'text', maxlength: '10', value: get(LS_HOSP) || (window.ERAS_CONFIG || {}).nhiHospId || '', placeholder: '10 碼' }));
      var mon = fld('上傳月份（民國年月 YYYMM）', el('input', { type: 'text', maxlength: '5', value: rocMonth() }));
      var seq = fld('流水號', el('input', { type: 'text', maxlength: '3', value: '001' }));
      box.appendChild(form);

      var rows = opts.mrns.map(function (m) { var c = opts.ctxOf(m); var r = (kind === 'tkr' ? treatment : trace)(c); r.mrn = m; r.name = c.name; return r; });
      var ok = rows.filter(function (r) { return !r.errs.length; }), bad = rows.filter(function (r) { return r.errs.length; });
      var sum = el('p', { class: 'qrs-sum' }, '共 ' + rows.length + ' 位：可匯出 ' + ok.length + ' 位，有缺漏 ' + bad.length + ' 位（有缺漏的病人不會放進檔案，補齊後再匯出）。');
      box.appendChild(sum);
      var nm = el('p', { class: 'hint' }); box.appendChild(nm);
      if (kind === 'tkr') box.appendChild(el('p', { class: 'qrs-undef' }, '⚠ D206～D217 共 12 欄：健保署範例檔有、格式說明沒有定義，目前一律輸出空白（""），' +
        '未填任何執行紀錄。上傳前請向健保署確認這 12 欄的意義，必要時在 VPN 上人工補填。'));
      var msg = el('p', { class: 'err' }); box.appendChild(msg);
      function fname() { return (kind === 'tkr' ? 'TKR_' : 'TKR_TRACE_') + hosp.value.trim() + '_' + mon.value.trim() + '_' + seq.value.trim() + '.json'; }
      function upd() { nm.textContent = '檔名：' + fname(); }
      [hosp, mon, seq].forEach(function (i) { i.addEventListener('input', upd); }); upd();

      var acts = el('div', { class: 'qrs-acts' });
      var bJ = el('button', { type: 'button', class: 'btn' }, '下載 JSON（' + ok.length + ' 位）');
      bJ.disabled = !ok.length;
      bJ.addEventListener('click', function () {
        msg.textContent = '';
        var h = hosp.value.trim();
        if (!/^[A-Za-z0-9]{10}$/.test(h)) { msg.textContent = '醫事機構代號需為 10 碼英數字。'; return; }
        if (!/^\d{5}$/.test(mon.value.trim())) { msg.textContent = '上傳月份請填民國年月 5 碼，例如 11512。'; return; }
        if (!/^\d{3}$/.test(seq.value.trim())) { msg.textContent = '流水號請填 3 碼數字，例如 001。'; return; }
        put(LS_HOSP, h);
        var obj = { HOSPID: h, CASE: ok.map(function (r) { return r.data; }) };
        download(fname(), JSON.stringify(obj, null, 2), 'application/json;charset=utf-8');
        put(LS_SEQ, kind + ':' + mon.value.trim() + ':' + seq.value.trim());
      });
      var bC = el('button', { type: 'button', class: 'btn ghost' }, '下載缺漏與提醒清單（Excel）');
      bC.addEventListener('click', function () {
        var out = [['病歷號', '姓名', '類別', '欄位', '欄位名稱', '問題']];
        rows.forEach(function (r) {
          r.errs.forEach(function (e) { out.push([r.mrn, r.name, '缺漏（不匯出）', e.code, e.label, e.msg]); });
          r.warns.forEach(function (e) { out.push([r.mrn, r.name, '提醒（仍匯出）', e.code, e.label, e.msg]); });
        });
        var csv = '\ufeff' + out.map(function (x) { return x.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
        download('QRS_' + (kind === 'tkr' ? 'TKR' : 'TKR_TRACE') + '_缺漏清單_' + new Date().toISOString().slice(0, 10) + '.csv', csv, 'text/csv;charset=utf-8');
      });
      var bX = el('button', { type: 'button', class: 'btn ghost' }, '關閉');
      bX.addEventListener('click', function () { wrap.remove(); });
      acts.appendChild(bJ); acts.appendChild(bC); acts.appendChild(bX);
      box.appendChild(acts);
      var last = get(LS_SEQ); if (last) box.appendChild(el('p', { class: 'hint' }, '上次下載：' + last.replace('tkr', '治療階段').replace('trace', '術後追蹤').replace(/:/g, '｜') + '（同月份再上傳請把流水號加 1）'));

      var list = el('div', { class: 'qrs-list' });
      rows.forEach(function (r) {
        if (!r.errs.length && !r.warns.length) return;
        var d = el('details', r.errs.length && rows.length <= 3 ? { open: '' } : null);
        d.appendChild(el('summary', null, r.mrn + ' ' + (r.name || '') + '：' + (r.errs.length ? '缺漏 ' + r.errs.length + ' 項' : '可匯出') + (r.warns.length ? '，提醒 ' + r.warns.length + ' 項' : '')));
        var ul = el('ul');
        r.errs.forEach(function (e) { ul.appendChild(el('li', { class: 'qrs-e' }, e.code + ' ' + e.label + '：' + e.msg)); });
        r.warns.forEach(function (e) { ul.appendChild(el('li', { class: 'qrs-w' }, '（提醒）' + e.code + ' ' + e.label + '：' + e.msg)); });
        d.appendChild(ul); list.appendChild(d);
      });
      box.appendChild(list);
      box.appendChild(el('p', { class: 'hint' }, '依健保署 UploadFormat_1151110 格式說明產出。檔案含身分證號等個資，請直接上傳健保 VPN，勿以通訊軟體或電子郵件傳送，上傳後請刪除下載檔。'));
    }
    render();
    wrap.addEventListener('click', function (e) { if (e.target === wrap) wrap.remove(); });
  }

  window.ERAS_QRS = { treatment: treatment, trace: trace, open: open, T_KEYS: T_KEYS, R_KEYS: R_KEYS, idCheck: idCheck, rocMonth: rocMonth };
})();
