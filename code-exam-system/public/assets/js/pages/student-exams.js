(function () {
    'use strict';

    var list = document.getElementById('seList');
    if (!window.Stu || !list) {
        return;
    }
    var S = window.Stu;
    var el = S.el;
    function $(id) {
        return document.getElementById(id);
    }

    // ---------- ข้อความ ----------
    var tabs = [
        ['now', 'สอบได้ตอนนี้', ['in_progress', 'open']],
        ['upcoming', 'กำลังจะเปิด', ['upcoming']],
        ['past', 'สอบแล้ว', ['done', 'missed']],
        ['all', 'ทั้งหมด', null]
    ];
    var order = { in_progress: 0, open: 1, upcoming: 2, done: 3, missed: 4 };
    var grantLabels = { make_up: 'สอบซ่อม', late: 'สอบช้า', legacy: 'สอบย้อนหลัง' };

    // ---------- สถานะ ----------
    var exams = [];
    var now = new Date();
    var skew = 0;
    var tab = null;
    var params = new URLSearchParams(window.location.search);
    var course = params.get('course') || '';

    function courseKey(x) {
        return x.course_offerings_id ? String(x.course_offerings_id) : 'code:' + (x.course_code || '');
    }

    // ---------- โหลดข้อมูล ----------
    function load() {
        S.loading(list, 3);
        Promise.all([S.load('/me/exams'), S.load('/me/courses')]).then(function (r) {
            S.done(list);
            if (r[0].state === 'error') {
                S.failed(list, r[0].error, load);
                return;
            }
            now = S.serverNow(r[0].data);
            skew = now - new Date();
            exams = (r[0].data.exams || []).map(function (x) {
                x._state = S.examState(x, now);
                return x;
            });
            if (!exams.length) {
                $('seFilter').hidden = true;
                S.empty(list, {
                    icon: 'clip',
                    title: 'ยังไม่มีชุดสอบของคุณ',
                    text: 'เมื่ออาจารย์เปิดสอบในรายวิชาที่คุณลงทะเบียน ชุดสอบจะแสดงที่นี่',
                    link: { href: '/student/courses', text: 'ดูรายวิชาของฉัน' }
                });
                return;
            }
            fillCourses(r[1].state === 'ok' ? r[1].data.courses || [] : []);
            $('seFilter').hidden = false;
            var count = countBy();
            tab = tab || (count.now ? 'now' : count.upcoming ? 'upcoming' : 'all');
            renderTabs(count);
            render();
        });
    }

    // ---------- รายวิชา ----------
    function fillCourses(enrolled) {
        var sel = $('seCourse');
        var options = {};
        var keys = [];
        var add = function (key, code, name, current) {
            if (!options[key]) {
                options[key] = { code: code, name: name, current: current, n: 0 };
                keys.push(key);
            }
        };
        enrolled.filter(function (c) { return c.enrollment_status !== 'dropped'; }).forEach(function (c) {
            add(String(c.course_offerings_id), c.course_code, c.course_name, c.term_status === 'active');
        });
        exams.forEach(function (x) {
            var k = courseKey(x);
            add(k, x.course_code, x.course_name, false);
            options[k].n++;
        });
        keys.sort(function (a, b) {
            return (options[b].current ? 1 : 0) - (options[a].current ? 1 : 0) || String(options[a].code).localeCompare(String(options[b].code));
        });
        sel.length = 1;
        keys.forEach(function (k) {
            var o = options[k];
            var op = el('option', '', [o.code, o.name].filter(Boolean).join(' ') + ' (' + o.n + ')');
            op.value = k;
            sel.appendChild(op);
        });
        if (course && !options[course]) {
            course = '';
        }
        sel.value = course;
    }

    function filtered() {
        var term = $('seSearch').value.trim().toLowerCase();
        return exams.filter(function (x) {
            return (!course || courseKey(x) === course)
                && (!term || [x.title, x.course_code, x.course_name].join(' ').toLowerCase().indexOf(term) !== -1);
        });
    }

    function syncUrl() {
        var p = new URLSearchParams(window.location.search);
        if (course) {
            p.set('course', course);
        } else {
            p.delete('course');
        }
        var q = p.toString();
        window.history.replaceState(null, '', window.location.pathname + (q ? '?' + q : ''));
    }

    $('seCourse').addEventListener('change', function () {
        course = this.value;
        syncUrl();
        renderTabs(countBy());
        render();
    });

    $('seSearch').addEventListener('input', function () {
        renderTabs(countBy());
        render();
    });

    function clearFilters() {
        course = '';
        $('seCourse').value = '';
        $('seSearch').value = '';
        syncUrl();
        renderTabs(countBy());
        render();
        $('seCourse').focus();
    }

    // ---------- แท็บ ----------
    function countBy() {
        var shown = filtered();
        var c = {};
        tabs.forEach(function (t) {
            c[t[0]] = shown.filter(function (x) { return !t[2] || t[2].indexOf(x._state) !== -1; }).length;
        });
        return c;
    }

    function renderTabs(count) {
        var box = $('seTabs');
        box.textContent = '';
        box.hidden = false;
        tabs.forEach(function (t) {
            var b = el('button', 'stu-tab' + (t[0] === tab ? ' is-on' : ''));
            b.type = 'button';
            b.dataset.tab = t[0];
            b.setAttribute('aria-pressed', String(t[0] === tab));
            b.appendChild(el('span', '', t[1]));
            b.appendChild(el('span', 'stu-tab__n', String(count[t[0]])));
            box.appendChild(b);
        });
    }

    $('seTabs').addEventListener('click', function (e) {
        var b = e.target.closest('[data-tab]');
        if (b) {
            tab = b.dataset.tab;
            renderTabs(countBy());
            render();
        }
    });

    // ---------- รายการ ----------
    function badge(text, mod) {
        return el('span', 'stu-pill' + (mod ? ' stu-pill--' + mod : ''), text);
    }

    function action(x) {
        var st = x._state;
        if (st === 'in_progress' || st === 'open') {
            var a = el('a', 'btn btn--primary', st === 'in_progress' ? 'ทำข้อสอบต่อ' : 'เข้าสอบ');
            a.href = Api.url('/student/exams?exam=' + encodeURIComponent(x.id_exams));
            a.setAttribute('aria-label', a.textContent + ' ' + x.title);
            return a;
        }
        if (st === 'upcoming') {
            var w = el('div', 'stu-exam__wait');
            w.appendChild(el('span', '', 'เปิดให้สอบในอีก'));
            w.appendChild(el('b', '', S.untilText(S.parseSql(x.open_at) - now)));
            return w;
        }
        if (st === 'done') {
            var r = el('a', 'btn btn--secondary', 'ดูผลสอบ');
            r.href = Api.url('/student/results');
            r.setAttribute('aria-label', 'ดูผลสอบ ' + x.title);
            return r;
        }
        return el('span', 'stu-exam__note', 'หมดเวลาสอบแล้ว');
    }

    function render() {
        var t = tabs.filter(function (z) { return z[0] === tab; })[0];
        var shown = filtered().filter(function (x) { return !t[2] || t[2].indexOf(x._state) !== -1; }).sort(function (a, b) {
            var d = order[a._state] - order[b._state];
            if (d) {
                return d;
            }
            var ta = S.parseSql(a.open_at) || 0;
            var tb = S.parseSql(b.open_at) || 0;
            return a._state === 'done' || a._state === 'missed' ? tb - ta : ta - tb;
        });
        list.textContent = '';
        if (!shown.length) {
            var filteredOut = course || $('seSearch').value.trim();
            S.empty(list, {
                small: true,
                icon: 'clip',
                title: filteredOut ? 'ไม่พบการสอบที่ตรงกับที่เลือก'
                    : tab === 'now' ? 'ตอนนี้ยังไม่มีชุดสอบที่เปิดให้ทำ'
                    : tab === 'upcoming' ? 'ยังไม่มีกำหนดสอบที่จะมาถึง' : 'ยังไม่มีการสอบที่ทำไปแล้ว',
                text: filteredOut ? 'ลองเลือกแท็บอื่น หรือล้างตัวกรอง' : ''
            });
            if (filteredOut) {
                var clear = el('button', 'btn btn--secondary btn--sm stu-empty__btn', 'ล้างตัวกรอง');
                clear.type = 'button';
                clear.addEventListener('click', clearFilters);
                list.querySelector('.empty').appendChild(clear);
            }
            return;
        }
        shown.forEach(function (x) {
            var card = el('article', 'stu-exam stu-exam--' + x._state);
            var body = el('div', 'stu-exam__body');
            var top = el('div', 'stu-exam__top');
            top.appendChild(badge(S.examLabels[x._state], x._state));
            if (x.kind) {
                top.appendChild(badge(S.kindLabels[x.kind] || x.kind));
            }
            if (x.grant && grantLabels[x.grant.grant_type]) {
                top.appendChild(badge(grantLabels[x.grant.grant_type], 'grant'));
            }
            body.appendChild(top);
            body.appendChild(el('h3', 'stu-exam__title', x.title));
            body.appendChild(el('p', 'stu-exam__course', [x.course_code, x.course_name].filter(Boolean).join(' ') + (x.section_no ? ' · กลุ่ม ' + x.section_no : '')));
            var meta = el('ul', 'stu-exam__meta');
            var m1 = el('li');
            m1.appendChild(S.icon('calendar', 18));
            m1.appendChild(el('span', '', S.rangeText(x.open_at, x.close_at)));
            meta.appendChild(m1);
            var facts = [];
            if (x.duration_min) {
                facts.push(x.duration_min + ' นาที');
            }
            if (x.total_questions) {
                facts.push(x.total_questions + ' ข้อ');
            }
            facts.push('สอบไปแล้ว ' + (Number(x.attempts_used) || 0) + '/' + (Number(x.max_attempts) || 1) + ' ครั้ง');
            var m2 = el('li');
            m2.appendChild(S.icon('clip', 18));
            m2.appendChild(el('span', '', facts.join(' · ')));
            meta.appendChild(m2);
            body.appendChild(meta);
            var flags = el('div', 'stu-exam__flags');
            if (Number(x.require_exam_code) === 1) {
                var f1 = badge('ใช้รหัสเข้าสอบจากผู้คุมสอบ', 'flag');
                f1.insertBefore(S.icon('lock', 14), f1.firstChild);
                flags.appendChild(f1);
            }
            if (Number(x.require_location_consent) === 1) {
                flags.appendChild(badge('ขอใช้ตำแหน่ง GPS ระหว่างสอบ', 'flag'));
            }
            if (flags.children.length) {
                body.appendChild(flags);
            }
            card.appendChild(body);
            var side = el('div', 'stu-exam__side');
            side.appendChild(action(x));
            card.appendChild(side);
            list.appendChild(card);
        });
    }

    load();
    setInterval(function () {
        if (!exams.length) {
            return;
        }
        now = new Date(Date.now() + skew);
        exams.forEach(function (x) { x._state = S.examState(x, now); });
        renderTabs(countBy());
        render();
    }, 30000);
})();
