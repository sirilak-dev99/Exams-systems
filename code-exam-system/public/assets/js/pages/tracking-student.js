(function () {
    'use strict';

    var root = document.getElementById('trackStudent');
    var T = window.TrackingData;
    if (!root || !T || !window.ReportCharts) {
        return;
    }
    var el = T.el;
    var userId = root.dataset.student;
    var statusLabels = { studying: 'กำลังศึกษา', suspended: 'พักการศึกษา', resigned: 'ลาออก', graduated: 'สำเร็จการศึกษา', dismissed: 'พ้นสภาพ' };
    var resultLabels = { submitted: ['ส่งแล้ว', 'badge--active'], in_progress: ['กำลังทำ', 'badge--upcoming'], not_taken: ['ยังไม่ส่ง', 'badge--archived'] };

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

    function setError(text) {
        var box = $('tsError');
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function score(n) {
        return n === null || n === undefined ? '—' : String(Math.round(Number(n) * 100) / 100);
    }

    // ---------- สถานะ ----------
    var info = null;
    var termInfo = null;
    var seq = 0;

    // ---------- โหลดข้อมูล ----------
    if (!/^\d+$/.test(userId) || userId === '0') {
        $('tsName').textContent = 'ไม่พบนิสิต';
        setError('ลิงก์ไม่ถูกต้อง กรุณาเลือกนิสิตจากหน้าติดตามผลการสอบ');
        return;
    }

    Promise.all([Api.get('/api/admin/students/' + encodeURIComponent(userId)), T.terms()]).then(function (r) {
        if (!r[0].ok) {
            $('tsName').textContent = 'ไม่พบนิสิต';
            setError(r[0].error.message);
            return;
        }
        info = r[0].data;
        termInfo = r[1];
        renderHead();
        renderYear();
        if (!termInfo.ok || !termInfo.list.length) {
            setError(termInfo.ok ? 'ยังไม่มีภาคการศึกษาในระบบ' : termInfo.error.message);
            return;
        }
        T.fillTerms($('tsTerm'), termInfo, T.urlParam('term'));
        load();
    });

    function enrollment() {
        var list = info.enrollments || [];
        return list.filter(function (e) { return e.status === 'studying'; })[0] || list[0] || null;
    }

    function renderHead() {
        var s = info.student;
        var en = enrollment();
        $('tsName').textContent = s.display_name;
        $('tsAvatar').textContent = T.initials(s.display_name);
        $('tsCrumb').textContent = s.display_name;
        document.title = s.display_name + ' · ' + document.title;
        $('tsMeta').textContent = [
            s.student_code,
            en ? en.program_name : 'ยังไม่ลงทะเบียนหลักสูตร',
            en && en.current_year_level ? 'ชั้นปีที่ ' + en.current_year_level : '',
            en && en.admission_year ? 'รุ่นปีเข้า ' + en.admission_year : ''
        ].filter(Boolean).join(' · ');
    }

    function renderYear() {
        var en = enrollment();
        var now = $('tsYearNow');
        now.textContent = '';
        if (!en) {
            now.appendChild(el('span', 'muted', 'ยังไม่ลงทะเบียนหลักสูตร'));
        } else {
            now.appendChild(document.createTextNode('ชั้นปีปัจจุบัน '));
            now.appendChild(el('b', '', String(en.current_year_level || '—')));
            now.appendChild(document.createTextNode(' · สถานะ '));
            now.appendChild(el('b', '', statusLabels[en.status] || en.status));
            now.appendChild(document.createTextNode(' · เข้าศึกษา ' + (en.admission_year || '—')));
        }
        var box = $('tsHistory');
        box.textContent = '';
        var hist = info.year_level_histories || [];
        if (!hist.length) {
            box.appendChild(el('li', 'muted', 'ยังไม่มีประวัติการเปลี่ยนชั้นปี'));
            return;
        }
        hist.forEach(function (h) {
            var li = el('li');
            li.appendChild(el('span', 'ts-history__when', T.dateText(h.changed_at) + (h.term_label ? ' · ภาค ' + h.term_label : '')));
            li.appendChild(el('span', '', 'ปี ' + h.from_year_level + ' → ปี ' + h.to_year_level
                + (h.promotion_batch_id ? ' · เลื่อนทั้งรุ่น' : ' · รายคน')
                + (h.reason ? ' · ' + h.reason : '')
                + (h.changed_by_name ? ' · โดย ' + h.changed_by_name : '')));
            box.appendChild(li);
        });
    }

    function load() {
        var termId = $('tsTerm').value;
        var mine = ++seq;
        $('tsPrint').disabled = true;
        var list = $('tsCourseList');
        list.textContent = '';
        list.appendChild(el('div', 'empty empty--sm', 'กำลังโหลดผลสอบ…'));
        $('tsBack').href = Api.url('/?view=results&term=' + encodeURIComponent(termId));
        T.loadTerm(termId, {
            onlyUser: userId,
            onProgress: function (what, done, total) {
                if (mine === seq) {
                    $('tsProgress').textContent = total ? 'กำลังโหลด' + what + ' ' + done + ' / ' + total : '';
                }
            }
        }).then(function (res) {
            if (mine !== seq) {
                return;
            }
            $('tsProgress').textContent = '';
            if (!res.ok) {
                setError(res.error.message);
                list.textContent = '';
                return;
            }
            setError(res.partial ? 'โหลดผลสอบบางรายการไม่สำเร็จ ' + res.partial + ' รายการ ตัวเลขอาจไม่ครบ' : '');
            var url = new URL(window.location.href);
            url.searchParams.set('term', termId);
            window.history.replaceState(null, '', url);
            render(res.people[String(userId)] || null);
            $('tsPrint').disabled = false;
        });
    }

    // ---------- ผลรายวิชา ----------
    function render(p) {
        var term = $('tsTerm').selectedOptions[0] ? $('tsTerm').selectedOptions[0].textContent.replace(/\s*\(.*\)$/, '') : '';
        $('tsCourseTitle').textContent = 'ผลรายวิชา ภาค ' + term;
        var st = T.standing(p);
        var badge = $('tsStatus');
        badge.className = 'badge ' + st.badge;
        badge.textContent = st.label;
        var courses = p ? p.courseList : [];
        var total = courses.reduce(function (s, c) { return s + c.exams.length; }, 0);
        $('tsCourses').textContent = courses.length + ' วิชา';
        $('tsLow').textContent = (p ? p.low.length : 0) + ' วิชา';
        $('tsAvg').textContent = p ? T.pct(p.avg) : '—';
        $('tsTaken').textContent = (p ? p.taken : 0) + ' / ' + total + ' ชุด';
        if (p && p.sectionList.length) {
            $('tsMeta').textContent = $('tsMeta').textContent.replace(/ · กลุ่มเรียน .*$/, '') + ' · กลุ่มเรียน ' + p.sectionList.join(', ');
        }

        var list = $('tsCourseList');
        list.textContent = '';
        if (!courses.length) {
            var em = el('div', 'empty empty--sm');
            em.appendChild(el('b', '', 'ไม่มีชุดสอบของนิสิตคนนี้ในภาคนี้'));
            list.appendChild(em);
            return;
        }
        courses.forEach(function (c) {
            var d = el('details', 'ts-course' + (c.low ? ' is-low' : ''));
            var sm = el('summary', 'ts-course__sum');
            var name = el('span', 'ts-course__name');
            name.appendChild(el('b', '', T.courseName(c)));
            name.appendChild(el('small', 'muted', 'เกณฑ์ผ่าน ' + c.pass + '%' + (c.passSet ? '' : ' (ค่าเริ่มต้น)') + ' · ส่งแล้ว ' + c.taken + ' / ' + c.exams.length + ' ชุด'));
            sm.appendChild(name);
            var meter = el('span', 'ts-course__meter');
            meter.appendChild(ReportCharts.meter(c.pct === null ? 0 : c.pct, c.pass));
            sm.appendChild(meter);
            sm.appendChild(el('b', 'ts-course__pct', T.pct(c.pct)));
            sm.appendChild(el('span', 'badge ' + (c.pct === null ? 'badge--archived' : c.low ? 'badge--exam-closed' : 'badge--active'), c.pct === null ? 'ยังไม่มีผล' : c.low ? 'ต่ำกว่าเกณฑ์' : 'ผ่านเกณฑ์'));
            d.appendChild(sm);

            var wrap = el('div', 'table-wrap');
            var table = el('table', 'table');
            var head = el('thead');
            var hr = el('tr');
            ['ชุดสอบ', 'วันที่ส่ง', 'คะแนน', 'ผล'].forEach(function (h, i) {
                var th = el('th', i === 2 ? 'num' : '', h);
                th.scope = 'col';
                hr.appendChild(th);
            });
            head.appendChild(hr);
            table.appendChild(head);
            var body = el('tbody');
            c.exams.forEach(function (x) {
                var r = x.row;
                var tr = el('tr');
                tr.appendChild(el('td', '', x.exam.title));
                tr.appendChild(el('td', 'nowrap', r.submitted_at ? T.dateText(r.submitted_at, true) : '—'));
                tr.appendChild(el('td', 'num nowrap', r.participation_status === 'submitted' ? score(r.score) + ' / ' + score(r.max_score) + ' (' + T.pct(Number(r.percent)) + ')' : '—'));
                var res = resultLabels[r.participation_status] || [r.participation_status, 'badge--archived'];
                var td = el('td');
                td.appendChild(el('span', 'badge ' + res[1], res[0]));
                tr.appendChild(td);
                body.appendChild(tr);
            });
            table.appendChild(body);
            wrap.appendChild(table);
            d.appendChild(wrap);
            list.appendChild(d);
        });
    }

    // ---------- เหตุการณ์ ----------
    $('tsTerm').addEventListener('change', load);
    $('tsPrint').addEventListener('click', function () {
        var all = root.querySelectorAll('details.ts-course');
        var closed = [];
        all.forEach(function (d) {
            if (!d.open) {
                closed.push(d);
                d.open = true;
            }
        });
        window.print();
        closed.forEach(function (d) { d.open = false; });
    });
})();
