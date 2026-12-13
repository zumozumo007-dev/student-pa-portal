/* Student PA Portal – column schema for the หน้าหลัก sheet (one header row).
   Shared by the web app (window.PA_SCHEMA) and copied into Apps Script (Schema.gs).
   Column letters match the team's existing workbook so the sheet stays familiar.
   type: text | int | money | date | yn | calc (formula, read-only) | sys (system) */
(function (root) {
  var COLUMNS = [
    { col: 'A',  key: 'no',            label: 'NO',                                   group: 'ข้อมูลหลัก', type: 'int' },
    { col: 'B',  key: 'school',        label: 'ชื่อโรงเรียน',                           group: 'ข้อมูลหลัก', type: 'text', required: true },
    { col: 'C',  key: 'coverStart',    label: 'วันที่เริ่มคุ้มครอง',                     group: 'ข้อมูลหลัก', type: 'date' },
    { col: 'D',  key: 'commPaid',      label: 'จ่ายค่าคอม',                             group: 'ข้อมูลหลัก', type: 'text' },
    { col: 'E',  key: 'subAgent',      label: 'ตัวแทนย่อย',                             group: 'ข้อมูลหลัก', type: 'text' },
    { col: 'F',  key: 'sendStatus',    label: 'นำส่งเบี้ยครั้งที่ / สถานะ',               group: 'ข้อมูลหลัก', type: 'text' },
    { col: 'G',  key: 'agreement',     label: 'หนังสือตกลงทำประกัน (Y)',               group: 'เอกสาร', type: 'yn' },
    { col: 'H',  key: 'coverNote',     label: 'Cover Note (Y)',                       group: 'เอกสาร', type: 'yn' },
    { col: 'I',  key: 'stBook',        label: 'นร. (จากสมุด)',                         group: 'จำนวน', type: 'int' },
    { col: 'J',  key: 'tcBook',        label: 'บุคลากร (จากสมุด)',                     group: 'จำนวน', type: 'int' },
    { col: 'K',  key: 'stListIn',      label: 'วันที่ได้รับรายชื่อนักเรียน',             group: 'เอกสาร', type: 'date' },
    { col: 'L',  key: 'stListOut',     label: 'วันที่ส่งรายชื่อนักเรียนเข้าบริษัท',       group: 'เอกสาร', type: 'date' },
    { col: 'M',  key: 'tcListIn',      label: 'วันที่ได้รับรายชื่อบุคลากร',             group: 'เอกสาร', type: 'date' },
    { col: 'N',  key: 'tcListOut',     label: 'วันที่ส่งรายชื่อบุคลากรเข้าบริษัท',       group: 'เอกสาร', type: 'date' },
    { col: 'O',  key: 'st',            label: 'นร. (นับจริง)',                          group: 'จำนวน', type: 'int' },
    { col: 'P',  key: 'tc',            label: 'ครู (นับจริง)',                          group: 'จำนวน', type: 'int' },
    { col: 'Q',  key: 'total',         label: 'จำนวนรวม',                              group: 'จำนวน', type: 'calc', f: '=SUM(O{r}:P{r})' },
    { col: 'R',  key: 'tcFree',        label: 'บุคลากรฟรี 10%',                         group: 'จำนวน', type: 'calc', f: '=ROUNDDOWN(O{r}*10%,0)' },
    { col: 'S',  key: 'tcNeed',        label: 'ครูที่ต้องซื้อเพิ่ม',                     group: 'จำนวน', type: 'calc', f: '=P{r}-R{r}' },
    { col: 'T',  key: 'tcBuy',         label: 'ครูซื้อเพิ่ม (ใช้คำนวณ)',                 group: 'จำนวน', type: 'calc', f: '=IF(S{r}<=0,0,P{r}-R{r})' },
    { col: 'U',  key: 'offerTc',       label: 'ตัวแทน Offer ครูซื้อเพิ่ม',               group: 'จำนวน', type: 'int' },
    { col: 'V',  key: 'planRate',      label: 'เบี้ยแผนบริษัท',                         group: 'เบี้ย', type: 'money' },
    { col: 'W',  key: 'discRate',      label: 'ส่วนลดบริษัท',                           group: 'เบี้ย', type: 'calc', f: '=V{r}-Y{r}' },
    { col: 'X',  key: 'schoolRate',    label: 'เบี้ยเก็บ ร.ร.',                          group: 'เบี้ย', type: 'money' },
    { col: 'Y',  key: 'companyRate',   label: 'เบี้ยส่งบริษัท',                         group: 'เบี้ย', type: 'money' },
    { col: 'Z',  key: 'marginRate',    label: 'ส่วนต่าง',                               group: 'เบี้ย', type: 'calc', f: '=X{r}-Y{r}' },
    { col: 'AA', key: 'hSt',           label: 'สุขภาพ: นร.',                            group: 'สุขภาพ', type: 'int' },
    { col: 'AB', key: 'hTc',           label: 'สุขภาพ: ครู',                            group: 'สุขภาพ', type: 'int' },
    { col: 'AC', key: 'hPlan',         label: 'สุขภาพ: เบี้ยแผนบริษัท',                  group: 'สุขภาพ', type: 'money' },
    { col: 'AD', key: 'hDisc',         label: 'สุขภาพ: ส่วนลดบริษัท',                    group: 'สุขภาพ', type: 'calc', f: '=AC{r}-AF{r}' },
    { col: 'AE', key: 'hSchool',       label: 'สุขภาพ: เบี้ยเก็บ ร.ร.',                   group: 'สุขภาพ', type: 'money' },
    { col: 'AF', key: 'hCompany',      label: 'สุขภาพ: เบี้ยส่งบริษัท',                  group: 'สุขภาพ', type: 'money' },
    { col: 'AG', key: 'hMargin',       label: 'สุขภาพ: ส่วนต่าง',                        group: 'สุขภาพ', type: 'calc', f: '=AE{r}-AF{r}' },
    { col: 'AH', key: 'due',           label: 'ยอดรวมที่ ร.ร. ต้องชำระ',                 group: 'การชำระ', type: 'calc', f: '=((O{r}+T{r}-U{r})*X{r})+(AA{r}+AB{r})*AE{r}' },
    { col: 'AI', key: 'payStatus',     label: 'สถานะการจ่ายเบี้ย',                       group: 'การชำระ', type: 'calc', f: '=IF(AM{r}=0,"จ่ายครบ",IF(AM{r}<0,"จ่ายเกิน","จ่ายไม่ครบ"))' },
    { col: 'AJ', key: 'payChannel',    label: 'ช่องทางการชำระ',                         group: 'การชำระ', type: 'text' },
    { col: 'AK', key: 'payDate',       label: 'วันที่ได้รับเงินเข้าบัญชี',                group: 'การชำระ', type: 'date' },
    { col: 'AL', key: 'paid',          label: 'ยอดเงินที่ได้รับจริง',                     group: 'การชำระ', type: 'money' },
    { col: 'AM', key: 'outstanding',   label: 'ยอดคงค้าง (หลังหักค่าใช้จ่าย)',            group: 'การชำระ', type: 'calc', f: '=AH{r}-(AL{r}+BH{r})' },
    { col: 'AN', key: 'overToEndorse', label: 'เบี้ยจ่ายเกินยกไปสลักหลัง (คน)',           group: 'การชำระ', type: 'int' },
    { col: 'AO', key: 'paidCompany',   label: 'ยอดชำระค่าเบี้ยให้บริษัท',                group: 'รายได้', type: 'money' },
    { col: 'AP', key: 'commission',    label: 'Commission',                           group: 'รายได้', type: 'calc', f: '=AL{r}-AO{r}' },
    { col: 'AQ', key: 'resCoPrev',     label: 'เงินสำรองสะสม บริษัท (ปีก่อน)',            group: 'เงินสำรองจ่าย', type: 'money' },
    { col: 'AR', key: 'resAgPrev',     label: 'เงินสำรองสะสม ตัวแทน (ปีก่อน)',            group: 'เงินสำรองจ่าย', type: 'money' },
    { col: 'AS', key: 'xResCo',        label: 'หัก สำรองจ่ายส่วนของบริษัท',              group: 'ค่าใช้จ่าย', type: 'money' },
    { col: 'AT', key: 'xResAg',        label: 'หัก สำรองจ่ายส่วนของตัวแทน',              group: 'ค่าใช้จ่าย', type: 'money' },
    { col: 'AU', key: 'xClaim',        label: 'หัก เคลมให้โรงเรียน',                     group: 'ค่าใช้จ่าย', type: 'money' },
    { col: 'AV', key: 'xTeacherFee',   label: 'ค่าบริการครู',                           group: 'ค่าใช้จ่าย', type: 'money' },
    { col: 'AW', key: 'xDonate',       label: 'บริจาคให้โรงเรียน',                       group: 'ค่าใช้จ่าย', type: 'money' },
    { col: 'AX', key: 'xSupportPrem',  label: 'อนุเคราะห์ค่าประกันให้โรงเรียน',           group: 'ค่าใช้จ่าย', type: 'money' },
    { col: 'AY', key: 'xMeal',         label: 'เลี้ยงอาหารครู',                          group: 'ค่าใช้จ่าย', type: 'money' },
    { col: 'AZ', key: 'xDirector',     label: 'ให้เงิน ผอ.',                            group: 'ค่าใช้จ่าย', type: 'money' },
    { col: 'BA', key: 'xEvent',        label: 'สนับสนุน ปีใหม่/วันเด็ก/กีฬา',             group: 'ค่าใช้จ่าย', type: 'money' },
    { col: 'BB', key: 'xScholar',      label: 'สนับสนุน ทุนการศึกษา',                    group: 'ค่าใช้จ่าย', type: 'money' },
    { col: 'BC', key: 'xBenefit',      label: 'หัก เงินผลประโยชน์คืนให้โรงเรียน',          group: 'ค่าใช้จ่าย', type: 'money' },
    { col: 'BD', key: 'xTeamComm',     label: 'หัก Commission ให้ทีมตัวแทน 12%',         group: 'ค่าใช้จ่าย', type: 'money' },
    { col: 'BE', key: 'xOtherClaim',   label: 'นำเงินไปจ่ายเคลมให้ ร.ร. อื่น',            group: 'ค่าใช้จ่าย', type: 'money' },
    { col: 'BF', key: 'xOtherReserve', label: 'นำเงินไปสำรองจ่ายให้ ร.ร. อื่น',           group: 'ค่าใช้จ่าย', type: 'money' },
    { col: 'BG', key: 'xPostBank',     label: 'ค่าไปรษณีย์ / ค่าธรรมเนียมธนาคาร',         group: 'ค่าใช้จ่าย', type: 'money' },
    { col: 'BH', key: 'xTotal',        label: 'รวมหักค่าใช้จ่ายทั้งหมด',                  group: 'ค่าใช้จ่าย', type: 'calc', f: '=SUM(AS{r}:BG{r})' },
    { col: 'BI', key: 'id',            label: 'รหัสแถว (ระบบ)',                         group: 'ระบบ', type: 'sys' },
    { col: 'BJ', key: 'updatedBy',     label: 'แก้ไขล่าสุดโดย (ระบบ)',                   group: 'ระบบ', type: 'sys' },
    { col: 'BK', key: 'updatedAt',     label: 'แก้ไขล่าสุดเมื่อ (ระบบ)',                 group: 'ระบบ', type: 'sys' }
  ];

  // Column sets for the view buttons above the table.
  var VIEWS = [
    { id: 'overview', label: 'ภาพรวม',   keys: ['no', 'school', 'sendStatus', 'agreement', 'coverNote', 'st', 'tc', 'schoolRate', 'due', 'paid', 'payStatus'] },
    { id: 'docs',     label: 'เอกสาร',   keys: ['no', 'school', 'agreement', 'coverNote', 'stListIn', 'stListOut', 'tcListIn', 'tcListOut', 'coverStart'] },
    { id: 'premium',  label: 'เบี้ย',     keys: ['no', 'school', 'st', 'tc', 'total', 'tcFree', 'tcBuy', 'offerTc', 'planRate', 'discRate', 'schoolRate', 'companyRate', 'marginRate', 'hSt', 'hTc', 'hSchool'] },
    { id: 'payment',  label: 'การชำระ',  keys: ['no', 'school', 'due', 'payStatus', 'payChannel', 'payDate', 'paid', 'xTotal', 'outstanding', 'paidCompany', 'commission'] },
    { id: 'expense',  label: 'ค่าใช้จ่าย', keys: ['no', 'school', 'xResCo', 'xResAg', 'xClaim', 'xTeacherFee', 'xDonate', 'xSupportPrem', 'xMeal', 'xDirector', 'xEvent', 'xScholar', 'xBenefit', 'xTeamComm', 'xOtherClaim', 'xOtherReserve', 'xPostBank', 'xTotal'] }
  ];

  // Groups shown in the edit panel, in order.
  var GROUPS = ['ข้อมูลหลัก', 'เอกสาร', 'จำนวน', 'เบี้ย', 'สุขภาพ', 'การชำระ', 'รายได้', 'เงินสำรองจ่าย', 'ค่าใช้จ่าย'];

  var api = { COLUMNS: COLUMNS, VIEWS: VIEWS, GROUPS: GROUPS, SEND_STATUS_OPTIONS: ['รอส่งครั้งที่ 1', 'รอส่งครั้งที่ 2', 'รอส่งครั้งที่ 3', 'รอส่งครั้งที่ 4', 'รอส่งครั้งที่ 5'] };
  if (typeof module !== 'undefined') module.exports = api;
  root.PA_SCHEMA = api;
})(typeof window !== 'undefined' ? window : globalThis);
