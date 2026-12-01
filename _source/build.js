// รวม app.html + template.json + logo เป็นหน้าเว็บไฟล์เดียว (ทำงานออฟไลน์)
//
// วิธีใช้:  node _source/build.js
//
// ผลลัพธ์:
//   docs/index.html                      — เวอร์ชันสาธารณะ (ไม่มีลายเซ็น/ชื่อเจ้าหน้าที่) ขึ้น GitHub ได้
//   ร่างหมายเรียกพยานเอกสาร.html          — เวอร์ชันใช้งานในเครื่อง สร้างเฉพาะเมื่อมี _source/private/private.json
//                                          (มีรูปลายเซ็นและค่าเริ่มต้นของหน่วย) — ไม่ขึ้น git
const fs = require('fs');
const path = require('path');

const SRC = __dirname;
const ROOT = path.join(SRC, '..');
const tpl = JSON.parse(fs.readFileSync(path.join(SRC, 'template.json'), 'utf8'));
const app = fs.readFileSync(path.join(SRC, 'app.html'), 'utf8');
const logo = 'data:image/webp;base64,' + fs.readFileSync(path.join(SRC, 'logo.webp')).toString('base64');

function bundle(template, defaults) {
  return app
    .replace('/*__TEMPLATE__*/null', () => JSON.stringify(template))
    .replaceAll('/*__PRIVATE_DEFAULTS__*/{}', () => JSON.stringify(defaults))
    .replaceAll('/*__LOGO__*/', () => logo);
}
function write(file, html) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  console.log('สร้างแล้ว:', path.relative(ROOT, file), (html.length / 1024).toFixed(0) + ' KB');
}

write(path.join(ROOT, 'docs', 'index.html'), bundle(tpl, {}));

const privFile = path.join(SRC, 'private', 'private.json');
if (fs.existsSync(privFile)) {
  const priv = JSON.parse(fs.readFileSync(privFile, 'utf8'));
  write(path.join(ROOT, 'ร่างหมายเรียกพยานเอกสาร.html'),
    bundle({ ...tpl, parts: { ...tpl.parts, ...priv.parts } }, priv.defaults || {}));
}
