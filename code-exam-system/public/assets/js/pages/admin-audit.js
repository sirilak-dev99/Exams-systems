(function () {
    'use strict';

    var root = document.getElementById('adminAudit');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var LIMIT = 200;
    var MAX_ROWS = 2000;
    var PAGE_SIZE = 10;
    var SHOWN = 4;
    var kinds = [
        [/^(EXPORT)/, 'export', 'ส่งออก'],
        [/^(VIEW)/, 'view', 'เปิดดู'],
        [/^(DELETE|REMOVE)/, 'delete', 'ลบ'],
        [/^(CREATE|ADD|IMPORT|UPLOAD|GRADUATE)/, 'add', 'เพิ่ม'],
        [/^(UPDATE|TOGGLE|SYNC|SET|PROMOTE)/, 'edit', 'แก้ไข'],
        [/^CALCULATE/, 'other', 'คำนวณ'],
        [/./, 'other', 'อื่น ๆ']
    ];
    var tableLabels = {
        exams: 'ชุดสอบ', questions: 'ข้อสอบ', question_versions: 'ข้อสอบ', attempts: 'การสอบ', attempt_answers: 'คะแนน',
        users: 'ผู้ใช้', user_roles: 'สิทธิ์ผู้ใช้', courses: 'รายวิชา', course_offerings: 'การเปิดสอน', sections: 'กลุ่มเรียน', section_staff: 'ผู้สอนในกลุ่มเรียน', section_members: 'นิสิตในกลุ่มเรียน',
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
        BULK_STUDENT_ACTIVATE: 'เปิดบัญชีนิสิตหลายคน',
        BULK_STUDENT_DEACTIVATE: 'ปิดบัญชีนิสิตหลายคน',
        GRADUATE_STUDENTS_BATCH: 'บันทึกจบการศึกษา',
        CREATE_USER: 'เพิ่มผู้ใช้',
        UPDATE_USER: 'แก้ไขข้อมูลผู้ใช้',
        TOGGLE_USER_ACTIVE: 'เปิด/ปิดการใช้งานบัญชี',
        DELETE_USER: 'ลบผู้ใช้',
        SYNC_USER_ROLES: 'กำหนดบทบาทผู้ใช้',
        SYNC_ROLE_PERMISSIONS: 'แก้ไขสิทธิ์ของบทบาท',
        IMPORT_COURSES: 'นำเข้ารายวิชาจาก Excel',
        IMPORT_STUDENTS: 'นำเข้ารายชื่อนิสิตจาก Excel',
        UPLOAD_LEARNING_CONTENT_FILE: 'อัปโหลดไฟล์เนื้อหาบทเรียน',
        DELETE_LEARNING_CONTENT: 'ลบเนื้อหาบทเรียน',
        UPDATE_SECTION_STAFF_ROLE: 'เปลี่ยนบทบาทผู้สอนในกลุ่มเรียน',
        ADD_SECTION_STAFF: 'เพิ่มผู้สอนในกลุ่มเรียน',
        DELETE_SECTION_STAFF: 'นำผู้สอนออกจากกลุ่มเรียน',
        CREATE: 'สร้าง', UPDATE: 'แก้ไข', DELETE: 'ลบ', LOGIN: 'เข้าสู่ระบบ', LOGOUT: 'ออกจากระบบ'
    };
    var fieldLabels = {
        format: 'รูปแบบ', exported_row: 'จำนวนแถว', exported_rows: 'จำนวนแถว', sections_id: 'กลุ่มเรียน', section_id: 'กลุ่มเรียน', user_id: 'ผู้ใช้', staff_role: 'บทบาทในกลุ่ม', status: 'สถานะ', score: 'คะแนน',
        exam_question_id: 'ข้อ', exams_id: 'ชุดสอบ', target_user_id: 'ผู้ใช้', run_no: 'รอบที่', sample_size: 'จำนวนผู้สอบ',
        selection_mode: 'นับจาก', is_current: 'ใช้แสดงผล', program_versions_id: 'ฉบับหลักสูตร', admission_year: 'ปีที่เข้า',
        current_year_level: 'ชั้นปี', academic_terms_id: 'ภาคการศึกษา', graduated_date: 'วันที่จบ', affected_count: 'จำนวนนิสิต',
        email: 'อีเมล', student_code: 'รหัสนิสิต', display_name: 'ชื่อ', active: 'บัญชี', roles_id: 'บทบาท', permission_ids: 'สิทธิ์',
        file_name: 'ไฟล์', file_type: 'ชนิดไฟล์', size_bytes: 'ขนาด', total_rows: 'ทั้งหมด', inserted_count: 'เพิ่มใหม่',
        skipped_count: 'ข้าม', courses_id: 'รายวิชา', scope: 'ขอบเขต', users_id: 'ผู้ใช้', student_id: 'นิสิต', role_ids: 'บทบาท',
        access_mode: 'การเข้าถึง', result_count: 'จำนวนผลสอบ', code: 'รหัส', name: 'ชื่อ', title: 'ชื่อเรื่อง', description: 'คำอธิบาย',
        content_type: 'ชนิดเนื้อหา', content_body: 'เนื้อหา', file_url: 'ไฟล์', source_url: 'ลิงก์', extension: 'นามสกุลไฟล์', size: 'ขนาด',
        deleted: 'ลบแล้ว', deleted_at: 'ลบเมื่อ', deleted_id: 'รายการที่ลบ', enrollment_ids: 'การลงทะเบียน', error_count: 'ผิดพลาด',
        graduated_at: 'จบเมื่อ', started_at: 'เริ่มเมื่อ', password_changed: 'เปลี่ยนรหัสผ่าน', reason: 'เหตุผล', total: 'ทั้งหมด', metric: 'ตัวชี้วัด',
        default_max_attempts: 'จำนวนครั้งที่สอบได้', login_rate_threshold: 'เข้าระบบผิดได้ก่อนล็อก'
    };
    var userKeys = { user_id: true, target_user_id: true, users_id: true, student_id: true };
    var userNames = {};
    var valueLabels = {
        format: { csv: 'CSV', excel: 'Excel', xlsx: 'Excel', word: 'Word', docx: 'Word', pdf: 'PDF' },
        selection_mode: { latest: 'ครั้งล่าสุด', best: 'คะแนนสูงสุด', first: 'ครั้งแรก' },
        scope: { student_detail: 'รายบุคคล', summary_only: 'สรุปเท่านั้น' },
        staff_role: { coordinator: 'ผู้ประสานงาน', teacher: 'ผู้สอน', assistant: 'ผู้ช่วยสอน' },
        active: { 1: 'ใช้งาน', 0: 'ปิดใช้งาน' },
        is_current: { 1: 'ใช่', 0: 'ไม่ใช่' },
        access_mode: { read_only: 'อ่านอย่างเดียว', edit: 'แก้ไขได้' },
        password_changed: { 1: 'ใช่', 0: 'ไม่ใช่', true: 'ใช่', false: 'ไม่ใช่' },
        deleted: { 1: 'ใช่', 0: 'ไม่ใช่', true: 'ใช่', false: 'ไม่ใช่' },
        content_type: { text: 'ข้อความ', file: 'ไฟล์', video: 'วิดีโอ', link: 'ลิงก์', mixed: 'หลายรูปแบบ' },
        status: { draft: 'ร่าง', published: 'เผยแพร่', closed: 'ปิด', archived: 'จัดเก็บ', submitted: 'ส่งแล้ว', in_progress: 'กำลังทำ', active: 'ใช้งาน', inactive: 'ปิดใช้งาน', studying: 'กำลังศึกษา', suspended: 'พักการศึกษา', resigned: 'ลาออก', graduated: 'สำเร็จการศึกษา', dismissed: 'พ้นสภาพ' }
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

    function num(n) {
        return Number(n || 0).toLocaleString('th-TH');
    }

    function when(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) + ' ' + m[4] + ':' + m[5] : '—';
    }

    function dayText(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) : '—';
    }

    function timeText(v) {
        var m = /[ T](\d{2}):(\d{2})/.exec(v || '');
        return m ? m[1] + ':' + m[2] + ' น.' : '';
    }

    function rangeText(a, b) {
        if (a === b) {
            return 'วันที่ ' + dayText(a);
        }
        var x = dayText(a).split(' ');
        var y = dayText(b).split(' ');
        if (x[2] === y[2]) {
            return x[1] === y[1] ? x[0] + ' – ' + y.join(' ') : x[0] + ' ' + x[1] + ' – ' + y.join(' ');
        }
        return x.join(' ') + ' – ' + y.join(' ');
    }

    function isoDay(d) {
        return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }

    function initials(name) {
        var parts = String(name || '').replace(/^(นาย|นางสาว|นาง|อ\.|ดร\.|ผศ\.|รศ\.|ศ\.)+/, '').trim().split(/\s+/);
        return (parts[0] || '?').charAt(0) + (parts[1] ? parts[1].charAt(0) : '');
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

    function reasonText(v) {
        return String(v || '').replace(/\(Admin\)/g, '(ผู้ดูแลระบบ)');
    }

    function diffItems(l) {
        var a = parse(l.old_values) || {};
        var b = parse(l.new_values) || {};
        var keys = Object.keys(b).concat(Object.keys(a).filter(function (k) { return !(k in b); }));
        keys = keys.filter(function (k) { return (k in a && a[k] !== null) || (b[k] !== null && b[k] !== undefined && b[k] !== ''); });
        return keys.map(function (k) {
            return { label: fieldLabels[k] || k, from: k in a ? show(a[k], k) : null, to: show(b[k], k) };
        });
    }

    function changes(l) {
        var items = diffItems(l);
        if (!items.length) {
            return '–';
        }
        return items.slice(0, 4).map(function (d) {
            return d.from !== null ? d.label + ': ' + d.from + ' → ' + d.to : d.label + ': ' + d.to;
        }).join(' · ') + (items.length > 4 ? ' · …' : '');
    }

    function typeOf(l) {
        return l.entity_table || 'other';
    }

    function typeLabel(t) {
        return tableLabels[t] || (t === 'other' ? 'อื่น ๆ' : t);
    }

    function actionTarget(l) {
        if (!l.entity_id) {
            return '';
        }
        if (typeOf(l) === 'users' && userNames[l.entity_id]) {
            return userNames[l.entity_id];
        }
        return typeLabel(typeOf(l)) + ' #' + l.entity_id;
    }

    function actionText(l) {
        var base = actionLabels[l.action] || String(l.action || '–');
        var target = actionTarget(l);
        return target ? base + ' · ' + target : base;
    }

    // ---------- สถานะ ----------
    var logs = [];
    var total = 0;
    var page = 1;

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

    function query(first) {
        var q = [];
        var add = function (k, v) {
            if (v) {
                q.push(k + '=' + encodeURIComponent(v));
            }
        };
        if (!first) {
            add('entity_table', $('auType').value);
            add('date_from', $('auFrom').value);
            add('date_to', $('auTo').value);
            add('q', $('auSearch').value.trim());
        }
        return q.join('&');
    }

    function fetchLogs(qs, offset, acc) {
        return Api.get('/audit-logs?limit=' + LIMIT + '&offset=' + offset + (qs ? '&' + qs : '')).then(function (res) {
            if (!res.ok) {
                return res;
            }
            var got = res.data.logs || [];
            var rows = acc.concat(got);
            var all = Number(res.data.total);
            var count = isFinite(all) && all > rows.length ? all : rows.length;
            if (got.length === LIMIT && rows.length < count && rows.length < MAX_ROWS) {
                return fetchLogs(qs, offset + LIMIT, rows);
            }
            return { ok: true, logs: rows, total: count };
        });
    }

    function load(first) {
        var my = ++loadSeq;
        var from = $('auFrom').value;
        var to = $('auTo').value;
        if (from && to && from > to) {
            $('auError').querySelector('b').textContent = 'วันที่เริ่มต้องไม่เกินวันที่สิ้นสุด';
            $('auError').hidden = false;
            return;
        }
        $('auRows').setAttribute('aria-busy', 'true');
        Promise.all([fetchLogs(query(first), 0, []), lookups]).then(function (r) {
            if (my !== loadSeq) {
                return;
            }
            var res = r[0];
            $('auRows').removeAttribute('aria-busy');
            if (!res.ok) {
                $('auError').querySelector('b').textContent = res.error.message;
                $('auError').hidden = false;
                logs = [];
                total = 0;
                render();
                return;
            }
            $('auError').hidden = true;
            logs = res.logs;
            total = res.total;
            if (first) {
                var types = {};
                logs.forEach(function (l) { types[typeOf(l)] = true; });
                Object.keys(types).sort(function (a, b) { return typeLabel(a).localeCompare(typeLabel(b), 'th'); }).forEach(function (t) {
                    var o = el('option', '', typeLabel(t));
                    o.value = t;
                    $('auType').appendChild(o);
                });
            }
            $('auNote').textContent = total > logs.length ? 'แสดง ' + num(logs.length) + ' รายการล่าสุดจากทั้งหมด ' + num(total) + ' รายการ ใช้ตัวกรองวันที่หรือประเภทเพื่อดูรายการที่เก่ากว่า' : '';
            $('auNote').hidden = total <= logs.length;
            render();
        });
    }

    load(true);

    // ---------- วาดหน้า ----------
    function filtered() {
        return ['auFrom', 'auTo', 'auType', 'auSearch'].some(function (id) { return $(id).value.trim() !== ''; });
    }

    function renderSummary(list) {
        var on = filtered();
        $('auClear').hidden = !on;
        $('adHeroEyebrow').textContent = on ? 'รายการตามตัวกรอง' : 'รายการทั้งหมด';
        $('adHeroTitle').textContent = num(total);
        var days = list.map(function (l) { return String(l.created_at || '').slice(0, 10); }).filter(Boolean).sort();
        var today = isoDay(new Date());
        var week = isoDay(new Date(Date.now() - 6 * 864e5));
        var actors = {};
        list.forEach(function (l) { actors[l.actor_email || l.actor_name || 'ระบบ'] = true; });
        $('adToday').textContent = num(days.filter(function (d) { return d === today; }).length);
        $('adWeek').textContent = num(days.filter(function (d) { return d >= week; }).length);
        $('adActors').textContent = num(Object.keys(actors).length) + ' คน';
        $('auTotal').textContent = days.length ? rangeText(days[0], days[days.length - 1]) + ' · เรียงจากล่าสุด' : '';
    }

    function pagerBtn(text, to, label, off) {
        var b = el('button', 'pager__btn', text);
        b.type = 'button';
        b.dataset.page = to;
        b.disabled = !!off;
        b.setAttribute('aria-label', label);
        return b;
    }

    function renderPager(pages) {
        var nav = $('auPager');
        nav.textContent = '';
        if (pages < 2) {
            return;
        }
        nav.appendChild(pagerBtn('‹', page - 1, 'หน้าก่อนหน้า', page === 1));
        var nums = [1, page - 1, page, page + 1, pages].filter(function (n, i, a) { return n >= 1 && n <= pages && a.indexOf(n) === i; }).sort(function (a, b) { return a - b; });
        nums.forEach(function (n, i) {
            if (i && n - nums[i - 1] > 1) {
                nav.appendChild(el('span', 'pager__gap', '…'));
            }
            var b = pagerBtn(String(n), n, 'หน้า ' + n);
            if (n === page) {
                b.classList.add('is-current');
                b.setAttribute('aria-current', 'page');
            }
            nav.appendChild(b);
        });
        nav.appendChild(pagerBtn('›', page + 1, 'หน้าถัดไป', page === pages));
    }

    function kindOf(l) {
        var a = String(l.action || '');
        return kinds.filter(function (k) { return k[0].test(a); })[0] || kinds[kinds.length - 1];
    }

    function detailCell(l) {
        var td = el('td', 'ad-detail');
        var items = diffItems(l);
        if (items.length) {
            var ul = el('ul', 'ad-diff');
            items.forEach(function (d, i) {
                var li = el('li');
                li.hidden = i >= SHOWN;
                li.appendChild(el('span', 'ad-diff__key', d.label));
                if (d.from !== null) {
                    li.appendChild(el('span', 'ad-diff__old', d.from));
                    li.appendChild(el('span', 'ad-diff__arrow', '→'));
                    li.appendChild(el('span', 'ad-diff__new', d.to));
                } else {
                    li.appendChild(el('span', 'ad-diff__val', d.to));
                }
                ul.appendChild(li);
            });
            td.appendChild(ul);
            if (items.length > SHOWN) {
                var more = el('button', 'ad-more', 'ดูอีก ' + (items.length - SHOWN) + ' ค่า');
                more.type = 'button';
                more.setAttribute('aria-expanded', 'false');
                more.addEventListener('click', function () {
                    var open = more.getAttribute('aria-expanded') !== 'true';
                    more.setAttribute('aria-expanded', String(open));
                    more.textContent = open ? 'ย่อ' : 'ดูอีก ' + (items.length - SHOWN) + ' ค่า';
                    Array.prototype.forEach.call(ul.children, function (li, i) { li.hidden = !open && i >= SHOWN; });
                });
                td.appendChild(more);
            }
        }
        if (l.reason) {
            var why = el('p', 'ad-reason');
            why.appendChild(el('span', '', 'เหตุผล '));
            why.appendChild(document.createTextNode(reasonText(l.reason)));
            td.appendChild(why);
        }
        if (!items.length && !l.reason) {
            td.appendChild(el('span', 'muted', '–'));
        }
        return td;
    }

    function render() {
        var list = logs;
        renderSummary(list);
        var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
        page = Math.min(page, pages);
        renderPager(pages);
        var body = $('auRows');
        body.textContent = '';
        if (!list.length) {
            var tr0 = el('tr');
            var td0 = el('td');
            td0.colSpan = 4;
            var e = el('div', 'empty empty--sm');
            e.appendChild(el('b', '', filtered() ? 'ไม่พบรายการตามตัวกรอง' : 'ยังไม่มีบันทึกการใช้งาน'));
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
            var time = el('td', 'ad-time');
            time.appendChild(el('b', 'block', dayText(l.created_at)));
            time.appendChild(el('small', '', timeText(l.created_at)));
            tr.appendChild(time);
            var who = el('td');
            var wrap = el('div', 'au-user');
            wrap.appendChild(el('span', 'au-avatar' + (l.actor_name ? '' : ' ad-avatar--sys'), l.actor_name ? initials(l.actor_name) : 'ระบบ'.charAt(0)));
            var t = el('div');
            t.appendChild(el('b', 'block', l.actor_name || 'ระบบ'));
            t.appendChild(el('small', 'muted', l.actor_email || (l.ip_address ? 'IP ' + l.ip_address : '')));
            wrap.appendChild(t);
            who.appendChild(wrap);
            tr.appendChild(who);
            var act = el('td', 'ad-act');
            var kind = kindOf(l);
            act.appendChild(el('span', 'ad-kind ad-kind--' + kind[1], kind[2]));
            act.appendChild(el('b', 'block', actionLabels[l.action] || String(l.action || '–')));
            var target = actionTarget(l);
            act.appendChild(el('small', 'muted', target.indexOf(typeLabel(typeOf(l))) === 0 ? target : typeLabel(typeOf(l)) + (target ? ' · ' + target : '')));
            tr.appendChild(act);
            tr.appendChild(detailCell(l));
            body.appendChild(tr);
        });
        $('auCount').textContent = 'แสดง ' + num(start + 1) + ' – ' + num(start + shown.length) + ' จาก ' + num(total) + ' รายการ';
    }

    $('auPager').addEventListener('click', function (e) {
        var b = e.target.closest('[data-page]');
        if (b && !b.disabled) {
            page = Number(b.dataset.page);
            render();
            var cur = $('auPager').querySelector('[aria-current]');
            if (cur) {
                cur.focus({ preventScroll: true });
            }
            if ($('auSheet').getBoundingClientRect().top < 0) {
                $('auSheet').scrollIntoView({ block: 'start' });
            }
        }
    });

    ['auFrom', 'auTo', 'auType'].forEach(function (id) {
        $(id).addEventListener('change', function () { page = 1; load(false); });
    });
    var searchTimer = null;
    $('auSearch').addEventListener('input', function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () { page = 1; load(false); }, 350);
    });
    $('auClear').addEventListener('click', function () {
        clearTimeout(searchTimer);
        ['auFrom', 'auTo', 'auType', 'auSearch'].forEach(function (id) { $(id).value = ''; });
        page = 1;
        load(false);
        $('auFrom').focus();
    });

    // ---------- ส่งออก ----------
    $('auExport').addEventListener('click', function () {
        var list = logs;
        var rows = [['เวลา', 'ผู้ทำ', 'อีเมล', 'ประเภท', 'รายการ', 'ค่าเดิม → ค่าใหม่', 'เหตุผล', 'IP']].concat(list.map(function (l) {
            return [l.created_at, l.actor_name || 'ระบบ', l.actor_email || '', typeLabel(typeOf(l)), actionText(l), changes(l), reasonText(l.reason), l.ip_address || ''];
        }));
        var csv = '﻿' + rows.map(function (r) { return r.map(Api.csvCell).join(','); }).join('\r\n');
        var a = el('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        a.download = 'audit-logs-' + Api.localDay() + '.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
    });
})();
