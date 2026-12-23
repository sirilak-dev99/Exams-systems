(function () {
    'use strict';

    var root = document.getElementById('gradingQueue');
    if (!window.Api || !root || !document.getElementById('gmExam')) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var ACTIVE = ['assigned', 'in_progress', 'completed'];
    var typeLabels = { essay: 'อัตนัย', short_answer: 'ตอบสั้น', matching: 'จับคู่' };
    var stateLabels = { none: 'ยังไม่มีผู้ตรวจ', wait: 'รอตรวจ', busy: 'กำลังตรวจ', done: 'ตรวจแล้ว' };
    var started = false;
    var examId = '';
    var answers = [];
    var staff = [];
    var selected = {};
    var changed = {};
    var REFRESH_SEC = 10;
    var watcher = null;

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

    function setAlert(text) {
        $('gmError').querySelector('b').textContent = text || '';
        $('gmError').hidden = !text;
    }

    function stats(list) {
        var n = { all: list.length, none: 0, wait: 0, done: 0 };
        list.forEach(function (a) {
            var st = stateOf(a);
            if (st === 'done') {
                n.done++;
            } else {
                n.wait++;
                if (st === 'none') {
                    n.none++;
                }
            }
        });
        $('gmStatAll').textContent = list.length ? n.all : '—';
        $('gmStatNone').textContent = list.length ? n.none : '—';
        $('gmStatNone').closest('.qbk-kpi').classList.toggle('is-warn', n.none > 0);
        $('gmStatWait').textContent = list.length ? n.wait : '—';
        $('gmStatDone').textContent = list.length ? n.done : '—';
    }

    function empty(text, sub) {
        var box = $('gmEmpty');
        box.textContent = '';
        if (!text) {
            return;
        }
        var e = el('div', 'card empty');
        e.appendChild(el('b', '', text));
        if (sub) {
            e.appendChild(el('span', 'muted', sub));
        }
        box.appendChild(e);
    }

    function bar(done, all) {
        var b = el('div', 'gq-bar');
        b.setAttribute('role', 'progressbar');
        b.setAttribute('aria-valuemin', '0');
        b.setAttribute('aria-valuemax', String(all));
        b.setAttribute('aria-valuenow', String(done));
        b.setAttribute('aria-label', 'ตรวจแล้ว ' + done + ' จาก ' + all);
        var fill = el('span');
        fill.style.width = (all ? Math.round(done / all * 100) : 0) + '%';
        b.appendChild(fill);
        return b;
    }

    function stateOf(a) {
        if (a.score !== null || (a.ga && a.ga.status === 'completed')) {
            return 'done';
        }
        if (!a.ga) {
            return 'none';
        }
        return a.ga.status === 'in_progress' ? 'busy' : 'wait';
    }

    // ---------- รายการชุดสอบ ----------
    function start() {
        if (started) {
            return;
        }
        started = true;
        Promise.all([Api.get('/exams'), Api.get('/courses')]).then(function (rs) {
            var sel = $('gmExam');
            sel.textContent = '';
            if (!rs[0].ok) {
                sel.appendChild(option('', 'โหลดชุดสอบไม่สำเร็จ'));
                setAlert(rs[0].error.message);
                return;
            }
            var courses = {};
            (rs[1].ok ? rs[1].data.courses || [] : []).forEach(function (c) { courses[c.id_courses] = c; });
            var exams = (rs[0].data.exams || []).filter(function (x) { return x.status !== 'draft'; })
                .sort(function (a, b) { return String(b.close_at || '').localeCompare(String(a.close_at || '')); });
            sel.appendChild(option('', exams.length ? 'เลือกชุดสอบ' : 'ยังไม่มีชุดสอบที่เปิดสอบแล้ว'));
            exams.forEach(function (x) {
                var c = courses[x.courses_id];
                sel.appendChild(option(x.id_exams, (c ? c.code + ' · ' : '') + x.title));
            });
            var want = new URLSearchParams(window.location.search).get('manage');
            if (want && sel.querySelector('option[value="' + String(want).replace(/"/g, '') + '"]')) {
                sel.value = want;
                pick();
            } else {
                empty('เลือกชุดสอบเพื่อจัดการผู้ตรวจ', 'ระบบมอบงานให้อาจารย์ผู้สอนของกลุ่มเรียนอัตโนมัติเมื่อนิสิตส่งข้อสอบ · ใช้หน้านี้เมื่อต้องการแบ่งหรือโอนงาน');
            }
        });
    }

    // ---------- โหลดคำตอบของชุดสอบ ----------
    function pick() {
        examId = $('gmExam').value;
        watcher = examId ? Api.gradingWatcher(examId) : null;
        if (watcher) {
            watcher.prime();
        }
        selected = {};
        changed = {};
        setAlert('');
        $('gmBody').hidden = true;
        $('gmQ').disabled = true;
        $('gmShow').disabled = true;
        stats([]);
        if (!examId) {
            empty('เลือกชุดสอบเพื่อจัดการผู้ตรวจ');
            return;
        }
        empty('');
        $('gmEmpty').appendChild(el('p', 'muted', 'กำลังโหลดคำตอบ…'));
        var mine = examId;
        Api.get('/exams/' + encodeURIComponent(examId)).then(function (r) {
            var secs = r.ok ? r.data.sections || [] : [];
            return Promise.all(secs.map(function (s) { return Api.get('/sections/' + encodeURIComponent(s.sections_id) + '/staff'); }));
        }).then(function (rs) {
            if (mine !== examId) {
                return;
            }
            staff = [];
            var seenStaff = {};
            rs.forEach(function (r) {
                (r.ok ? r.data.staff || [] : []).forEach(function (s) {
                    if (!seenStaff[s.user_id]) {
                        seenStaff[s.user_id] = true;
                        staff.push(s);
                    }
                });
            });
            loadAnswers(false);
        });
    }

    // ---------- โหลดคำตอบ (ใช้ซ้ำตอนอัปเดตอัตโนมัติ) ----------
    function signature(a) {
        return [stateOf(a), a.ga ? a.ga.grader_id : '', a.score].join('|');
    }

    function loadAnswers(silent) {
        var mine = examId;
        var base = '/exams/' + encodeURIComponent(examId);
        return Promise.all([Api.get(base + '/essay-answers'), Api.get(base + '/grading-assignments')]).then(function (rs) {
            if (mine !== examId) {
                return;
            }
            if (!rs[0].ok) {
                if (!silent) {
                    empty('');
                    setAlert(rs[0].error.message);
                }
                return;
            }
            var gaOf = {};
            (rs[1].ok ? rs[1].data.assignments || [] : []).forEach(function (ga) {
                var k = ga.attempt_answer_id;
                if (ACTIVE.indexOf(ga.status) !== -1 && (!gaOf[k] || Number(ga.id_grading_assignments) > Number(gaOf[k].id_grading_assignments))) {
                    gaOf[k] = ga;
                }
            });
            var before = {};
            answers.forEach(function (a) { before[a.id] = signature(a); });
            var qNo = {};
            var qCount = 0;
            var seen = {};
            answers = [];
            (rs[0].data.answers || []).slice().sort(function (a, b) {
                return Number(a.exam_question_id) - Number(b.exam_question_id) || Number(a.id_attempt_answers) - Number(b.id_attempt_answers);
            }).forEach(function (r) {
                if (seen[r.id_attempt_answers]) {
                    return;
                }
                seen[r.id_attempt_answers] = true;
                if (!qNo[r.exam_question_id]) {
                    qNo[r.exam_question_id] = ++qCount;
                }
                answers.push({
                    id: Number(r.id_attempt_answers),
                    qid: r.exam_question_id,
                    no: qNo[r.exam_question_id],
                    type: r.question_type,
                    code: r.student_code || '—',
                    text: r.answer_text,
                    max: Number(r.max_score),
                    score: r.score === null ? null : Number(r.score),
                    ga: gaOf[r.id_attempt_answers] || null
                });
            });
            changed = {};
            if (silent) {
                answers.forEach(function (a) {
                    if (before[a.id] !== undefined && before[a.id] !== signature(a)) {
                        changed[a.id] = true;
                    }
                    if (selected[a.id] && stateOf(a) === 'done') {
                        delete selected[a.id];
                    }
                });
            }
            stamp();
            empty('');
            if (!answers.length) {
                $('gmBody').hidden = true;
                empty('ชุดสอบนี้ยังไม่มีคำตอบข้อเขียน', 'คำตอบจะขึ้นที่นี่เมื่อนิสิตส่งข้อสอบที่มีข้ออัตนัย ตอบสั้น หรือจับคู่');
                return;
            }
            if (!silent) {
                fillQuestions(qCount);
            }
            stats(answers);
            $('gmQ').disabled = false;
            $('gmShow').disabled = false;
            $('gmBody').hidden = false;
            renderGraders();
            renderRows();
        });
    }

    // ---------- อัปเดตอัตโนมัติ ----------
    function stamp() {
        var d = new Date();
        var p = function (n) { return String(n).padStart(2, '0'); };
        $('gmUpdated').textContent = 'อัปเดตล่าสุด ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) + ' · อัปเดตเองทุก ' + REFRESH_SEC + ' วินาที';
    }

    function busyNow() {
        return document.hidden || !examId || $('gmModal').classList.contains('is-open') || $('gsModal').classList.contains('is-open') || Object.keys(selected).length > 0;
    }

    window.setInterval(function () {
        if (busyNow() || !watcher) {
            return;
        }
        var mine = examId;
        watcher.check().then(function (hasChange) {
            if (mine !== examId) {
                return;
            }
            if (hasChange) {
                loadAnswers(true);
            } else {
                stamp();
            }
        });
    }, REFRESH_SEC * 1000);

    function fillQuestions(count) {
        var sel = $('gmQ');
        var keep = sel.value;
        sel.textContent = '';
        sel.appendChild(option('', 'ทุกข้อ'));
        var types = {};
        answers.forEach(function (a) { types[a.no] = a.type; });
        for (var i = 1; i <= count; i++) {
            sel.appendChild(option(String(i), 'ข้อเขียน ' + i + (typeLabels[types[i]] ? ' (' + typeLabels[types[i]] + ')' : '')));
        }
        sel.value = keep && keep <= count ? keep : '';
    }

    // ---------- ความคืบหน้าแยกตามผู้ตรวจ ----------
    function renderGraders() {
        var byG = {};
        var list = [];
        answers.forEach(function (a) {
            var key = a.ga ? String(a.ga.grader_id) : '';
            if (!byG[key]) {
                byG[key] = { name: a.ga ? a.ga.grader_name || 'ผู้ตรวจ' : 'ยังไม่มีผู้ตรวจ', none: !a.ga, all: 0, done: 0 };
                list.push(byG[key]);
            }
            byG[key].all++;
            if (stateOf(a) === 'done') {
                byG[key].done++;
            }
        });
        list.sort(function (a, b) { return a.none - b.none || String(a.name).localeCompare(String(b.name), 'th'); });
        var body = $('gmGraders');
        body.textContent = '';
        list.forEach(function (g) {
            var tr = el('tr', g.none ? 'wr-row--none' : '');
            tr.appendChild(el('td', '', g.name));
            tr.appendChild(el('td', 'center', String(g.all)));
            tr.appendChild(el('td', 'center', String(g.done)));
            tr.appendChild(el('td', 'center', String(g.all - g.done)));
            var td = el('td', 'gq-prog');
            td.appendChild(bar(g.done, g.all));
            td.appendChild(el('small', 'muted', (g.all ? Math.round(g.done / g.all * 100) : 0) + '%'));
            tr.appendChild(td);
            body.appendChild(tr);
        });
    }

    // ---------- รายการคำตอบ ----------
    function showValue() {
        return $('gmShow').value || 'all';
    }

    function matchesShow(a, show) {
        var st = stateOf(a);
        if (show === 'none') {
            return st === 'none';
        }
        if (show === 'open') {
            return st !== 'done';
        }
        return true;
    }

    function shownAnswers() {
        var q = $('gmQ').value;
        var show = showValue();
        return answers.filter(function (a) { return (!q || String(a.no) === q) && matchesShow(a, show); });
    }

    function renderRows() {
        var q = $('gmQ').value;
        Array.prototype.forEach.call($('gmShow').options, function (o) {
            o.textContent = o.dataset.label + ' (' + answers.filter(function (a) { return (!q || String(a.no) === q) && matchesShow(a, o.value); }).length + ')';
        });
        var list = shownAnswers();
        $('gmCountShown').textContent = 'แสดง ' + list.length + ' จาก ' + answers.length + ' คำตอบ';
        var body = $('gmRows');
        body.textContent = '';
        if (!list.length) {
            var tr = el('tr');
            var td = el('td');
            td.colSpan = 6;
            var box = el('div', 'empty');
            box.appendChild(el('b', '', showValue() === 'none' ? 'ทุกคำตอบมีผู้ตรวจแล้ว' : showValue() === 'open' ? 'ตรวจครบทุกคำตอบแล้ว' : 'ไม่มีคำตอบตามตัวกรอง'));
            td.appendChild(box);
            tr.appendChild(td);
            body.appendChild(tr);
        }
        list.forEach(function (a) {
            var st = stateOf(a);
            var tr = el('tr', (st === 'done' ? 'gq-row--done' : '') + (changed[a.id] ? ' is-changed' : ''));
            var check = el('td', 'qb-table__check');
            var box = el('input');
            box.type = 'checkbox';
            box.value = a.id;
            box.disabled = st === 'done';
            box.checked = !!selected[a.id];
            box.setAttribute('aria-label', 'เลือกคำตอบของ ' + a.code + ' ข้อเขียน ' + a.no);
            check.appendChild(box);
            tr.appendChild(check);
            tr.appendChild(el('td', 'nowrap', a.code));
            var qc = el('td', 'nowrap');
            qc.appendChild(document.createTextNode('ข้อเขียน ' + a.no + ' '));
            if (typeLabels[a.type]) {
                qc.appendChild(el('span', 'gq-type', typeLabels[a.type]));
            }
            tr.appendChild(qc);
            tr.appendChild(el('td', a.ga ? '' : 'muted', a.ga ? a.ga.grader_name || 'ผู้ตรวจ' : '—'));
            var stc = el('td');
            var chip = { none: 'badge--closed', wait: '', busy: 'ex-status--live', done: 'badge--published' }[st];
            stc.appendChild(el('span', 'badge ' + chip, stateLabels[st]));
            tr.appendChild(stc);
            var sc = el('td', 'center nowrap');
            if (a.score !== null) {
                var view = el('button', 'btn btn--secondary btn--sm', num(a.score) + ' / ' + num(a.max));
                view.type = 'button';
                view.dataset.score = a.id;
                view.setAttribute('aria-label', 'ดูรายละเอียดคะแนน ' + a.code + ' ข้อเขียน ' + a.no + ' ได้ ' + num(a.score) + ' จาก ' + num(a.max));
                sc.appendChild(view);
            } else {
                sc.appendChild(el('span', 'muted', '—'));
            }
            tr.appendChild(sc);
            body.appendChild(tr);
        });
        syncBulk();
    }

    function selectedAnswers() {
        return answers.filter(function (a) { return selected[a.id] && stateOf(a) !== 'done'; });
    }

    function syncBulk() {
        var ids = Object.keys(selected);
        var pickable = shownAnswers().filter(function (a) { return stateOf(a) !== 'done'; });
        var all = $('gmAll');
        all.checked = pickable.length > 0 && pickable.every(function (a) { return selected[a.id]; });
        all.indeterminate = !all.checked && pickable.some(function (a) { return selected[a.id]; });
        all.disabled = !pickable.length;
        var list = selectedAnswers();
        var moving = list.filter(function (a) { return a.ga; }).length;
        $('gmOpen').disabled = !list.length;
        $('gmClear').hidden = !ids.length;
        $('gmOpen').lastChild.textContent = list.length ? ' มอบหมายผู้ตรวจ (' + list.length + ')' : ' มอบหมายผู้ตรวจ';
        $('gmCount').textContent = list.length
            ? 'เลือกแล้ว ' + list.length + ' คำตอบ' + (moving ? ' · ' + moving + ' คำตอบมีผู้ตรวจอยู่แล้ว จะโอนจากผู้ตรวจเดิม' : '')
            : 'ติ๊กเลือกคำตอบที่ต้องการ แล้วกดมอบหมายผู้ตรวจ · คำตอบที่ตรวจแล้วเลือกไม่ได้';
    }

    // ---------- หน้าต่างดูคะแนน ----------
    var scoreDialog = UI.modal($('gsModal'));

    function num(v) {
        return String(Math.round(Number(v) * 100) / 100);
    }

    function when(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        var mo = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
        return m ? +m[3] + ' ' + mo[+m[2] - 1] + ' ' + (+m[1] + 543) + ' ' + m[4] + ':' + m[5] : '';
    }

    function openScore(a, trigger) {
        $('gsSub').textContent = a.code + ' · ข้อเขียน ' + a.no + (typeLabels[a.type] ? ' (' + typeLabels[a.type] + ')' : '');
        var body = $('gsBody');
        body.textContent = '';
        body.appendChild(el('p', 'muted', 'กำลังโหลด…'));
        scoreDialog.open(trigger);
        Api.get('/attempt-answers/' + encodeURIComponent(a.id) + '/grading').then(function (res) {
            body.textContent = '';
            if (!res.ok) {
                var err = el('div', 'alert alert--danger');
                err.appendChild(el('b', '', res.error.message));
                body.appendChild(err);
                return;
            }
            var d = res.data;
            var total = el('div', 'gs-total');
            total.appendChild(el('b', '', num(d.answer ? d.answer.score : a.score) + ' / ' + num(d.question_max_score || a.max)));
            total.appendChild(el('span', 'muted', 'คะแนนรวม' + (d.rubric_details && d.rubric_details.length ? ' · ตรวจโดย ' + d.rubric_details[d.rubric_details.length - 1].grader_name : '')));
            body.appendChild(total);

            body.appendChild(el('h3', 'gs-h', 'คำตอบของนิสิต'));
            body.appendChild(el('div', 'gr-answer gs-answer', a.text && String(a.text).trim() ? a.text : '(ไม่ได้ตอบ)'));

            var crit = d.rubric_details || [];
            body.appendChild(el('h3', 'gs-h', 'คะแนนตามเกณฑ์'));
            if (!crit.length) {
                body.appendChild(el('p', 'muted', 'ไม่มีรายละเอียดเกณฑ์ (ให้คะแนนรวมอย่างเดียว)'));
            } else {
                var wrap = el('div', 'table-wrap');
                var table = el('table', 'table qb-table');
                var head = el('thead');
                var hr = el('tr');
                ['เกณฑ์', 'คะแนน', 'ความเห็น'].forEach(function (t, i) { hr.appendChild(el('th', i === 1 ? 'center' : '', t)); });
                head.appendChild(hr);
                table.appendChild(head);
                var tb = el('tbody');
                crit.forEach(function (c) {
                    var tr = el('tr');
                    tr.appendChild(el('td', '', c.criterion_name));
                    tr.appendChild(el('td', 'center nowrap', num(c.score_given) + ' / ' + num(c.max_score)));
                    tr.appendChild(el('td', c.comments ? '' : 'muted', c.comments || '—'));
                    tb.appendChild(tr);
                });
                table.appendChild(tb);
                wrap.appendChild(table);
                body.appendChild(wrap);
            }

            var vs = d.score_versions || [];
            if (vs.length) {
                body.appendChild(el('h3', 'gs-h', 'ประวัติการให้คะแนน'));
                var ul = el('ul', 'er-history');
                vs.forEach(function (v) {
                    var li = el('li');
                    var t = el('div');
                    t.appendChild(el('b', 'block', (v.old_score === null ? '—' : num(v.old_score)) + ' → ' + num(v.new_score) + ' คะแนน'));
                    t.appendChild(el('small', 'muted', when(v.created_at) + ' · ' + (v.graded_by_name || '') + (v.reason ? ' · ' + v.reason : '')));
                    li.appendChild(t);
                    ul.appendChild(li);
                });
                body.appendChild(ul);
            }
        });
    }

    // ---------- หน้าต่างมอบหมาย ----------
    var dialog = UI.modal($('gmModal'));

    function pendingOf(userId) {
        return answers.filter(function (a) { return a.ga && String(a.ga.grader_id) === String(userId) && stateOf(a) !== 'done'; }).length;
    }

    function chosenGraders() {
        return Array.prototype.map.call($('gmToList').querySelectorAll('input[name="gmTo"]:checked'), function (i) { return String(i.value); });
    }

    function staffName(id) {
        var s = staff.filter(function (x) { return String(x.user_id) === String(id); })[0];
        return s ? s.display_name : 'ผู้ตรวจ';
    }

    function makePlan() {
        var tos = chosenGraders();
        if (!tos.length) {
            return [];
        }
        var load = {};
        tos.forEach(function (t) { load[t] = pendingOf(t); });
        var plan = [];
        selectedAnswers().forEach(function (a) {
            if (a.ga && tos.indexOf(String(a.ga.grader_id)) !== -1) {
                return;
            }
            var best = tos.slice().sort(function (x, y) { return load[x] - load[y] || tos.indexOf(x) - tos.indexOf(y); })[0];
            load[best]++;
            plan.push({ a: a, to: best });
        });
        return plan;
    }

    function openModal() {
        var list = selectedAnswers();
        if (!list.length) {
            return;
        }
        $('gmModalError').hidden = true;
        $('gmToError').hidden = true;
        $('gmModalSub').textContent = $('gmExam').options[$('gmExam').selectedIndex].textContent;

        var byQ = {};
        var order = [];
        list.forEach(function (a) {
            if (!byQ[a.no]) {
                byQ[a.no] = { no: a.no, type: a.type, n: 0 };
                order.push(byQ[a.no]);
            }
            byQ[a.no].n++;
        });
        order.sort(function (a, b) { return a.no - b.no; });
        var ul = $('gmSel');
        ul.textContent = '';
        order.forEach(function (q) {
            var li = el('li');
            var name = el('span', 'gm-sel__q');
            name.appendChild(document.createTextNode('ข้อเขียน ' + q.no + ' '));
            if (typeLabels[q.type]) {
                name.appendChild(el('span', 'gq-type', typeLabels[q.type]));
            }
            li.appendChild(name);
            li.appendChild(el('b', '', q.n + ' คำตอบ'));
            ul.appendChild(li);
        });

        var box = $('gmToList');
        box.textContent = '';
        if (!staff.length) {
            box.appendChild(el('p', 'muted', 'ไม่พบอาจารย์ในกลุ่มเรียนของชุดสอบนี้ · เพิ่มผู้สอนได้ที่เมนูเปิดสอนรายวิชา'));
        }
        staff.slice().sort(function (a, b) { return String(a.display_name).localeCompare(String(b.display_name), 'th'); }).forEach(function (s) {
            var label = el('label', 'pp-choice gm-to__item');
            var input = el('input');
            input.type = 'checkbox';
            input.name = 'gmTo';
            input.value = s.user_id;
            label.appendChild(input);
            var text = el('span');
            text.appendChild(el('b', '', s.display_name));
            var load = pendingOf(s.user_id);
            text.appendChild(el('small', '', load ? 'ค้างตรวจในชุดสอบนี้ ' + load + ' คำตอบ' : 'ยังไม่มีงานค้างในชุดสอบนี้'));
            label.appendChild(text);
            box.appendChild(label);
        });
        $('gmNote').value = '';
        syncModal();
        dialog.open($('gmOpen'), box.querySelector('input') || $('gmNote'));
    }

    function syncModal() {
        var plan = makePlan();
        var tos = chosenGraders();
        var moving = plan.filter(function (p) { return p.a.ga; });
        var busy = moving.filter(function (p) { return stateOf(p.a) === 'busy'; }).length;
        var note = $('gmMoveNote');
        note.hidden = !moving.length;
        note.querySelector('b').textContent = moving.length
            ? moving.length + ' คำตอบมีผู้ตรวจอยู่แล้ว จะโอนมาให้ผู้ตรวจที่เลือก ผู้ตรวจเดิมจะไม่เห็นงานนี้อีก' + (busy ? ' · ' + busy + ' คำตอบกำลังตรวจอยู่' : '')
            : '';

        var box = $('gmPlan');
        box.textContent = '';
        box.hidden = tos.length < 2;
        if (tos.length >= 2) {
            var count = {};
            plan.forEach(function (p) { count[p.to] = (count[p.to] || 0) + 1; });
            box.appendChild(el('b', 'field__label', 'ระบบจะแบ่งให้'));
            var ul = el('ul', 'gm-sel__list');
            tos.forEach(function (t) {
                var li = el('li');
                li.appendChild(el('span', 'gm-sel__q', staffName(t)));
                li.appendChild(el('b', '', '+' + (count[t] || 0) + ' คำตอบ · รวมค้าง ' + (pendingOf(t) + (count[t] || 0))));
                ul.appendChild(li);
            });
            box.appendChild(ul);
        }
        var skipped = selectedAnswers().length - plan.length;
        $('gmAssign').textContent = 'มอบหมาย ' + plan.length + ' คำตอบ' + (tos.length >= 2 ? ' ให้ ' + tos.length + ' คน' : '');
        $('gmAssign').title = skipped ? 'ข้าม ' + skipped + ' คำตอบที่เป็นของผู้ตรวจที่เลือกอยู่แล้ว' : '';
    }

    // ---------- มอบหมาย ----------
    function assign() {
        var tos = chosenGraders();
        if (!tos.length) {
            $('gmToError').hidden = false;
            var first = $('gmToList').querySelector('input');
            if (first) {
                first.focus();
            }
            return;
        }
        var plan = makePlan();
        var skipped = selectedAnswers().length - plan.length;
        if (!plan.length) {
            dialog.close();
            UI.toast('คำตอบที่เลือกเป็นของผู้ตรวจที่เลือกอยู่แล้ว', 'info');
            return;
        }
        var note = $('gmNote').value.trim();
        var btn = $('gmAssign');
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        var failed = [];
        var i = 0;
        function next() {
            if (i >= plan.length) {
                return Promise.resolve();
            }
            var p = plan[i++];
            var a = p.a;
            btn.textContent = 'กำลังมอบหมาย ' + i + '/' + plan.length + '…';
            var body = { attempt_answer_id: a.id, grader_id: Number(p.to) };
            if (note) {
                body.note = note;
            }
            return Api.post('/exams/' + encodeURIComponent(examId) + '/grading-assignments', body, { quiet: true }).then(function (res) {
                if (!res.ok) {
                    failed.push(a.code + ' ข้อเขียน ' + a.no + ': ' + res.error.message);
                    return null;
                }
                if (!a.ga) {
                    return null;
                }
                return Api.post('/grading-assignments/' + encodeURIComponent(a.ga.id_grading_assignments) + '/status', { status: 'reassigned', note: 'โอนให้ ' + staffName(p.to) }, { quiet: true });
            }).then(next);
        }
        next().then(function () {
            btn.disabled = false;
            btn.removeAttribute('aria-busy');
            var ok = plan.length - failed.length;
            if (failed.length) {
                var err = $('gmModalError');
                err.querySelector('b').textContent = 'มอบหมายไม่สำเร็จ ' + failed.length + ' คำตอบ · ' + failed.slice(0, 3).join(' · ');
                err.hidden = false;
                syncModal();
            } else {
                dialog.close();
            }
            if (ok) {
                var who = tos.length === 1 ? staffName(tos[0]) : tos.length + ' คน';
                UI.toast('มอบหมาย ' + ok + ' คำตอบให้ ' + who + ' แล้ว' + (skipped ? ' · ข้าม ' + skipped + ' คำตอบที่เป็นของผู้ตรวจที่เลือกอยู่แล้ว' : ''), 'success');
            }
            pick();
        });
    }

    // ---------- เหตุการณ์ ----------
    $('gmExam').addEventListener('change', pick);
    $('gmQ').addEventListener('change', renderRows);
    $('gmShow').addEventListener('change', renderRows);
    $('gmRows').addEventListener('change', function (e) {
        if (e.target.type !== 'checkbox') {
            return;
        }
        if (e.target.checked) {
            selected[e.target.value] = true;
        } else {
            delete selected[e.target.value];
        }
        syncBulk();
    });
    $('gmAll').addEventListener('change', function () {
        var on = $('gmAll').checked;
        shownAnswers().forEach(function (a) {
            if (stateOf(a) === 'done') {
                return;
            }
            if (on) {
                selected[a.id] = true;
            } else {
                delete selected[a.id];
            }
        });
        renderRows();
    });
    $('gmClear').addEventListener('click', function () {
        selected = {};
        renderRows();
    });
    $('gmOpen').addEventListener('click', openModal);
    $('gmRows').addEventListener('click', function (e) {
        var b = e.target.closest('[data-score]');
        if (!b) {
            return;
        }
        var a = answers.filter(function (x) { return String(x.id) === b.dataset.score; })[0];
        if (a) {
            openScore(a, b);
        }
    });
    $('gmRefresh').addEventListener('click', function () {
        if (examId) {
            loadAnswers(true);
        }
    });
    $('gmForm').addEventListener('submit', function (e) {
        e.preventDefault();
        assign();
    });
    $('gmToList').addEventListener('change', function () {
        $('gmToError').hidden = true;
        syncModal();
    });

    // ---------- เริ่มต้น ----------
    start();
})();
