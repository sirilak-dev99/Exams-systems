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
        exam_access_codes: 'การคุมสอบ', exam_eligibilities: 'สิทธิ์สอบ', grading_assignments: 'การตรวจ', programs: 'หลักสูตร'
    };
    var actionLabels = {
        EXPORT_EXAM_SCORES: 'ส่งออกผลสอบรายบุคคล',
        EXPORT_SUBJECTIVE_ANSWERS: 'ส่งออกคำตอบข้อเขียน',
        CREATE: 'สร้าง', UPDATE: 'แก้ไข', DELETE: 'ลบ', LOGIN: 'เข้าสู่ระบบ', LOGOUT: 'ออกจากระบบ'
    };
    var fieldLabels = { format: 'รูปแบบ', exported_row: 'จำนวนแถว', sections_id: 'กลุ่มเรียน', status: 'สถานะ', score: 'คะแนน' };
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

    function show(v) {
        if (v === null || v === undefined || v === '') {
            return '–';
        }
        return typeof v === 'object' ? JSON.stringify(v) : String(v);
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
            return k in a ? label + ': ' + show(a[k]) + ' → ' + show(b[k]) : label + ': ' + show(b[k]);
        }).join(' · ') + (keys.length > 4 ? ' · …' : '');
    }

    function typeOf(l) {
        return l.entity_table || 'other';
    }

    function typeLabel(t) {
        return tableLabels[t] || (t === 'other' ? 'อื่น ๆ' : t);
    }

    function actionText(l) {
        var base = actionLabels[l.action] || String(l.action || '').replace(/_/g, ' ').toLowerCase();
        return base + (l.entity_id ? ' · ' + typeLabel(typeOf(l)) + ' #' + l.entity_id : '');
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
    Api.get('/audit-logs?limit=' + LIMIT).then(function (res) {
        if (!res.ok) {
            $('auError').querySelector('b').textContent = res.error.message;
            $('auError').hidden = false;
            render();
            return;
        }
        logs = res.data.logs || [];
        var types = {};
        logs.forEach(function (l) { types[typeOf(l)] = true; });
        Object.keys(types).sort().forEach(function (t) {
            var o = el('option', '', typeLabel(t));
            o.value = t;
            $('auType').appendChild(o);
        });
        $('auNote').textContent = logs.length >= LIMIT ? 'แสดง ' + LIMIT + ' รายการล่าสุด (จำนวนสูงสุดที่ระบบส่งได้ต่อครั้ง)' : '';
        render();
    });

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

    ['auFrom', 'auTo', 'auType'].forEach(function (id) {
        $(id).addEventListener('change', function () { page = 1; render(); });
    });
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
