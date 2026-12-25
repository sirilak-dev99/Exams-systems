(function () {
    'use strict';

    var root = document.getElementById('resultsHome');
    if (!window.Api || !window.ReportCharts || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var statusLabels = { published: 'เปิดสอบ', live: 'กำลังสอบ', ended: 'หมดเวลาสอบ', closed: 'ปิดการสอบ', archived: 'เก็บถาวร' };
    var PAGE_SIZE = 10;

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

    function option(value, label) {
        var o = el('option', '', label);
        o.value = value;
        return o;
    }

    function parseSql(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(value || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
    }

    function statusOf(e) {
        if (e.status === 'published') {
            var now = new Date();
            var o = parseSql(e.open_at);
            var c = parseSql(e.close_at);
            if (o && c && now >= o && now <= c) {
                return 'live';
            }
            if (c && now > c) {
                return 'ended';
            }
        }
        return e.status;
    }

    function fmt(n, d) {
        return n === null || n === undefined || isNaN(n) ? '—' : Number(n).toFixed(d === undefined ? 0 : d);
    }

    // ---------- สถานะ ----------
    var exams = [];
    var offerings = {};
    var page = 1;
    var RECENT = 7;
    var filters = { course: $('rhCourse'), term: $('rhTerm'), status: $('rhStatus'), section: $('rhSection') };

    // ---------- โหลดข้อมูล ----------
    Promise.all([Api.get('/exams'), Api.get('/course-offerings')]).then(function (r) {
        if (!r[0].ok) {
            emptyRows(r[0].error.message);
            return;
        }
        (r[1].ok ? r[1].data.course_offerings || [] : []).forEach(function (o) { offerings[o.id_course_offerings] = o; });
        var list = (r[0].data.exams || []).filter(function (e) { return e.status !== 'draft'; });
        return Promise.all(list.map(function (e) {
            return Promise.all([
                Api.get('/reports/exams/' + encodeURIComponent(e.id_exams) + '/scores'),
                Api.get('/exams/' + encodeURIComponent(e.id_exams))
            ]).then(function (x) {
                e.report = x[0].ok ? x[0].data : null;
                e.sections = x[1].ok ? x[1].data.sections || [] : [];
                e.offering = offerings[e.course_offerings_id] || null;
                return e;
            });
        })).then(function (all) {
            exams = all.sort(function (a, b) { return Number(hasResults(b)) - Number(hasResults(a)) || String(b.open_at || '').localeCompare(String(a.open_at || '')); });
            fillFilters();
            render();
            fillCourses();
            selectTab(window.location.hash === '#course' ? 'course' : 'exams', false);
            loadQuality();
        });
    });

    function fillFilters() {
        var courses = {};
        var terms = {};
        var sections = {};
        exams.forEach(function (e) {
            var o = e.offering;
            if (o) {
                courses[o.courses_id] = o.course_code + ' ' + o.course_name;
                terms[o.academic_terms_id] = { label: o.term_no + '/' + o.academic_year, sort: o.academic_year * 10 + o.term_no };
            }
            e.sections.forEach(function (s) { sections[s.section_no] = true; });
        });
        Object.keys(courses).sort(function (a, b) { return courses[a].localeCompare(courses[b]); }).forEach(function (id) { filters.course.appendChild(option(id, courses[id])); });
        Object.keys(terms).sort(function (a, b) { return terms[b].sort - terms[a].sort; }).forEach(function (id) { filters.term.appendChild(option(id, terms[id].label)); });
        ['live', 'published', 'ended', 'closed', 'archived'].forEach(function (k) { filters.status.appendChild(option(k, statusLabels[k])); });
        Object.keys(sections).sort().forEach(function (s) { filters.section.appendChild(option(s, 'กลุ่ม ' + s)); });
    }

    function matches(e) {
        var term = $('rhSearch').value.trim().toLowerCase();
        var o = e.offering || {};
        return (!filters.course.value || String(o.courses_id) === filters.course.value)
            && (!filters.term.value || String(o.academic_terms_id) === filters.term.value)
            && (!filters.status.value || statusOf(e) === filters.status.value)
            && (!filters.section.value || e.sections.some(function (s) { return s.section_no === filters.section.value; }))
            && (term === '' || String(e.title).toLowerCase().indexOf(term) !== -1);
    }

    Object.keys(filters).forEach(function (k) { filters[k].addEventListener('change', function () { page = 1; render(); }); });
    $('rhSearch').addEventListener('input', function () { page = 1; render(); });
    $('rhLineRange').addEventListener('change', renderLine);
    $('rhReset').addEventListener('click', function () {
        Object.keys(filters).forEach(function (k) { filters[k].value = ''; });
        $('rhSearch').value = '';
        page = 1;
        render();
        $('rhSearch').focus();
    });

    function hasResults(e) {
        return !!(e.report && e.report.summary && Number(e.report.summary.submitted_count) > 0);
    }

    function sentStudents(e) {
        return (e.report && e.report.students || []).filter(function (z) { return z.participation_status === 'submitted' && z.percent !== null && z.percent !== undefined; });
    }

    function avgPercent(e) {
        var list = sentStudents(e);
        return list.length ? list.reduce(function (a, z) { return a + Number(z.percent); }, 0) / list.length : null;
    }

    function passOf(e) {
        return e.offering && e.offering.pass_percent !== null && e.offering.pass_percent !== undefined ? Number(e.offering.pass_percent) : null;
    }

    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

    function dayText(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || '');
        return m ? Number(m[3]) + ' ' + months[Number(m[2]) - 1] + ' ' + (Number(m[1]) + 543) : '';
    }

    // ---------- วาดหน้า ----------
    function render() {
        var list = exams.filter(matches);
        $('rhReset').hidden = $('rhSearch').value.trim() === '' && !Object.keys(filters).some(function (k) { return filters[k].value; });
        renderList(list);
    }

    function emptyRows(text) {
        var body = $('rhRows');
        body.textContent = '';
        var tr = el('tr');
        var td = el('td');
        td.colSpan = 8;
        var box = el('div', 'empty');
        box.appendChild(el('b', '', text));
        td.appendChild(box);
        tr.appendChild(td);
        body.appendChild(tr);
    }

    function renderList(list) {
        var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
        page = Math.min(page, pages);
        var nav = $('rhPager');
        nav.textContent = '';
        for (var i = 1; i <= pages && pages > 1; i++) {
            var b = el('button', 'pager__btn' + (i === page ? ' is-current' : ''), String(i));
            b.type = 'button';
            b.dataset.page = i;
            b.setAttribute('aria-label', 'หน้า ' + i);
            nav.appendChild(b);
        }
        if (!list.length) {
            emptyRows(exams.length ? 'ไม่พบชุดสอบตามตัวกรอง' : 'ยังไม่มีชุดสอบที่เปิดสอบแล้ว');
            $('rhCount').textContent = '';
            return;
        }
        var start = (page - 1) * PAGE_SIZE;
        var shown = list.slice(start, start + PAGE_SIZE);
        var body = $('rhRows');
        body.textContent = '';
        shown.forEach(function (e) {
            var s = e.report && e.report.summary;
            var st = statusOf(e);
            var tr = el('tr', hasResults(e) ? '' : 'is-none');
            var href = Api.url('/exams?report=' + encodeURIComponent(e.id_exams));
            var t = el('td', 'rh-title');
            var name = el('a', 'rh-name', e.title);
            name.href = href;
            t.appendChild(name);
            t.appendChild(el('small', 'muted', [dayText(e.open_at) ? 'สอบ ' + dayText(e.open_at) : '', e.offering ? e.offering.course_code + ' ' + e.offering.course_name : '',
                e.sections.length ? 'กลุ่ม ' + e.sections.map(function (x) { return x.section_no; }).join(', ') : ''].filter(Boolean).join(' · ')));
            tr.appendChild(t);
            var sc = el('td', 'rh-state');
            sc.appendChild(el('span', 'badge ex-status--' + st, statusLabels[st] || st));
            tr.appendChild(sc);
            tr.appendChild(el('td', 'center nowrap rh-sent', s ? s.submitted_count + ' / ' + s.eligible_count : '—'));
            var avg = avgPercent(e);
            var ac = el('td', 'center rh-avg', avg === null ? '—' : fmt(avg) + '%');
            if (e.waiting) {
                ac.appendChild(el('small', 'rh-wait', 'รอตรวจ ' + e.waiting + ' คน'));
            }
            tr.appendChild(ac);
            [['p', 'ความยาก'], ['r', 'อำนาจจำแนก'], ['kr', 'KR-20']].forEach(function (k, i) {
                tr.appendChild(qualityCell(e, k[0], k[1], href, i));
            });
            var act = el('td', 'rh-go');
            var a = el('a', 'btn btn--secondary btn--sm', 'ดูผล');
            a.href = href;
            a.setAttribute('aria-label', 'ดูผล ' + e.title);
            act.appendChild(a);
            tr.appendChild(act);
            body.appendChild(tr);
        });
        $('rhCount').textContent = 'แสดง ' + (start + 1) + ' – ' + (start + shown.length) + ' จาก ' + list.length + ' รายการ';
    }

    $('rhPager').addEventListener('click', function (e) {
        var b = e.target.closest('[data-page]');
        if (b) {
            page = Number(b.dataset.page);
            renderList(exams.filter(matches));
        }
    });

    // ---------- ค่า p r และ KR-20 ----------
    function qualityCell(e, key, label, href, order) {
        var td = el('td', 'center rh-q rh-q--' + key);
        var q = e.quality ? e.quality[key] : null;
        if (!q || q.value === null) {
            td.appendChild(el('span', 'is-mute', hasResults(e) && e.quality === undefined ? '…' : '—'));
            return td;
        }
        var a = el('a', 'is-' + q.tone, q.text);
        a.href = href + '#analysis';
        a.title = label + ': ' + q.tag;
        a.setAttribute('aria-label', label + ' ' + q.text + ' ' + q.tag + ' ดูการวิเคราะห์ข้อสอบ');
        if (order) {
            a.tabIndex = -1;
        }
        td.appendChild(a);
        return td;
    }

    function loadQuality() {
        Promise.all(exams.filter(hasResults).map(function (e) {
            var path = '/exams/' + encodeURIComponent(e.id_exams);
            return Promise.all([Api.get(path + '/statistics'), Api.get(path + '/essay-answers?status=pending')]).then(function (r) {
                var ids = {};
                (r[1].ok ? r[1].data.answers || [] : []).forEach(function (a) { ids[a.attempts_id] = true; });
                e.waiting = Object.keys(ids).length;
                e.quality = r[0].ok ? ReportCharts.quality(r[0].data) : null;
            });
        })).then(function () { renderList(exams.filter(matches)); });
    }

    // ---------- กราฟคะแนนเฉลี่ยของรายวิชา ----------
    function renderLine() {
        var box = $('rhLine');
        var read = $('rhLineRead');
        var range = $('rhLineRange');
        var same = exams.filter(function (x) { return x.offering && String(x.offering.courses_id) === coursePick.value; })
            .sort(function (a, b) { return String(a.open_at || '').localeCompare(String(b.open_at || '')); });
        var scored = same.filter(function (x) { return avgPercent(x) !== null; });
        range.hidden = scored.length <= RECENT;
        range.options[1].textContent = 'ทั้งหมด (' + scored.length + ')';
        read.textContent = '';
        if (!scored.length) {
            box.textContent = '';
            var em = el('div', 'empty empty--sm');
            em.appendChild(el('b', '', 'ยังไม่มีคะแนนของรายวิชานี้'));
            box.appendChild(em);
            return;
        }
        var shown = range.value === 'recent' ? scored.slice(-RECENT) : scored;
        var pass = passOf(shown[0]);
        if (!shown.every(function (x) { return passOf(x) === pass; })) {
            pass = null;
        }
        read.textContent = 'เรียงตามวันสอบ' + (pass !== null ? ' · เส้นประ = เกณฑ์ผ่าน ' + pass + '%' : '') + ' · กดที่จุดเพื่อดูชื่อเต็ม';
        ReportCharts.line(box, shown.map(function (x) {
            return { label: x.title, sub: dayText(x.open_at), value: avgPercent(x) };
        }), pass);
    }

    // ---------- คะแนนรวมรายวิชา ----------
    var coursePick = $('rhCoursePick');
    var courseLoaded = null;
    var courseReport = null;
    var courseSeq = 0;

    function pct(s) {
        return Number(s.total_max_score) > 0 ? 100 * Number(s.total_earned_score) / Number(s.total_max_score) : null;
    }

    function fillCourses() {
        Array.prototype.slice.call(filters.course.options, 1).forEach(function (o) { coursePick.appendChild(option(o.value, o.textContent)); });
        var first = exams.filter(function (e) { return e.offering && hasResults(e); })[0];
        if (first) {
            coursePick.value = String(first.offering.courses_id);
        }
        coursePick.disabled = !coursePick.options.length;
    }

    function loadCourse() {
        var cid = coursePick.value;
        courseLoaded = cid;
        renderLine();
        courseReport = null;
        $('rhCourseCsv').disabled = true;
        var body = $('rhCourseRows');
        body.textContent = '';
        var tr = el('tr');
        var td = el('td');
        td.colSpan = 5;
        td.appendChild(el('div', 'empty', cid ? 'กำลังโหลด…' : 'ยังไม่มีรายวิชาที่มีชุดสอบ'));
        tr.appendChild(td);
        body.appendChild(tr);
        $('rhCourseSub').textContent = '';
        if (!cid) {
            return;
        }
        var seq = ++courseSeq;
        Api.get('/reports/courses/' + encodeURIComponent(cid) + '/scores').then(function (res) {
            if (seq !== courseSeq) {
                return;
            }
            body.textContent = '';
            if (!res.ok) {
                td.textContent = res.error.message;
                body.appendChild(tr);
                return;
            }
            courseReport = res.data;
            var done = (res.data.exams || []).filter(function (e) { return Number(e.submitted_attempts) > 0; }).length;
            $('rhCourseSub').textContent = 'รวม ' + (res.data.exams || []).length + ' ชุดสอบ (มีผลแล้ว ' + done + ' ชุด) · ทุกภาคการศึกษา';
            var students = (res.data.students || []).slice().sort(function (a, b) { return String(a.student_code).localeCompare(String(b.student_code)); });
            if (!students.length) {
                td.textContent = 'ยังไม่มีนิสิตที่มีผลสอบในรายวิชานี้';
                body.appendChild(tr);
                return;
            }
            students.forEach(function (s) {
                var row = el('tr');
                row.appendChild(el('td', 'code nowrap', s.student_code || '—'));
                row.appendChild(el('td', '', s.display_name));
                row.appendChild(el('td', 'center rh-done', String(s.completed_exams || 0)));
                row.appendChild(el('td', 'center nowrap', fmt(s.total_earned_score, 2).replace(/\.00$/, '') + ' / ' + fmt(s.total_max_score, 2).replace(/\.00$/, '')));
                row.appendChild(el('td', 'center', pct(s) === null ? '—' : fmt(pct(s), 1) + '%'));
                body.appendChild(row);
            });
            $('rhCourseCsv').disabled = false;
        });
    }

    coursePick.addEventListener('change', loadCourse);

    // ---------- แท็บ ----------
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[data-tab]'));

    function selectTab(key, focus) {
        tabs.forEach(function (t) {
            var on = t.dataset.tab === key;
            t.setAttribute('aria-selected', String(on));
            t.tabIndex = on ? 0 : -1;
            $('rhPanel-' + t.dataset.tab).hidden = !on;
            if (on && focus) {
                t.focus();
            }
        });
        window.history.replaceState(null, '', window.location.pathname + window.location.search + (key === 'course' ? '#course' : ''));
        if (key === 'course' && courseLoaded !== coursePick.value) {
            loadCourse();
        }
    }

    tabs.forEach(function (t, i) {
        t.addEventListener('click', function () { selectTab(t.dataset.tab, false); });
        t.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                selectTab(tabs[(i + 1) % tabs.length].dataset.tab, true);
            }
        });
    });

    $('rhCourseCsv').addEventListener('click', function () {
        if (!courseReport) {
            return;
        }
        var rows = [['รหัสนิสิต', 'ชื่อ-นามสกุล', 'อีเมล', 'สอบแล้ว (ชุด)', 'คะแนนรวม', 'คะแนนเต็ม', 'ร้อยละ']];
        (courseReport.students || []).forEach(function (s) {
            rows.push([s.student_code || '', s.display_name || '', s.email || '', s.completed_exams || 0, s.total_earned_score, s.total_max_score, pct(s) === null ? '' : pct(s).toFixed(1)]);
        });
        var csv = rows.map(function (r) {
            return r.map(Api.csvCell).join(',');
        }).join('\r\n');
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
        a.download = 'คะแนนรวม-' + (courseReport.course ? courseReport.course.code : 'รายวิชา') + '.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
})();
