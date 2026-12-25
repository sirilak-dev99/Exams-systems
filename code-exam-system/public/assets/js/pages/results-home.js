(function () {
    'use strict';

    var root = document.getElementById('resultsHome');
    if (!window.Api || !window.ReportCharts || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var statusLabels = { published: 'เปิดสอบ', live: 'กำลังสอบ', ended: 'หมดเวลาสอบ', closed: 'ปิดการสอบ', archived: 'เก็บถาวร' };
    var PAGE_SIZE = 5;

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
            exams = all.sort(function (a, b) { return String(b.open_at || '').localeCompare(String(a.open_at || '')); });
            fillFilters();
            render();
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
    $('rhExam').addEventListener('change', function () { renderSelected(findExam($('rhExam').value)); });
    $('rhLineRange').addEventListener('change', function () { renderLine(findExam($('rhExam').value)); });
    $('rhReset').addEventListener('click', function () {
        Object.keys(filters).forEach(function (k) { filters[k].value = ''; });
        $('rhSearch').value = '';
        page = 1;
        render();
        loadCourse();
        $('rhSearch').focus();
    });
    $('rhPrint').addEventListener('click', function () { window.print(); });

    function findExam(id) {
        return exams.filter(function (e) { return String(e.id_exams) === String(id); })[0] || null;
    }

    function sentStudents(e) {
        return (e.report && e.report.students || []).filter(function (z) { return z.participation_status === 'submitted' && z.percent !== null && z.percent !== undefined; });
    }

    function avgPercent(e) {
        var list = sentStudents(e);
        return list.length ? list.reduce(function (a, z) { return a + Number(z.percent); }, 0) / list.length : null;
    }

    function fullText(e) {
        var full = sentStudents(e).map(function (z) { return Number(z.max_score); });
        var same = full.every(function (v) { return v === full[0]; });
        return full.length && same && full[0] > 0 ? ' / ' + full[0] : '';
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
        var sel = $('rhExam');
        var keep = sel.value;
        sel.textContent = '';
        list.forEach(function (e) {
            sel.appendChild(option(e.id_exams, e.title + (e.offering ? ' · ' + e.offering.course_code : '')));
        });
        sel.disabled = !list.length;
        if (keep && findExam(keep) && list.indexOf(findExam(keep)) !== -1) {
            sel.value = keep;
        } else {
            var withResults = list.filter(function (e) { return e.report && e.report.summary && e.report.summary.submitted_count > 0; })[0];
            if (withResults) {
                sel.value = String(withResults.id_exams);
            }
        }
        renderSelected(list.length ? findExam(sel.value) : null);
    }

    function emptyRows(text) {
        var body = $('rhRows');
        body.textContent = '';
        var tr = el('tr');
        var td = el('td');
        td.colSpan = 5;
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
            var tr = el('tr');
            var t = el('td', 'rh-title');
            t.appendChild(el('b', 'block', e.title));
            t.appendChild(el('small', 'muted', (e.offering ? e.offering.course_code + ' ' + e.offering.course_name : '') + (e.sections.length ? ' · กลุ่ม ' + e.sections.map(function (x) { return x.section_no; }).join(', ') : '')));
            tr.appendChild(t);
            tr.appendChild(el('td', 'center nowrap rh-sent', s ? s.submitted_count + ' / ' + s.eligible_count : '—'));
            var avg = avgPercent(e);
            tr.appendChild(el('td', 'center rh-avg', avg === null ? '—' : fmt(avg) + '%'));
            var sc = el('td');
            sc.appendChild(el('span', 'badge ex-status--' + st, statusLabels[st] || st));
            tr.appendChild(sc);
            var act = el('td', 'qb-actions');
            var a = el('a', 'qb-act');
            a.href = Api.url('/exams?report=' + encodeURIComponent(e.id_exams));
            a.title = 'ดูรายงาน';
            a.setAttribute('aria-label', 'ดูรายงาน ' + e.title);
            a.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/></svg>';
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

    function renderSelected(e) {
        var s = e && e.report ? e.report.summary : null;
        $('rhEligible').textContent = s ? s.eligible_count + ' คน' : '—';
        $('rhSubmitted').textContent = s ? s.submitted_count + ' คน' : '—';
        if (s && s.eligible_count) {
            var pct = document.createElement('small');
            pct.className = 'rh-pct';
            pct.textContent = fmt(100 * s.submitted_count / s.eligible_count, 0) + '%';
            $('rhSubmitted').appendChild(pct);
        }
        $('rhNotTaken').textContent = s ? s.not_taken_count + ' คน' : '—';
        $('rhMean').textContent = s && s.mean_score !== null ? fmt(s.mean_score, 1) + fullText(e) : '—';
        $('rhNote').textContent = '';
        $('rhOpen').hidden = !e;
        $('rhOpen').href = e ? Api.url('/exams?report=' + encodeURIComponent(e.id_exams)) : '#';

        renderLine(e);
        renderQuality(e);
        if (!s || !s.submitted_count || e.waiting) {
            renderDist(e);
            return;
        }
        $('rhDist').textContent = '';
        $('rhDistRead').textContent = '';
        Api.get('/exams/' + encodeURIComponent(e.id_exams) + '/essay-answers?status=pending').then(function (res) {
            e.waiting = {};
            (res.ok ? res.data.answers || [] : []).forEach(function (a) { e.waiting[a.attempts_id] = true; });
            if ($('rhExam').value === String(e.id_exams)) {
                renderDist(e);
            }
        });
    }

    function renderDist(e) {
        var dist = $('rhDist');
        var read = $('rhDistRead');
        read.textContent = '';
        var waiting = 0;
        var pass = e ? passOf(e) : null;
        var percents = e && e.report ? (e.report.students || []).filter(function (x) { 
            if (x.participation_status === 'submitted' && e.waiting && e.waiting[x.id_attempts]) {
                waiting++;
                return false;
            }
            return x.participation_status === 'submitted' && x.percent !== null;
        }).map(function (x) { return Number(x.percent); }) : [];
        if (waiting) {
            $('rhNote').textContent = 'คะแนนเฉลี่ยยังไม่รวมข้อเขียนที่รอตรวจ ' + waiting + ' คน';
        }
        if (!percents.length) {
            dist.textContent = '';
            var em = el('div', 'empty empty--sm');
            em.appendChild(el('b', '', waiting ? 'แสดงเมื่อตรวจข้อเขียนครบแล้ว' : e ? 'ยังไม่มีผู้ส่งข้อสอบในชุดนี้' : 'ยังไม่มีชุดสอบ'));
            dist.appendChild(em);
        } else {
            var bins = ReportCharts.histogram(dist, percents, pass);
            var passed = pass === null ? percents.length : percents.filter(function (p) { return p >= pass; }).length;
            var top = bins.slice().sort(function (a, b) { return b.count - a.count; })[0];
            read.appendChild(el('p', '', 'อ่านกราฟนี้: แท่งแต่ละแท่ง = จำนวนนิสิตที่ได้คะแนนในช่วงนั้น · สีฟ้า = ผ่านเกณฑ์' + (pass !== null ? ' ' + pass + '%' : '') + ' · สีส้ม = ต่ำกว่าเกณฑ์'));
            read.appendChild(el('p', '', 'สรุป: ผ่าน ' + passed + ' คน ไม่ผ่าน ' + (percents.length - passed) + ' คน' + (waiting ? ' รอตรวจ ' + waiting + ' คน (ยังไม่แสดงในกราฟ)' : '') + ' · นิสิตส่วนใหญ่ได้ ' + top.label + '%'));
        }
    }

    function renderLine(e) {
        var box = $('rhLine');
        var read = $('rhLineRead');
        read.textContent = '';
        var range = $('rhLineRange');
        range.hidden = true;
        if (!e || !e.offering) {
            box.textContent = '';
            return;
        }
        var o = e.offering;
        $('rhLineTitle').lastChild.textContent = ' คะแนนเฉลี่ยรายชุดสอบ · ' + o.course_code;
        var same = exams.filter(function (x) { return x.offering && x.offering.courses_id === o.courses_id && x.offering.academic_terms_id === o.academic_terms_id; })
            .sort(function (a, b) { return String(a.open_at || '').localeCompare(String(b.open_at || '')); });
        var scored = same.filter(function (x) { return avgPercent(x) !== null; });
        if (!scored.length) {
            box.textContent = '';
            var em = el('div', 'empty empty--sm');
            em.appendChild(el('b', '', 'ยังไม่มีคะแนนของรายวิชานี้'));
            box.appendChild(em);
            return;
        }
        var pass = passOf(e);
        var shown = scored;
        var older = false;
        if (scored.length > RECENT) {
            range.hidden = false;
            range.options[1].textContent = 'ทั้งหมด (' + scored.length + ')';
            if (range.value === 'recent') {
                var last = scored.length - RECENT;
                var at = scored.indexOf(e);
                older = at !== -1 && at < last;
                var from = older ? Math.max(0, at - Math.floor(RECENT / 2)) : last;
                shown = scored.slice(from, from + RECENT);
            }
        }
        read.appendChild(el('p', '', 'อ่านกราฟนี้: แต่ละจุด = คะแนนเฉลี่ยของชุดสอบหนึ่งในภาคนี้ เรียงตามวันสอบ' + (pass !== null ? ' · เส้นประ = เกณฑ์ผ่าน ' + pass + '%' : '') + ' · คลิกที่จุดเพื่อดูชื่อเต็ม'));
        read.appendChild(el('p', '', 'แสดง ' + (shown.length < scored.length ? shown.length + ' จาก ' : '') + scored.length + ' ชุดสอบที่มีคะแนน' + (older ? ' (ช่วงของชุดที่เลือก)' : '') + (same.length > scored.length ? ' · อีก ' + (same.length - scored.length) + ' ชุดยังไม่มีคะแนน' : '')));
        ReportCharts.line(box, shown.map(function (x) {
            return { label: x.title, sub: dayText(x.open_at), value: avgPercent(x), current: x === e };
        }), pass);
    }

    function renderQuality(e) {
        $('rhQExam').textContent = e ? e.title + (e.offering ? ' · ' + e.offering.course_code : '') : '';
        ['rhP', 'rhR', 'rhKr'].forEach(function (id) { $(id).textContent = '—'; $(id + 'Tag').textContent = ''; $(id + 'Tag').className = ''; });
        $('rhQNote').textContent = '';
        $('rhAnalyze').href = e ? Api.url('/exams?report=' + encodeURIComponent(e.id_exams) + '#analysis') : '#';
        $('rhExport').href = e ? Api.url('/exams?report=' + encodeURIComponent(e.id_exams) + '#export') : '#';
        if (!e) {
            return;
        }
        Api.get('/exams/' + encodeURIComponent(e.id_exams) + '/statistics').then(function (res) {
            if ($('rhExam').value !== String(e.id_exams)) {
                return;
            }
            var st = res.ok ? res.data.statistics : null;
            var items = res.ok ? res.data.item_statistics || [] : [];
            if (!st) {
                $('rhQNote').textContent = 'ยังไม่มีสถิติของชุดสอบนี้ · ระบบคำนวณอัตโนมัติเมื่อมีผู้ส่งคำตอบ' + ' หรือกด "วิเคราะห์ข้อสอบ" เพื่อคำนวณ';
                return;
            }
            var avg = function (key) {
                var vals = items.filter(function (x) { return x[key] !== null && x[key] !== undefined; }).map(function (x) { return Number(x[key]); });
                return vals.length ? vals.reduce(function (a, v) { return a + v; }, 0) / vals.length : null;
            };
            var p = avg('p_value');
            var r = avg('r_value');
            var kr = st.reliability_kr20 !== null ? Number(st.reliability_kr20) : null;
            $('rhP').textContent = fmt(p, 2);
            $('rhPTag').textContent = p === null ? '' : p < 0.2 ? 'ยากเกินไป' : p > 0.8 ? 'ง่ายเกินไป' : 'เหมาะสม';
            $('rhR').textContent = fmt(r, 2);
            $('rhRTag').textContent = r === null ? '' : r >= 0.3 ? 'ดี' : r >= 0.2 ? 'พอใช้' : 'ต่ำ';
            $('rhKr').textContent = fmt(kr, 2);
            $('rhKrTag').textContent = kr === null ? '' : kr >= 0.7 ? 'เชื่อถือได้' : 'ควรปรับปรุง';
            $('rhPTag').className = p !== null && (p < 0.2 || p > 0.8) ? 'is-warn' : '';
            $('rhRTag').className = r !== null && r < 0.2 ? 'is-warn' : '';
            $('rhKrTag').className = kr !== null && kr < 0.7 ? 'is-warn' : '';
            var bad = items.filter(function (x) { return Number(x.r_value) < 0; });
            $('rhQNote').textContent = 'ค่าเฉลี่ยของ ' + items.length + ' ข้อ' + (bad.length ? ' · ต้องตรวจ ' + bad.length + ' ข้อ (r ติดลบ)' : '');
        });
    }

    // ---------- คะแนนรวมรายวิชา ----------
    var courseReport = null;
    var courseSeq = 0;

    function pct(s) {
        return Number(s.total_max_score) > 0 ? 100 * Number(s.total_earned_score) / Number(s.total_max_score) : null;
    }

    function loadCourse() {
        var cid = filters.course.value;
        var panel = $('rhCoursePanel');
        courseReport = null;
        $('rhCourseCsv').disabled = true;
        if (!cid) {
            panel.hidden = true;
            return;
        }
        panel.hidden = false;
        var body = $('rhCourseRows');
        body.textContent = '';
        var tr = el('tr');
        var td = el('td');
        td.colSpan = 5;
        td.appendChild(el('div', 'empty', 'กำลังโหลด…'));
        tr.appendChild(td);
        body.appendChild(tr);
        $('rhCourseSub').textContent = '';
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
            $('rhCourseSub').textContent = (res.data.course ? res.data.course.code + ' ' + res.data.course.name + ' · ' : '') + 'รวม ' + (res.data.exams || []).length + ' ชุดสอบ (มีผลแล้ว ' + done + ' ชุด) · ทุกภาคการศึกษา';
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

    filters.course.addEventListener('change', loadCourse);

    $('rhCourseCsv').addEventListener('click', function () {
        if (!courseReport) {
            return;
        }
        var rows = [['รหัสนิสิต', 'ชื่อ-นามสกุล', 'อีเมล', 'สอบแล้ว (ชุด)', 'คะแนนรวม', 'คะแนนเต็ม', 'ร้อยละ']];
        (courseReport.students || []).forEach(function (s) {
            rows.push([s.student_code || '', s.display_name || '', s.email || '', s.completed_exams || 0, s.total_earned_score, s.total_max_score, pct(s) === null ? '' : pct(s).toFixed(1)]);
        });
        var csv = rows.map(function (r) {
            return r.map(function (c) {
                c = String(c === null || c === undefined ? '' : c);
                return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
            }).join(',');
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
