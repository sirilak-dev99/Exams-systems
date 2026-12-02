# ย้ายหน้าเว็บไปใช้ Vue 3 (branch `feature/vue-trial`)

## ดูยังไงว่าหน้าไหนใช้ Vue แล้ว
- เปิดหน้าเว็บ → คลิกขวา Inspect → ส่วนที่ใช้ Vue มี attribute `data-vue="ชื่อหน้า"` ที่ root
- ในโค้ด: ไฟล์ View มี `v-cloak` / `v-if` / `{{ }}` และไฟล์ JS เรียก `VueKit.mount(...)`
- ตารางด้านล่างคือสถานะล่าสุด

## โครงสร้าง
| ส่วน | ไฟล์ |
|---|---|
| Vue 3.5.13 (MIT, ไม่ต้อง build) | `public/assets/vendor/vue/vue.global.prod.js` |
| พื้นฐานกลาง: `VueKit.mount()`, `<ui-icon>`, `<state-loading>`, `<state-empty>`, `<state-error>`, `<file-drop>`, `<pop-menu>`, `<count-down>`, `VueKit.register()`, `$url()`, `$can()` | `public/assets/js/vue-kit.js` |
| โหลดทุกหน้าอัตโนมัติ | `app/Views/includes/header.php` (`$scripts`) |
| เทมเพลตของแต่ละหน้า | ใน `app/Views/**.php` ภายใน element ที่มี `id` ของแอป |
| ตรรกะของแต่ละหน้า | `public/assets/js/pages/*.js` (ชื่อไฟล์เดิม) |
| ใช้ต่อจากเดิม | `api.js` (`Api`, `UI.toast/confirm/prompt`), `student.js` (`Stu`), `app.css` |

## กติกา
1. ห้ามพิมพ์ข้อมูลจากผู้ใช้ด้วย PHP (`<?= ... ?>`) ภายใน root ของ Vue เพราะ Vue จะตีความ `{{ }}` ในข้อมูลนั้น → ส่งข้อมูลผ่าน API หรือ `data-*` แทน
2. ใส่ `v-cloak` ที่ root เพื่อซ่อน `{{ }}` ก่อน Vue ทำงาน
3. หน้าที่ห่อหลาย section ใช้ `class="vue-page"` เพื่อคงระยะห่างมาตรฐาน
4. ในตาราง (`<table>`) ห้ามใช้ component ของ Vue เป็นแท็กตรง ๆ ให้ใช้ element ปกติ + `v-for`

## สถานะ
| หน้า | ไฟล์ JS | บรรทัดเดิม | สถานะ |
|---|---|---|---|
| รายละเอียดรายวิชา · แท็บหัวข้อ | course-topics.js | – | ✅ Vue |
| นิสิต · โปรไฟล์ | student-profile.js | 49 | ✅ Vue |
| นิสิต · ข่าว | student-news.js | 110 | ✅ Vue |
| นิสิต · รายวิชาของฉัน | student-courses.js | 123 | ✅ Vue |
| เข้าสู่ระบบ | auth.js | 116 | ✅ Vue |
| นิสิต · หน้าแรก | student-home.js | 142 | ✅ Vue |
| กราฟรายงาน | report-charts.js | 184 | มีคอมโพเนนต์ rc-histogram / rc-line / rc-meter แล้ว · exam-report ยังใช้แบบเดิม |
| บันทึกการใช้งาน | admin-audit.js | 205 | ✅ Vue |
| จัดการนิสิต | admin-students.js | 226 | ✅ Vue |
| นิสิต · ผลสอบ | student-results.js | 231 | ✅ Vue |
| นำเข้ารายวิชา | import-courses.js | 238 | ✅ Vue |
| บทบาทและสิทธิ์ | admin-roles.js | 244 | ✅ Vue |
| รหัสเข้าสอบ | exam-codes.js | 244 | 🔜 แปลงพร้อมหน้ารายละเอียดชุดสอบ (เป็นแผงในหน้านั้น) |
| นำเข้าข้อสอบ | import-questions.js | 338 | ✅ Vue |
| ข่าว (แอดมิน) | admin-news.js | 360 | ✅ Vue |
| ดูข้อสอบ | question-view.js | 395 | ⏳ |
| ผลสอบ (หน้ารวม) | results-home.js | 397 | ✅ Vue |
| จัดการรายวิชา | courses-mine.js | 399 | ✅ Vue |
| หน้าแรก | dashboard.js | 427 | ✅ Vue (ผู้ดูแล + อาจารย์) |
| นิสิต · การสอบ | student-exams.js | 438 | ✅ Vue |
| ผู้ใช้ | admin-users.js | 490 | ✅ Vue |
| หลักสูตรและรายวิชา | courses.js | 512 | ✅ Vue |
| นำเข้านิสิต | import-students.js | 564 | ✅ Vue |
| ตรวจข้อเขียน | exam-grading.js | 573 | ⏳ |
| แก้ไขรายวิชา | course-edit.js | 623 | ✅ Vue |
| ทะเบียนหลักสูตรนิสิต | admin-registry.js | 624 | ✅ Vue (รวมเข้า admin-students.js แล้ว ไฟล์นี้ถูกลบ) |
| เปิดสอนและกลุ่มเรียน | course-offerings.js | 738 | ส่วนรายการเป็น PHP ล้วน แปลงเฉพาะหน้ากลุ่มเรียน |
| รายงานผลสอบ | exam-report.js | 761 | ⏳ |
| คลังข้อสอบ | questions.js | 796 | ✅ Vue |
| คุมสอบ | exam-proctor.js | 851 | ✅ Vue |
| เพิ่มข้อสอบ | question-create.js | 856 | ⏳ |
| ชุดสอบ | exams.js | 863 | ⏳ |
| รายละเอียดรายวิชา (ส่วนที่เหลือ) | course-view.js | 884 | ⏳ |
| ทำข้อสอบ | exam-player.js | 1106 | ⏳ |
| รายละเอียดชุดสอบ | exam-detail.js | 1145 | ⏳ |
| หลักสูตร | programs.js | 1153 | ⏳ |
| จัดชุดสอบ | exam-builder.js | 1224 | ⏳ |
