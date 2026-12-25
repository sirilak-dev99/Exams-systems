(function () {
    'use strict';

    var root = document.getElementById('examReport');
    var panel = document.getElementById('erPanel-grade');
    if (!window.Api || !root || !panel) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var examId = root.dataset.exam;
    var ACTIVE = ['assigned', 'in_progress', 'completed'];
    var typeNames = { essay: 'อัตนัย', short_answer: 'ตอบสั้น', matching: 'จับคู่' };
    var students = [];
    var filter = '';
    var REFRESH_SEC = 10;
    var watcher = Api.gradingWatcher(examId);
    watcher.prime();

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

    function num(v) {
        return String(Math.round(Number(v) * 100) / 100);
    }

    function plain(text) {
        return String(text || '').replace(/\s+/g, ' ').trim();
    }

    function row(body, name, sub, percent, value, valueSub, waiting, doneText) {
        var tr = el('tr');
        var first = el('td');
        first.appendChild(el('b', 'er-topics__name', name));
        if (sub) {
            first.appendChild(el('span', 'er-topics__sub', sub));
        }
        tr.appendChild(first);
        var mid = el('td');
        mid.appendChild(percent === null ? el('span', 'muted', 'แสดงเมื่อตรวจครบ') : ReportCharts.meter(percent, null));
        tr.appendChild(mid);
        var last = el('td', 'er-topics__num', value);
        if (valueSub) {
            last.appendChild(el('span', 'er-topics__sub', valueSub));
        }
        tr.appendChild(last);
        var st = el('td');
        st.appendChild(el('span', 'badge ex-status--' + (waiting ? 'ended' : 'published'), waiting ? 'รอตรวจ ' + waiting : doneText || 'ตรวจครบ'));
        tr.appendChild(st);
        body.appendChild(tr);
    }

    function setAlert(text) {
        $('wrError').querySelector('b').textContent = text || '';
        $('wrError').hidden = !text;
    }

    function badge(waiting) {
        var tab = $('erTab-grade');
        if (!tab) {
            return;
        }
        Array.prototype.forEach.call(tab.querySelectorAll('.gr-badge'), function (b) { b.remove(); });
        tab.removeAttribute('aria-label');
        if (waiting) {
            tab.appendChild(el('span', 'gr-badge', String(waiting)));
            tab.setAttribute('aria-label', 'ข้อเขียน รอตรวจ ' + waiting + ' คำตอบ');
        }
    }

    function showTab(on) {
        var tab = $('erTab-grade');
        if (tab.hidden === !on) {
            return;
        }
        tab.hidden = !on;
        window.dispatchEvent(new Event('resize'));
    }

    // ---------- ลำดับข้อในชุดสอบ ----------
    var orderOf = {};
    var order = Api.get('/exams/' + encodeURIComponent(examId)).then(function (res) {
        (res.ok ? res.data.questions || [] : []).forEach(function (q) {
            orderOf[q.id_exam_questions] = Number(q.sort_order);
        });
    });

    // ---------- โหลดข้อมูล ----------
    function load() {
        var base = '/exams/' + encodeURIComponent(examId);
        Promise.all([Api.get(base + '/essay-answers'), Api.get(base + '/grading-assignments'), order]).then(function (rs) {
            if (!rs[0].ok) {
                setAlert(rs[0].error.message);
                return;
            }
            var gaOf = {};
            (rs[1].ok ? rs[1].data.assignments || [] : []).forEach(function (ga) {
                var k = ga.attempt_answer_id;
                if (ACTIVE.indexOf(ga.status) !== -1 && (!gaOf[k] || Number(ga.id_grading_assignments) > Number(gaOf[k].id_grading_assignments))) {
                    gaOf[k] = ga;
                }
            });
            var seen = {};
            var answers = [];
            (rs[0].data.answers || []).forEach(function (r) {
                if (seen[r.id_attempt_answers]) {
                    return;
                }
                seen[r.id_attempt_answers] = true;
                answers.push({
                    id: Number(r.id_attempt_answers),
                    attempt: r.attempts_id,
                    qid: Number(r.exam_question_id),
                    question: plain(r.question_text),
                    type: r.question_type,
                    max: Number(r.max_score),
                    score: r.score === null ? null : Number(r.score),
                    code: r.student_code || '',
                    name: r.student_name || '',
                    ga: gaOf[r.id_attempt_answers] || null
                });
            });
            render(answers);
        });
    }

    // ---------- อัปเดตอัตโนมัติ ----------
    window.setInterval(function () {
        if (document.hidden || panel.hidden) {
            return;
        }
        watcher.check().then(function (hasChange) {
            if (hasChange) {
                load();
            }
        });
    }, REFRESH_SEC * 1000);

    // ---------- วาดรายงาน ----------
    function render(answers) {
        var done = answers.filter(function (a) { return a.score !== null; });
        var waiting = answers.length - done.length;
        $('wrStatDone').textContent = done.length + ' / ' + answers.length;
        $('wrStatWait').textContent = waiting;
        var got = done.reduce(function (s, a) { return s + a.score; }, 0);
        var full = done.reduce(function (s, a) { return s + a.max; }, 0);
        $('wrStatMean').textContent = full ? Math.round(got / full * 100) + '%' : '—';
        badge(waiting);
        showTab(answers.length > 0);
        $('wrEmpty').hidden = answers.length > 0;
        $('wrBody').hidden = !answers.length;
        if (!answers.length) {
            return;
        }
        var left = answers.filter(function (a) { return a.score === null; });
        var mine = left.filter(function (a) { return a.ga && String(a.ga.grader_id) === String(root.dataset.user); }).length;
        var free = left.filter(function (a) { return !a.ga; }).length;
        $('wrNote').textContent = !waiting ? 'ตรวจครบทุกคำตอบแล้ว' : [
            mine ? 'รอคุณตรวจ ' + mine + ' คำตอบ' : null,
            waiting - mine - free ? 'รอผู้ตรวจคนอื่น ' + (waiting - mine - free) + ' คำตอบ' : null,
            free ? 'ยังไม่มีผู้ตรวจ ' + free + ' คำตอบ' : null
        ].filter(Boolean).join(' · ');
        $('wrGo').hidden = !mine;
        renderStudents(answers);
        renderQuestions(answers);
        renderGraders(answers);
    }

    function group(answers, keyOf) {
        var by = {};
        var list = [];
        answers.forEach(function (a) {
            var k = keyOf(a);
            if (!by[k]) {
                by[k] = { first: a, all: 0, wait: 0, got: 0, max: 0, scores: [] };
                list.push(by[k]);
            }
            var g = by[k];
            g.all++;
            if (a.score === null) {
                g.wait++;
            } else {
                g.got += a.score;
                g.scores.push(a.score);
            }
            g.max += a.max;
        });
        return list;
    }

    function renderQuestions(answers) {
        var body = $('wrQs');
        body.textContent = '';
        group(answers, function (a) { return a.qid; }).sort(function (x, y) {
            return (orderOf[x.first.qid] || 0) - (orderOf[y.first.qid] || 0);
        }).forEach(function (g, i) {
            var a = g.first;
            var n = g.scores.length;
            var mean = n ? g.got / n : null;
            row(body, (orderOf[a.qid] ? 'ข้อ ' + orderOf[a.qid] : 'ข้อเขียน ' + (i + 1)) + ' · ' + (typeNames[a.type] || a.type || '—'), a.question,
                n && a.max ? 100 * mean / a.max : 0, (n ? num(mean) : '—') + ' / ' + num(a.max),
                n > 1 ? 'ต่ำสุด ' + num(Math.min.apply(null, g.scores)) + ' · สูงสุด ' + num(Math.max.apply(null, g.scores)) : '', g.wait);
        });
        ReportCharts.labelCells(body);
    }

    function renderGraders(answers) {
        var list = group(answers, function (a) { return a.ga ? a.ga.grader_id : ''; }).sort(function (x, y) { return !x.first.ga - !y.first.ga; });
        var body = $('wrGraders');
        body.textContent = '';
        $('wrGraderBox').hidden = !list.some(function (g) { return g.first.ga || g.wait; });
        list.forEach(function (g) {
            row(body, g.first.ga ? g.first.ga.grader_name || 'ผู้ตรวจ' : 'ไม่ได้มอบหมาย', '', 100 * (g.all - g.wait) / g.all, (g.all - g.wait) + ' / ' + g.all, '', g.wait);
        });
        ReportCharts.labelCells(body);
    }

    function renderStudents(answers) {
        var times = {};
        students = group(answers.slice().sort(function (a, b) { return Number(a.attempt) - Number(b.attempt); }), function (a) { return a.attempt; });
        students.forEach(function (s) {
            times[s.first.code] = (times[s.first.code] || 0) + 1;
            s.time = times[s.first.code];
        });
        students.forEach(function (s) { s.many = times[s.first.code] > 1; });
        students.sort(function (a, b) {
            return !a.wait - !b.wait || String(a.first.code).localeCompare(String(b.first.code)) || a.time - b.time;
        });
        drawStudents();
    }

    function drawStudents() {
        var waiting = students.filter(function (s) { return s.wait; }).length;
        var chips = $('wrChips');
        if (!waiting) {
            filter = '';
        }
        chips.hidden = !waiting;
        chips.textContent = '';
        [['', 'ทั้งหมด', students.length], ['wait', 'รอตรวจ', waiting], ['done', 'ตรวจครบ', students.length - waiting]].forEach(function (c) {
            var b = el('button', 'er-chip' + (filter === c[0] ? ' is-on' : ''), c[1] + ' ' + c[2]);
            b.type = 'button';
            b.dataset.state = c[0];
            b.setAttribute('aria-pressed', String(filter === c[0]));
            chips.appendChild(b);
        });
        var q = $('wrSearch').value.trim().toLowerCase();
        var body = $('wrStudents');
        body.textContent = '';
        students.filter(function (s) {
            return (!q || (s.first.code + ' ' + s.first.name).toLowerCase().indexOf(q) !== -1) && (!filter || (filter === 'wait') === !!s.wait);
        }).forEach(function (s) {
            row(body, s.first.name || '—', s.first.code + (s.many ? ' · ส่งครั้งที่ ' + s.time : ''), s.wait ? null : s.max ? 100 * s.got / s.max : 0, num(s.got) + ' / ' + num(s.max), '', s.wait);
        });
        if (!body.children.length) {
            var tr = el('tr');
            var td = el('td', 'muted center', 'ไม่พบนิสิตตามที่ค้นหา');
            td.colSpan = 4;
            tr.appendChild(td);
            body.appendChild(tr);
            return;
        }
        ReportCharts.labelCells(body);
    }

    $('wrChips').addEventListener('click', function (e) {
        var b = e.target.closest('[data-state]');
        if (b) {
            filter = b.dataset.state;
            drawStudents();
        }
    });

    // ---------- เริ่มต้น ----------
    $('wrGo').href = Api.url('/exams?view=grading&exam=' + encodeURIComponent(examId));
    $('wrManage').href = Api.url('/exams?view=grading&manage=' + encodeURIComponent(examId));
    $('wrSearch').addEventListener('input', drawStudents);
    load();
})();
