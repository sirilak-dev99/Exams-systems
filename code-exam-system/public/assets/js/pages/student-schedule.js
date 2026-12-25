(function () {
    'use strict';

    var box = document.getElementById('tsBody');
    if (!window.Stu || !box) {
        return;
    }
    var S = window.Stu;
    var el = S.el;

    // ---------- ข้อความ ----------
    var dayNames = ['', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์', 'อาทิตย์'];
    var dayShort = ['', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'];
    var teaching = box.dataset.mode === 'teacher';
    var text = teaching ? {
        name: 'ตารางสอน',
        none: 'ยังไม่มีตารางสอน',
        noneText: 'เมื่อเจ้าหน้าที่เพิ่มคุณเป็นผู้สอนในกลุ่มเรียน ตารางสอนจะแสดงที่นี่',
        termNone: 'ภาคนี้ยังไม่มีตารางสอน',
        termText: 'เมื่อเจ้าหน้าที่กำหนดวันและเวลาเรียนของกลุ่มที่คุณสอน ตารางจะแสดงที่นี่',
        free: 'ไม่มีสอน'
    } : {
        name: 'ตารางเรียน',
        none: 'ยังไม่มีตารางเรียน',
        noneText: 'เมื่อคณะเพิ่มรายชื่อคุณในรายวิชา ตารางเรียนจะแสดงที่นี่',
        termNone: 'ภาคนี้ยังไม่มีตารางเรียน',
        termText: 'เมื่อเจ้าหน้าที่กำหนดวันและเวลาเรียน ตารางจะแสดงที่นี่',
        free: 'ไม่มีเรียน'
    };
    var typeLabels = { lecture: 'บรรยาย', lab: 'ปฏิบัติ', exam: 'สอบ', makeup: 'ชดเชย' };

    // ---------- สถานะ ----------
    var rows = [];
    var courses = [];
    var terms = [];
    var current = null;

    function $(id) {
        return document.getElementById(id);
    }

    function termKey(x) {
        return x.academic_year + '/' + x.term_no;
    }

    function minutes(t) {
        var p = String(t).split(':');
        return Number(p[0]) * 60 + Number(p[1]);
    }

    function hhmm(t) {
        return String(t).slice(0, 5);
    }

    function today() {
        return new Date().getDay() || 7;
    }

    // ---------- โหลดข้อมูล ----------
    function load() {
        S.loading(box, 5);
        Promise.all(teaching ? [S.load('/me/teaching-schedule'), S.load('/me/teaching-sections')] : [S.load('/me/schedule'), S.load('/me/courses')]).then(function (r) {
            S.done(box);
            if (r[0].state !== 'ok') {
                S.failed(box, r[0].error, load);
                return;
            }
            rows = r[0].data.schedules || [];
            courses = r[1].state === 'ok' ? r[1].data[teaching ? 'sections' : 'courses'] || [] : [];
            var seen = {};
            terms = [];
            courses.concat(rows).forEach(function (x) {
                var k = termKey(x);
                if (!seen[k]) {
                    seen[k] = { key: k, year: Number(x.academic_year), no: Number(x.term_no), active: false };
                    terms.push(seen[k]);
                }
                seen[k].active = seen[k].active || x.term_status === 'active';
            });
            terms.sort(function (a, b) { return b.year - a.year || b.no - a.no; });
            if (!terms.length) {
                S.empty(box, { icon: 'calendar', title: text.none, text: text.noneText });
                return;
            }
            current = (terms.filter(function (t) { return t.active; })[0] || terms[0]).key;
            renderTerms();
            render();
        });
    }

    // ---------- ภาคการศึกษา ----------
    function renderTerms() {
        var bar = $('tsTerms');
        bar.textContent = '';
        bar.hidden = terms.length < 2;
        terms.forEach(function (t) {
            var b = el('button', 'stu-tab' + (t.key === current ? ' is-on' : ''), 'ภาค ' + t.no + '/' + t.year + (t.active ? ' (ปัจจุบัน)' : ''));
            b.type = 'button';
            b.dataset.term = t.key;
            b.setAttribute('aria-pressed', String(t.key === current));
            bar.appendChild(b);
        });
    }

    $('tsTerms').addEventListener('click', function (e) {
        var b = e.target.closest('[data-term]');
        if (b) {
            current = b.dataset.term;
            renderTerms();
            render();
        }
    });

    // ---------- สรุป ----------
    function nextPeriod(list) {
        var now = new Date();
        var nowMin = now.getHours() * 60 + now.getMinutes();
        return list.filter(function (x) { return x.schedule_type === 'lecture' || x.schedule_type === 'lab'; }).map(function (x) {
            var gap = (Number(x.day_of_week) - today() + 7) % 7;
            return { x: x, wait: (gap === 0 && minutes(x.end_time) <= nowMin ? 7 : gap) * 1440 + minutes(x.start_time) };
        }).sort(function (a, b) { return a.wait - b.wait; })[0];
    }

    function renderStats(list, term) {
        var ids = {};
        var total = 0;
        list.forEach(function (x) {
            ids[x.course_offerings_id] = true;
            total += minutes(x.end_time) - minutes(x.start_time);
        });
        $('tsCourses').textContent = Object.keys(ids).length + ' วิชา';
        $('tsPeriods').textContent = list.length + ' คาบ';
        $('tsHours').textContent = S.num(total / 60) + ' ชม.';
        var n = term && term.active ? nextPeriod(list) : null;
        $('tsNext').textContent = n ? (n.wait < 1440 ? 'วันนี้' : dayShort[n.x.day_of_week]) + ' ' + hhmm(n.x.start_time) : '—';
        $('tsNextLabel').textContent = n ? 'คาบถัดไป · ' + n.x.course_code : 'คาบถัดไป';
    }

    // ---------- คาบเรียน ----------
    function period(x, from, span) {
        var li = el('li', 'sched-item sched-item--' + x.schedule_type + (minutes(x.end_time) - minutes(x.start_time) < 90 ? ' is-short' : ''));
        li.style.setProperty('--x', (minutes(x.start_time) - from) / span * 100 + '%');
        li.style.setProperty('--w', (minutes(x.end_time) - minutes(x.start_time)) / span * 100 + '%');
        li.style.setProperty('--lane', x.lane);
        li.appendChild(el('span', 'sched-item__time', hhmm(x.start_time) + '–' + hhmm(x.end_time) + ' น.'));
        var title = el('b', 'sched-item__title', x.course_code);
        title.appendChild(el('span', 'sched-item__name', ' ' + x.course_name));
        li.appendChild(title);
        var kind = el('span', 'sched-item__sub', typeLabels[x.schedule_type] || x.schedule_type);
        kind.appendChild(el('span', 'sched-item__more', ' · กลุ่ม ' + x.section_no));
        li.appendChild(kind);
        var place = [x.room ? 'ห้อง ' + x.room : '', x.building ? 'อาคาร ' + x.building : ''].filter(Boolean).join(' · ') || 'ยังไม่ระบุห้อง';
        var where = el('span', 'sched-item__sub');
        if (x.room) {
            where.appendChild(el('span', 'sched-item__more', 'ห้อง '));
            where.appendChild(document.createTextNode(x.room));
            where.appendChild(el('span', 'sched-item__more', x.building ? ' · อาคาร ' + x.building : ''));
        } else {
            where.textContent = place;
        }
        li.appendChild(where);
        if (x.note) {
            li.appendChild(el('span', 'sched-item__note', x.note));
        }
        li.title = [x.course_code + ' ' + x.course_name, hhmm(x.start_time) + '–' + hhmm(x.end_time) + ' น.', place, x.note].filter(Boolean).join('\n');
        return li;
    }

    function setLanes(list) {
        var ends = [];
        list.forEach(function (x) {
            var i = 0;
            while (ends[i] > minutes(x.start_time)) {
                i++;
            }
            ends[i] = minutes(x.end_time);
            x.lane = i;
        });
        return Math.max(1, ends.length);
    }

    // ---------- ตารางรายสัปดาห์ ----------
    function render() {
        var term = terms.filter(function (t) { return t.key === current; })[0];
        var list = rows.filter(function (x) { return termKey(x) === current; })
            .sort(function (a, b) { return a.day_of_week - b.day_of_week || minutes(a.start_time) - minutes(b.start_time); });
        renderStats(list, term);
        $('tsListText').textContent = text.name + ' ภาค ' + term.no + '/' + term.year;
        box.textContent = '';

        var has = {};
        list.forEach(function (x) { has[teaching ? x.sections_id : x.course_offerings_id] = true; });
        var missing = courses.filter(function (c) {
            return termKey(c) === current && (teaching ? !has[c.id_sections] : c.enrollment_status === 'enrolled' && !has[c.course_offerings_id]);
        });

        if (!list.length) {
            S.empty(box, { icon: 'calendar', title: text.termNone, text: text.termText });
            return;
        }

        var from = Math.min(480, Math.floor(Math.min.apply(null, list.map(function (x) { return minutes(x.start_time); })) / 60) * 60);
        var to = Math.max(1020, Math.ceil(Math.max.apply(null, list.map(function (x) { return minutes(x.end_time); })) / 60) * 60);
        var span = to - from;
        var grid = el('div', 'sched-grid');
        grid.style.setProperty('--hours', span / 60);
        var head = el('div', 'sched-hours');
        head.setAttribute('aria-hidden', 'true');
        for (var h = from; h < to; h += 60) {
            head.appendChild(el('span', '', S.pad(h / 60) + ':00'));
        }
        grid.appendChild(head);
        var days = el('ul', 'sched-days');
        for (var d = 1; d <= 7; d++) {
            var items = list.filter(function (x) { return Number(x.day_of_week) === d; });
            if (d > 5 && !items.length) {
                continue;
            }
            var isToday = term.active && d === today();
            var row = el('li', 'sched-day' + (isToday ? ' is-today' : '') + (items.length ? '' : ' is-free'));
            var name = el('h3', 'sched-day__name', dayNames[d]);
            if (isToday) {
                name.appendChild(el('small', '', 'วันนี้'));
            }
            row.appendChild(name);
            if (items.length) {
                var lane = el('ul', 'sched-lane');
                lane.style.setProperty('--lanes', setLanes(items));
                items.forEach(function (x) { lane.appendChild(period(x, from, span)); });
                row.appendChild(lane);
            } else {
                row.appendChild(el('p', 'sched-lane sched-free', text.free));
            }
            days.appendChild(row);
        }
        grid.appendChild(days);
        box.appendChild(grid);

        if (missing.length) {
            box.appendChild(el('p', 'sched-missing', 'ยังไม่กำหนดเวลาเรียน: ' + missing.map(function (c) { return c.course_code + ' ' + c.course_name + (teaching ? ' กลุ่ม ' + c.section_no : ''); }).join(', ')));
        }
    }

    load();
})();
