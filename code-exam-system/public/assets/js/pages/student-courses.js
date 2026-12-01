(function () {
    'use strict';

    var list = document.getElementById('scList');
    if (!window.Stu || !list) {
        return;
    }
    var S = window.Stu;
    var el = S.el;

    // ---------- ข้อความ ----------
    var statusLabels = { enrolled: 'กำลังเรียน', completed: 'เรียนจบแล้ว', dropped: 'ถอนรายวิชา' };

    // ---------- สถานะ ----------
    var courses = [];
    var terms = [];
    var current = null;

    function termKey(c) {
        return c.academic_year + '/' + c.term_no;
    }

    // ---------- โหลดข้อมูล ----------
    function load() {
        S.loading(list, 3);
        S.load('/me/courses').then(function (r) {
            S.done(list);
            if (r.state === 'error') {
                S.failed(list, r.error, load);
                return;
            }
            courses = r.data.courses || [];
            if (!courses.length) {
                S.empty(list, {
                    icon: 'book',
                    title: 'ยังไม่มีรายวิชาที่ลงทะเบียน',
                    text: 'เมื่อคณะเพิ่มรายชื่อคุณในรายวิชา รายวิชาจะแสดงที่นี่'
                });
                return;
            }
            var seen = {};
            terms = [];
            courses.forEach(function (c) {
                var k = termKey(c);
                if (!seen[k]) {
                    seen[k] = { key: k, year: Number(c.academic_year), no: Number(c.term_no), active: c.term_status === 'active' };
                    terms.push(seen[k]);
                }
            });
            terms.sort(function (a, b) { return b.year - a.year || b.no - a.no; });
            current = (terms.filter(function (t) { return t.active; })[0] || terms[0]).key;
            renderTerms();
            render();
        });
    }

    // ---------- ภาคการศึกษา ----------
    function renderTerms() {
        var box = document.getElementById('scTerms');
        box.textContent = '';
        box.hidden = terms.length < 2;
        terms.forEach(function (t) {
            var b = el('button', 'stu-tab' + (t.key === current ? ' is-on' : ''), 'ภาค ' + t.no + '/' + t.year + (t.active ? ' (ปัจจุบัน)' : ''));
            b.type = 'button';
            b.dataset.term = t.key;
            b.setAttribute('aria-pressed', String(t.key === current));
            box.appendChild(b);
        });
    }

    document.getElementById('scTerms').addEventListener('click', function (e) {
        var b = e.target.closest('[data-term]');
        if (b) {
            current = b.dataset.term;
            renderTerms();
            render();
        }
    });

    // ---------- รายวิชา ----------
    function render() {
        var shown = courses.filter(function (c) { return termKey(c) === current; })
            .sort(function (a, b) { return String(a.course_code).localeCompare(String(b.course_code)); });
        var t = terms.filter(function (x) { return x.key === current; })[0];
        document.getElementById('scSummary').hidden = false;
        document.getElementById('scCount').textContent = shown.filter(function (c) { return c.enrollment_status !== 'dropped'; }).length;
        document.getElementById('scCountLabel').textContent = 'รายวิชา · ภาค ' + (t ? t.no + '/' + t.year : '');
        list.textContent = '';
        shown.forEach(function (c) {
            var card = el('article', 'stu-course' + (c.enrollment_status === 'dropped' ? ' is-dropped' : ''));
            var head = el('div', 'stu-course__head');
            head.appendChild(el('span', 'stu-course__code', c.course_code));
            head.appendChild(el('span', 'stu-pill stu-pill--' + (c.enrollment_status || 'enrolled'), statusLabels[c.enrollment_status] || c.enrollment_status));
            card.appendChild(head);
            card.appendChild(el('h2', 'stu-course__name', c.course_name));
            var meta = el('ul', 'stu-course__meta');
            var li1 = el('li');
            li1.appendChild(S.icon('users', 18));
            li1.appendChild(el('span', '', 'กลุ่มเรียน ' + (c.section_no || '—')));
            meta.appendChild(li1);
            var names = (c.instructors || []).map(function (i) { return i.display_name; }).filter(Boolean);
            var li2 = el('li');
            li2.appendChild(S.icon('school', 18));
            li2.appendChild(el('span', '', names.length ? names.join(', ') : 'ยังไม่ระบุอาจารย์ผู้สอน'));
            meta.appendChild(li2);
            card.appendChild(meta);
            var foot = el('div', 'stu-course__foot');
            foot.appendChild(el('span', 'muted', c.exam_count !== null && c.exam_count !== undefined ? 'ชุดสอบ ' + c.exam_count + ' ชุด' : ''));
            var a = el('a', 'stu-link', 'ดูการสอบ');
            a.href = Api.url('/student/exams?course=' + encodeURIComponent(c.course_offerings_id));
            a.appendChild(S.icon('arrow', 18));
            a.setAttribute('aria-label', 'ดูการสอบของวิชา ' + c.course_code + ' ' + c.course_name);
            foot.appendChild(a);
            card.appendChild(foot);
            list.appendChild(card);
        });
        if (!shown.length) {
            S.empty(list, { icon: 'book', title: 'ไม่มีรายวิชาในภาคนี้' });
        }
    }

    load();
})();
