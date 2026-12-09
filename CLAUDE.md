# CLAUDE.md

ระบบคลังข้อสอบและสอบออนไลน์ คณะพยาบาลศาสตร์: PHP 8 custom MVC + MariaDB บน XAMPP, หน้าเว็บเป็น PHP Views + vanilla JS (ไม่มี build step, ไม่มี npm/composer)
ตอบผู้ใช้เป็นภาษาไทย

## ขอบเขตงาน (สำคัญ)
- ผู้ใช้ทำ **frontend เท่านั้น**: `code-exam-system/app/Views/**` และ `code-exam-system/public/assets/**`
- **ห้ามแก้** `app/Controllers`, `app/Models`, `core/`, `routes/`, `config/`, `database/` ถ้าต้องแก้ backend ให้บอกผู้ใช้ไปแจ้งทีม backend (Joy)
- ห้าม commit `.env`

## โครงสร้าง frontend
- `app/Views/<module>/*.php`: หน้าแต่ละหน้า ตั้ง `$pageTitle`, `$crumbTitle`, `$pageScripts = ['/js/pages/xxx.js']` แล้ว `require .../includes/header.php` ปิดท้ายด้วย `footer.php`
- `app/Views/includes/`: `header.php` (meta app-url, csrf, permissions + โหลดสคริปต์), `navbar.php`, `footer.php`, `helpers.php`, `catalog-*.php`
- `public/assets/js/api.js`: ตัวกลางเรียก API ทุกหน้า
  - `Api.get/post/upload/remove(path)` ใช้ path แบบ `/exams/1`; การลบจะยิง `POST path/delete`
  - `Api.can('exam.manage')`: เช็กสิทธิ์จาก meta permissions
  - `Api.bloomKey/bloomCode`: แปลงรหัส Bloom (DB เก็บ REM/UND/…)
  - `Api.chapterLabel`, `window.UI` (toast และ helper UI)
- `public/assets/js/pages/<page>.js`: สคริปต์ของแต่ละหน้า ตั้งชื่อตาม view (เช่น `exam-player.js`, `exam-proctor.js`)
- `public/assets/js/student.js`, `topbar.js`, `question-version.js`: ใช้ร่วมกันหลายหน้า
- `public/assets/css/app.css`: CSS ไฟล์เดียว **ประมาณ 20,000 บรรทัด** ห้ามอ่านทั้งไฟล์ ให้ grep หา class หรือหัวข้อ `/* ====` และ `/* ----------` แล้วอ่านเฉพาะช่วงที่ต้องใช้ ตัวแปรสีและขนาดอยู่ในหมวด 1 ต้นไฟล์
- cache-busting ทำอัตโนมัติด้วย filemtime ไม่ต้องแก้เวอร์ชันเอง

## สไตล์โค้ด
- JS: vanilla ES5 ในรูป IIFE + `'use strict'` (ไม่มี framework)
- คอมเมนต์ใช้เป็นหัวข้อสั้นภาษาไทยเท่านั้น เช่น `// ---------- ค่าพื้นฐาน ----------` และ `<?php /* ---------- หัวข้อ ---------- */ ?>` ห้ามใส่คอมเมนต์อธิบายหรือ docblock
- escape ทุกค่าใน view ด้วย `Security::escape()`
- ข้อความบน UI เป็นภาษาไทย

## API
- ดู `docs/api_reference_for_frontend_updated.md`, `docs/api_contract_updated.md`, `docs/student_api_spec.md` ก่อนเดา endpoint
- ดู route จริงได้ที่ `code-exam-system/routes/web.php` (อ่านอย่างเดียว)
- response JSON อยู่ในรูป `{data, error}` เมื่อส่ง `Accept: application/json`

## Local dev
- URL: http://localhost/code-exam-system-starter/code-exam-system/public
- MariaDB: `127.0.0.1:3307` ฐานข้อมูล `exam_system` (`/c/xampp/mysql/bin/mysql.exe -h127.0.0.1 -P3307 -uroot`) ปกติรันอยู่แล้ว ไม่ต้องสั่ง start
- บัญชีทดสอบ (รหัสผ่าน 123456): admin@buu.ac.th, prof.test@buu.ac.th (teacher), inst.test@buu.ac.th (instructor), staff.test@buu.ac.th (academic_staff), stu.test@buu.ac.th (student)

## Git
- branch ทำงาน: `feature/frontend-starter` → PR เข้า `main`
- commit หรือ push เฉพาะเมื่อผู้ใช้สั่ง
