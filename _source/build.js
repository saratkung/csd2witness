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
//
// PIN: เวอร์ชันสาธารณะ (docs/index.html) ถูกเข้ารหัสทั้งหน้าด้วย PIN — เปิดแล้วเห็นแค่หน้าใส่ PIN
//   ตั้ง PIN ไว้ที่ _source/private/pin.txt (บรรทัดแรก) หรือตัวแปร APP_PIN — ไม่ขึ้น git
//   เปลี่ยน PIN = แก้ไฟล์แล้ว build ใหม่ (PIN เดิมใช้ไม่ได้ทันทีกับไฟล์ใหม่)
//   node _source/build.js --no-pin  → สร้างแบบไม่ล็อก
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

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

// ---------- ล็อกด้วย PIN: gzip → AES-256-GCM (กุญแจ = PBKDF2-SHA256 จาก PIN) แล้วฝังในหน้า lock.html ----------
const PIN_FILE = path.join(SRC, 'private', 'pin.txt');
const NO_PIN = process.argv.includes('--no-pin');
const PIN = (process.env.APP_PIN || (fs.existsSync(PIN_FILE) ? fs.readFileSync(PIN_FILE, 'utf8').split(/\r?\n/)[0] : '')).trim();
if (!PIN && !NO_PIN) {
  console.error('ยังไม่ได้ตั้ง PIN: ใส่ PIN ในไฟล์ _source/private/pin.txt (หรือตัวแปร APP_PIN)\nถ้าตั้งใจสร้างแบบไม่ล็อก ให้รัน: node _source/build.js --no-pin');
  process.exit(1);
}
if (PIN && PIN.length < 6) console.warn('คำเตือน: PIN สั้นกว่า 6 ตัว เดาได้ง่าย');
const PBKDF2_ITER = 600000;
function lock(html, pin) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(Buffer.from(pin, 'utf8'), salt, PBKDF2_ITER, 32, 'sha256');
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([c.update(zlib.gzipSync(Buffer.from(html, 'utf8'), { level: 9 })), c.final(), c.getAuthTag()]);
  const payload = { v: 1, iter: PBKDF2_ITER, salt: salt.toString('base64'), iv: iv.toString('base64'), data: data.toString('base64') };
  return fs.readFileSync(path.join(SRC, 'lock.html'), 'utf8')
    .replace('/*__PAYLOAD__*/', () => JSON.stringify(payload))
    .replaceAll('/*__LOGO__*/', () => logo);
}

const privFile = path.join(SRC, 'private', 'private.json');
const priv = fs.existsSync(privFile) ? JSON.parse(fs.readFileSync(privFile, 'utf8')) : null;

// เวอร์ชันเต็ม (มีรูปลายเซ็น ค่าเริ่มต้นของหน่วย รายชื่อผู้ประสานงานครบ) — ใช้ได้เมื่อมี _source/private/private.json
const fullHtml = priv && bundle(
  { ...tpl, parts: { ...tpl.parts, ...priv.parts } },
  { ...tplLetter, parts: { ...tplLetter.parts, ...(priv.letterParts || {}) } },
  { ...tplPhone, parts: { ...tplPhone.parts, ...(priv.phoneParts || {}) } },
  priv.defaults || {}, priv.contacts || []);

// เวอร์ชันบนเว็บ (docs/index.html):
//   ล็อก PIN  → ใส่ข้อมูลเต็มเหมือนเวอร์ชันในเครื่อง (ถูกเข้ารหัสทั้งหน้า ไม่มี PIN อ่านไม่ได้)
//   --no-pin  → เฉพาะข้อมูลที่เปิดเผยได้: ไม่มีลายเซ็น/ค่าเริ่มต้น, รายชื่อสารวัตรไม่ใส่ชื่อเล่น
if (NO_PIN) {
  const publicContacts = (priv?.contacts || []).map(({ nick, ...c }) => ({ ...c, nick: '' }));
  write(path.join(ROOT, 'docs', 'index.html'), bundle(tpl, tplLetter, tplPhone, {}, publicContacts));
  console.log('  ⚠ ไม่ได้ล็อกด้วย PIN — ไม่ใส่ลายเซ็นและข้อมูลส่วนตัว');
} else {
  write(path.join(ROOT, 'docs', 'index.html'), lock(fullHtml || bundle(tpl, tplLetter, tplPhone, {}, []), PIN));
  console.log('  🔒 ล็อกด้วย PIN แล้ว (จาก ' + (process.env.APP_PIN ? 'APP_PIN' : '_source/private/pin.txt') + ')'
    + (fullHtml ? ' — ข้อมูลเต็ม (ลายเซ็น + รายชื่อ)' : ' — ไม่มี private.json จึงไม่มีลายเซ็น'));
}

if (fullHtml) write(path.join(ROOT, 'ร่างหมายเรียกพยานเอกสาร.html'), fullHtml);
