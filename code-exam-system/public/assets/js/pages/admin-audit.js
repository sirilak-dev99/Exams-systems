(function () {
    'use strict';

    var root = document.getElementById('adminAudit');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var LIMIT = 200;
    var PAGE_SIZE = 10;
    var tableLabels = {
        exams: 'ชุดสอบ', questions: 'ข้อสอบ', question_versions: 'ข้อสอบ', attempts: 'การสอบ', attempt_answers: 'คะแนน',
        users: 'ผู้ใช้', user_roles: 'สิทธิ์ผู้ใช้', courses: 'รายวิชา', course_offerings: 'การเปิดสอน', sections: 'กลุ่มเรียน',
        exam_access_codes: 'การคุมสอบ', exam_eligibilities: 'สิทธิ์สอบ', grading_assignments: 'การตรวจ', programs: 'หลักสูตร',
        exam_statistics: 'สถิติชุดสอบ', student_program_enrollments: 'ทะเบียนนิสิต', student_graduation_batches: 'จบการศึกษา',
        roles: 'บทบาท', learning_contents: 'เนื้อหาบทเรียน', system_settings: 'ตั้งค่าระบบ', announcements: 'ประกาศ',
        course_groups: 'กลุ่มวิชา', academic_terms: 'ภาคการศึกษา', chapters: 'บทเรียน', main_concepts: 'แนวคิดหลัก', sub_concepts: 'แนวคิดย่อย'
    };
    var actionLabels = {
        EXPORT_EXAM_SCORES: 'ส่งออกผลสอบรายบุคคล',
        EXPORT_SUBJECTIVE_ANSWERS: 'ส่งออกคำตอบข้อเขียน',
        EXPORT_SUBJECTIVE_WORD: 'ส่งออกคำตอบข้อเขียนเป็น Word',
        CALCULATE_EXAM_STATISTICS: 'คำนวณสถิติชุดสอบ',
        SET_CURRENT_STATISTICS_RUN: 'เลือกรอบสถิติที่ใช้แสดง',
        VIEW_STUDENT_DETAIL: 'เปิดดูทะเบียนนิสิต',
        VIEW_STUDENT_EXAM_RESULTS: 'เปิดดูผลสอบรายบุคคลของนิสิต',
        UPDATE_SYSTEM_SETTINGS: 'แก้ไขการตั้งค่าระบบ',
        CREATE_STUDENT_ENROLLMENT: 'ลงทะเบียนนิสิตเข้าหลักสูตร',
        GRADUATE_STUDENTS_BATCH: 'บันทึกจบการศึกษา',
        CREATE_USER: 'เพิ่มผู้ใช้',
        SYNC_ROLE_PERMISSIONS: 'แก้ไขสิทธิ์ของบทบาท',
        IMPORT_COURSES: 'นำเข้ารายวิชาจาก Excel',
        IMPORT_STUDENTS: 'นำเข้ารายชื่อนิสิตจาก Excel',
        UPLOAD_LEARNING_CONTENT_FILE: 'อัปโหลดไฟล์เนื้อหาบทเรียน',
        DELETE_LEARNING_CONTENT: 'ลบเนื้อหาบทเรียน',
        CREATE: 'สร้าง', UPDATE: 'แก้ไข', DELETE: 'ลบ', LOGIN: 'เข้าสู่ระบบ', LOGOUT: 'ออกจากระบบ'
    };
    var fieldLabels = {
        format: 'รูปแบบ', exported_row: 'จำนวนแถว', exported_rows: 'จำนวนแถว', sections_id: 'กลุ่มเรียน', status: 'สถานะ', score: 'คะแนน',
        exam_question_id: 'ข้อ', exams_id: 'ชุดสอบ', target_user_id: 'ผู้ใช้', run_no: 'รอบที่', sample_size: 'จำนวนผู้สอบ',
        selection_mode: 'นับจาก', is_current: 'ใช้แสดงผล', program_versions_id: 'ฉบับหลักสูตร', admission_year: 'ปีที่เข้า',
        current_year_level: 'ชั้นปี', academic_terms_id: 'ภาคการศึกษา', graduated_date: 'วันที่จบ', affected_count: 'จำนวนนิสิต',
        email: 'อีเมล', student_code: 'รหัสนิสิต', display_name: 'ชื่อ', active: 'บัญชี', roles_id: 'บทบาท', permission_ids: 'สิทธิ์',
        file_name: 'ไฟล์', file_type: 'ชนิดไฟล์', size_bytes: 'ขนาด', total_rows: 'ทั้งหมด', inserted_count: 'เพิ่มใหม่',
        skipped_count: 'ข้าม', courses_id: 'รายวิชา', scope: 'ขอบเขต', users_id: 'ผู้ใช้', student_id: 'นิสิต', role_ids: 'บทบาท'
    };
    var userKeys = { target_user_id: true, users_id: true, student_id: true };
    var userNames = {};
    var valueLabels = {
        format: { csv: 'CSV', excel: 'Excel', xlsx: 'Excel', word: 'Word', docx: 'Word', pdf: 'PDF' },
        selection_mode: { latest: 'ครั้งล่าสุด', best: 'คะแนนสูงสุด', first: 'ครั้งแรก' },
        scope: { student_detail: 'รายบุคคล', summary_only: 'สรุปเท่านั้น' },
        active: { 1: 'ใช้งาน', 0: 'ปิดใช้งาน' },
        is_current: { 1: 'ใช่', 0: 'ไม่ใช่' },
        status: { draft: 'ร่าง', published: 'เผยแพร่', closed: 'ปิด', archived: 'จัดเก็บ', submitted: 'ส่งแล้ว', in_progress: 'กำลังทำ', active: 'ใช้งาน', inactive: 'ปิดใช้งาน' }
    };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

    function el(tag, className, text) {
        var n = document.createElement(tag);
        if (className) {
            n.className = className;
        }
        if (text !== undefined && text !== null) {
            n.textContent = text;
        }
        return n;
    }

    function when(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) + ' ' + m[4] + ':' + m[5] : '—';
    }

    function parse(v) {
        if (v && typeof v === 'object') {
            return v;
        }
        try {
            var o = JSON.parse(v || 'null');
            return o && typeof o === 'object' ? o : null;
        } catch (e) {
            return null;
        }
    }

    function show(v, k) {
        if (v === null || v === undefined || v === '') {
            return '–';
        }
        if (Array.isArray(v)) {
            return v.length + ' รายการ';
        }
        if (typeof v === 'object') {
            return Object.keys(v).length + ' ค่า';
        }
        if (valueLabels[k] && valueLabels[k][v] !== undefined) {
            return valueLabels[k][v];
        }
        if (k === 'format') {
            return String(v).toUpperCase();
        }
        if (k === 'size_bytes') {
            return Math.max(1, Math.round(Number(v) / 1024)) + ' KB';
        }
        if (k === 'graduated_date') {
            return when(v + ' 00:00').slice(0, -6);
        }
        if (userKeys[k] && userNames[v]) {
            return userNames[v];
        }
        if (/(_id|^id_.*)$/.test(k)) {
            return '#' + v;
        }
        return String(v);
    }

    function changes(l) {
        var a = parse(l.old_values) || {};
        var b = parse(l.new_values) || {};
        var keys = Object.keys(b).concat(Object.keys(a).filter(function (k) { return !(k in b); }));
        keys = keys.filter(function (k) { return (k in a && a[k] !== null) || (b[k] !== null && b[k] !== undefined && b[k] !== ''); });
        if (!keys.length) {
            return '–';
        }
        return keys.slice(0, 4).map(function (k) {
            var label = fieldLabels[k] || k;
            return k in a ? label + ': ' + show(a[k], k) + ' → ' + show(b[k], k) : label + ': ' + show(b[k], k);
        }).join(' · ') + (keys.length > 4 ? ' · …' : '');
    }

    function typeOf(l) {
        return l.entity_table || 'other';
    }

    function typeLabel(t) {
        return tableLabels[t] || (t === 'other' ? 'อื่น ๆ' : t);
    }

    function actionText(l) {
        var base = actionLabels[l.action] || String(l.action || '–');
        if (!l.entity_id) {
            return base;
        }
        if (typeOf(l) === 'users' && userNames[l.entity_id]) {
            return base + ' · ' + userNames[l.entity_id];
        }
        return base + ' · ' + typeLabel(typeOf(l)) + ' #' + l.entity_id;
    }

    // ---------- สถานะ ----------
    var logs = [];
    var page = 1;

    function matches(l) {
        var from = $('auFrom').value;
        var to = $('auTo').value;
        var day = String(l.created_at || '').slice(0, 10);
        var term = $('auSearch').value.trim().toLowerCase();
        return (!from || day >= from) && (!to || day <= to)
            && (!$('auType').value || typeOf(l) === $('auType').value)
            && (!term || (String(l.actor_name || '') + ' ' + String(l.actor_email || '')).toLowerCase().indexOf(term) !== -1);
    }

    // ---------- โหลดข้อมูล ----------
    function fetchUsers(offset) {
        return Api.get('/api/admin/users?limit=200&offset=' + offset).then(function (res) {
            var list = res.ok ? res.data.users || [] : [];
            list.forEach(function (u) { userNames[u.id_users] = u.display_name; });
            return list.length === 200 && offset < 5000 ? fetchUsers(offset + 200) : null;
        });
    }

    var lookups = Promise.all([
        fetchUsers(0),
        Api.get('/api/admin/settings').then(function (res) {
            (res.ok ? res.data.settings || [] : []).forEach(function (s) {
                if (s.key && s.label && !fieldLabels[s.key]) {
                    fieldLabels[s.key] = s.label;
                }
            });
        })
    ]);

    var loadSeq = 0;

    function load(first) {
        var type = first ? '' : $('auType').value;
        var my = ++loadSeq;
        $('auRows').setAttribute('aria-busy', 'true');
        Promise.all([Api.get('/audit-logs?limit=' + LIMIT + (type ? '&entity_table=' + encodeURIComponent(type) : '')), lookups]).then(function (r) {
            if (my !== loadSeq) {
                return;
            }
            var res = r[0];
            $('auRows').removeAttribute('aria-busy');
            if (!res.ok) {
                $('auError').querySelector('b').textContent = res.error.message;
                $('auError').hidden = false;
                logs = [];
                render();
                return;
            }
            $('auError').hidden = true;
            logs = res.data.logs || [];
            if (first) {
                var types = {};
                logs.forEach(function (l) { types[typeOf(l)] = true; });
                Object.keys(types).sort(function (a, b) { return typeLabel(a).localeCompare(typeLabel(b), 'th'); }).forEach(function (t) {
                    var o = el('option', '', typeLabel(t));
                    o.value = t;
                    $('auType').appendChild(o);
                });
            }
            $('auNote').textContent = logs.length >= LIMIT ? 'แสดง ' + LIMIT + ' รายการล่าสุด' + (type ? 'ของประเภท "' + typeLabel(type) + '"' : '') + ' (จำนวนสูงสุดที่ระบบส่งได้ต่อครั้ง)' : '';
            render();
        });
    }

    load(true);

    // ---------- วาดหน้า ----------
    function render() {
        var list = logs.filter(matches);
        var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
        page = Math.min(page, pages);
        var nav = $('auPager');
        nav.textContent = '';
        for (var i = 1; i <= pages && pages > 1; i++) {
            var b = el('button', 'pager__btn' + (i === page ? ' is-current' : ''), String(i));
            b.type = 'button';
            b.dataset.page = i;
            b.setAttribute('aria-label', 'หน้า ' + i);
            if (i === page) {
                b.setAttribute('aria-current', 'page');
            }
            nav.appendChild(b);
        }
        var body = $('auRows');
        body.textContent = '';
        if (!list.length) {
            var tr0 = el('tr');
            var td0 = el('td');
            td0.colSpan = 6;
            var e = el('div', 'empty');
            e.appendChild(el('b', '', logs.length ? 'ไม่พบรายการตามตัวกรอง' : 'ยังไม่มีบันทึกการใช้งาน'));
            td0.appendChild(e);
            tr0.appendChild(td0);
            body.appendChild(tr0);
            $('auCount').textContent = '';
            return;
        }
        var start = (page - 1) * PAGE_SIZE;
        var shown = list.slice(start, start + PAGE_SIZE);
        shown.forEach(function (l) {
            var tr = el('tr');
            tr.appendChild(el('td', 'nowrap', when(l.created_at)));
            var who = el('td');
            who.appendChild(el('b', 'block', l.actor_name || 'ระบบ'));
            who.appendChild(el('small', 'muted', l.actor_email || (l.ip_address ? 'IP ' + l.ip_address : '')));
            tr.appendChild(who);
            var t = el('td');
            t.appendChild(el('span', 'au-type', typeLabel(typeOf(l))));
            tr.appendChild(t);
            tr.appendChild(el('td', '', actionText(l)));
            tr.appendChild(el('td', 'au-diff', changes(l)));
            tr.appendChild(el('td', l.reason ? '' : 'muted', l.reason || '–'));
            body.appendChild(tr);
        });
        $('auCount').textContent = 'แสดง ' + (start + 1) + ' – ' + (start + shown.length) + ' จาก ' + list.length + ' รายการ';
    }

    $('auPager').addEventListener('click', function (e) {
        var b = e.target.closest('[data-page]');
        if (b) {
            page = Number(b.dataset.page);
            render();
        }
    });

    ['auFrom', 'auTo'].forEach(function (id) {
        $(id).addEventListener('change', function () { page = 1; render(); });
    });
    $('auType').addEventListener('change', function () { page = 1; load(false); });
    $('auSearch').addEventListener('input', function () { page = 1; render(); });

    // ---------- ส่งออก ----------
    $('auExport').addEventListener('click', function () {
        var list = logs.filter(matches);
        var esc = function (v) { return '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"'; };
        var rows = [['เวลา', 'ผู้ทำ', 'อีเมล', 'ประเภท', 'รายการ', 'ค่าเดิม → ค่าใหม่', 'เหตุผล', 'IP']].concat(list.map(function (l) {
            return [l.created_at, l.actor_name || 'ระบบ', l.actor_email || '', typeLabel(typeOf(l)), actionText(l), changes(l), l.reason || '', l.ip_address || ''];
        }));
        var csv = '﻿' + rows.map(function (r) { return r.map(esc).join(','); }).join('\r\n');
        var a = el('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        a.download = 'audit-logs-' + new Date().toISOString().slice(0, 10) + '.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
    });
})();
