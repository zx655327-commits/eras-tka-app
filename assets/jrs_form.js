/*
 * 主責醫院繳交格式：關節置換 ERAS 個案照護執行項目清單（依 KCGMH-JRS11 範本版面）
 *
 * 範本 45 項、7 階段。版面：三欄（項目／已執行／未執行或未達成），
 * 已執行欄以 ■（有勾）□（未勾）呈現，每階段末列「可完成項目數」，最後為 ERAS 執行率。
 * 計分方式照範本：該項至少勾一格才算已完成；免評（無長期用藥、無抽菸、無酗酒）、
 * 未放置管路、無併發症等只寫在說明欄，不算完成。執行率＝已完成項目數 ÷ 45。
 *
 * 每列 boxes：t＝範本勾選文字；from＝App 對應的勾選項（任一勾選即打勾）；
 * fmt＝把 App 填寫的數值帶入文字。範本有、App 尚未記錄的勾選格 from 為空，永遠顯示 □。
 * exempt：App 的勾選項 → 範本說明欄文字（不打勾、不計完成）。
 * extra：App 有、範本沒有的勾選項，有勾才附在已執行欄最後（■），一併計入完成。
 */
(function () {
  function B(t, from, fmt) { return { t: t, from: from || [], fmt: fmt }; }
  function R(id, label, boxes, o) { o = o || {}; return { id: id, label: label, boxes: boxes, exempt: o.exempt || {}, extra: o.extra || [] }; }
  function v(x) { return x == null ? '' : String(x); }
  function blank(x, w) { x = v(x); return x ? x : new Array((w || 8) + 1).join(' '); }
  var CX = window.ERAS_CX_CATS || [];
  function md(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v(d)); return m ? (+m[2]) + '/' + (+m[3]) : v(d); }

  var PHASES = [
    { name: '門診', color: '#D9E1F3', count: '住院前已完成項目數(寫於右欄)', rows: [
      R('op1', '1.醫師說明術後加速康復療程', [B('說明解釋', ['說明解釋']), B('手術風險評估', ['手術風險評估'])]),
      R('op2', '2.ERAS 個管師教育與諮詢', [B('完成說明流程', ['完成說明流程'])]),
      R('op3', '3.術前心肺功能評估', [B('CxR', ['CxR']), B('EKG', ['EKG'])]),
      R('op4', '4.術前檢驗', [B('CBC、BCS、PT、PTT、Albumin、HbA1C、UA、HIV', ['CBC、BCS、PT、PTT、Albumin、HbA1C', 'CBC', 'BCS', 'PT', 'PTT', 'Albumin', 'HbA1C', 'UA', 'HIV'])]),
      R('op5', '5.復健諮詢', [B('術前物理治療諮詢衛教', ['術前物理治療諮詢衛教']), B('術前物理治療介入', ['術前物理治療介入'])]),
      R('op6', '6.營養諮詢', [B('營養諮詢衛教', ['營養諮詢衛教'], function (f) {
        return '營養諮詢衛教(身高:' + blank(f.h, 4) + '體重:' + blank(f.w, 4) + 'BMI:' + blank(f.bmi, 4) + 'Albumin:' + blank(f.alb, 4) + ')'; })]),
      R('op7', '7.藥物諮詢(無長期用藥免評)', [B('用藥諮詢衛教', ['用藥諮詢衛教']), B('用藥評估', ['用藥評估']),
        B('糖尿病用藥評估', ['糖尿病用藥評估（GLP-1、SGLT-2 等）']), B('抗凝血用藥評估', ['抗凝血用藥評估'])], { exempt: { '無長期用藥': '無' } }),
      R('op8', '8.戒菸諮詢(無抽菸免評)', [B('戒菸諮詢衛教', ['戒菸諮詢衛教'])], { exempt: { '無抽菸': '無' }, extra: ['行為介入治療', '尼古丁替代'] }),
      R('op9', '9.戒酒諮詢(無酗酒免評)', [B('戒酒諮詢衛教', ['戒酒諮詢衛教'])], { exempt: { '無酗酒': '無' }, extra: ['轉介身心科'] }),
      R('op10', '10.術前貧血評估', [B('Hb 檢驗', ['Hb 檢驗'])]),
      R('op11', '11.麻醉醫師術前訪視', [B('麻醉風險評估', ['麻醉風險評估'], function (f) { return '麻醉風險評估(ASA:' + blank(f.asa, 4) + ')'; }),
        B('術前 PONV 評估', ['術前 PONV 評估']), B('多模止痛計畫', ['多模止痛計畫']), B('同意書', [])])
    ] },
    { name: '住院當天', color: '#ECECEC', count: '住院當天可完成項目數(寫於右欄)', rows: [
      R('ad1', '1.術前貧血評估及處置', [B('Hb', ['Hb 檢驗'], function (f) { return 'Hb:' + blank(f.hb, 4) + 'g/dL'; }),
        B('處置', ['處置（血品）', '補充鐵劑', '轉介專科'], function (f) { return '處置:' + blank(f.tx, 10) + '(血品)'; })]),
      R('ad2', '2.術前沐浴', [B('肥皂或含抗菌劑', ['肥皂或含抗菌劑', '使用肥皂', '使用抗菌劑'])]),
      R('ad3', '3.術前避免使用 BZDs', [B('避免常規使用 BZDs', ['避免常規使用 BZDs'])]),
      R('ad4', '4.體液電解質治療', [B('避免常規術前輸液', ['避免常規術前輸液'])]),
      R('ad5', '5.護理照護及術前準備', [B('入院護理衛教', ['入院護理衛教']), B('術前護理衛教', ['術前護理衛教']), B('關懷陪伴', ['關懷陪伴'])])
    ] },
    { name: '手術當天', color: '#FFFFCC', count: '手術當天可完成項目數(寫於右欄)', rows: [
      R('sd1', '1.術前禁食', [B('澄清液體禁食兩小時', ['澄清液體禁食兩小時'])]),
      R('sd2', '2.術前預防性抗生素', [B('劃刀前60分鐘內投予', ['劃刀前 60 分鐘內投予'])]),
      R('sd3', '3.術前止痛', [B('止痛口服藥', ['止痛口服藥']), B('止痛針劑', ['止痛針劑']), B('施打神經阻斷', ['施打神經阻斷']), B('施打 Epidural', ['施打 Epidural'])]),
      R('sd4', '4.術前 PONV', [B('PONV 風險/用藥評估', ['PONV 風險／用藥評估'])])
    ] },
    { name: '手術中', color: '#FFE499', count: '手術中可完成項目數(寫於右欄)', rows: [
      R('io1', '1.麻醉止痛', [B('止痛針劑', ['止痛針劑']), B('PCEA', ['PCEA']), B('PCA', ['PCA']), B('nerve block', ['nerve block']), B('LIA', ['LIA'])]),
      R('io2', '2.術中 PONV', [B('術中預防 PONV', ['至少 2 類具實證效果止吐藥', 'TIVA', '未給予長效型鴉片藥'])]),
      R('io3', '3.術中保溫(體溫維持36度以上)', [B('體溫量測', ['體溫量測']), B('主動保溫', ['主動保溫']), B('術前預保溫', ['術前預保溫']), B('輸血加溫器', ['輸血加溫器'])]),
      R('io4', '4.術中輸液控制', [B('Zero-balance', ['避免過度輸液']), B('Balanced crystalloids 優於 0.9% normal saline', ['Balanced crystalloids 優於 0.9% normal saline']),
        B('低血壓使用 vasopressors、limited amount of fluid 處理', ['因低血管張力造成低血壓，使用 vasopressors', 'Limited amount of fluid'])]),
      R('io5', '5.避免使用 BZDs', [B('避免常規使用 BZDs', ['避免常規使用 BZDs'])]),
      R('io6', '6.手術失血預防', [B('術中 Tranexamic acid 使用', ['術中 Tranexamic acid 使用'])])
    ] },
    { name: '手術後', color: '#A8D08D', count: '手術後可完成項目數(寫於右欄)', rows: [
      R('po1', '1.術後藥物止痛', [B('規則口服 NSAID 止痛', ['口服止痛藥']), B('PCEA', ['PCEA']), B('PCA', ['PCA']), B('nerve block', ['nerve block'])]),
      R('po2', '2.手術後暈吐評估', [B('OPDay', ['OP Day']), B('POD1', ['POD1'])]),
      R('po3', '3.手術後疼痛指數評估', [B('OPDay', ['OP Day']), B('POD1', ['POD1']), B('POD2', ['POD2']), B('POD3', ['POD3'])]),
      R('po4', '4.拔除尿管', [B('預立 order', ['預立 order']), B('術後該術式手術醫師每日評估拔除尿管時機', ['術後該術式手術醫師每日評估拔除尿管時機'])], { exempt: { '未放置': '無尿管' } }),
      R('po5', '5.拔除引流管', [B('術後該術式手術醫師每日評估拔除引流管時機', ['術後該術式手術醫師每日評估拔除引流管時機'])], { exempt: { '未放置': '無引流管' } }),
      R('po6', '6.減少術後過多輸液', [B('可以喝水則不給常規點滴', ['可以喝水則不給常規點滴'])]),
      R('po7', '7.術後物理治療介入', [B('物理治療師術後訪視', ['物理治療師術後訪視']), B('協助下床', ['協助下床'])]),
      R('po8', '8.術後營養照護', [B('術後及早進食', ['術後及早進食']), B('術後營養師評估及介入', ['術後營養師評估及介入'])]),
      R('po9', '9.術後24小時內離床活動', [B('床邊站立', ['床邊站立']), B('下床走動', ['下床走動'])]),
      R('po10', '10.血栓預防', [B('及早下床活動', ['及早下床活動']), B('抗血栓藥物', ['抗血栓藥物']), B('機械式預防措施', ['機械式預防措施'])])
    ] },
    { name: '出院當天', color: '#ECECEC', notHead: '未執行', count: '出院當天可完成項目數(寫於右欄)', rows: [
      R('dc1', '1.出院傷口護理衛教', [B('傷口護理衛教', ['傷口護理衛教'])]),
      R('dc2', '2.疼痛控制', [B('疼痛指數≤3分', ['疼痛指數≤3 分'])]),
      R('dc3', '3.返診時間安排', [B('返診時間', ['返診時間'], function (f) { return '返診時間(日期:' + blank(md(f.date), 6) + ')'; })]),
      R('dc4', '4.出院病人滿意度', [B('滿意度填寫', ['滿意度填寫'])]),
      R('dc5', '5.住院天數統計', [B('住院天數', ['住院天數'], function (f) { return '住院天數：' + blank(f.los, 3); })]),
      R('dc6', '6.住院中術後併發症記錄', [B('已紀錄於工作表', ['住院中術後併發症'].concat(CX)),
        B('術後併發症', ['住院中術後併發症'].concat(CX), function (f) { return '術後併發症：' + v(f.cx); })], { exempt: { '無住院中併發症': '無併發症' } })
    ] },
    { name: '出院追蹤', color: '#FFFF99', count: '出院追蹤可完成項目數(寫於右欄)', rows: [
      R('fu1', '1.術後門診追蹤2次', [B('門診追蹤2次', ['門診追蹤 2 次'], function (f) { return '門診追蹤2次(日期:' + blank(md(f.d1), 5) + '、日期:' + blank(md(f.d2), 5) + ')'; })]),
      R('fu2', '2.出院30天內併發症記錄', [B('已紀錄於工作表', ['出院 30 天內術後併發症'].concat(CX)),
        B('術後併發症', ['出院 30 天內術後併發症'].concat(CX), function (f) { return '術後併發症：' + v(f.cx); })], { exempt: { '無出院 30 天內併發症': '無併發症' } }),
      R('fu3', '3.出院30天內再次入院', [B('無30天再次入院', ['無 30 天再次入院']),
        B('30天再次入院', ['30 天再次入院'], function (f) { return '30天再次入院(日期:' + blank(md(f.date), 6) + '；診斷:' + blank(f.dx, 8) + ')'; })])
    ] }
  ];
  var TOTAL = 0; PHASES.forEach(function (p) { TOTAL += p.rows.length; });

  function esc(s) { return v(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ymd(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v(d)); return m ? m[1] + '/' + m[2] + '/' + m[3] : v(d); }

  /* Word 匯入不一定吃 class 樣式 → 儲存格一律寫 inline style */
  var FONT = "font-family:'標楷體','DFKai-SB','BiauKai','Noto Serif TC',serif;";
  var TDS = 'border:1px solid #000;padding:2pt 3pt;vertical-align:top;font-size:10pt;' + FONT;
  function td(html, st, attr) { return '<td' + (attr ? ' ' + attr : '') + ' style="' + TDS + (st || '') + '">' + html + '</td>'; }
  var GRAY = 'background:#D9D9D9;';

  /* 單一列：回傳 { done, html已執行, 說明 } */
  function rowOut(row, rec) {
    var opts = rec && rec.status === 'done' ? (rec.opts || []) : [], f = (rec && rec.fields) || {};
    var any = false, parts = [], notes = [];
    row.boxes.forEach(function (b) {
      var on = b.from.some(function (o) { return opts.indexOf(o) >= 0; });
      if (on) any = true;
      var t = b.fmt ? b.fmt(on ? f : {}) : b.t;
      parts.push((on ? '■' : '□') + esc(t));
    });
    row.extra.forEach(function (o) { if (opts.indexOf(o) >= 0) { any = true; parts.push('■' + esc(o)); } });
    Object.keys(row.exempt).forEach(function (o) { if (opts.indexOf(o) >= 0) notes.push(row.exempt[o]); });
    if (rec && rec.note) notes.push(rec.note);
    return { done: any, box: parts.join(''), note: notes.join('；') };
  }

  /* info：{ caseNo, dob, sex, clinicDate, nhiCode, admDate, procName, surgDate, dcDate }；last：項目 id → 最新紀錄 */
  function sheet(info, last, cfg) {
    cfg = cfg || {};
    var hosp = cfg.hospName || '', code = cfg.hospCode || '';
    var H1 = 'vertical-align:middle;height:58pt;';
    var head =
      '<tr>' + td('全民健保<br>術後加速康復推廣計畫', H1 + 'text-align:center;') +
      td('關節置換<br>術後加速康復個案照護執行項目清單', H1 + 'text-align:center;font-size:16pt;font-weight:bold;') +
      td(esc(hosp) + '<br>醫院簡碼：' + esc(code), H1) + '</tr>' +
      '<tr>' + td('案件號:' + esc(info.caseNo) + '<br>出生年月日(西元):' + esc(ymd(info.dob)) + '<br>性別:' + esc(info.sex), GRAY) +
      td('門診日期(西元):' + esc(ymd(info.clinicDate)) + ' 手術健保碼:' + esc(info.nhiCode) +
        '<br>入院日期(西元):' + esc(ymd(info.admDate)) + ' 術式名稱:<span style="font-size:7pt">' + esc(info.procName) + '</span>', GRAY) +
      td('手術日期(西元):' + esc(ymd(info.surgDate)) + '<br>出院日期(西元):' + esc(ymd(info.dcDate)), GRAY) + '</tr>';
    var body = '', done = 0;
    PHASES.forEach(function (p) {
      var n = 0;
      body += '<tr>' + td('◎' + esc(p.name), 'text-align:center;text-decoration:underline;background:' + p.color + ';', 'colspan="3"') + '</tr>' +
        '<tr>' + td('項目', GRAY) + td('已執行', GRAY) + td(esc(p.notHead || '未執行/未達成'), GRAY) + '</tr>';
      p.rows.forEach(function (row) {
        var o = rowOut(row, last[row.id]); if (o.done) n++;
        body += '<tr>' + td(esc(row.label)) + td(o.box) + td('說明:' + esc(o.note)) + '</tr>';
      });
      done += n;
      body += '<tr>' + td(esc(p.count), GRAY) + td(String(n), GRAY) + td('') + '</tr>';
    });
    var rate = Math.round(done / TOTAL * 1000) / 10;
    body += '<tr>' + td('◎術後加速康復執行率', 'text-align:center;text-decoration:underline;background:#6FAC46;color:#fff;', 'colspan="3"') + '</tr>' +
      '<tr>' + td(rate + '%（' + done + '/' + TOTAL + '）', 'padding-left:30%;', 'colspan="3"') + '</tr>';
    return { done: done, total: TOTAL, rate: rate,
      html: '<div class="jrs"><p style="font-size:14pt;font-weight:bold;margin:0 0 6pt;' + FONT + '">附件五、全民健保術後加速康復推廣計畫個案照護執行項目清單</p>' +
        '<table border="1" cellspacing="0" cellpadding="3" width="100%" style="width:100%;border-collapse:collapse;table-layout:fixed">' +
        '<colgroup><col width="27%"><col width="49%"><col width="24%"></colgroup><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' };
  }

  var CSS = '*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font-family:"標楷體","DFKai-SB","BiauKai","Noto Serif TC",serif;font-size:10pt;color:#000;margin:0}' +
    '.jrs{page-break-after:always}.jrs:last-child{page-break-after:auto}' +
    '.ttl{font-size:14pt;font-weight:bold;margin:0 0 6pt}' +
    'table{width:100%;border-collapse:collapse;table-layout:fixed}td{border:1px solid #000;padding:2pt 3pt;vertical-align:top;font-size:10pt;word-break:break-word}' +
    'thead{display:table-header-group}tr{page-break-inside:avoid}' +
    'tr.h1 td{vertical-align:middle;height:58pt}td.c{text-align:center}td.big{font-size:16pt;font-weight:bold}' +
    '.g,tr.g td{background:#D9D9D9}.sm{font-size:7pt}' +
    'td.ph{text-align:center;text-decoration:underline}td.rate{background:#6FAC46;color:#fff}td.rv{padding-left:30%}' +
    '.btns{margin:10px}@media print{.btns{display:none}@page{size:A4;margin:12mm 8mm}}';

  window.ERAS_JRS = { PHASES: PHASES, TOTAL: TOTAL, sheet: sheet, CSS: CSS };
})();
