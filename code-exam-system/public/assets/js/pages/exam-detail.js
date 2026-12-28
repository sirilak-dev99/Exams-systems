(function () {
    'use strict';

    var root = document.getElementById('examDetail');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var examId = root.dataset.exam;
    var bloom = JSON.parse(root.dataset.bloom || '{}');
    var bloomCodes = Object.keys(bloom);
    var kindLabels = { quiz: 'Quiz เก็บคะแนน', midterm: 'กลางภาค', final: 'ปลายภาค', pre_post: 'Pre/Post-test' };
    var statusLabels = { live: 'กำลังสอบ', ended: 'หมดเวลาสอบ', published: 'เผยแพร่', draft: 'ฉบับร่าง', closed: 'ปิดการสอบ', archived: 'เก็บถาวร' };
    var showLabels = { never: 'ไม่แสดงคะแนน', after_submit: 'ทันทีหลังส่ง', after_close: 'หลังปิดการสอบ', after_announce: 'เมื่ออาจารย์ประกาศผล' };
    var grantLabels = { normal: 'ปกติ', make_up: 'สอบซ่อม', late: 'สอบช้า', legacy: 'สอบย้อนหลัง' };
    var missingLabels = {
        NO_QUESTIONS: 'ยังไม่มีข้อสอบในชุด',
        NO_SECTIONS: 'ยังไม่ได้เลือกกลุ่มเรียน',
        NO_ELIGIBLE_STUDENTS: 'ยังไม่มีนิสิตที่มีสิทธิ์สอบ',
        INVALID_TIME_WINDOW: 'ช่วงเวลาสอบไม่ถูกต้อง',
        INVALID_DURATION: 'เวลาทำข้อสอบไม่ถูกต้อง',
        INVALID_MAX_ATTEMPTS: 'จำนวนครั้งที่สอบได้ไม่ถูกต้อง',
        INVALID_OBJECTIVE_ANSWER_KEY: 'มีข้อปรนัยหรือถูก/ผิดที่เฉลยไม่ถูกต้อง'
    };
    var days = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var PAGE_SIZE = 10;

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text !== undefined && text !== null) {
            node.textContent = text;
        }
        return node;
    }

    function option(value, label) {
        var o = el('option', '', label);
        o.value = value;
        return o;
    }

    function setAlert(box, text) {
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function setFieldError(input, text) {
        var box = $(input.id + 'Error');
        input.setAttribute('aria-invalid', text ? 'true' : 'false');
        if (box) {
            box.textContent = text || '';
            box.hidden = !text;
        }
    }

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function parseSql(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(value || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
    }

    function hm(d) {
        return pad(d.getHours()) + ':' + pad(d.getMinutes());
    }

    function thaiDate(d, withDay) {
        return (withDay ? days[d.getDay()] + ' ' : '') + d.getDate() + ' ' + months[d.getMonth()] + ' ' + (d.getFullYear() + 543);
    }

    function fullDateTime(value) {
        var d = parseSql(value);
        return d ? thaiDate(d, true) + ' ' + hm(d) + ' น.' : '—';
    }

    function windowText(open, close) {
        var a = parseSql(open);
        var b = parseSql(close);
        if (!a || !b) {
            return 'ตามเวลาชุดสอบ';
        }
        var today = new Date();
        var sameDay = a.toDateString() === b.toDateString();
        var day = a.toDateString() === today.toDateString() ? 'วันนี้' : a.getDate() + ' ' + months[a.getMonth()];
        return sameDay ? day + ' ' + hm(a) + '–' + hm(b) : day + ' ' + hm(a) + ' – ' + b.getDate() + ' ' + months[b.getMonth()] + ' ' + hm(b);
    }

    function toLocalInput(d) {
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + hm(d);
    }

    function toSql(value) {
        return value ? value.replace('T', ' ') + ':00' : null;
    }

    function code(id) {
        return Api.questionCode(id);
    }

    function num(v) {
        return String(Number(v));
    }

    function statusOf(exam) {
        if (exam.status === 'published') {
            var now = new Date();
            var open = parseSql(exam.open_at);
            var close = parseSql(exam.close_at);
            if (open && close && now >= open && now <= close) {
                return 'live';
            }
            if (close && now > close) {
                return 'ended';
            }
        }
        return exam.status;
    }

    function notice(text) {
        UI.toast(text);
    }

    // ---------- สถานะ ----------
    var detail = null;
    var offering = null;
    var eligibilities = [];
    var candidates = null;
    var elView = '';
    var questionInfo = {};
    var chapters = {};
    var page = 1;

    // ---------- โหลดข้อมูล ----------
    function load() {
        if (!/^\d+$/.test(examId) || examId === '0') {
            setAlert($('edError'), 'ไม่พบชุดสอบที่ต้องการ');
            return Promise.resolve();
        }
        return Promise.all([
            Api.get('/exams/' + encodeURIComponent(examId)),
            Api.get('/course-offerings'),
            Api.get('/exams/' + encodeURIComponent(examId) + '/eligibilities'),
            Api.get('/questions'),
            Api.get('/exams'),
            Api.get('/exams/' + encodeURIComponent(examId) + '/eligibilities/candidates')
        ]).then(function (r) {
            if (!r[0].ok) {
                UI.loadFailed($('edError'), r[0], { href: '/exams', label: '← กลับไปจัดการชุดสอบ' });
                return;
            }
            detail = r[0].data;
            var x = detail.exam;
            offering = (r[1].ok ? r[1].data.course_offerings || [] : []).filter(function (o) { return String(o.id_course_offerings) === String(x.course_offerings_id); })[0] || null;
            eligibilities = r[2].ok ? r[2].data.eligibilities || [] : [];
            candidates = r[5].ok ? r[5].data.candidates || [] : null;
            questionInfo = {};
            (r[3].ok ? r[3].data.questions || [] : []).forEach(function (q) { questionInfo[q.id_questions] = q; });
            var parent = x.parent_exam_id ? (r[4].ok ? r[4].data.exams || [] : []).filter(function (e) { return String(e.id_exams) === String(x.parent_exam_id); })[0] : null;
            return Api.get('/courses/' + encodeURIComponent(x.courses_id) + '/chapters').then(function (c) {
                chapters = {};
                (c.ok ? c.data.chapters || [] : []).forEach(function (ch) { chapters[ch.id_chapters] = ch; });
                render(parent);
            });
        });
    }

    // ---------- แท็บ ----------
    var tabList = $('edTabs');
    var tabs = Array.prototype.slice.call(tabList.querySelectorAll('[data-tab]'));
    var ink = el('span', 'cv-tabs__ink');
    var tabsOpen = false;
    var jumpToRequests = window.location.hash === '#edMuPanel';
    ink.setAttribute('aria-hidden', 'true');
    tabList.insertBefore(ink, tabList.firstChild);

    function visibleTabs() {
        return tabs.filter(function (t) { return !t.hidden; });
    }

    function currentTab() {
        return tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0];
    }

    function updateFade() {
        var max = tabList.scrollWidth - tabList.clientWidth;
        tabList.classList.toggle('is-fade-start', max > 1 && tabList.scrollLeft > 1);
        tabList.classList.toggle('is-fade-end', max > 1 && tabList.scrollLeft < max - 1);
    }

    function moveInk() {
        updateFade();
        var t = currentTab();
        if (t && t.offsetWidth) {
            ink.style.width = t.offsetWidth + 'px';
            ink.style.transform = 'translateX(' + t.offsetLeft + 'px)';
            ink.classList.add('is-ready');
        }
    }

    function selectTab(key, focus) {
        if (key === 'edMuPanel') {
            key = 'special';
        }
        var target = visibleTabs().filter(function (t) { return t.dataset.tab === key; })[0] || tabs[0];
        tabs.forEach(function (t) {
            var on = t === target;
            t.setAttribute('aria-selected', String(on));
            t.tabIndex = on ? 0 : -1;
            $('edPanel-' + t.dataset.tab).hidden = !on;
        });
        moveInk();
        if (target.offsetLeft < tabList.scrollLeft || target.offsetLeft + target.offsetWidth > tabList.scrollLeft + tabList.clientWidth) {
            tabList.scrollLeft = target.offsetLeft - 24;
        }
        if (focus) {
            target.focus({ preventScroll: true });
        }
        window.history.replaceState(null, '', window.location.pathname + window.location.search + (target === tabs[0] ? '' : '#' + target.dataset.tab));
    }

    function openTabs() {
        if (tabsOpen) {
            return;
        }
        tabsOpen = true;
        wantedTab = window.location.hash.replace('#', '');
        syncTabs();
        selectTab(wantedTab, false);
    }

    var wantedTab = '';

    function syncTabs() {
        [['people', 'elPanel'], ['codes', 'ecPanel']].forEach(function (p) {
            var tab = $('edTab-' + p[0]);
            tab.hidden = $(p[1]).hidden;
            if (tabsOpen && !tab.hidden && wantedTab === p[0] && currentTab()) {
                wantedTab = '';
                selectTab(p[0], false);
            } else if (tab.hidden && tab.getAttribute('aria-selected') === 'true') {
                selectTab('overview', false);
            }
        });
        moveInk();
    }

    new MutationObserver(syncTabs).observe($('elPanel'), { attributes: true, attributeFilter: ['hidden'] });
    new MutationObserver(syncTabs).observe($('ecPanel'), { attributes: true, attributeFilter: ['hidden'] });
    window.addEventListener('resize', moveInk);
    tabList.addEventListener('scroll', updateFade, { passive: true });
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(moveInk);
    }
    window.addEventListener('hashchange', function () { selectTab(window.location.hash.replace('#', ''), false); });

    tabList.addEventListener('click', function (e) {
        var t = e.target.closest('[data-tab]');
        if (t) {
            wantedTab = '';
            selectTab(t.dataset.tab, false);
        }
    });

    tabList.addEventListener('keydown', function (e) {
        var list = visibleTabs();
        var i = list.indexOf(currentTab());
        var next = { ArrowRight: (i + 1) % list.length, ArrowLeft: (i - 1 + list.length) % list.length, Home: 0, End: list.length - 1 }[e.key];
        if (next !== undefined) {
            e.preventDefault();
            selectTab(list[next].dataset.tab, true);
        }
    });

    root.querySelectorAll('[data-goto]').forEach(function (a) {
        a.addEventListener('click', function (e) {
            e.preventDefault();
            selectTab(a.dataset.goto, true);
        });
    });

    // ---------- หัวคอลัมน์ในตารางบนมือถือ ----------
    ['elRows', 'edGrants', 'edQuestions', 'ecHistory'].forEach(function (id) {
        var body = $(id);
        var heads = body.closest('table').querySelectorAll('thead th');
        new MutationObserver(function () {
            Array.prototype.forEach.call(body.rows, function (tr) {
                if (tr.cells.length === heads.length) {
                    Array.prototype.forEach.call(tr.cells, function (td, i) { td.dataset.label = heads[i].textContent; });
                }
            });
        }).observe(body, { childList: true });
    });

    // ---------- วาดหน้า ----------
    function render(parent) {
        var x = detail.exam;
        var status = statusOf(x);
        document.title = x.title + ' · ' + document.title.split('·').slice(1).join('·').trim();
        $('edBody').hidden = false;
        openTabs();
        $('edCrumb').textContent = x.title;
        $('edTitle').textContent = x.title;
        $('edStatus').className = 'badge ex-status--' + status;
        $('edStatus').textContent = statusLabels[status] || status;
        $('edMeta').textContent = [
            kindLabels[x.kind] || x.kind,
            offering ? offering.course_code + ' ' + offering.course_name + ' ' + offering.term_no + '/' + offering.academic_year : null,
            x.open_at ? windowText(x.open_at, x.close_at) : null
        ].filter(Boolean).join(' · ');

        $('edEdit').hidden = x.status === 'archived';
        $('edEdit').lastChild.nodeValue = x.status === 'published' ? ' ดูการตั้งค่า' : ' แก้ไข';
        $('edEdit').href = Api.url('/exams/create?edit=' + encodeURIComponent(x.id_exams));
        $('edProctor').hidden = x.status !== 'published';
        $('edProctor').href = Api.url('/exams?proctor=' + encodeURIComponent(x.id_exams));
        $('edReport').hidden = x.status === 'draft';
        $('edReport').href = Api.url('/exams?report=' + encodeURIComponent(x.id_exams));
        $('edReport').className = 'btn ' + (x.status === 'published' ? 'qbk-ghost' : 'slc-head__btn');
        $('edCopy').href = Api.url('/exams/create?copy=' + encodeURIComponent(x.id_exams));
        $('edMakeup').hidden = x.status !== 'closed';
        $('edMakeup').href = Api.url('/exams/create?copy=' + encodeURIComponent(x.id_exams) + '&makeup=1');
        var primary = $('edPrimary');
        primary.hidden = x.status !== 'draft' && x.status !== 'published';
        primary.className = 'btn ' + (x.status === 'published' ? 'qbk-ghost' : 'slc-head__btn');
        primary.dataset.act = x.status === 'published' ? 'close' : 'publish';
        primary.textContent = x.status === 'draft' ? '▷ เผยแพร่ชุดสอบ' : 'ปิดการสอบ';
        $('edAnnounce').hidden = !(status === 'ended' && x.show_answer === 'after_announce');

        var eligible = eligibilities.filter(function (e) { return e.status === 'eligible'; });
        var total = Number(detail.total_score);
        var pass = offering && offering.pass_percent !== null && offering.pass_percent !== undefined ? Number(offering.pass_percent) : null;
        $('edStatQ').textContent = detail.total_questions + ' ข้อ';
        $('edStatScore').textContent = num(total) + ' คะแนน';
        $('edStatPass').textContent = 'คะแนนเต็ม' + (pass !== null ? ' · ผ่าน ' + num(Math.ceil(total * pass) / 100) + ' (' + num(pass) + '%)' : '');
        $('edStatTime').textContent = x.duration_min + ' นาที';
        $('edStatPeople').textContent = eligible.length + ' คน';

        renderFacts(parent, eligible);
        renderRules(pass, total);
        renderGrants(eligible);
        renderRoster();
        renderBloom();
        renderQuestions();
    }

    function addFact(dl, label, value) {
        var item = el('div');
        item.appendChild(el('dt', '', label));
        item.appendChild(el('dd', '', value));
        dl.appendChild(item);
    }

    function renderFacts(parent, eligible) {
        var x = detail.exam;
        var dl = $('edFacts');
        dl.textContent = '';
        var count = {};
        eligible.forEach(function (e) { count[e.sections_id] = (count[e.sections_id] || 0) + 1; });
        addFact(dl, 'รายวิชา', offering ? offering.course_code + ' ' + offering.course_name + ' · ' + offering.term_no + '/' + offering.academic_year : '—');
        addFact(dl, 'กลุ่มเรียนที่สอบ', (detail.sections || []).map(function (s) {
            return 'กลุ่ม ' + s.section_no + ' · ' + (count[s.sections_id] || 0) + ' คน';
        }).join(', ') || 'ยังไม่ได้เลือก');
        addFact(dl, 'เปิดให้เริ่มสอบ', fullDateTime(x.open_at));
        addFact(dl, 'ปิดรับคำตอบ', fullDateTime(x.close_at));
        addFact(dl, 'เวลาทำข้อสอบ', x.duration_min + ' นาทีต่อคน');
        var created = parseSql(x.created_at);
        var published = parseSql(x.published_at);
        var creator = String(x.created_by) === root.dataset.user ? ' โดย ' + root.dataset.userName : '';
        addFact(dl, 'สร้างเมื่อ', created ? thaiDate(created) + creator : '—');
        addFact(dl, 'เผยแพร่เมื่อ', published ? thaiDate(published) : 'ยังไม่ได้เผยแพร่');
        addFact(dl, 'ชุดต้นฉบับ', parent ? parent.title : (x.parent_exam_id ? 'ชุดสอบ #' + x.parent_exam_id : 'ไม่มี (ชุดใหม่)'));
    }

    function addRule(dl, label, value) {
        var item = el('div');
        item.appendChild(el('dt', '', label));
        item.appendChild(el('dd', '', value));
        dl.appendChild(item);
    }

    function renderRules(pass, total) {
        var x = detail.exam;
        var dl = $('edRules');
        dl.textContent = '';
        addRule(dl, 'วิธีจัดข้อ', x.mode === 'blueprint' ? 'สุ่มจากคลังตามสัดส่วน (ทุกคนได้ข้อเดียวกัน)' : 'เลือกข้อเอง (ทุกคนได้ข้อเดียวกัน)');
        addRule(dl, 'สลับลำดับข้อ', Number(x.shuffle_questions) === 1 ? 'สลับ (แต่ละคนได้ลำดับต่างกัน)' : 'ไม่สลับ');
        addRule(dl, 'จำนวนครั้งที่สอบได้', x.max_attempts + ' ครั้ง');
        addRule(dl, 'หมดเวลา', 'ส่งคำตอบอัตโนมัติ · ผ่อนผัน ' + x.grace_period_min + ' นาที');
        addRule(dl, 'แสดงคะแนนให้นิสิต', showLabels[x.show_answer] || 'ไม่ระบุ');
        addRule(dl, 'รหัสเข้าสอบ', Number(x.require_exam_code) === 1
            ? 'ต้องใช้ · หมดอายุใน ' + x.access_code_ttl_min + ' นาที' + (Number(x.require_code_on_resume) === 1 ? ' · ขอรหัสใหม่เมื่อกลับเข้าสอบ' : '')
            : 'ไม่ต้องใช้');
        addRule(dl, 'บันทึกพิกัด', Number(x.require_location_consent) === 1 ? 'บันทึก (ขอความยินยอม)' : 'ไม่บันทึก');
        addRule(dl, 'เกณฑ์ผ่าน (จากรายวิชาภาคนี้)', pass !== null ? num(pass) + '% (' + num(Math.ceil(total * pass) / 100) + ' คะแนน)' : 'ไม่ระบุ');
    }

    // ---------- รายชื่อผู้มีสิทธิ์สอบ (เทียบกับนิสิตในกลุ่มเรียน) ----------
    function roster() {
        var inExam = {};
        (detail.sections || []).forEach(function (s) { inExam[String(s.sections_id)] = s.section_no; });
        var byUser = {};
        eligibilities.forEach(function (e) {
            var prev = byUser[e.users_id];
            if (!prev || e.status === 'eligible') {
                byUser[e.users_id] = e;
            }
        });
        var rows = [];
        var seen = {};
        (candidates || []).forEach(function (c) {
            if (!inExam[String(c.section_id)] || seen[c.user_id]) {
                return;
            }
            seen[c.user_id] = true;
            var e = byUser[c.user_id];
            rows.push({ code: c.student_code, name: c.display_name, email: c.email, section: c.section_no, sectionId: c.section_id, userId: c.user_id, elig: e || null, state: e ? (e.status === 'eligible' ? 'yes' : 'revoked') : 'no' });
        });
        eligibilities.forEach(function (e) {
            if (!seen[e.users_id] && e === byUser[e.users_id]) {
                seen[e.users_id] = true;
                rows.push({ code: e.student_code, name: e.display_name, email: e.email, section: e.section_no, sectionId: e.sections_id, userId: e.users_id, elig: e, state: e.status === 'eligible' ? 'left' : 'revoked' });
            }
        });
        var order = { no: 0, left: 1, revoked: 2, yes: 3 };
        rows.sort(function (a, b) { return order[a.state] - order[b.state] || String(a.code).localeCompare(String(b.code)); });
        return rows;
    }

    var elLabels = { yes: ['มีสิทธิ์สอบ', 'published'], no: ['ยังไม่มีสิทธิ์', 'draft'], revoked: ['ยกเลิกสิทธิ์แล้ว', 'archived'], left: ['มีสิทธิ์ · ไม่อยู่ในกลุ่มเรียนแล้ว', 'closed'] };

    function renderRoster() {
        var panel = $('elPanel');
        if (candidates === null) {
            panel.hidden = true;
            return;
        }
        panel.hidden = false;
        var rows = roster();
        var n = { yes: 0, no: 0, revoked: 0, left: 0 };
        rows.forEach(function (r) { n[r.state]++; });
        var editable = detail.exam.status !== 'archived';
        $('elSub').textContent = 'มีสิทธิ์ ' + (n.yes + n.left) + ' คน' + (n.no ? ' · นิสิตในกลุ่มที่ยังไม่มีสิทธิ์ ' + n.no + ' คน' : ' · ครบทุกคนในกลุ่มเรียนที่สอบ') + (n.revoked ? ' · ยกเลิกแล้ว ' + n.revoked + ' คน' : '');
        var addAll = $('elAddAll');
        addAll.hidden = !editable || !n.no;
        addAll.textContent = '+ ให้สิทธิ์ทุกคนที่ยังไม่มี (' + n.no + ')';

        var filter = $('elFilter');
        filter.textContent = '';
        [['', 'ทั้งหมด', rows.length], ['no', 'ยังไม่มีสิทธิ์', n.no], ['yes', 'มีสิทธิ์สอบ', n.yes + n.left], ['revoked', 'ยกเลิกแล้ว', n.revoked]].forEach(function (f) {
            if (f[0] && !f[2]) {
                return;
            }
            var b = el('button', 'er-chip' + (elView === f[0] ? ' is-on' : ''), f[1] + ' ' + f[2]);
            b.type = 'button';
            b.setAttribute('aria-pressed', String(elView === f[0]));
            b.dataset.view = f[0];
            filter.appendChild(b);
        });

        var q = $('elSearch').value.trim().toLowerCase();
        var body = $('elRows');
        body.textContent = '';
        var shown = rows.filter(function (r) {
            var st = r.state === 'left' ? 'yes' : r.state;
            return (!elView || st === elView) && (!q || [r.code, r.name, r.email].join(' ').toLowerCase().indexOf(q) !== -1);
        });
        if (!shown.length) {
            var tr0 = el('tr');
            var td0 = el('td', 'muted center', rows.length ? 'ไม่พบนิสิตตามตัวกรอง' : 'ยังไม่มีนิสิตลงทะเบียนในกลุ่มเรียนที่สอบ');
            td0.colSpan = 5;
            tr0.appendChild(td0);
            body.appendChild(tr0);
            return;
        }
        shown.forEach(function (r) {
            var tr = el('tr');
            tr.appendChild(el('td', 'code nowrap', r.code || '—'));
            var who = el('td');
            who.appendChild(el('b', 'block', r.name || '—'));
            who.appendChild(el('small', 'muted', r.email || ''));
            tr.appendChild(who);
            tr.appendChild(el('td', 'nowrap', 'กลุ่ม ' + (r.section || '—')));
            var st = el('td');
            st.appendChild(el('span', 'badge ex-status--' + elLabels[r.state][1], elLabels[r.state][0]));
            tr.appendChild(st);
            var act = el('td', 'center nowrap');
            if (editable && r.state === 'no') {
                var add = el('button', 'btn btn--secondary btn--sm', 'ให้สิทธิ์');
                add.type = 'button';
                add.dataset.elAdd = r.userId + '|' + r.sectionId;
                add.setAttribute('aria-label', 'ให้สิทธิ์สอบแก่ ' + r.name);
                act.appendChild(add);
            } else if (editable && (r.state === 'yes' || r.state === 'left')) {
                var rm = el('button', 'ed-revoke', 'ยกเลิกสิทธิ์');
                rm.type = 'button';
                rm.dataset.elRevoke = r.elig.id_exam_eligibilities;
                rm.dataset.name = r.name || '';
                rm.setAttribute('aria-label', 'ยกเลิกสิทธิ์สอบของ ' + r.name);
                act.appendChild(rm);
            } else {
                act.appendChild(el('span', 'muted', '—'));
            }
            tr.appendChild(act);
            body.appendChild(tr);
        });
    }

    function addEligible(list) {
        var path = '/exams/' + encodeURIComponent(examId) + '/eligibilities';
        var failed = [];
        var i = 0;
        function next() {
            if (i >= list.length) {
                return Promise.resolve();
            }
            var r = list[i++];
            return Api.post(path, { users_id: r.userId, sections_id: r.sectionId }, { quiet: true }).then(function (res) {
                if (!res.ok) {
                    failed.push((r.code || r.name) + ': ' + res.error.message);
                }
                return next();
            });
        }
        return next().then(function () { return failed; });
    }

    function afterAdd(list, failed, btn) {
        load().then(function () {
            if (btn) {
                btn.disabled = false;
            }
            var ok = list.length - failed.length;
            setAlert($('edError'), failed.length ? 'ให้สิทธิ์ไม่สำเร็จ ' + failed.length + ' คน · ' + failed.slice(0, 3).join(' · ') : '');
            if (ok) {
                notice('ให้สิทธิ์สอบแล้ว ' + ok + ' คน');
            }
        });
    }

    $('elAddAll').addEventListener('click', function () {
        var btn = this;
        var list = roster().filter(function (r) { return r.state === 'no'; });
        if (!list.length) {
            return;
        }
        UI.confirm({ title: 'ให้สิทธิ์สอบ ' + list.length + ' คน', text: 'นิสิตที่อยู่ในกลุ่มเรียนแต่ยังไม่มีสิทธิ์สอบชุดนี้จะเข้าสอบได้ตามเวลาของชุดสอบ', ok: 'ให้สิทธิ์ทั้งหมด' }).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            btn.textContent = 'กำลังให้สิทธิ์…';
            addEligible(list).then(function (failed) { afterAdd(list, failed, btn); });
        });
    });

    $('elRows').addEventListener('click', function (e) {
        var add = e.target.closest('[data-el-add]');
        if (add) {
            var parts = add.dataset.elAdd.split('|');
            var r = roster().filter(function (x) { return String(x.userId) === parts[0] && String(x.sectionId) === parts[1]; });
            add.disabled = true;
            addEligible(r).then(function (failed) { afterAdd(r, failed, null); });
            return;
        }
        var rm = e.target.closest('[data-el-revoke]');
        if (!rm) {
            return;
        }
        UI.prompt({ title: 'ยกเลิกสิทธิ์สอบ', text: (rm.dataset.name || 'นิสิตคนนี้') + ' จะเข้าสอบชุดนี้ไม่ได้ · ผลสอบที่ส่งแล้วยังอยู่', label: 'เหตุผล (ไม่บังคับ)', ok: 'ยกเลิกสิทธิ์' }).then(function (reason) {
            if (reason === null) {
                return;
            }
            rm.disabled = true;
            Api.post('/eligibilities/' + encodeURIComponent(rm.dataset.elRevoke) + '/revoke', { reason: reason }).then(function (res) {
                if (!res.ok) {
                    rm.disabled = false;
                    setAlert($('edError'), res.error.message);
                    return;
                }
                setAlert($('edError'), '');
                load().then(function () { notice('ยกเลิกสิทธิ์สอบแล้ว'); });
            });
        });
    });

    $('elFilter').addEventListener('click', function (e) {
        var b = e.target.closest('[data-view]');
        if (b) {
            elView = b.dataset.view;
            renderRoster();
        }
    });
    $('elSearch').addEventListener('input', renderRoster);

    // ---------- สิทธิ์สอบพิเศษ ----------
    function specialGrants() {
        var list = [];
        eligibilities.forEach(function (e) {
            (e.grants || []).forEach(function (g) {
                if (g.grant_type !== 'normal' && g.status === 'active') {
                    list.push({ e: e, g: g });
                }
            });
        });
        return list;
    }

    function renderGrants(eligible) {
        var x = detail.exam;
        var list = specialGrants();
        $('edGrantSub').textContent = 'ผู้มีสิทธิ์ปกติ ' + eligible.length + ' คนตามกลุ่มเรียน · ให้สิทธิ์สอบซ่อม สอบช้า หรือย้อนหลังเป็นรายคนได้พร้อมเหตุผล';
        $('edGrantNew').hidden = !eligible.length || x.status === 'archived';
        var body = $('edGrants');
        body.textContent = '';
        if (!list.length) {
            var tr0 = el('tr');
            var td0 = el('td');
            td0.colSpan = 6;
            var empty = el('div', 'empty empty--sm');
            empty.appendChild(el('b', '', 'ยังไม่มีสิทธิ์สอบพิเศษ'));
            td0.appendChild(empty);
            tr0.appendChild(td0);
            body.appendChild(tr0);
            return;
        }
        list.forEach(function (item) {
            var tr = el('tr');
            var who = el('td');
            who.appendChild(el('b', 'block', item.e.display_name));
            who.appendChild(el('small', 'muted', item.e.student_code || ''));
            tr.appendChild(who);
            var type = el('td');
            type.appendChild(el('span', 'qb-pill ed-grant--' + item.g.grant_type, grantLabels[item.g.grant_type] || item.g.grant_type));
            if (capLabels[item.g.score_cap_policy]) {
                type.appendChild(el('small', 'block muted', capLabels[item.g.score_cap_policy]));
            }
            tr.appendChild(type);
            tr.appendChild(el('td', 'nowrap', windowText(item.g.open_at, item.g.close_at)));
            tr.appendChild(el('td', 'nowrap', item.g.max_attempts ? item.g.max_attempts + ' ครั้ง' : 'ตามชุดสอบ'));
            var why = el('td');
            why.appendChild(el('span', 'block', item.g.reason || '—'));
            var approved = parseSql(item.g.approved_at || item.g.created_at);
            why.appendChild(el('small', 'muted', approved ? 'อนุมัติเมื่อ ' + thaiDate(approved) : ''));
            tr.appendChild(why);
            var act = el('td', 'center');
            var revoke = el('button', 'ed-revoke', 'เพิกถอน');
            revoke.type = 'button';
            revoke.dataset.revoke = item.g.id_exam_eligibility_grants;
            revoke.setAttribute('aria-label', 'เพิกถอนสิทธิ์ของ ' + item.e.display_name);
            act.appendChild(revoke);
            tr.appendChild(act);
            body.appendChild(tr);
        });
    }

    $('edGrants').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-revoke]');
        if (!btn) {
            return;
        }
        UI.prompt({ title: 'เพิกถอนสิทธิ์สอบ', text: 'นิสิตคนนี้จะเข้าสอบด้วยสิทธิ์นี้ไม่ได้อีก', label: 'เหตุผล (ไม่บังคับ)', ok: 'เพิกถอนสิทธิ์' }).then(function (reason) {
            if (reason === null) {
                return;
            }
            btn.disabled = true;
            Api.post('/eligibility-grants/' + encodeURIComponent(btn.dataset.revoke) + '/revoke', { reason: reason }).then(function (res) {
                if (!res.ok) {
                    btn.disabled = false;
                    setAlert($('edError'), res.error.message);
                    return;
                }
                setAlert($('edError'), '');
                load().then(function () { notice('เพิกถอนสิทธิ์แล้ว'); });
            });
        });
    });

    // ---------- บท × Bloom ----------
    function chapterOf(q) {
        var info = questionInfo[q.questions_id];
        return info && info.chapters_id ? String(info.chapters_id) : 'none';
    }

    function chapterName(key) {
        var ch = chapters[key];
        return ch ? Api.chapterLabel(ch) : 'ไม่ระบุบท';
    }

    function renderBloom() {
        var body = $('edBloom');
        body.textContent = '';
        var grid = {};
        var colTotal = {};
        (detail.questions || []).forEach(function (q) {
            var r = chapterOf(q);
            var b = Api.bloomKey(q.bloom_levels_code);
            grid[r] = grid[r] || {};
            grid[r][b] = (grid[r][b] || 0) + 1;
            colTotal[b] = (colTotal[b] || 0) + 1;
        });
        var rows = Object.keys(grid).sort(function (a, b) {
            var ca = chapters[a];
            var cb = chapters[b];
            return (ca ? ca.chapters_no : 999) - (cb ? cb.chapters_no : 999);
        });
        if (!rows.length) {
            var tr0 = el('tr');
            var td0 = el('td', '', 'ยังไม่มีข้อสอบในชุด');
            td0.colSpan = bloomCodes.length + 2;
            tr0.appendChild(td0);
            body.appendChild(tr0);
            return;
        }
        rows.forEach(function (r) {
            var tr = el('tr');
            tr.appendChild(el('th', '', chapterName(r)));
            var sum = 0;
            bloomCodes.forEach(function (b) {
                var n = grid[r][b] || 0;
                sum += n;
                tr.appendChild(el('td', 'center' + (n ? '' : ' muted'), n ? String(n) : '–'));
            });
            tr.appendChild(el('td', 'center ed-bloom__total', String(sum)));
            body.appendChild(tr);
        });
        var foot = el('tr', 'ed-bloom__foot');
        foot.appendChild(el('th', '', 'รวม'));
        var all = 0;
        bloomCodes.forEach(function (b) {
            all += colTotal[b] || 0;
            foot.appendChild(el('td', 'center', String(colTotal[b] || 0)));
        });
        foot.appendChild(el('td', 'center', String(all)));
        body.appendChild(foot);
    }

    // ---------- รายการข้อสอบ ----------
    function renderQuestions() {
        var x = detail.exam;
        var list = detail.questions || [];
        $('edQTitle').textContent = 'รายการข้อสอบในชุด (' + list.length + ' ข้อ)';
        $('edQSub').textContent = 'คะแนนกำหนดรายข้อ' + (Number(x.shuffle_questions) === 1 ? ' · ตั้งให้สลับลำดับข้อ' : '');
        $('edPrint').hidden = !list.length;
        var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
        page = Math.min(page, pages);
        var shown = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
        var body = $('edQuestions');
        body.textContent = '';
        if (!list.length) {
            var tr0 = el('tr');
            var td0 = el('td');
            td0.colSpan = 6;
            var empty = el('div', 'empty empty--sm');
            empty.appendChild(el('b', '', 'ยังไม่มีข้อสอบในชุดนี้'));
            td0.appendChild(empty);
            tr0.appendChild(td0);
            body.appendChild(tr0);
        }
        shown.forEach(function (q) {
            var tr = el('tr');
            tr.appendChild(el('td', '', String(q.sort_order)));
            var c = el('td');
            var link = el('button', 'ed-code', code(q.questions_id));
            link.type = 'button';
            link.dataset.question = q.questions_id;
            link.setAttribute('aria-label', 'ดูรายละเอียด ' + code(q.questions_id));
            c.appendChild(link);
            tr.appendChild(c);
            tr.appendChild(el('td', 'ed-qtext', q.text));
            tr.appendChild(el('td', '', chapterName(chapterOf(q))));
            tr.appendChild(el('td', 'nowrap', bloom[Api.bloomKey(q.bloom_levels_code)] || q.bloom_levels_code));
            tr.appendChild(el('td', 'center', num(q.score)));
            body.appendChild(tr);
        });
        $('edQCount').textContent = list.length ? 'แสดง ' + shown.length + ' จาก ' + list.length + ' ข้อ · กดรหัสข้อเพื่อดูรายละเอียด' : '';
        var nav = $('edPager');
        nav.textContent = '';
        if (pages > 1) {
            for (var i = 1; i <= pages; i++) {
                var b = el('button', 'pager__btn' + (i === page ? ' is-current' : ''), String(i));
                b.type = 'button';
                b.dataset.page = i;
                b.setAttribute('aria-label', 'หน้า ' + i);
                if (i === page) {
                    b.setAttribute('aria-current', 'page');
                }
                nav.appendChild(b);
            }
        }
    }

    $('edPager').addEventListener('click', function (e) {
        var b = e.target.closest('[data-page]');
        if (b) {
            page = Number(b.dataset.page);
            renderQuestions();
        }
    });

    // ---------- พิมพ์ชุดข้อสอบ ----------
    var typeLabels = { multiple_choice: 'ปรนัย', true_false: 'ถูก / ผิด', short_answer: 'เติมคำตอบสั้น', matching: 'จับคู่', essay: 'อัตนัย' };
    var thaiLetters = 'กขคดจฉชซฌญ';
    var versionCache = {};
    var scenarioCache = null;

    $('edPrint').addEventListener('click', function () {
        setAlert($('edPrintError'), '');
        showModal($('edPrintModal'), this, $('edPrintForm').querySelector('input[name="ppKind"]:checked'));
    });

    $('edPrintForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var btn = $('edPrintGo');
        var withKey = this.querySelector('input[name="ppKind"]:checked').value === 'key';
        setAlert($('edPrintError'), '');
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        paperData().then(function (items) {
            btn.disabled = false;
            btn.removeAttribute('aria-busy');
            hideModal();
            printPaper(items, withKey);
        }).catch(function (err) {
            btn.disabled = false;
            btn.removeAttribute('aria-busy');
            setAlert($('edPrintError'), 'เตรียมกระดาษข้อสอบไม่สำเร็จ: ' + err.message);
        });
    });

    function paperData() {
        var list = (detail.questions || []).slice().sort(function (a, b) {
            return (Number(a.sort_order) - Number(b.sort_order)) || (Number(a.id_exam_questions) - Number(b.id_exam_questions));
        });
        var ids = [];
        list.forEach(function (q) {
            if (!versionCache[q.question_version_id] && ids.indexOf(String(q.questions_id)) === -1) {
                ids.push(String(q.questions_id));
            }
        });
        return Promise.all(ids.map(function (id) {
            return Api.get('/questions/' + encodeURIComponent(id) + '/versions').then(function (res) {
                if (!res.ok) {
                    throw new Error(code(id) + ' ' + res.error.message);
                }
                (res.data.versions || []).forEach(function (v) { versionCache[v.id_question_versions] = v; });
            });
        })).then(function () {
            var items = list.map(function (q) {
                var v = versionCache[q.question_version_id] || null;
                var snap = v && v.content_snapshot && v.content_snapshot.question ? v.content_snapshot.question : {};
                var info = questionInfo[q.questions_id] || {};
                return {
                    q: q,
                    type: snap.type || q.type,
                    text: snap.text || q.text,
                    image: snap.image || info.image || null,
                    explanation: snap.explanation !== undefined ? snap.explanation : info.explanation,
                    scenarioId: snap.scenario_id !== undefined ? snap.scenario_id : info.scenario_id,
                    options: v ? (v.options || []).slice().sort(function (a, b) { return Number(a.sort_order) - Number(b.sort_order); }) : []
                };
            });
            var missing = items.filter(function (it) { return !versionCache[it.q.question_version_id]; });
            if (missing.length) {
                throw new Error('ไม่พบฉบับที่ชุดสอบใช้ของข้อ ' + missing.map(function (it) { return it.q.sort_order; }).join(', '));
            }
            var needScenario = items.some(function (it) { return it.scenarioId; });
            if (!needScenario || scenarioCache) {
                return items;
            }
            return Api.get('/question-scenarios').then(function (res) {
                scenarioCache = {};
                (res.ok ? res.data.scenarios || [] : []).forEach(function (s) { scenarioCache[s.id_question_scenarios] = s; });
                return items;
            });
        });
    }

    function seeded(seed) {
        var s = seed % 2147483647;
        if (s <= 0) {
            s += 2147483646;
        }
        return function () {
            s = s * 16807 % 2147483647;
            return (s - 1) / 2147483646;
        };
    }

    function shuffled(list, seed) {
        var out = list.slice();
        var rnd = seeded(seed);
        for (var i = out.length - 1; i > 0; i--) {
            var j = Math.floor(rnd() * (i + 1));
            var t = out[i];
            out[i] = out[j];
            out[j] = t;
        }
        return out;
    }

    function pairsOf(options) {
        return options.map(function (o) {
            var t = String(o.text || '');
            var at = t.indexOf('=');
            return at > 0 ? { left: t.slice(0, at).trim(), right: t.slice(at + 1).trim() } : null;
        }).filter(Boolean);
    }

    function optionLabel(o, i) {
        return o.label && String(o.label).trim() ? String(o.label).trim() : thaiLetters.charAt(i);
    }

    function correctOf(it) {
        return it.options.filter(function (o) { return Number(o.is_correct) === 1; });
    }

    function lines(n) {
        var box = el('div', 'pp-lines');
        for (var i = 0; i < n; i++) {
            box.appendChild(el('span'));
        }
        return box;
    }

    function paperHead(withKey) {
        var x = detail.exam;
        var head = el('header', 'pp-head');
        if (offering) {
            head.appendChild(el('p', 'pp-course', offering.course_code + ' ' + offering.course_name + ' · ภาคเรียนที่ ' + offering.term_no + '/' + offering.academic_year));
        }
        head.appendChild(el('h1', '', x.title));
        var open = parseSql(x.open_at);
        var facts = [
            kindLabels[x.kind] || x.kind,
            detail.total_questions + ' ข้อ',
            'คะแนนเต็ม ' + num(detail.total_score),
            'เวลา ' + x.duration_min + ' นาที'
        ];
        if (open) {
            facts.push('สอบวันที่ ' + thaiDate(open, true));
        }
        head.appendChild(el('p', 'pp-facts', facts.join(' · ')));
        if (withKey) {
            head.appendChild(el('p', 'pp-keyflag', 'ฉบับเฉลย สำหรับอาจารย์ ห้ามแจกนิสิต'));
            return head;
        }
        var who = el('div', 'pp-who');
        [['ชื่อ–นามสกุล', 'pp-who__name'], ['รหัสนิสิต', ''], ['กลุ่มเรียน', ''], ['เลขที่นั่งสอบ', '']].forEach(function (f) {
            var d = el('div', f[1]);
            d.appendChild(el('span', '', f[0]));
            d.appendChild(el('i'));
            who.appendChild(d);
        });
        head.appendChild(who);
        return head;
    }

    function paperIntro(items, withKey) {
        var count = {};
        items.forEach(function (it) {
            count[it.type] = count[it.type] || { n: 0, score: 0 };
            count[it.type].n++;
            count[it.type].score += Number(it.q.score);
        });
        var box = el('section', 'pp-intro');
        box.appendChild(el('h2', '', 'คำชี้แจง'));
        var ul = el('ul');
        ul.appendChild(el('li', '', 'ข้อสอบมีทั้งหมด ' + items.length + ' ข้อ คะแนนเต็ม ' + num(detail.total_score) + ' คะแนน เวลา ' + detail.exam.duration_min + ' นาที'));
        Object.keys(typeLabels).forEach(function (t) {
            if (count[t]) {
                ul.appendChild(el('li', '', typeLabels[t] + ' ' + count[t].n + ' ข้อ รวม ' + num(count[t].score) + ' คะแนน'));
            }
        });
        if (!withKey) {
            ul.appendChild(el('li', '', 'เขียนชื่อและรหัสนิสิตให้ครบก่อนลงมือทำ'));
        }
        box.appendChild(ul);
        return box;
    }

    function paperQuestion(it, no, withKey) {
        var art = el('article', 'pp-q');
        var head = el('div', 'pp-q__head');
        head.appendChild(el('b', 'pp-q__no', no + '.'));
        head.appendChild(el('p', 'pp-q__text', it.text));
        head.appendChild(el('span', 'pp-q__score', '(' + num(it.q.score) + ' คะแนน)'));
        art.appendChild(head);
        if (it.image) {
            art.appendChild(el('p', 'pp-note', '[มีภาพประกอบ ดูได้ในระบบ]'));
        }
        var body = el('div', 'pp-q__body');
        var right = correctOf(it);

        if (it.type === 'multiple_choice' || it.type === 'true_false') {
            if (it.type === 'multiple_choice' && right.length > 1) {
                body.appendChild(el('p', 'pp-note', 'เลือกได้มากกว่า 1 คำตอบ'));
            }
            var ol = el('ol', 'pp-opts' + (it.type === 'true_false' ? ' pp-opts--row' : ''));
            it.options.forEach(function (o, i) {
                var ok = withKey && Number(o.is_correct) === 1;
                var li = el('li', ok ? 'is-correct' : '');
                li.appendChild(el('b', 'pp-opts__mark', it.type === 'true_false' ? '○' : optionLabel(o, i) + '.'));
                li.appendChild(el('span', '', o.text));
                if (ok) {
                    li.appendChild(el('small', 'pp-ok', '✓ คำตอบที่ถูก'));
                }
                ol.appendChild(li);
            });
            body.appendChild(ol);
        } else if (it.type === 'matching') {
            var pairs = pairsOf(it.options);
            var rights = shuffled(pairs.map(function (p) { return p.right; }), Number(it.q.questions_id) * 7919 + 17);
            body.appendChild(el('p', 'pp-note', 'นำตัวอักษรจากคอลัมน์ขวามาเติมหน้าข้อในคอลัมน์ซ้ายให้ถูกคู่'));
            var grid = el('div', 'pp-match');
            var left = el('ol', 'pp-match__left');
            pairs.forEach(function (p, i) {
                var li = el('li');
                li.appendChild(el('b', '', (i + 1) + '.'));
                var blank = el('span', 'pp-blank', withKey ? thaiLetters.charAt(rights.indexOf(p.right)) : '');
                li.appendChild(blank);
                li.appendChild(el('span', '', p.left));
                left.appendChild(li);
            });
            var rcol = el('ul', 'pp-match__right');
            rights.forEach(function (r, i) {
                var li = el('li');
                li.appendChild(el('b', '', thaiLetters.charAt(i) + '.'));
                li.appendChild(el('span', '', r));
                rcol.appendChild(li);
            });
            grid.appendChild(left);
            grid.appendChild(rcol);
            body.appendChild(grid);
        } else if (it.type === 'short_answer') {
            var ans = el('div', 'pp-answer');
            ans.appendChild(el('span', '', 'ตอบ'));
            ans.appendChild(el('i', '', withKey ? right.map(function (o) { return o.text; }).join(' / ') : ''));
            body.appendChild(ans);
        } else if (!withKey) {
            body.appendChild(lines(Math.min(18, Math.max(6, Math.round(Number(it.q.score) * 2)))));
        }

        if (withKey && (it.explanation || it.type === 'essay')) {
            var ex = el('div', 'pp-explain');
            ex.appendChild(el('b', '', it.type === 'essay' ? 'แนวคำตอบ / เกณฑ์ให้คะแนน' : 'คำอธิบาย'));
            ex.appendChild(el('p', '', it.explanation || 'ยังไม่ได้ใส่แนวคำตอบในคลังข้อสอบ'));
            body.appendChild(ex);
        }
        art.appendChild(body);
        return art;
    }

    function answerText(it) {
        var right = correctOf(it);
        if (it.type === 'multiple_choice') {
            return right.map(function (o) { return optionLabel(o, it.options.indexOf(o)); }).join(', ') || '—';
        }
        if (it.type === 'true_false' || it.type === 'short_answer') {
            return right.map(function (o) { return o.text; }).join(' / ') || '—';
        }
        if (it.type === 'matching') {
            var pairs = pairsOf(it.options);
            var rights = shuffled(pairs.map(function (p) { return p.right; }), Number(it.q.questions_id) * 7919 + 17);
            return pairs.map(function (p, i) { return (i + 1) + '–' + thaiLetters.charAt(rights.indexOf(p.right)); }).join(', ');
        }
        return 'ตรวจตามแนวคำตอบ';
    }

    function answerKey(items) {
        var sec = el('section', 'pp-key');
        sec.appendChild(el('h2', '', 'ตารางเฉลย · ' + detail.exam.title));
        var table = el('table');
        var thead = el('thead');
        var hr = el('tr');
        ['ข้อ', 'ประเภท', 'คำตอบ', 'คะแนน'].forEach(function (h) {
            var th = el('th', '', h);
            th.scope = 'col';
            hr.appendChild(th);
        });
        thead.appendChild(hr);
        table.appendChild(thead);
        var tbody = el('tbody');
        items.forEach(function (it, i) {
            var tr = el('tr');
            tr.appendChild(el('td', 'center', String(i + 1)));
            tr.appendChild(el('td', '', typeLabels[it.type] || it.type));
            tr.appendChild(el('td', '', answerText(it)));
            tr.appendChild(el('td', 'center', num(it.q.score)));
            tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        var tfoot = el('tfoot');
        var fr = el('tr');
        var ft = el('th', '', 'รวม');
        ft.colSpan = 3;
        fr.appendChild(ft);
        fr.appendChild(el('td', 'center', num(detail.total_score)));
        tfoot.appendChild(fr);
        table.appendChild(tfoot);
        sec.appendChild(table);
        return sec;
    }

    function printPaper(items, withKey) {
        var old = $('edPaper');
        if (old) {
            old.remove();
        }
        var paper = el('div', 'pp' + (withKey ? ' pp--key' : ''));
        paper.id = 'edPaper';
        paper.appendChild(paperHead(withKey));
        paper.appendChild(paperIntro(items, withKey));
        var lastScenario = null;
        items.forEach(function (it, i) {
            var sid = it.scenarioId ? String(it.scenarioId) : null;
            if (sid && sid !== lastScenario && scenarioCache && scenarioCache[sid]) {
                var end = i;
                while (end + 1 < items.length && String(items[end + 1].scenarioId || '') === sid) {
                    end++;
                }
                var sc = el('section', 'pp-scenario');
                sc.appendChild(el('b', '', 'สถานการณ์สำหรับข้อ ' + (i + 1) + (end > i ? '–' + (end + 1) : '')));
                sc.appendChild(el('p', '', scenarioCache[sid].content || scenarioCache[sid].title || ''));
                paper.appendChild(sc);
            }
            lastScenario = sid;
            paper.appendChild(paperQuestion(it, i + 1, withKey));
        });
        paper.appendChild(el('p', 'pp-end', '— หมดข้อสอบ —'));
        if (withKey) {
            paper.appendChild(answerKey(items));
        }
        document.body.appendChild(paper);
        document.body.classList.add('is-printing-paper');
        var keepTitle = document.title;
        document.title = detail.exam.title + (withKey ? ' (ฉบับเฉลย)' : '');
        var cleanup = function () {
            window.removeEventListener('afterprint', cleanup);
            document.body.classList.remove('is-printing-paper');
            document.title = keepTitle;
            paper.remove();
        };
        window.addEventListener('afterprint', cleanup);
        window.print();
    }

    // ---------- หน้าต่าง ----------
    var openModalEl = null;
    var lastTrigger = null;

    function showModal(modal, trigger, focus) {
        openModalEl = modal;
        lastTrigger = trigger;
        modal.classList.add('is-open');
        document.body.classList.add('modal-open');
        (focus || modal.querySelector('.modal__close')).focus();
    }

    function hideModal() {
        if (!openModalEl || openModalEl.querySelector('[aria-busy="true"]')) {
            return;
        }
        openModalEl.classList.remove('is-open');
        document.body.classList.remove('modal-open');
        openModalEl = null;
        if (lastTrigger && document.contains(lastTrigger)) {
            lastTrigger.focus();
        }
    }

    document.addEventListener('click', function (e) {
        if (openModalEl && (e.target === openModalEl || e.target.closest('[data-modal-close]'))) {
            hideModal();
        }
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            hideModal();
        }
    });

    // ---------- ดูข้อสอบ ----------
    $('edQuestions').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-question]');
        if (!btn) {
            return;
        }
        var id = btn.dataset.question;
        var q = (detail.questions || []).filter(function (x) { return String(x.questions_id) === id; })[0];
        var box = $('edQModalBody');
        $('edQModalTitle').textContent = code(id);
        $('edQModalSub').textContent = q ? 'ข้อ ' + q.sort_order + ' · ฉบับที่ ' + q.version_no + ' · ' + num(q.score) + ' คะแนน' : '';
        box.textContent = '';
        box.appendChild(el('p', 'muted', 'กำลังโหลด…'));
        showModal($('edQModal'), btn);
        Api.get('/questions/' + encodeURIComponent(id)).then(function (res) {
            box.textContent = '';
            if (!res.ok) {
                var alert = el('div', 'alert alert--danger');
                alert.appendChild(el('b', '', res.error.message));
                box.appendChild(alert);
                return;
            }
            var data = res.data;
            if (q && data.version && String(data.version.version_no) !== String(q.version_no)) {
                box.appendChild(el('p', 'qf-note', 'ชุดสอบนี้ใช้ฉบับที่ ' + q.version_no + ' · ด้านล่างเป็นฉบับล่าสุด (ฉบับที่ ' + data.version.version_no + ')'));
            }
            box.appendChild(el('p', 'qb-view__text', data.question.text));
            var options = data.options || [];
            var matchPairs = data.question.type === 'matching' ? pairsOf(options) : [];
            if (matchPairs.length) {
                var mt = el('table', 'table ed-match');
                var mh = el('thead');
                var mhr = el('tr');
                ['คอลัมน์ซ้าย', 'คู่ที่ถูกต้อง'].forEach(function (h) {
                    var th = el('th', '', h);
                    th.scope = 'col';
                    mhr.appendChild(th);
                });
                mh.appendChild(mhr);
                mt.appendChild(mh);
                var mb = el('tbody');
                matchPairs.forEach(function (p) {
                    var tr = el('tr');
                    tr.appendChild(el('td', '', p.left));
                    tr.appendChild(el('td', '', p.right));
                    mb.appendChild(tr);
                });
                mt.appendChild(mb);
                var mw = el('div', 'table-wrap');
                mw.appendChild(mt);
                box.appendChild(mw);
                box.appendChild(el('p', 'qf-hint', 'นิสิตจะเห็นคอลัมน์ขวาแบบสลับลำดับ'));
            } else if (options.length) {
                var ol = el('ol', 'qb-view__options');
                options.forEach(function (o) {
                    var correct = Number(o.is_correct) === 1 && data.question.type !== 'matching';
                    var li = el('li', correct ? 'is-correct' : '');
                    li.appendChild(el('b', '', o.label));
                    li.appendChild(el('span', '', o.text));
                    if (correct) {
                        li.appendChild(el('small', '', 'คำตอบที่ถูก'));
                    }
                    ol.appendChild(li);
                });
                box.appendChild(ol);
            }
            if (data.question.explanation) {
                var ex = el('div', 'alert');
                var wrap = el('div');
                wrap.appendChild(el('b', '', 'คำอธิบายเฉลย'));
                wrap.appendChild(el('span', '', data.question.explanation));
                ex.appendChild(wrap);
                box.appendChild(ex);
            }
        });
    });

    // ---------- เผยแพร่ / ปิด ----------
    $('edPrimary').addEventListener('click', function () {
        var btn = this;
        var x = detail.exam;
        var act = btn.dataset.act;
        var reveal = x.show_answer === 'after_announce' || x.show_answer === 'after_close'
            ? '\nนิสิตจะเห็นคะแนนทันทีที่ปิด ตามที่ตั้งไว้ "' + (showLabels[x.show_answer] || x.show_answer) + '"'
            : '';
        (act === 'close' ? UI.ask('ปิดการสอบ "' + x.title + '"?\nนิสิตจะเข้าสอบชุดนี้ไม่ได้อีก · ถ้าต้องการเปิดสอบอีกครั้ง ให้แก้วันและเวลาที่หน้าแก้ไขชุดสอบ' + reveal) : Promise.resolve(true)).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            setAlert($('edError'), '');
            Api.post('/exams/' + encodeURIComponent(x.id_exams) + '/' + act, {}).then(function (res) {
                btn.disabled = false;
                if (res.ok) {
                    var auto = act === 'close' ? Number(res.data.auto_submitted_attempts || 0) : 0;
                    load().then(function () { notice(act === 'publish' ? 'เผยแพร่ชุดสอบแล้ว' : 'ปิดการสอบแล้ว' + (auto ? ' · ส่งคำตอบอัตโนมัติ ' + auto + ' คน' : '')); });
                    return;
                }
                if (act === 'publish' && res.error.code === 'PUBLISH_PRECONDITION_FAILED') {
                    Api.get('/exams/' + encodeURIComponent(x.id_exams) + '/publish-checklist').then(function (c) {
                        var missing = c.ok ? c.data.checklist.missing || [] : [];
                        setAlert($('edError'), 'ยังเผยแพร่ไม่ได้: ' + (missing.map(function (m) { return missingLabels[m] || m; }).join(' · ') || res.error.message));
                    });
                    return;
                }
                setAlert($('edError'), res.error.message);
            });
        });
    });

    // ---------- เพดานคะแนนสอบซ่อม ----------
    var capLabels = { half: 'คะแนนไม่เกินครึ่ง', pass_threshold: 'คะแนนไม่เกินเกณฑ์ผ่าน' };

    function capValue(name) {
        return document.querySelector('input[name="' + name + '"]:checked').value;
    }

    function renderCapHint(name, hintId) {
        var policy = capValue(name);
        var full = Number(detail.total_score) || 0;
        var pass = offering && Number(offering.pass_percent) > 0 ? Number(offering.pass_percent) : 50;
        var percent = policy === 'half' ? 50 : pass;
        var top = Math.round(full * percent) / 100;
        $(hintId).textContent = policy === 'full'
            ? 'ได้ตามที่ทำได้จริง เหมือนนิสิตที่สอบรอบแรก'
            : 'ได้ไม่เกิน ' + percent + '%' + (full ? ' คือ ' + top + ' จาก ' + full + ' คะแนน' : ' ของคะแนนเต็ม') + ' · ถ้าทำได้น้อยกว่านี้ จะได้ตามที่ทำได้จริง';
    }

    [['gCap', 'gCapHint'], ['muCap', 'muCapHint']].forEach(function (c) {
        document.querySelectorAll('input[name="' + c[0] + '"]').forEach(function (i) {
            i.addEventListener('change', function () { renderCapHint(c[0], c[1]); });
        });
    });

    // ---------- ให้สิทธิ์สอบพิเศษ ----------
    var grantForm = $('edGrantForm');

    function isMakeUpGrant() {
        return grantForm.querySelector('input[name="gType"]:checked').value === 'make_up';
    }

    function syncGrantCap() {
        $('gCapField').hidden = !isMakeUpGrant();
        renderCapHint('gCap', 'gCapHint');
    }

    grantForm.querySelectorAll('input[name="gType"]').forEach(function (i) {
        i.addEventListener('change', syncGrantCap);
    });

    $('edGrantNew').addEventListener('click', function () {
        grantForm.reset();
        syncGrantCap();
        grantForm.querySelectorAll('[aria-invalid="true"]').forEach(function (n) { setFieldError(n, ''); });
        setAlert($('edGrantError'), '');
        var sel = $('gStudent');
        sel.textContent = '';
        sel.appendChild(option('', 'เลือกนิสิต'));
        eligibilities.filter(function (e) { return e.status === 'eligible'; }).forEach(function (e) {
            sel.appendChild(option(e.id_exam_eligibilities, (e.student_code ? e.student_code + ' ' : '') + e.display_name + ' · กลุ่ม ' + e.section_no));
        });
        var x = detail.exam;
        var start = new Date();
        start.setDate(start.getDate() + 1);
        start.setHours(9, 0, 0, 0);
        $('gOpen').value = toLocalInput(start);
        $('gClose').value = toLocalInput(new Date(start.getTime() + (Number(x.duration_min) + 30) * 60000));
        showModal($('edGrantModal'), this, sel);
    });

    grantForm.addEventListener('submit', function (e) {
        e.preventDefault();
        grantForm.querySelectorAll('[aria-invalid="true"]').forEach(function (n) { setFieldError(n, ''); });
        setAlert($('edGrantError'), '');
        var invalid = [];
        if (!$('gStudent').value) {
            setFieldError($('gStudent'), 'กรุณาเลือกนิสิต');
            invalid.push($('gStudent'));
        }
        if (!$('gOpen').value) {
            setFieldError($('gOpen'), 'กรุณาเลือกเวลาเปิด');
            invalid.push($('gOpen'));
        }
        if (!$('gClose').value || $('gClose').value <= $('gOpen').value) {
            setFieldError($('gClose'), 'เวลาปิดต้องหลังเวลาเปิด');
            invalid.push($('gClose'));
        }
        if ($('gReason').value.trim() === '') {
            setFieldError($('gReason'), 'กรุณาระบุเหตุผล');
            invalid.push($('gReason'));
        }
        if (invalid.length) {
            invalid[0].focus();
            return;
        }
        var btn = grantForm.querySelector('button[type="submit"]');
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        Api.post('/eligibilities/' + encodeURIComponent($('gStudent').value) + '/grants', {
            grant_type: grantForm.querySelector('input[name="gType"]:checked').value,
            grant_source: 'direct',
            score_cap_policy: isMakeUpGrant() ? capValue('gCap') : 'full',
            open_at: toSql($('gOpen').value),
            close_at: toSql($('gClose').value),
            max_attempts: Number($('gAttempts').value),
            grace_period_min: $('gGrace').value === '' ? null : Number($('gGrace').value),
            reason: $('gReason').value.trim()
        }).then(function (res) {
            btn.disabled = false;
            btn.removeAttribute('aria-busy');
            if (!res.ok) {
                setAlert($('edGrantError'), res.error.message);
                return;
            }
            hideModal();
            load().then(function () { notice('ให้สิทธิ์สอบพิเศษแล้ว'); });
        });
    });

    // ---------- คำร้องขอสอบซ่อม ----------
    var muStatus = { pending: ['รอพิจารณา', 'exam-draft'], approved: ['อนุมัติแล้ว', 'exam-published'], rejected: ['ไม่อนุมัติ', 'exam-closed'], cancelled: ['นิสิตยกเลิก', 'exam-archived'] };
    var muList = [];
    var muCurrent = null;
    var muDecision = 'approved';

    var muJumped = false;

    function loadMakeUps() {
        if (!Api.can('exam.manage')) {
            return Promise.resolve();
        }
        return Api.get('/exams/' + encodeURIComponent(examId) + '/make-up-requests').then(function (res) {
            muList = res.ok ? (res.data.make_up_requests || []).slice() : [];
            muList.sort(function (a, b) {
                var pa = a.status === 'pending' ? 0 : 1;
                var pb = b.status === 'pending' ? 0 : 1;
                return pa - pb || String(b.created_at).localeCompare(String(a.created_at));
            });
            renderMakeUps();
            var panel = $('edMuPanel');
            if (!muJumped && jumpToRequests && !panel.hidden) {
                muJumped = true;
                selectTab('special', false);
                panel.setAttribute('tabindex', '-1');
                panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
                panel.focus({ preventScroll: true });
            }
        });
    }

    function renderMakeUps() {
        var panel = $('edMuPanel');
        var box = $('edMuList');
        panel.hidden = !muList.length;
        box.textContent = '';
        var pending = muList.filter(function (r) { return r.status === 'pending'; }).length;
        var tab = $('edTab-special');
        var dot = tab.querySelector('.ed-tabcount');
        if (dot) {
            dot.remove();
        }
        if (pending) {
            dot = el('span', 'ed-tabcount', String(pending));
            dot.appendChild(el('span', 'sr-only', ' คำร้องรอพิจารณา'));
            tab.appendChild(dot);
        }
        moveInk();
        $('edMuSub').textContent = pending ? 'รอพิจารณา ' + pending + ' คำร้อง' : 'พิจารณาครบแล้ว';
        muList.forEach(function (r) {
            var stu = r.student || {};
            var card = el('article', 'mu-req');
            var head = el('div', 'mu-req__head');
            var who = el('div');
            who.appendChild(el('b', 'block', stu.display_name || 'นิสิต'));
            who.appendChild(el('small', 'muted', [stu.student_code, r.section_no ? 'กลุ่ม ' + r.section_no : null, 'ยื่นเมื่อ ' + fullDateTime(r.created_at)].filter(Boolean).join(' · ')));
            head.appendChild(who);
            var st = muStatus[r.status] || [r.status, 'exam-archived'];
            head.appendChild(el('span', 'badge badge--' + st[1], st[0]));
            card.appendChild(head);
            card.appendChild(el('p', 'mu-item__reason', r.request_reason));
            if (r.evidence_file) {
                var a = el('a', 'er-link', 'เปิดหลักฐานที่แนบ ↗');
                a.href = /^\//.test(r.evidence_file) ? Api.url(r.evidence_file) : r.evidence_file;
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
                card.appendChild(a);
            }
            if (r.review_note || r.reviewer_name) {
                card.appendChild(el('p', 'mu-item__note', [r.reviewer_name ? 'พิจารณาโดย ' + r.reviewer_name : null, r.review_note].filter(Boolean).join(' · ')));
            }
            if (r.status === 'pending') {
                var btns = el('div', 'mu-req__btns');
                [['approved', 'อนุมัติและกำหนดวันสอบ', 'btn btn--primary btn--sm'], ['rejected', 'ไม่อนุมัติ', 'btn btn--ghost btn--sm']].forEach(function (d) {
                    var b = el('button', d[2], d[1]);
                    b.type = 'button';
                    b.setAttribute('aria-label', d[1] + ' คำร้องของ ' + (stu.display_name || stu.student_code || ''));
                    b.addEventListener('click', function () { openMakeUp(b, r, d[0]); });
                    btns.appendChild(b);
                });
                card.appendChild(btns);
            }
            box.appendChild(card);
        });
    }

    function openMakeUp(trigger, r, decision) {
        muCurrent = r;
        muDecision = decision;
        $('edMuForm').reset();
        renderCapHint('muCap', 'muCapHint');
        setAlert($('edMuError'), '');
        ['muOpen', 'muClose', 'muNote'].forEach(function (id) { setFieldError($(id), ''); });
        var approve = decision === 'approved';
        $('edMuModalTitle').textContent = approve ? 'อนุมัติคำร้องขอสอบซ่อม' : 'ไม่อนุมัติคำร้อง';
        var stu = r.student || {};
        $('edMuWho').textContent = (stu.display_name || '') + (stu.student_code ? ' · ' + stu.student_code : '');
        $('edMuWindow').hidden = !approve;
        $('muNoteLabel').firstChild.textContent = approve ? 'หมายเหตุถึงนิสิต (ไม่บังคับ)' : 'เหตุผลที่ไม่อนุมัติ';
        $('muSave').textContent = approve ? 'อนุมัติ' : 'ไม่อนุมัติ';
        $('muSave').className = 'btn ' + (approve ? 'btn--primary' : 'btn--danger');
        if (approve) {
            var start = new Date();
            start.setDate(start.getDate() + 1);
            start.setHours(9, 0, 0, 0);
            var end = new Date(start);
            end.setHours(12);
            $('muOpen').value = toLocalInput(start);
            $('muClose').value = toLocalInput(end);
        }
        showModal($('edMuModal'), trigger, approve ? $('muOpen') : $('muNote'));
    }

    $('edMuForm').addEventListener('submit', function (e) {
        e.preventDefault();
        setAlert($('edMuError'), '');
        ['muOpen', 'muClose', 'muNote'].forEach(function (id) { setFieldError($(id), ''); });
        var note = $('muNote').value.trim();
        var body = { decision: muDecision };
        if (muDecision === 'approved') {
            var o = $('muOpen').value;
            var c = $('muClose').value;
            if (!o) {
                setFieldError($('muOpen'), 'กรุณาเลือกเวลาเปิดให้สอบ');
                $('muOpen').focus();
                return;
            }
            if (!c || c <= o) {
                setFieldError($('muClose'), 'เวลาปิดต้องหลังเวลาเปิด');
                $('muClose').focus();
                return;
            }
            body.grant_type = 'make_up';
            body.score_cap_policy = capValue('muCap');
            body.open_at = toSql(o);
            body.close_at = toSql(c);
            body.max_attempts = 1;
        } else if (!note) {
            setFieldError($('muNote'), 'กรุณาแจ้งเหตุผลให้นิสิตทราบ');
            $('muNote').focus();
            return;
        }
        if (note) {
            body.review_note = note;
        }
        var btn = $('muSave');
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        Api.post('/make-up-requests/' + encodeURIComponent(muCurrent.id_exam_make_up_requests) + '/review', body).then(function (res) {
            btn.disabled = false;
            btn.setAttribute('aria-busy', 'false');
            if (!res.ok) {
                setAlert($('edMuError'), res.error.message);
                return;
            }
            hideModal();
            UI.toast(muDecision === 'approved' ? 'อนุมัติแล้ว นิสิตเห็นชุดสอบซ่อมตามเวลาที่กำหนด' : 'บันทึกผลไม่อนุมัติแล้ว', 'success');
            load().then(loadMakeUps);
        });
    });

    // ---------- เริ่มต้น ----------
    Api.loadQuestionCodes().then(load).then(loadMakeUps);
})();
