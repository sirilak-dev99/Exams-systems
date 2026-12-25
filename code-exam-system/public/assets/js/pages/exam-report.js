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
        $('erMeta').textContent = [o ? o.course_code + ' ' + o.course_name : null, o ? 'ภาค ' + o.term_no + '/' + o.academic_year : null,
            (d.detail.sections || []).length ? 'กลุ่ม ' + d.detail.sections.map(function (z) { return z.section_no; }).join(', ') : null,
            d.detail.total_questions + ' ข้อ ' + Number(d.detail.total_score) + ' คะแนน', fullDate(x.open_at) + (close ? (open && open.toDateString() === close.toDateString() ? '–' + pad(close.getHours()) + ':' + pad(close.getMinutes()) : ' – ' + fullDate(x.close_at)) : ''),
            pass() !== null ? 'ผ่าน ' + pass() + '%' : null].filter(Boolean).join(' · ');
        $('erDetail').href = Api.url('/exams?exam=' + encodeURIComponent(x.id_exams));

        var students = d.report.students || [];
        var submitted = students.filter(function (z) { return z.participation_status === 'submitted'; });
        var passed = submitted.filter(function (z) { return resultOf(z) === 'pass'; });
        var waiting = submitted.filter(function (z) { return resultOf(z) === 'wait'; }).length;
        var meanPct = meanPercent(submitted);
        $('erStatSent').textContent = (s.submitted_count || 0) + ' / ' + (s.eligible_count || 0);
        $('erStatSentLabel').textContent = 'ส่งคำตอบ · ' + (isOver() ? 'ขาดสอบ ' : 'ยังไม่เข้าสอบ ') + (s.not_taken_count || 0);
        $('erStatProgress').textContent = String(s.in_progress_count || 0);
        $('erStatMean').textContent = fmt(s.mean_score, 1);
        $('erStatMeanLabel').textContent = 'คะแนนเฉลี่ย' + (meanPct !== null ? ' (' + fmt(meanPct) + '%)' : '') + (waiting ? ' · ยังตรวจไม่ครบ' : '');
        $('erStatRange').textContent = s.max_score_val !== null && s.max_score_val !== undefined ? fmt(s.max_score_val, 1) + ' / ' + fmt(s.min_score_val, 1) : '—';
        $('erStatPass').textContent = submitted.length ? passed.length + ' คน' : '—';
        $('erStatPassLabel').textContent = submitted.length ? 'ผ่านเกณฑ์ · ไม่ผ่าน ' + (submitted.length - passed.length - waiting) + (waiting ? ' · รอตรวจ ' + waiting : '') : 'ผ่านเกณฑ์';

        renderOverview(students, submitted, passed);
        renderStudents();
        renderTopics();
        renderAnalysis();
        renderExport();
        selectTab((window.location.hash || '').replace('#', '') || 'overview', false);
    }

    // ---------- ภาพรวม ----------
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

    function bars(box, rows) {
        box.textContent = '';
        rows.forEach(function (row) {
            var item = el('div', 'er-bar');
            var head = el('div', 'er-bar__head');
            head.appendChild(el('span', '', row.label));
            head.appendChild(el('b', row.value < (pass() || 0) ? 'is-low' : '', fmt(row.value) + '%'));
            item.appendChild(head);
            item.appendChild(ReportCharts.meter(row.value, pass()));
            item.appendChild(el('small', 'muted', row.sub));
            box.appendChild(item);
        });
    }

    function renderOverview(students, submitted, passed) {
        var todo = $('erTodo');
        todo.textContent = '';
        var s = d.report.summary || {};
        var addTodo = function (kind, title, sub, label, go, filter) {
            var li = el('li', 'er-todo__item er-todo--' + kind);
            var t = el('div');
            t.appendChild(el('b', '', title));
            t.appendChild(el('span', 'muted', sub));
            li.appendChild(t);
            if (label) {
                var b = el('button', 'btn btn--secondary btn--sm', label);
                b.type = 'button';
                b.dataset.goto = go;
                if (filter) {
                    b.dataset.filter = filter;
                }
                li.appendChild(b);
            }
            todo.appendChild(li);
        };
        var bad = (d.stats.item_statistics || []).filter(function (it) { return Number(it.r_value) < 0; });
        bad.forEach(function (it) {
            addTodo('bad', 'ข้อ ' + it.sort_order + ' ค่าอำนาจจำแนกติดลบ (r = ' + fmt(it.r_value, 2) + ')', 'คนเก่งตอบผิดมากกว่าคนอ่อน · อาจเฉลยผิด', 'ดูข้อ ' + it.sort_order, 'analysis');
        });
        var waiting = submitted.filter(function (z) { return resultOf(z) === 'wait'; }).length;
        if (waiting) {
            addTodo('warn', 'รอตรวจข้อเขียน ' + waiting + ' คน', 'คะแนนยังไม่รวมข้อที่รอตรวจ · ยังไม่นับเป็นผ่านหรือไม่ผ่าน', 'ดูงานตรวจ', 'grade');
        }
        if (s.in_progress_count) {
            addTodo('warn', 'กำลังทำข้อสอบอยู่ ' + s.in_progress_count + ' คน', 'ยังไม่ส่งคำตอบ · คะแนนยังไม่รวม', 'ดูรายชื่อ', 'students', 'progress');
        }
        if (s.not_taken_count) {
            addTodo('mute', absentText() + ' ' + s.not_taken_count + ' คน', 'มีสิทธิ์สอบแต่ยังไม่เริ่มทำข้อสอบ', 'ดูรายชื่อ', 'students', 'absent');
        }
        if (!d.stats.statistics && submitted.length) {
            addTodo('warn', 'ยังไม่มีสถิติข้อสอบ', 'ระบบคำนวณให้อัตโนมัติเมื่อมีผู้ส่งคำตอบหรือตรวจเสร็จ · กดคำนวณเองได้ถ้ายังไม่ขึ้น', 'คำนวณสถิติ', 'analysis');
        }
        if (!todo.children.length) {
            addTodo('ok', submitted.length ? 'ไม่มีเรื่องที่ต้องจัดการ' : 'ยังไม่มีผู้ส่งข้อสอบ', submitted.length ? 'ผลสอบพร้อมใช้งาน' : 'รายงานจะแสดงเมื่อมีนิสิตส่งคำตอบ', null);
        }

        var percents = submitted.filter(function (z) { return z.percent !== null && resultOf(z) !== 'wait'; }).map(function (z) { return Number(z.percent); });
        $('erDistTitle').textContent = 'การกระจายคะแนน (' + percents.length + ' คน' + (waiting ? 'ที่ตรวจครบ' : '') + ')';
        if (percents.length) {
            ReportCharts.histogram($('erDist'), percents, pass());
            var sorted = percents.slice().sort(function (a, b) { return a - b; });
            var mid = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
            var mean = percents.reduce(function (a, b) { return a + b; }, 0) / percents.length;
            var sd = Math.sqrt(percents.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / percents.length);
            $('erDistNote').textContent = 'มัธยฐาน ' + fmt(mid) + '% · ส่วนเบี่ยงเบน ' + fmt(sd, 1);
        } else {
            empty($('erDist'), waiting ? 'แสดงเมื่อตรวจข้อเขียนครบแล้ว' : 'ยังไม่มีผู้ส่งข้อสอบ');
            $('erDistNote').textContent = '';
        }

        var all = students.length || 1;
        var counts = { pass: passed.length, fail: submitted.length - passed.length - waiting, wait: waiting, absent: students.length - submitted.length };
        var stack = $('erStack');
        stack.textContent = '';
        stack.setAttribute('aria-label', 'ผ่าน ' + counts.pass + ' ไม่ผ่าน ' + counts.fail + (waiting ? ' รอตรวจ ' + waiting : '') + (isOver() ? ' ไม่ได้ส่ง ' : ' ยังไม่ส่ง ') + counts.absent + ' คน');
        var legend = $('erStackLegend');
        legend.textContent = '';
        [['pass', 'ผ่านเกณฑ์'], ['fail', 'ไม่ผ่านเกณฑ์'], ['wait', 'รอตรวจข้อเขียน'], ['absent', isOver() ? 'ไม่ได้ส่งคำตอบ' : 'ยังไม่ส่งคำตอบ']].forEach(function (k) {
            if (k[0] === 'wait' && !waiting) {
                return;
            }
            if (counts[k[0]]) {
                var seg = el('span', 'er-stack__' + k[0]);
                seg.style.width = (100 * counts[k[0]] / all) + '%';
                stack.appendChild(seg);
            }
            var li = el('li');
            li.appendChild(el('i', 'er-key er-key--' + k[0]));
            li.appendChild(el('span', '', k[1]));
            li.appendChild(el('b', '', counts[k[0]] + ' คน · ' + fmt(students.length ? 100 * counts[k[0]] / all : 0) + '%'));
            legend.appendChild(li);
        });
        var secBox = $('erSections');
        secBox.textContent = '';
        (d.detail.sections || []).forEach(function (sec) {
            var mine = submitted.filter(function (z) { return String(z.sections_id) === String(sec.sections_id); });
            var all2 = students.filter(function (z) { return String(z.sections_id) === String(sec.sections_id); });
            var ok = mine.filter(function (z) { return resultOf(z) === 'pass'; }).length;
            var avg = mine.length ? mine.reduce(function (a, z) { return a + Number(z.percent || 0); }, 0) / mine.length : null;
            var card = el('div', 'er-sec');
            card.appendChild(el('b', '', ok + ' / ' + all2.length));
            card.appendChild(el('span', 'muted', 'กลุ่ม ' + sec.section_no + ' ผ่าน · เฉลี่ย ' + (avg === null ? '—' : fmt(avg) + '%')));
            secBox.appendChild(card);
        });

        var noStats = 'ยังไม่มีสถิติข้อสอบ · ระบบคำนวณอัตโนมัติเมื่อมีผู้ส่งคำตอบ หรือกดคำนวณที่แท็บ "วิเคราะห์ข้อสอบ"';
        if (!d.stats.statistics) {
            empty($('erChBars'), noStats);
            empty($('erBlBars'), noStats);
            return;
        }
        var ch = itemGroups('chapter');
        bars($('erChBars'), Object.keys(ch).map(function (k) { return { label: chapterName(k), value: 100 * ch[k].sum / ch[k].n, sub: ch[k].n + ' ข้อ' }; }));
        var bl = itemGroups('bloom');
        bars($('erBlBars'), bloomCodes.filter(function (k) { return bl[k]; }).map(function (k) { return { label: bloom[k], value: 100 * bl[k].sum / bl[k].n, sub: bl[k].n + ' ข้อ' }; }));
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
            if (c[0] === 'wait' && !count.wait) {
                return;
            }
            var b = el('button', 'er-chip' + (stuFilter === c[0] ? ' is-on' : ''), c[1] + ' ' + count[c[0]]);
            b.type = 'button';
            b.dataset.result = c[0];
            b.setAttribute('aria-pressed', String(stuFilter === c[0]));
            chips.appendChild(b);
        });
        var term = $('erSearch').value.trim().toLowerCase();
        var ranked = students.filter(function (s) { return s.participation_status === 'submitted'; })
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
                    pc.appendChild(ReportCharts.meter(Number(s.percent), pass()));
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
        $('erStudentsNote').textContent = 'แสดง ' + list.length + ' จาก ' + students.length + ' คน · กลุ่มสูง ≥ 80% · กลุ่มกลาง 60–79% · กลุ่มต่ำ < 60%';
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
            var tr = el('tr', pass() !== null && v < pass() ? 'is-low' : '');
            tr.appendChild(el('td', '', mode === 'bloom' ? bloom[k] : chapterName(k)));
            tr.appendChild(el('td', 'center', g[k].n + ' ข้อ'));
            var m = el('td');
            m.appendChild(ReportCharts.meter(v, pass()));
            tr.appendChild(m);
            tr.appendChild(el('td', 'center' + (pass() !== null && v < pass() ? ' er-low' : ''), fmt(v) + '%'));
            body.appendChild(tr);
        });
        $('erTopicsNote').textContent = 'อัตราตอบถูก = สัดส่วนคนตอบถูกเฉลี่ยของข้อในกลุ่มนั้น (จากสถิติรอบปัจจุบัน) · ข้อเขียนนับว่าถูกเมื่อได้คะแนนเต็ม';
    }

    root.addEventListener('change', function (e) {
        if (e.target.name === 'erTopicMode') {
            renderTopics();
        } else if (e.target.name === 'erKind' || e.target.name === 'erFormat' || e.target.id === 'erExSection') {
            updateDownload();
        }
    });

    // ---------- วิเคราะห์ข้อสอบ ----------
    var MIN_R = 4;

    function itemVerdict(it) {
        if (it.r_value === null || it.r_value === undefined || it.p_value === null) {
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
            sel.appendChild(option(r.id_exam_statistics, 'รอบที่ ' + r.run_no + (Number(r.is_current) ? ' · รอบหลัก' : '') + ' · ' + fullDate(r.calculated_at)));
        });
        sel.hidden = runs.length < 2;
        if (st) {
            sel.value = String(st.id_exam_statistics);
        }
        $('erSetCurrent').hidden = !st || Number(st.is_current) === 1;
    }

    // ---------- แจ้งสถานะสถิติ: ยังไม่คำนวณ / ผู้สอบน้อย / มีผู้ส่งเพิ่ม ----------
    function statsState() {
        var st = d.stats.statistics;
        var students = (d.report.students || []).filter(function (z) { return z.participation_status === 'submitted'; });
        var submitted = students.length || Number(d.report.summary && d.report.summary.submitted_count) || 0;
        var calcAt = st ? String(st.calculated_at || '') : '';
        var newer = st ? students.filter(function (z) { return z.submitted_at && String(z.submitted_at) > calcAt; }).length : 0;
        var gained = st ? Math.max(submitted - Number(st.sample_size || 0), 0) : 0;
        return { st: st, submitted: submitted, fresh: Math.max(newer, gained), few: st && Number(st.sample_size || 0) < MIN_R };
    }

    function renderStatsNotes() {
        var s = statsState();
        var canCalc = !$('erCalc').disabled;
        root.querySelectorAll('[data-stats-note]').forEach(function (box) {
            box.textContent = '';
            var msg = null;
            var tone = 'info';
            var action = null;
            if (!s.st) {
                if (!s.submitted) {
                    box.hidden = true;
                    return;
                }
                msg = 'ยังไม่ได้คำนวณสถิติ · มีผู้ส่งคำตอบแล้ว ' + s.submitted + ' คน';
                tone = 'warn';
                action = 'คำนวณสถิติ';
            } else if (s.fresh) {
                msg = 'มีผู้ส่งคำตอบเพิ่ม ' + s.fresh + ' คนหลังคำนวณล่าสุด · ค่าที่แสดงยังไม่รวมคนกลุ่มนี้';
                tone = 'warn';
                action = 'คำนวณใหม่';
            } else if (s.few) {
                msg = 'ผู้สอบ ' + (s.st.sample_size || 0) + ' คน · ค่า r และ KR-20 ต้องมีผู้สอบอย่างน้อย ' + MIN_R + ' คนที่คะแนนต่างกัน · ค่า p (ความยาก) ใช้ได้แล้ว';
            }
            if (!msg) {
                box.hidden = true;
                return;
            }
            box.hidden = false;
            box.className = 'er-stats-note er-stats-note--' + tone;
            box.appendChild(el('span', '', msg));
            if (action && canCalc) {
                var b = el('button', 'btn btn--secondary btn--sm', action);
                b.type = 'button';
                b.addEventListener('click', function () { $('erCalc').click(); });
                box.appendChild(b);
            }
        });
    }

    function renderAnalysis() {
        renderRuns();
        var st = d.stats.statistics;
        var items = d.stats.item_statistics || [];
        $('erCalc').textContent = st ? 'คำนวณใหม่' : 'คำนวณสถิติ';
        $('erCalc').disabled = !(d.report.summary && d.report.summary.submitted_count);
        $('erCalc').title = $('erCalc').disabled ? 'ต้องมีผู้ส่งคำตอบก่อนจึงคำนวณได้' : '';
        if (!st) {
            $('erRunTitle').textContent = 'ยังไม่ได้คำนวณสถิติ';
            $('erRunMeta').textContent = $('erCalc').disabled ? 'คำนวณได้เมื่อมีนิสิตส่งคำตอบ' : 'ระบบคำนวณอัตโนมัติเมื่อมีผู้ส่งคำตอบหรือตรวจเสร็จ · กด "คำนวณสถิติ" ถ้ายังไม่ขึ้น';
        } else {
            var runNo = st.run_no || (d.stats.runs || []).length;
            $('erRunTitle').textContent = 'รอบคำนวณที่ ' + runNo + (Number(st.is_current) ? ' (รอบหลัก)' : '') + ' · คำนวณเมื่อ ' + fullDate(st.calculated_at || st.completed_at);
            $('erRunMeta').textContent = [{ first: 'ใช้ครั้งแรกของแต่ละคน', latest: 'ใช้ครั้งล่าสุดของแต่ละคน', highest_score: 'ใช้ครั้งที่คะแนนสูงสุด', all: 'ใช้ทุกครั้งที่สอบ' }[st.attempt_selection_mode] || 'ใช้ครั้งล่าสุดของแต่ละคน',
                'r แบบ ' + (st.r_method === 'point_biserial' ? 'Point-biserial' : st.r_method === 'upper_lower' ? 'กลุ่มสูง-ต่ำ' : 'กลุ่มสูง-ต่ำ และ Point-biserial'),
                st.attempt_selection_mode === 'first' ? 'ไม่นับผลสอบซ่อม' : Number(st.include_makeup_attempts) === 0 ? 'ไม่รวมผลสอบซ่อม' : 'รวมผลสอบซ่อม',
                'ผู้สอบ ' + (st.sample_size || 0) + ' คน'].filter(Boolean).join(' · ');
        }
        var kr = st && st.reliability_kr20 !== null ? Number(st.reliability_kr20) : null;
        $('erKr').textContent = fmt(kr, 2);
        $('erKr').className = kr === null ? '' : kr >= 0.7 ? 'is-good' : 'is-warn';
        $('erKrNote').textContent = kr === null ? '' : (kr >= 0.7 ? 'เชื่อถือได้ (≥ 0.70)' : 'ควรปรับปรุง (< 0.70)') + (st.reliability_cronbach_alpha !== null ? ' · Cronbach α ' + fmt(st.reliability_cronbach_alpha, 2) : '');
        var count = { good: 0, adjust: 0, check: 0, na: 0 };
        items.forEach(function (it) { count[itemVerdict(it)]++; });
        $('erGood').textContent = st ? count.good + ' ข้อ' : '—';
        $('erAdjust').textContent = st ? count.adjust + ' ข้อ' : '—';
        $('erCheck').textContent = st ? count.check + ' ข้อ' : '—';
        $('erItemsTitle').textContent = 'รายข้อ (' + items.length + ' ข้อ)';

        var chips = $('erItemChips');
        chips.textContent = '';
        [['', 'ทั้งหมด', items.length], ['check', 'ต้องตรวจ', count.check], ['adjust', 'ควรปรับ', count.adjust], ['good', 'ดี', count.good], ['na', 'ข้อมูลไม่พอ', count.na]].filter(function (c) { return c[0] !== 'na' || c[2]; }).forEach(function (c) {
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
            emptyRow(body, 7, st ? 'ไม่มีข้อตามตัวกรอง' : 'ยังไม่มีสถิติรายข้อ');
        } else {
            body.textContent = '';
            var labels = { good: ['ดี', 'published'], adjust: ['ควรปรับ', 'draft'], check: ['ต้องตรวจ', 'closed'], na: ['ข้อมูลไม่พอ', 'archived'] };
            shown.forEach(function (it) {
                var v = itemVerdict(it);
                var eq = (d.detail.questions || []).filter(function (q) { return String(q.id_exam_questions) === String(it.exam_question_id); })[0];
                var qi = eq ? d.qinfo[eq.questions_id] : null;
                var tr = el('tr', v === 'check' ? 'is-bad' : '');
                var c1 = el('td');
                c1.appendChild(el('b', 'block', 'ข้อ ' + it.sort_order));
                c1.appendChild(el('small', 'muted', eq ? code(eq.questions_id) : ''));
                tr.appendChild(c1);
                var bk = Api.bloomKey(it.bloom_levels_code);
                tr.appendChild(el('td', '', (qi && d.chapters[qi.chapters_id] ? 'บทที่ ' + d.chapters[qi.chapters_id].chapters_no : 'ไม่ระบุบท') + ' · ' + (bloom[bk] || bk)));
                tr.appendChild(el('td', 'center', fmt(it.p_value, 2)));
                var rc = el('td', 'center' + (it.r_value !== null && Number(it.r_value) < 0.2 ? ' er-low' : ''), it.r_value === null ? '—' : fmt(it.r_value, 2));
                if (it.r_value === null) {
                    rc.title = 'ผู้สอบน้อยเกินไป หรือทุกคนตอบข้อนี้เหมือนกัน';
                }
                tr.appendChild(rc);
                tr.appendChild(el('td', 'center', Number(it.answered_count) ? Math.round(100 * it.correct_count / it.answered_count) + '%' : '—'));
                var rs = el('td');
                rs.appendChild(el('span', 'badge ex-status--' + labels[v][1], labels[v][0]));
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

        renderStatsNotes();
        var grid = $('erGrid');
        if (!st) {
            emptyRow(grid, bloomCodes.length + 1, 'ยังไม่มีสถิติ');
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
        grid.textContent = '';
        Object.keys(cells).forEach(function (ck) {
            var tr = el('tr');
            tr.appendChild(el('th', '', chapterName(ck)));
            bloomCodes.forEach(function (bk3) {
                var c = cells[ck][bk3];
                var v2 = c ? 100 * c.sum / c.n : null;
                tr.appendChild(el('td', 'center' + (v2 !== null && pass() !== null && v2 < pass() ? ' er-cell-low' : '') + (v2 === null ? ' muted' : ''), v2 === null ? '–' : fmt(v2) + '%'));
            });
            grid.appendChild(tr);
        });
    }

    $('erItemChips').addEventListener('click', function (e) {
        var b = e.target.closest('[data-verdict]');
        if (b) {
            itemFilter = b.dataset.verdict;
            renderAnalysis();
        }
    });

    function rerenderStats() {
        var students = d.report.students || [];
        var submitted = students.filter(function (z) { return z.participation_status === 'submitted'; });
        var passed = submitted.filter(function (z) { return resultOf(z) === 'pass'; });
        renderOverview(students, submitted, passed);
        renderTopics();
        renderAnalysis();
    }

    $('erRun').addEventListener('change', function () {
        var sel = this;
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
            UI.toast('ตั้งรอบที่ ' + st.run_no + ' เป็นรอบหลักแล้ว · รายงานและ dashboard จะใช้รอบนี้');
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
        UI.confirm({ title: 'ตรวจข้อปรนัยใหม่ ' + ids.length + ' คน?', text: 'ระบบจะตรวจข้อปรนัยตามเฉลยปัจจุบัน · ข้อที่มีประวัติการให้คะแนนแล้วระบบจะข้ามและคงคะแนนเดิม · คะแนนข้อเขียนไม่เปลี่ยน', ok: 'ตรวจใหม่' }).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            setAlert($('erError'), '');
            var fail = 0;
            var graded = 0;
            var skipped = 0;
            var i = 0;
            (function next() {
                if (i >= ids.length) {
                    btn.disabled = false;
                    btn.textContent = 'ตรวจปรนัยใหม่';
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
                btn.textContent = 'กำลังตรวจ ' + (i + 1) + '/' + ids.length + '…';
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

    $('erCalc').addEventListener('click', function () {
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
        calcDialog.open(this, $('erCalcGo'));
    });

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
            go.textContent = 'คำนวณ';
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
        var kind = root.querySelector('input[name="erKind"]:checked').value;
        var format = root.querySelector('input[name="erFormat"]:checked').value;
        var sec = $('erExSection').value;
        $('erFormatBox').hidden = kind === 'essay';
        var q = sec ? 'sections_id=' + encodeURIComponent(sec) : '';
        var link = $('erDownload');
        if (kind === 'essay') {
            link.href = Api.url('/reports/exams/' + encodeURIComponent(examId) + '/subjective-export' + (q ? '?' + q : ''));
            $('erDownloadLabel').textContent = 'สร้างไฟล์ Word';
        } else {
            link.href = Api.url('/reports/exams/' + encodeURIComponent(examId) + '/export?format=' + format + (q ? '&' + q : ''));
            $('erDownloadLabel').textContent = 'สร้างไฟล์ ' + (format === 'excel' ? 'Excel' : 'CSV');
        }
    }

    $('erDownload').addEventListener('click', function () {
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
        window.history.replaceState(null, '', window.location.pathname + window.location.search + (target.dataset.tab === 'overview' ? '' : '#' + target.dataset.tab));
    }

    tabs.forEach(function (t, i) {
        t.addEventListener('click', function () { selectTab(t.dataset.tab, false); });
        t.addEventListener('keydown', function (e) {
            var next = e.key === 'ArrowRight' ? tabs[(i + 1) % tabs.length] : e.key === 'ArrowLeft' ? tabs[(i - 1 + tabs.length) % tabs.length] : null;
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
        if (go.dataset.filter !== undefined) {
            stuFilter = go.dataset.filter;
            renderStudents();
        }
        selectTab(go.dataset.goto, true);
        UI.scrollTop();
    });

    // ---------- แถบแท็บติดด้านบน ----------
    var dock = $('erDock');
    var topBar = document.querySelector('.topbar');
    var mainBox = document.querySelector('.main');

    function scroller() {
        return mainBox && /auto|scroll/.test(window.getComputedStyle(mainBox).overflowY) ? mainBox : null;
    }

    function syncDock() {
        var top = topBar ? Math.max(0, topBar.getBoundingClientRect().bottom) : 0;
        root.style.setProperty('--er-dock-top', (topBar ? topBar.offsetHeight : 0) + 'px');
        dock.classList.toggle('is-stuck', dock.getBoundingClientRect().top <= top + 9);
    }

    function alignPanel() {
        var panel = currentTab() && $('erPanel-' + currentTab().dataset.tab);
        if (!panel || !dock.classList.contains('is-stuck')) {
            return;
        }
        var y = panel.getBoundingClientRect().top - dock.getBoundingClientRect().bottom - 12;
        if (y >= 0) {
            return;
        }
        var s = scroller();
        (s || window).scrollTo({ top: Math.max(0, (s ? s.scrollTop : window.scrollY) + y), behavior: smooth ? 'smooth' : 'auto' });
    }

    if (dock) {
        [window, mainBox].forEach(function (t) {
            if (t) {
                t.addEventListener('scroll', syncDock, { passive: true });
            }
        });
        window.addEventListener('resize', syncDock);
        if (tabList) {
            tabList.addEventListener('click', function (e) {
                if (e.target.closest('[role="tab"]')) {
                    alignPanel();
                }
            });
        }
        syncDock();
    }

    // ---------- เริ่มต้น ----------
    Api.loadQuestionCodes().then(load);
})();
