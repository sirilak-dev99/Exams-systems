(function () {
    'use strict';

    var root = document.getElementById('examReport');
    if (!window.Api || !window.ReportCharts || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var examId = root.dataset.exam;
    var bloom = JSON.parse(root.dataset.bloom || '{}');
    var bloomCodes = Object.keys(bloom);
    var statusLabels = { draft: 'ฉบับร่าง', published: 'เผยแพร่', live: 'กำลังสอบ', ended: 'หมดเวลาสอบ', closed: 'ปิดการสอบ', archived: 'เก็บถาวร' };
    var resultLabels = { pass: 'ผ่าน', fail: 'ไม่ผ่าน', wait: 'รอตรวจ', progress: 'กำลังทำ' };
    var resultClass = { pass: 'published', fail: 'closed', wait: 'ended', progress: 'live', absent: 'archived' };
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

    function option(value, label) {
        var o = el('option', '', label);
        o.value = value;
        return o;
    }

    function setAlert(box, text) {
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function parseSql(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(value || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
    }

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function shortDate(v) {
        var d = parseSql(v);
        return d ? d.getDate() + ' ' + months[d.getMonth()] + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : '—';
    }

    function fullDate(v) {
        var d = parseSql(v);
        return d ? d.getDate() + ' ' + months[d.getMonth()] + ' ' + (d.getFullYear() + 543) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : '';
    }

    function fmt(n, d) {
        return n === null || n === undefined || n === '' || isNaN(n) ? '—' : Number(n).toFixed(d === undefined ? 0 : d);
    }

    function code(id) {
        return Api.questionCode(id);
    }

    function empty(box, text) {
        box.textContent = '';
        var e = el('div', 'empty empty--sm');
        e.appendChild(el('b', '', text));
        box.appendChild(e);
    }

    function emptyRow(body, cols, text) {
        body.textContent = '';
        var tr = el('tr');
        var td = el('td');
        td.colSpan = cols;
        var e = el('div', 'empty empty--sm');
        e.appendChild(el('b', '', text));
        td.appendChild(e);
        tr.appendChild(td);
        body.appendChild(tr);
    }

    // ---------- สถานะ ----------
    var d = {};
    var stuFilter = '';
    var itemFilter = '';

    // ---------- โหลดข้อมูล ----------
    function load() {
        if (!/^\d+$/.test(examId) || examId === '0') {
            setAlert($('erError'), 'ไม่พบชุดสอบที่ต้องการ');
            return Promise.resolve();
        }
        return Promise.all([
            Api.get('/exams/' + encodeURIComponent(examId)),
            Api.get('/reports/exams/' + encodeURIComponent(examId) + '/scores'),
            Api.get('/exams/' + encodeURIComponent(examId) + '/statistics'),
            Api.get('/course-offerings'),
            Api.get('/questions'),
            Api.get('/exams/' + encodeURIComponent(examId) + '/essay-answers?status=pending')
        ]).then(function (r) {
            if (!r[0].ok) {
                UI.loadFailed($('erError'), r[0], { href: '/exams?view=results', label: '← กลับไปผลสอบและรายงาน' });
                return;
            }
            d.detail = r[0].data;
            d.report = r[1].ok ? r[1].data : { summary: null, students: [] };
            d.stats = r[2].ok ? r[2].data : { statistics: null, item_statistics: [], runs: [] };
            var x = d.detail.exam;
            d.offering = (r[3].ok ? r[3].data.course_offerings || [] : []).filter(function (o) { return String(o.id_course_offerings) === String(x.course_offerings_id); })[0] || null;
            d.waiting = {};
            d.waitingKnown = r[5].ok;
            (r[5].ok ? r[5].data.answers || [] : []).forEach(function (a) { d.waiting[a.attempts_id] = true; });
            d.qinfo = {};
            (r[4].ok ? r[4].data.questions || [] : []).forEach(function (q) { d.qinfo[q.id_questions] = q; });
            return Api.get('/courses/' + encodeURIComponent(x.courses_id) + '/chapters').then(function (c) {
                d.chapters = {};
                (c.ok ? c.data.chapters || [] : []).forEach(function (ch) { d.chapters[ch.id_chapters] = ch; });
                render();
            });
        });
    }

    function pass() {
        return d.offering && d.offering.pass_percent !== null && d.offering.pass_percent !== undefined ? Number(d.offering.pass_percent) : null;
    }

    function resultOf(s) {
        if (s.participation_status === 'submitted') {
            if (d.waiting[s.id_attempts]) {
                return 'wait';
            }
            return pass() === null || Number(s.percent) >= pass() ? 'pass' : 'fail';
        }
        return s.participation_status === 'in_progress' ? 'progress' : 'absent';
    }

    // ---------- ร้อยละเฉลี่ยของคนที่ส่งแล้ว ----------
    function meanPercent(submitted) {
        var list = submitted.filter(function (z) { return z.percent !== null && z.percent !== undefined; });
        return list.length ? list.reduce(function (a, z) { return a + Number(z.percent); }, 0) / list.length : null;
    }

    // ---------- คำเรียกคนที่ยังไม่มีคำตอบ ----------
    function isOver() {
        var x = d.detail.exam;
        var close = parseSql(x.close_at);
        return x.status === 'closed' || x.status === 'archived' || (x.status === 'published' && !!close && new Date() > close);
    }

    function absentText() {
        return isOver() ? 'ไม่ได้เข้าสอบ' : 'ยังไม่เข้าสอบ';
    }

    // ---------- วาดหน้า ----------
    function render() {
        var x = d.detail.exam;
        var o = d.offering;
        var s = d.report.summary || {};
        var now = new Date();
        var open = parseSql(x.open_at);
        var close = parseSql(x.close_at);
        var st = x.status !== 'published' ? x.status : open && close && now >= open && now <= close ? 'live' : close && now > close ? 'ended' : x.status;
        document.title = 'ผลสอบ ' + x.title + ' · ' + document.title.split('·').slice(1).join('·').trim();
        $('erBody').hidden = false;
        $('erCrumb').textContent = (o ? o.course_code + ' · ' : '') + x.title;
        $('erTitle').textContent = x.title;
        $('erStatus').className = 'badge ex-status--' + st;
        $('erStatus').textContent = statusLabels[st] || st;
        $('erMeta').textContent = [o ? o.course_code : null,
            (d.detail.sections || []).length ? 'กลุ่ม ' + d.detail.sections.map(function (z) { return z.section_no; }).join(', ') : null,
            x.open_at ? 'สอบ ' + fullDate(x.open_at).replace(/ \d\d:\d\d$/, '') : null, d.detail.total_questions + ' ข้อ ' + Number(d.detail.total_score) + ' คะแนน',
            pass() !== null ? 'เกณฑ์ผ่าน ' + pass() + '%' : null].filter(Boolean).join(' · ');
        $('erDetail').href = Api.url('/exams?exam=' + encodeURIComponent(x.id_exams));

        var students = d.report.students || [];
        var submitted = students.filter(function (z) { return z.participation_status === 'submitted'; });
        var passed = submitted.filter(function (z) { return resultOf(z) === 'pass'; });
        var waiting = submitted.filter(function (z) { return resultOf(z) === 'wait'; }).length;
        var meanPct = meanPercent(submitted);
        $('erStatSent').textContent = (s.submitted_count || 0) + ' / ' + (s.eligible_count || 0);
        $('erStatSentLabel').textContent = (isOver() ? 'ขาดสอบ ' : 'ยังไม่เข้าสอบ ') + (s.not_taken_count || 0) + ' คน';
        $('erStatMean').textContent = fmt(s.mean_score, 1);
        $('erStatMeanLabel').textContent = (meanPct !== null ? 'คิดเป็น ' + fmt(meanPct) + '%' : '') + (waiting ? ' · ยังตรวจไม่ครบ' : '');
        $('erStatRange').textContent = s.max_score_val !== null && s.max_score_val !== undefined ? fmt(s.max_score_val, 1) + ' / ' + fmt(s.min_score_val, 1) : '—';
        $('erStatPass').textContent = submitted.length ? passed.length + ' คน' : '—';
        $('erStatPassLabel').textContent = submitted.length ? 'ไม่ผ่าน ' + (submitted.length - passed.length - waiting) + ' คน' + (waiting ? ' · รอตรวจ ' + waiting + ' คน' : '') : '';

        renderSummary(submitted);
        renderStudents();
        renderTopics();
        renderAnalysis();
        renderExport();
        var hash = (window.location.hash || '').replace('#', '');
        selectTab({ topics: 'analysis' }[hash] || hash || 'students', false);
        if (hash === 'export') {
            exportDialog.open($('erExportOpen'));
        }
    }

    // ---------- สรุปผล ----------
    function itemGroups(key) {
        var groups = {};
        (d.stats.item_statistics || []).forEach(function (it) {
            var eq = (d.detail.questions || []).filter(function (q) { return String(q.id_exam_questions) === String(it.exam_question_id); })[0];
            var qi = eq ? d.qinfo[eq.questions_id] : null;
            var k = key === 'bloom' ? Api.bloomKey(it.bloom_levels_code || (eq && eq.bloom_levels_code)) : String(qi && qi.chapters_id ? qi.chapters_id : 'none');
            groups[k] = groups[k] || { n: 0, sum: 0 };
            groups[k].n++;
            groups[k].sum += Number(it.p_value || 0);
        });
        return groups;
    }

    function chapterName(k) {
        var ch = d.chapters[k];
        return ch ? Api.chapterLabel(ch) : 'ไม่ระบุบท';
    }

    function fillQuality(q, ids, suffix) {
        ids.forEach(function (k) {
            var v = q ? q[k[1]] : { text: '—', tag: '', tone: 'mute' };
            $(k[0]).textContent = v.text;
            $(k[0]).className = v.tone === 'mute' ? 'is-mute' : '';
            $(k[0] + suffix).textContent = v.tag;
            $(k[0] + suffix).className = 'is-' + v.tone;
        });
    }

    function renderSummary(submitted) {
        var todo = $('erTodo');
        todo.textContent = '';
        var addTodo = function (kind, title, sub, label, go) {
            var li = el('li', 'er-stats-note er-stats-note--' + kind);
            var t = el('div');
            t.appendChild(el('b', '', title));
            t.appendChild(el('span', '', sub));
            li.appendChild(t);
            if (label) {
                var b = el('button', 'btn btn--secondary btn--sm', label);
                b.type = 'button';
                b.dataset.goto = go;
                li.appendChild(b);
            }
            todo.appendChild(li);
        };
        var bad = (d.stats.item_statistics || []).filter(function (it) { return itemVerdict(it) === 'check'; });
        bad.forEach(function (it) {
            addTodo('warn', 'ข้อ ' + it.sort_order + ' ค่าอำนาจจำแนกติดลบ (r = ' + fmt(it.r_value, 2) + ')', 'คนเก่งตอบผิดมากกว่าคนอ่อน · อาจเฉลยผิด', 'ดูข้อ ' + it.sort_order, 'analysis');
        });
        var waiting = submitted.filter(function (z) { return resultOf(z) === 'wait'; }).length;
        if (waiting) {
            addTodo('warn', 'รอตรวจข้อเขียน ' + waiting + ' คน', 'คะแนนยังไม่รวมข้อที่รอตรวจ · ยังไม่นับเป็นผ่านหรือไม่ผ่าน', 'ดูข้อเขียน', 'grade');
        }
        todo.hidden = !todo.children.length;

        var percents = submitted.filter(function (z) { return z.percent !== null && resultOf(z) !== 'wait'; }).map(function (z) { return Number(z.percent); });
        $('erDistTitle').textContent = 'การกระจายคะแนน (' + percents.length + ' คน' + (waiting ? 'ที่ตรวจครบ' : '') + ')';
        if (percents.length) {
            ReportCharts.histogram($('erDist'), percents, pass());
            var sorted = percents.slice().sort(function (a, b) { return a - b; });
            var mid = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
            var mean = percents.reduce(function (a, b) { return a + b; }, 0) / percents.length;
            var sd = Math.sqrt(percents.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / percents.length);
            $('erDistNote').textContent = '';
            [['ค่าเฉลี่ย', fmt(mean) + '%'], ['มัธยฐาน', fmt(mid) + '%'], ['ส่วนเบี่ยงเบนมาตรฐาน', fmt(sd, 1)]].forEach(function (x) {
                var item = el('span', '', x[0] + ' ');
                item.appendChild(el('b', '', x[1]));
                $('erDistNote').appendChild(item);
            });
        } else {
            if ($('erDist').histogramWatcher) {
                $('erDist').histogramWatcher.disconnect();
            }
            empty($('erDist'), waiting ? 'แสดงเมื่อตรวจข้อเขียนครบแล้ว' : 'ยังไม่มีผู้ส่งข้อสอบ');
            $('erDistNote').textContent = '';
        }

        var secBox = $('erSections');
        var secs = d.detail.sections || [];
        secBox.textContent = '';
        (secs.length > 1 ? secs : []).forEach(function (sec) {
            var mine = submitted.filter(function (z) { return String(z.sections_id) === String(sec.sections_id); });
            var all2 = (d.report.students || []).filter(function (z) { return String(z.sections_id) === String(sec.sections_id); });
            var ok = mine.filter(function (z) { return resultOf(z) === 'pass'; }).length;
            var avg = mine.length ? mine.reduce(function (a, z) { return a + Number(z.percent || 0); }, 0) / mine.length : null;
            var card = el('div', 'er-sec');
            card.appendChild(el('b', '', ok + ' / ' + all2.length));
            card.appendChild(el('span', 'muted', 'กลุ่ม ' + sec.section_no + ' ผ่าน · เฉลี่ย ' + (avg === null ? '—' : fmt(avg) + '%')));
            secBox.appendChild(card);
        });

    }

    // ---------- ผลรายคน ----------
    function renderStudents() {
        var students = d.report.students || [];
        var secSel = $('erSection');
        if (secSel.options.length === 1) {
            (d.detail.sections || []).forEach(function (s) { secSel.appendChild(option(s.sections_id, 'กลุ่ม ' + s.section_no)); });
        }
        var chips = $('erChips');
        chips.textContent = '';
        var count = { '': students.length, fail: 0, wait: 0, progress: 0, absent: 0, pass: 0 };
        students.forEach(function (s) { count[resultOf(s)]++; });
        [['', 'ทั้งหมด'], ['fail', 'ไม่ผ่าน'], ['wait', 'รอตรวจ'], ['progress', 'กำลังทำ'], ['absent', absentText()], ['pass', 'ผ่าน']].forEach(function (c) {
            if (c[0] && !count[c[0]] && stuFilter !== c[0]) {
                return;
            }
            var b = el('button', 'er-chip' + (stuFilter === c[0] ? ' is-on' : ''), c[1] + ' ' + count[c[0]]);
            b.type = 'button';
            b.dataset.result = c[0];
            b.setAttribute('aria-pressed', String(stuFilter === c[0]));
            chips.appendChild(b);
        });
        var term = $('erSearch').value.trim().toLowerCase();
        var ranked = students.filter(function (s) { return resultOf(s) === 'pass' || resultOf(s) === 'fail'; })
            .sort(function (a, b) { return Number(b.score) - Number(a.score); });
        var rank = {};
        ranked.forEach(function (s, i) { rank[s.id_exam_eligibilities] = i + 1; });
        var list = students.filter(function (s) {
            return (!secSel.value || String(s.sections_id) === secSel.value)
                && (!stuFilter || resultOf(s) === stuFilter)
                && (term === '' || (String(s.student_code) + ' ' + s.display_name).toLowerCase().indexOf(term) !== -1);
        });
        var sort = $('erSort').value;
        list.sort(function (a, b) {
            if (sort === 'code') {
                return String(a.student_code).localeCompare(String(b.student_code));
            }
            var av = a.score === null ? -1 : Number(a.score);
            var bv = b.score === null ? -1 : Number(b.score);
            return sort === 'asc' ? av - bv : bv - av;
        });
        var body = $('erStudents');
        if (!list.length) {
            emptyRow(body, 7, students.length ? 'ไม่พบนิสิตตามตัวกรอง' : 'ยังไม่มีนิสิตที่มีสิทธิ์สอบ');
        } else {
            body.textContent = '';
            list.forEach(function (s) {
                var res = resultOf(s);
                var tr = el('tr', res === 'absent' ? 'is-muted' : '');
                var who = el('td');
                who.appendChild(el('b', 'block', s.display_name));
                who.appendChild(el('small', 'muted', s.student_code || ''));
                tr.appendChild(who);
                tr.appendChild(el('td', '', s.section_no || '—'));
                tr.appendChild(el('td', 'nowrap', shortDate(s.submitted_at)));
                tr.appendChild(el('td', 'center nowrap', s.score === null ? '—' : fmt(s.score, 1) + ' / ' + fmt(s.max_score, 0)));
                var rk = el('td', 'nowrap');
                if (rank[s.id_exam_eligibilities]) {
                    var pct = Number(s.percent);
                    var grp = pct >= 80 ? ['high', 'กลุ่มสูง'] : pct >= 60 ? ['mid', 'กลุ่มกลาง'] : ['low', 'กลุ่มต่ำ'];
                    rk.appendChild(document.createTextNode(rank[s.id_exam_eligibilities] + ' '));
                    rk.appendChild(el('span', 'er-grp er-grp--' + grp[0], grp[1]));
                } else {
                    rk.textContent = '—';
                }
                tr.appendChild(rk);
                var pc = el('td', 'er-pct');
                if (s.percent !== null) {
                    pc.appendChild(ReportCharts.meter(Number(s.percent), res === 'wait' ? null : pass()));
                    pc.appendChild(el('span', '', fmt(s.percent) + '%'));
                } else {
                    pc.textContent = '—';
                }
                tr.appendChild(pc);
                var rs = el('td');
                rs.appendChild(el('span', 'badge ex-status--' + resultClass[res], res === 'absent' ? absentText() : resultLabels[res]));
                tr.appendChild(rs);
                body.appendChild(tr);
            });
        }
        $('erStudentsNote').textContent = 'แสดง ' + list.length + ' จาก ' + students.length + ' คน · กลุ่มสูง ≥ 80% · กลุ่มกลาง 60–79% · กลุ่มต่ำ < 60%' + (count.wait ? ' · คนที่รอตรวจจะจัดลำดับเมื่อตรวจครบ' : '');
    }

    $('erChips').addEventListener('click', function (e) {
        var b = e.target.closest('[data-result]');
        if (b) {
            stuFilter = b.dataset.result;
            renderStudents();
        }
    });
    ['erSection', 'erSort'].forEach(function (id) { $(id).addEventListener('change', renderStudents); });
    $('erSearch').addEventListener('input', renderStudents);

    // ---------- ตามบทและระดับ ----------
    function renderTopics() {
        var mode = root.querySelector('input[name="erTopicMode"]:checked').value;
        $('erTopicHead').textContent = mode === 'bloom' ? 'ระดับ Bloom' : 'บท';
        var body = $('erTopics');
        if (!d.stats.statistics) {
            emptyRow(body, 4, d.report.summary && d.report.summary.submitted_count ? 'ยังไม่มีสถิติ · กดปุ่มด้านบนเพื่อคำนวณ' : 'ยังไม่มีผู้ส่งคำตอบ');
            $('erTopicsNote').textContent = '';
            return;
        }
        var g = itemGroups(mode);
        var keys = mode === 'bloom' ? bloomCodes.filter(function (k) { return g[k]; }) : Object.keys(g);
        body.textContent = '';
        keys.forEach(function (k) {
            var v = 100 * g[k].sum / g[k].n;
            var low = pass() !== null && v < pass();
            var tr = el('tr');
            var name = el('td');
            name.appendChild(el('b', 'er-topics__name', mode === 'bloom' ? bloom[k] : chapterName(k)));
            name.appendChild(el('span', 'er-topics__sub', g[k].n + ' ข้อ'));
            tr.appendChild(name);
            var m = el('td');
            m.appendChild(ReportCharts.meter(v, pass()));
            tr.appendChild(m);
            tr.appendChild(el('td', 'er-topics__num' + (low ? ' er-low' : ''), fmt(v) + '%'));
            var res = el('td');
            res.appendChild(pass() === null ? el('span', 'muted', '—') : el('span', 'badge ex-status--' + (low ? 'ended' : 'published'), low ? 'ต่ำกว่าเกณฑ์' : 'ถึงเกณฑ์'));
            tr.appendChild(res);
            body.appendChild(tr);
        });
        ReportCharts.labelCells(body);
        $('erTopicsNote').textContent = (pass() !== null ? 'เส้นดำ = เกณฑ์ผ่าน ' + pass() + '% · ' : '') + 'อัตราตอบถูก = ค่าเฉลี่ยของสัดส่วนคนตอบถูกในแต่ละข้อ · ข้อเขียนนับว่าถูกเมื่อได้คะแนนเต็ม';
    }

    root.addEventListener('change', function (e) {
        if (e.target.name === 'erTopicMode') {
            renderTopics();
        }
    });

    $('erExportModal').addEventListener('change', function (e) {
        if (e.target.name === 'erKind' || e.target.name === 'erFormat' || e.target.id === 'erExSection') {
            updateDownload();
        }
    });

    // ---------- วิเคราะห์ข้อสอบ ----------
    var MIN_R = ReportCharts.MIN_TAKERS;

    function isFew() {
        return !!d.stats.statistics && Number(d.stats.statistics.sample_size || 0) < MIN_R;
    }

    function itemVerdict(it) {
        if (isFew() || it.r_value === null || it.r_value === undefined || it.p_value === null) {
            return 'na';
        }
        var p = Number(it.p_value);
        var r = Number(it.r_value);
        if (r < 0) {
            return 'check';
        }
        return p < 0.2 || p > 0.8 || r < 0.2 ? 'adjust' : 'good';
    }

    function renderRuns() {
        var runs = d.stats.runs || [];
        var sel = $('erRun');
        var st = d.stats.statistics;
        sel.textContent = '';
        runs.forEach(function (r) {
            sel.appendChild(option(r.id_exam_statistics, fullDate(r.calculated_at) + ' · ' + (r.sample_size || 0) + ' คน' + (Number(r.is_current) ? ' · ใช้อยู่' : '')));
        });
        $('erRunBox').hidden = runs.length < 2;
        if (st) {
            sel.value = String(st.id_exam_statistics);
        }
        $('erSetCurrent').hidden = !st || Number(st.is_current) === 1;
    }

    // ---------- สถานะสถิติ ----------
    function statsState() {
        var st = d.stats.statistics;
        var students = (d.report.students || []).filter(function (z) {
            return z.participation_status === 'submitted' && (!st || !st.sections_id || String(st.sections_id) === String(z.sections_id));
        });
        var ready = students.filter(function (z) { return !d.waiting[z.id_attempts]; });
        var current = !!st && Number(st.is_current) === 1;
        var calcAt = st ? String(st.calculated_at || '') : '';
        var newer = ready.filter(function (z) { return z.submitted_at && String(z.submitted_at) > calcAt; }).length;
        var gained = st ? Math.max(ready.length - Number(st.sample_size || 0), 0) : 0;
        return { st: st, ready: ready.length, waiting: students.length - ready.length, fresh: current ? Math.max(newer, gained) : 0 };
    }

    function renderStatsNotes() {
        var s = statsState();
        root.querySelectorAll('[data-stats-note]').forEach(function (box) {
            box.textContent = '';
            var msg = null;
            var action = null;
            if (autoState === 'busy') {
                msg = 'กำลังคำนวณสถิติ…';
            } else if (!s.st && s.ready) {
                msg = 'ยังไม่ได้คำนวณสถิติ · พร้อมคำนวณ ' + s.ready + ' คน';
                action = 'คำนวณสถิติ';
            } else if (!s.st && s.waiting) {
                msg = 'รอตรวจข้อเขียน ' + s.waiting + ' คน · ระบบคำนวณสถิติให้เมื่อตรวจเสร็จ';
            } else if (s.fresh) {
                msg = 'มีผู้ส่งคำตอบเพิ่ม ' + s.fresh + ' คนหลังคำนวณล่าสุด · ค่าที่แสดงยังไม่รวมคนกลุ่มนี้';
                action = 'คำนวณใหม่';
            }
            box.hidden = !msg;
            if (!msg) {
                return;
            }
            box.className = 'er-stats-note er-stats-note--' + (action ? 'warn' : 'info');
            box.appendChild(el('span', '', msg));
            if (action && Api.can('exam.manage')) {
                var b = el('button', 'btn btn--secondary btn--sm', action);
                b.type = 'button';
                b.addEventListener('click', function () { openCalc(b); });
                box.appendChild(b);
            }
        });
    }

    // ---------- คำนวณเองเมื่อสอบจบ ----------
    var autoState = '';

    function autoCalculate() {
        var s = statsState();
        var stale = s.st ? s.fresh > 0 : s.ready > 0;
        if (autoState || !stale || !isOver() || !d.waitingKnown || !Api.can('exam.manage')) {
            return;
        }
        var last = (d.report.students || []).reduce(function (a, z) { return String(z.submitted_at || '') > a ? String(z.submitted_at) : a; }, '');
        var key = 'er-auto-' + examId;
        var mark = s.ready + '|' + last;
        try {
            if (window.sessionStorage.getItem(key) === mark) {
                return;
            }
            window.sessionStorage.setItem(key, mark);
        } catch (err) {
            return;
        }
        var body = { attempt_selection_mode: s.st && s.st.attempt_selection_mode || 'highest_score' };
        if (s.st && s.st.sections_id) {
            body.sections_id = Number(s.st.sections_id);
        }
        autoState = 'busy';
        renderStatsNotes();
        Api.post('/exams/' + encodeURIComponent(examId) + '/statistics/calculate', body, { quiet: true }).then(function (res) {
            return res.ok ? Api.get('/exams/' + encodeURIComponent(examId) + '/statistics') : null;
        }).then(function (res) {
            autoState = 'done';
            if (res && res.ok) {
                d.stats = res.data;
                rerenderStats();
                UI.toast('อัปเดตสถิติให้แล้ว');
            } else {
                renderStatsNotes();
            }
        });
    }

    function renderAnalysis() {
        renderRuns();
        var st = d.stats.statistics;
        var items = d.stats.item_statistics || [];
        var waiting = statsState().waiting;
        $('erCalc').hidden = !(d.report.summary && d.report.summary.submitted_count) || !Api.can('exam.manage');
        $('erRunTitle').textContent = !st ? 'ยังไม่ได้คำนวณ · ระบบคำนวณให้หลังสอบจบ' : [
            Number(st.is_current) === 1 ? null : 'กำลังดูผลเก่า ' + fullDate(st.calculated_at || st.completed_at),
            'คิดจากผู้สอบ ' + (st.sample_size || 0) + ' คน',
            waiting ? 'อีก ' + waiting + ' คนรอตรวจข้อเขียน' : null
        ].filter(Boolean).join(' · ');
        fillQuality(ReportCharts.quality(d.stats), [['erP', 'p'], ['erR', 'r'], ['erKr', 'kr']], 'Note');
        if (st && st.reliability_cronbach_alpha !== null && !isFew()) {
            $('erKrNote').textContent += ' · Cronbach α ' + fmt(st.reliability_cronbach_alpha, 2);
        }
        var count = { good: 0, adjust: 0, check: 0, na: 0 };
        items.forEach(function (it) { count[itemVerdict(it)]++; });
        $('erItemsTitle').textContent = 'รายข้อ (' + items.length + ' ข้อ)';

        var chips = $('erItemChips');
        chips.textContent = '';
        [['', 'ทั้งหมด', items.length], ['check', 'ต้องตรวจ', count.check], ['adjust', 'ควรปรับ', count.adjust], ['good', 'ดี', count.good], ['na', isFew() ? 'ข้อมูลน้อย' : 'ข้อมูลไม่พอ', count.na]].filter(function (c) { return !c[0] || c[2] || itemFilter === c[0]; }).forEach(function (c) {
            var b = el('button', 'er-chip' + (itemFilter === c[0] ? ' is-on' : ''), c[1] + ' ' + c[2]);
            b.type = 'button';
            b.dataset.verdict = c[0];
            b.setAttribute('aria-pressed', String(itemFilter === c[0]));
            chips.appendChild(b);
        });
        var body = $('erItems');
        var shown = items.filter(function (it) { return !itemFilter || itemVerdict(it) === itemFilter; })
            .sort(function (a, b) { return { check: 0, adjust: 1, good: 2, na: 3 }[itemVerdict(a)] - { check: 0, adjust: 1, good: 2, na: 3 }[itemVerdict(b)] || a.sort_order - b.sort_order; });
        if (!shown.length) {
            emptyRow(body, 6, st ? 'ไม่มีข้อตามตัวกรอง' : 'ยังไม่มีสถิติรายข้อ');
        } else {
            body.textContent = '';
            var labels = { good: ['ดี', 'published'], adjust: ['ควรปรับ', 'draft'], check: ['ต้องตรวจ', 'closed'], na: [isFew() ? 'ข้อมูลน้อย' : 'ข้อมูลไม่พอ', 'archived'] };
            shown.forEach(function (it) {
                var v = itemVerdict(it);
                var eq = (d.detail.questions || []).filter(function (q) { return String(q.id_exam_questions) === String(it.exam_question_id); })[0];
                var qi = eq ? d.qinfo[eq.questions_id] : null;
                var tr = el('tr', v === 'check' ? 'is-bad' : '');
                var c1 = el('td');
                c1.appendChild(el('b', 'block', 'ข้อ ' + it.sort_order + (eq ? ' · ' + code(eq.questions_id) : '')));
                if (qi && qi.text) {
                    c1.appendChild(el('span', 'er-qtext', String(qi.text).replace(/\s+/g, ' ').trim()));
                }
                tr.appendChild(c1);
                var bk = Api.bloomKey(it.bloom_levels_code);
                tr.appendChild(el('td', '', (qi && d.chapters[qi.chapters_id] ? 'บทที่ ' + d.chapters[qi.chapters_id].chapters_no : 'ไม่ระบุบท') + ' · ' + (bloom[bk] || bk)));
                var hard = it.p_value !== null && Number(it.p_value) < 0.2;
                var easy = it.p_value !== null && Number(it.p_value) > 0.8;
                var pcell = el('td', 'center' + (hard || easy ? ' er-low' : ''), fmt(it.p_value, 2));
                if (Number(it.answered_count)) {
                    pcell.title = 'ตอบถูก ' + it.correct_count + ' จาก ' + it.answered_count + ' คน';
                }
                tr.appendChild(pcell);
                var rc = el('td', 'center' + (it.r_value === null ? '' : isFew() ? ' muted' : Number(it.r_value) < 0.2 ? ' er-low' : ''), it.r_value === null ? '—' : fmt(it.r_value, 2));
                if (it.r_value === null) {
                    rc.title = 'ผู้สอบน้อยเกินไป หรือทุกคนตอบข้อนี้เหมือนกัน';
                }
                tr.appendChild(rc);
                var rs = el('td');
                rs.appendChild(el('span', 'badge ex-status--' + labels[v][1], labels[v][0]));
                var why = [hard ? 'ยากเกินไป' : easy ? 'ง่ายเกินไป' : '', v === 'check' ? 'r ติดลบ' : v === 'adjust' && Number(it.r_value) < 0.2 ? 'จำแนกต่ำ' : ''].filter(Boolean).join(' · ');
                if (why && v !== 'good') {
                    rs.appendChild(el('small', 'er-why', why));
                }
                tr.appendChild(rs);
                var act = el('td', 'center');
                if (eq) {
                    var a = el('a', 'er-link', v === 'check' ? 'ตรวจเฉลย' : 'ดูข้อสอบ');
                    a.href = Api.url('/questions?view=' + encodeURIComponent(eq.questions_id));
                    act.appendChild(a);
                }
                tr.appendChild(act);
                body.appendChild(tr);
            });
        }

        ReportCharts.labelCells(body);
        renderStatsNotes();
        var grid = $('erGrid');
        if (!st) {
            $('erGridHead').textContent = '';
            $('erGridLegend').hidden = true;
            $('erGridNote').hidden = true;
            emptyRow(grid, 1, 'ยังไม่มีสถิติ');
            return;
        }
        var cells = {};
        items.forEach(function (it) {
            var eq = (d.detail.questions || []).filter(function (q) { return String(q.id_exam_questions) === String(it.exam_question_id); })[0];
            var qi = eq ? d.qinfo[eq.questions_id] : null;
            var ck = String(qi && qi.chapters_id ? qi.chapters_id : 'none');
            var bk2 = Api.bloomKey(it.bloom_levels_code);
            cells[ck] = cells[ck] || {};
            cells[ck][bk2] = cells[ck][bk2] || { n: 0, sum: 0 };
            cells[ck][bk2].n++;
            cells[ck][bk2].sum += Number(it.p_value || 0);
        });
        var has = function (code) {
            return Object.keys(cells).some(function (ck) { return cells[ck][code]; });
        };
        var used = bloomCodes.filter(has);
        var unused = bloomCodes.filter(function (code) { return !has(code); });
        var head = $('erGridHead');
        head.textContent = '';
        ['บท'].concat(used.map(function (code) { return bloom[code]; })).forEach(function (label, i) {
            var th = el('th', i ? 'center' : '', label);
            th.scope = 'col';
            head.appendChild(th);
        });
        $('erGridLegend').hidden = pass() === null;
        grid.textContent = '';
        Object.keys(cells).forEach(function (ck) {
            var tr = el('tr');
            var th = el('th', '', chapterName(ck));
            th.scope = 'row';
            tr.appendChild(th);
            used.forEach(function (code) {
                var c = cells[ck][code];
                var td = el('td');
                var pct = c ? 100 * c.sum / c.n : null;
                var low = c && pass() !== null && pct < pass();
                var box = el('div', 'er-mx__cell' + (!c ? ' er-mx__cell--none' : low ? ' er-mx__cell--low' : ''));
                if (c) {
                    box.appendChild(el('b', '', fmt(pct) + '%'));
                    box.appendChild(el('span', '', c.n + ' ข้อ'));
                    if (low) {
                        box.appendChild(el('span', 'sr-only', 'ต่ำกว่าเกณฑ์'));
                    }
                } else {
                    box.appendChild(el('span', 'sr-only', 'ไม่มีข้อสอบ'));
                }
                td.appendChild(box);
                tr.appendChild(td);
            });
            grid.appendChild(tr);
        });
        $('erGridNote').hidden = !unused.length;
        $('erGridNote').textContent = 'ชุดนี้ไม่มีข้อสอบระดับ ' + unused.map(function (code) { return bloom[code]; }).join(', ');
    }

    $('erItemChips').addEventListener('click', function (e) {
        var b = e.target.closest('[data-verdict]');
        if (b) {
            itemFilter = b.dataset.verdict;
            renderAnalysis();
        }
    });

    function rerenderStats() {
        renderSummary((d.report.students || []).filter(function (z) { return z.participation_status === 'submitted'; }));
        renderTopics();
        renderAnalysis();
    }

    $('erRun').addEventListener('change', function () {
        var sel = this;
        calcDialog.close();
        sel.disabled = true;
        Api.get('/exams/' + encodeURIComponent(examId) + '/statistics?statistics_id=' + encodeURIComponent(sel.value)).then(function (res) {
            sel.disabled = false;
            if (!res.ok) {
                setAlert($('erError'), res.error.message);
                return;
            }
            d.stats = res.data;
            rerenderStats();
        });
    });

    $('erSetCurrent').addEventListener('click', function () {
        var btn = this;
        var st = d.stats.statistics;
        btn.disabled = true;
        Api.post('/exam-statistics/' + encodeURIComponent(st.id_exam_statistics) + '/set-current', {}).then(function (res) {
            btn.disabled = false;
            if (!res.ok) {
                setAlert($('erError'), res.error.message);
                return;
            }
            st.is_current = 1;
            (d.stats.runs || []).forEach(function (r) { r.is_current = String(r.id_exam_statistics) === String(st.id_exam_statistics) ? 1 : 0; });
            UI.toast('ใช้ผลนี้เป็นหลักแล้ว');
            renderAnalysis();
        });
    });

    // ---------- ตรวจปรนัยใหม่ ----------
    $('erRegrade').addEventListener('click', function () {
        var btn = this;
        var ids = (d.report.students || []).filter(function (s) { return s.id_attempts && (s.attempt_status === 'submitted' || s.attempt_status === 'auto_submitted'); }).map(function (s) { return s.id_attempts; });
        if (!ids.length) {
            UI.toast('ยังไม่มีผู้ส่งคำตอบ', 'info');
            return;
        }
        calcDialog.close();
        UI.confirm({ title: 'ตรวจข้อปรนัยใหม่ ' + ids.length + ' คน?', text: 'ระบบจะตรวจข้อปรนัยตามเฉลยปัจจุบัน · ข้อที่มีประวัติการให้คะแนนแล้วระบบจะข้ามและคงคะแนนเดิม · คะแนนข้อเขียนไม่เปลี่ยน', ok: 'ตรวจใหม่' }).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            $('erCalc').disabled = true;
            setAlert($('erError'), '');
            var fail = 0;
            var graded = 0;
            var skipped = 0;
            var i = 0;
            (function next() {
                if (i >= ids.length) {
                    btn.disabled = false;
                    $('erCalc').disabled = false;
                    load().then(function () {
                        selectTab('analysis', false);
                        if (fail) {
                            setAlert($('erError'), 'ตรวจไม่สำเร็จ ' + fail + ' จาก ' + ids.length + ' คน กรุณาลองใหม่');
                        } else if (skipped && !graded) {
                            setAlert($('erError'), 'คะแนนไม่เปลี่ยน ระบบข้ามข้อปรนัยทั้ง ' + skipped + ' คำตอบ เพราะมีประวัติการให้คะแนนแล้ว');
                        } else {
                            UI.toast('ตรวจปรนัยใหม่ ' + graded + ' คำตอบแล้ว' + (skipped ? ' · ข้าม ' + skipped + ' คำตอบที่มีประวัติคะแนน' : '') + ' · สถิติอัปเดตอัตโนมัติ');
                        }
                    });
                    return;
                }
                $('erRunTitle').textContent = 'กำลังตรวจใหม่ ' + (i + 1) + '/' + ids.length + '…';
                Api.post('/attempts/' + encodeURIComponent(ids[i++]) + '/grade-objective', {}, { quiet: true }).then(function (res) {
                    if (!res.ok) {
                        fail++;
                    } else {
                        (res.data.items || []).forEach(function (it) {
                            if (it.skipped_manual_override) {
                                skipped++;
                            } else if (it.auto_graded) {
                                graded++;
                            }
                        });
                    }
                    next();
                });
            })();
        });
    });

    // ---------- ตั้งค่าแล้วคำนวณ ----------
    var calcDialog = UI.modal($('erCalcModal'));

    function openCalc(trigger) {
        var sec = $('erCalcSection');
        if (sec.options.length === 1) {
            (d.detail.sections || []).forEach(function (s) { sec.appendChild(option(s.sections_id, 'กลุ่ม ' + s.section_no)); });
        }
        sec.closest('.field').hidden = (d.detail.sections || []).length < 2;
        var st = d.stats && d.stats.statistics;
        var mode = st && st.attempt_selection_mode ? st.attempt_selection_mode : 'latest';
        var pick = $('erCalcForm').querySelector('input[name="erMode"][value="' + mode + '"]');
        if (pick) {
            pick.checked = true;
        }
        $('erCalcError').hidden = true;
        calcDialog.open(trigger, $('erCalcGo'));
    }

    $('erCalc').addEventListener('click', function () { openCalc(this); });

    $('erCalcForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var go = $('erCalcGo');
        var body = { attempt_selection_mode: $('erCalcForm').querySelector('input[name="erMode"]:checked').value };
        if ($('erCalcSection').value) {
            body.sections_id = Number($('erCalcSection').value);
        }
        go.disabled = true;
        go.textContent = 'กำลังคำนวณ…';
        Api.post('/exams/' + encodeURIComponent(examId) + '/statistics/calculate', body).then(function (res) {
            go.disabled = false;
            go.textContent = 'คำนวณใหม่';
            if (!res.ok) {
                $('erCalcError').textContent = res.error.message;
                $('erCalcError').hidden = false;
                return;
            }
            calcDialog.close();
            load().then(function () {
                UI.toast('คำนวณสถิติแล้ว');
                selectTab('analysis', false);
            });
        });
    });

    // ---------- ส่งออก ----------
    var exportDialog = UI.modal($('erExportModal'));

    $('erExportOpen').addEventListener('click', function () {
        exportDialog.open(this);
    });

    function renderExport() {
        var sel = $('erExSection');
        if (sel.options.length === 1) {
            (d.detail.sections || []).forEach(function (s) { sel.appendChild(option(s.sections_id, 'กลุ่ม ' + s.section_no)); });
        }
        updateDownload();
        if (!$('erHistory')) {
            return;
        }
        Api.get('/audit-logs?entity_table=exams&limit=50').then(function (res) {
            var box = $('erHistory');
            box.textContent = '';
            var logs = (res.ok ? res.data.logs || [] : []).filter(function (l) { return String(l.entity_id) === String(examId) && /^EXPORT/.test(l.action); }).slice(0, 5);
            if (!logs.length) {
                box.appendChild(el('li', 'muted', 'ยังไม่เคยส่งออกรายงานของชุดสอบนี้'));
                return;
            }
            logs.forEach(function (l) {
                var v = l.new_values || {};
                var fmtName = String(v.format || (l.action.indexOf('SUBJECTIVE') !== -1 ? 'doc' : 'csv')).toUpperCase();
                var li = el('li');
                li.appendChild(el('span', 'er-file er-file--' + fmtName.toLowerCase(), fmtName === 'EXCEL' ? 'XLS' : fmtName));
                var t = el('div');
                t.appendChild(el('b', 'block', l.action.indexOf('SUBJECTIVE') !== -1 ? 'คำตอบข้อเขียน' : 'ผลสอบรายบุคคล'));
                t.appendChild(el('small', 'muted', fullDate(l.created_at) + ' · ' + (l.actor_name || '') + (v.exported_row !== undefined ? ' · ' + v.exported_row + ' แถว' : '')));
                li.appendChild(t);
                box.appendChild(li);
            });
        });
    }

    function updateDownload() {
        var kind = $('erExportModal').querySelector('input[name="erKind"]:checked').value;
        var format = $('erExportModal').querySelector('input[name="erFormat"]:checked').value;
        var sec = $('erExSection').value;
        $('erFormatBox').hidden = kind === 'essay';
        var q = sec ? 'sections_id=' + encodeURIComponent(sec) : '';
        var link = $('erDownload');
        if (kind === 'essay') {
            link.href = Api.url('/reports/exams/' + encodeURIComponent(examId) + '/subjective-export' + (q ? '?' + q : ''));
            $('erDownloadLabel').textContent = 'ดาวน์โหลด Word';
        } else {
            link.href = Api.url('/reports/exams/' + encodeURIComponent(examId) + '/export?format=' + format + (q ? '&' + q : ''));
            $('erDownloadLabel').textContent = 'ดาวน์โหลด ' + (format === 'excel' ? 'Excel' : 'CSV');
        }
    }

    $('erDownload').addEventListener('click', function () {
        setTimeout(exportDialog.close, 300);
        setTimeout(renderExport, 2500);
    });

    // ---------- แท็บ ----------
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[data-tab]'));

    var tabList = $('erTabs');
    var tabNavs = Array.prototype.slice.call(document.querySelectorAll('#erTabbar [data-scroll]'));
    var smooth = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var ink = null;

    function currentTab() {
        return tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0];
    }

    function moveInk(tab, animate) {
        if (!ink || !tab) {
            return;
        }
        if (!animate || !smooth) {
            ink.classList.add('is-instant');
        }
        ink.style.width = tab.offsetWidth + 'px';
        ink.style.transform = 'translateX(' + tab.offsetLeft + 'px)';
        ink.classList.add('is-ready');
        if (ink.classList.contains('is-instant')) {
            void ink.offsetWidth;
            ink.classList.remove('is-instant');
        }
    }

    function revealTab(tab) {
        var box = tabList.getBoundingClientRect();
        var rect = tab.getBoundingClientRect();
        var left = rect.left - box.left + tabList.scrollLeft;
        var right = left + rect.width;
        if (left - 48 < tabList.scrollLeft) {
            tabList.scrollTo({ left: Math.max(0, left - 48), behavior: smooth ? 'smooth' : 'auto' });
        } else if (right + 48 > tabList.scrollLeft + tabList.clientWidth) {
            tabList.scrollTo({ left: right + 48 - tabList.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
        }
    }

    function updateTabNavs() {
        var max = tabList.scrollWidth - tabList.clientWidth;
        var atStart = tabList.scrollLeft <= 1;
        var atEnd = tabList.scrollLeft >= max - 1;
        tabNavs.forEach(function (b) {
            b.hidden = max <= 1 || (b.dataset.scroll === '-1' ? atStart : atEnd);
        });
        tabList.classList.toggle('is-fade-start', max > 1 && !atStart);
        tabList.classList.toggle('is-fade-end', max > 1 && !atEnd);
    }

    function selectTab(key, focus) {
        var target = tabs.filter(function (t) { return t.dataset.tab === key; })[0] || tabs[0];
        var prev = currentTab();
        var changed = prev && prev !== target;
        tabs.forEach(function (t) {
            var on = t === target;
            t.setAttribute('aria-selected', String(on));
            t.tabIndex = on ? 0 : -1;
            $('erPanel-' + t.dataset.tab).hidden = !on;
        });
        if (changed && smooth) {
            var panel = $('erPanel-' + target.dataset.tab);
            panel.classList.remove('cv-enter-next', 'cv-enter-prev');
            void panel.offsetWidth;
            panel.classList.add(tabs.indexOf(target) > tabs.indexOf(prev) ? 'cv-enter-next' : 'cv-enter-prev');
        }
        moveInk(target, changed);
        if (tabList) {
            revealTab(target);
            updateTabNavs();
        }
        if (focus) {
            target.focus();
        }
        window.history.replaceState(null, '', window.location.pathname + window.location.search + (target.dataset.tab === 'students' ? '' : '#' + target.dataset.tab));
        if (target.dataset.tab === 'analysis') {
            autoCalculate();
        }
    }

    tabs.forEach(function (t) {
        t.addEventListener('click', function () { selectTab(t.dataset.tab, false); });
        t.addEventListener('keydown', function (e) {
            var shown = tabs.filter(function (z) { return !z.hidden; });
            var at = shown.indexOf(t);
            var next = e.key === 'ArrowRight' ? shown[(at + 1) % shown.length] : e.key === 'ArrowLeft' ? shown[(at - 1 + shown.length) % shown.length] : null;
            if (next) {
                e.preventDefault();
                selectTab(next.dataset.tab, true);
            }
        });
    });

    // ---------- แถบแท็บ ----------
    if (tabList) {
        ink = el('span', 'cv-tabs__ink');
        ink.setAttribute('aria-hidden', 'true');
        tabList.insertBefore(ink, tabList.firstChild);
        window.addEventListener('resize', function () { moveInk(currentTab(), false); updateTabNavs(); });
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(function () { moveInk(currentTab(), false); updateTabNavs(); });
        }
        document.addEventListener('animationend', function (e) {
            if (e.target.classList && e.target.getAttribute('role') === 'tabpanel') {
                e.target.classList.remove('cv-enter-next', 'cv-enter-prev');
            }
        });
        tabNavs.forEach(function (b) {
            b.addEventListener('click', function () {
                tabList.scrollBy({ left: Number(b.dataset.scroll) * tabList.clientWidth * 0.7, behavior: smooth ? 'smooth' : 'auto' });
            });
        });
        tabList.addEventListener('scroll', updateTabNavs, { passive: true });
        updateTabNavs();
    }

    root.addEventListener('click', function (e) {
        var go = e.target.closest('[data-goto]');
        if (!go) {
            return;
        }
        selectTab(go.dataset.goto, true);
        UI.scrollTop();
    });

    // ---------- เริ่มต้น ----------
    Api.loadQuestionCodes().then(load);
})();
