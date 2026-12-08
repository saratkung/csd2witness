// รวม app.html + แม่แบบ (template*.json) + logo เป็นหน้าเว็บไฟล์เดียว (ทำงานออฟไลน์)
//
// วิธีใช้:  node _source/build.js
//
// แม่แบบ:
//   template.json          — หมายเรียกพยานเอกสาร (ธนาคาร)
//   template-letter.json   — หนังสือขอความอนุเคราะห์ขอข้อมูล (ธนาคาร)
//   template-phone.json    — หนังสือขอข้อมูลค่ายมือถือ
//   template-cctv.json     — หนังสือขอดูกล้องวงจรปิด
//
// ผลลัพธ์:
//   docs/index.html                      — เวอร์ชันสาธารณะ (ไม่มีลายเซ็น/ชื่อเจ้าหน้าที่) ขึ้น GitHub ได้
//   ร่างหมายเรียกพยานเอกสาร.html          — เวอร์ชันใช้งานในเครื่อง สร้างเฉพาะเมื่อมี _source/private/private.json
//                                          (มีรูปลายเซ็นและค่าเริ่มต้นของหน่วย) — ไม่ขึ้น git
const fs = require('fs');
const path = require('path');

const SRC = __dirname;
const ROOT = path.join(SRC, '..');
const readJSON = f => JSON.parse(fs.readFileSync(path.join(SRC, f), 'utf8'));
const tpl = readJSON('template.json');
const tplLetter = readJSON('template-letter.json');
const tplPhone = readJSON('template-phone.json');
const tplCctv = readJSON('template-cctv.json');
const app = fs.readFileSync(path.join(SRC, 'app.html'), 'utf8');
const logo = 'data:image/webp;base64,' + fs.readFileSync(path.join(SRC, 'logo.webp')).toString('base64');

function bundle(summons, letter, phone, defaults, contacts = []) {
  return app
    .replace('/*__TEMPLATE__*/null', () => JSON.stringify(summons))
    .replace('/*__TEMPLATE_LETTER__*/null', () => JSON.stringify(letter))
    .replace('/*__TEMPLATE_PHONE__*/null', () => JSON.stringify(phone))
    .replace('/*__TEMPLATE_CCTV__*/null', () => JSON.stringify(tplCctv)) // ไม่มีลายเซ็น → เหมือนกันทั้ง 2 เวอร์ชัน
    .replace('/*__CONTACTS__*/[]', () => JSON.stringify(contacts)) // รายชื่อผู้ประสานงาน: เฉพาะเวอร์ชันในเครื่อง
    .replaceAll('/*__PRIVATE_DEFAULTS__*/{}', () => JSON.stringify(defaults))
    .replaceAll('/*__LOGO__*/', () => logo);
}
function write(file, html) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  console.log('สร้างแล้ว:', path.relative(ROOT, file), (html.length / 1024).toFixed(0) + ' KB');
}

const privFile = path.join(SRC, 'private', 'private.json');
const priv = fs.existsSync(privFile) ? JSON.parse(fs.readFileSync(privFile, 'utf8')) : null;

// เวอร์ชันสาธารณะ: รายชื่อผู้ประสานงาน (สารวัตร) ยศ-ชื่อ-ตำแหน่ง-เบอร์โทร ตามที่หน่วยตัดสินใจให้ฟิกซ์บนเว็บ
// (ไม่ใส่ชื่อเล่น) — รายชื่อกำลังพลคนอื่นในไฟล์ Excel ยังไม่ขึ้นเว็บ
const publicContacts = (priv?.contacts || []).map(({ nick, ...c }) => ({ ...c, nick: '' }));
write(path.join(ROOT, 'docs', 'index.html'), bundle(tpl, tplLetter, tplPhone, {}, publicContacts));

if (priv) {
  write(path.join(ROOT, 'ร่างหมายเรียกพยานเอกสาร.html'), bundle(
    { ...tpl, parts: { ...tpl.parts, ...priv.parts } },
    { ...tplLetter, parts: { ...tplLetter.parts, ...(priv.letterParts || {}) } },
    { ...tplPhone, parts: { ...tplPhone.parts, ...(priv.phoneParts || {}) } },
    priv.defaults || {}, priv.contacts || []));
}
