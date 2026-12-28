(function () {
    'use strict';

    var root = document.getElementById('examReport') || document.getElementById('gradeWork');
    var panel = document.getElementById('erPanel-grade') || document.getElementById('gradeWork');
    if (!window.Api || !root || !panel) {
        return;
    }
    var solo = root.id === 'gradeWork';

    // ---------- ค่าพื้นฐาน ----------
    var examId = root.dataset.exam;
    var me = String(root.dataset.user || '');
    var ACTIVE = ['assigned', 'in_progress', 'completed'];
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var tabBtn = document.getElementById('erTab-grade');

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

    function setAlert(id, text) {
        var box = $(id);
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function num(v) {
        var n = Number(v);
        return Math.round(n * 100) / 100 + '';
    }

    function when(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) + ' ' + m[4] + ':' + m[5] : '';
    }

    function empty(text, sub) {
        var box = $('grEmpty');
        box.textContent = '';
        if (!text) {
            return;
        }
        var e = el('div', 'ed-panel empty');
        e.appendChild(el('b', '', text));
        if (sub) {
            e.appendChild(el('span', 'muted', sub));
        }
        box.appendChild(e);
    }

    // ---------- ยังไม่มีคำตอบให้ตรวจ ----------
    function emptyNoQueue() {
        var box = $('grEmpty');
        box.textContent = '';
        var e = el('div', 'ed-panel empty gr-none');
        e.appendChild(el('b', '', 'ยังไม่มีคำตอบข้อเขียนให้ตรวจ'));
        e.appendChild(el('span', 'muted', 'คำตอบอัตนัย ตอบสั้น และจับคู่จะขึ้นที่นี่เมื่อนิสิตส่งข้อสอบแล้ว'));
        var a = el('a', 'btn btn--secondary', 'ดาวน์โหลดคำตอบข้อเขียน (Word)');
        a.href = Api.url('/reports/exams/' + encodeURIComponent(examId) + '/subjective-export');
        e.appendChild(a);
        box.appendChild(e);
    }

    // ---------- ตรวจครบแล้ว ----------
    function showDone() {
        cur = null;
        $('grWork').hidden = true;
        var mine = answers.filter(isMine);
        var box = $('grEmpty');
        box.textContent = '';
        var e = el('div', 'ed-panel empty gr-done');
        e.appendChild(el('span', 'gr-done__icon', '✓'));
        e.appendChild(el('b', '', mine.length ? 'ตรวจครบแล้ว ' + mine.length + ' คำตอบ' : 'ไม่มีคำตอบที่รอให้คุณตรวจแล้ว'));
        e.appendChild(el('span', 'muted', (mine.length ? 'งานตรวจที่มอบหมายให้คุณในชุดสอบนี้เสร็จทั้งหมดแล้ว' : 'คำตอบที่ยังไม่มอบหมายผู้ตรวจในชุดสอบนี้ตรวจหมดแล้ว') + ' · แก้คะแนนได้โดยเลือกคำตอบจากรายการด้านซ้าย'));
        var acts = el('div', 'gr-done__acts');
        var back = el('a', 'btn btn--ghost', '← กลับไปงานตรวจของฉัน');
        back.href = Api.url('/exams?view=grading');
        acts.appendChild(back);
        var next = el('a', 'btn btn--primary', 'กำลังหาชุดสอบถัดไป…');
        next.setAttribute('aria-disabled', 'true');
        acts.appendChild(next);
        e.appendChild(acts);
        box.appendChild(e);
        findNextExam().then(function (ex) {
            if (!ex) {
                next.remove();
                return;
            }
            next.removeAttribute('aria-disabled');
            next.textContent = 'ตรวจชุดถัดไป: ' + ex.title + ' ›';
            next.href = Api.url('/exams?view=grading&exam=' + encodeURIComponent(ex.id_exams));
        });
    }

    function findNextExam() {
        return Api.get('/exams').then(function (res) {
            var list = (res.ok ? res.data.exams || [] : []).filter(function (x) {
                return String(x.id_exams) !== String(examId) && x.status !== 'draft';
            });
            var i = 0;
            function step() {
                if (i >= list.length) {
                    return null;
                }
                var ex = list[i++];
                return Api.get('/exams/' + encodeURIComponent(ex.id_exams) + '/grading-assignments?grader_id=' + encodeURIComponent(me)).then(function (r) {
                    var left = (r.ok ? r.data.assignments || [] : []).some(function (ga) {
                        return (ga.status === 'assigned' || ga.status === 'in_progress') && ga.current_score === null;
                    });
                    return left ? ex : step();
                });
            }
            return step();
        });
    }

    // ---------- สถานะ ----------
    var answers = [];
    var questions = [];
    var qIndex = 0;
    var cur = null;
    var detail = null;
    var staff = [];

    var typeNames = { short_answer: 'ตอบสั้น', matching: 'จับคู่' };

    function isMine(a) {
        return !!a.ga && String(a.ga.grader_id) === me;
    }

    // ---------- สิทธิ์แก้คะแนน: ผู้ตรวจที่ได้รับมอบหมาย เจ้าของชุดสอบ ผู้ประสานรายวิชา ----------
    var lead = false;
    var orderOf = {};

    function canEdit(a) {
        return !!a && (lead || isMine(a));
    }

    function lockForm() {
        var ro = !!cur && !canEdit(cur);
        Array.prototype.forEach.call($('grForm').querySelectorAll('input, textarea, button'), function (n) {
            if (n.id !== 'grPrev') {
                n.disabled = ro;
            }
        });
        $('grAddCrit').hidden = ro;
        $('grSave').hidden = ro;
        $('grKeys').hidden = ro;
        $('grForm').querySelector('.qf-hint').hidden = ro;
        if (ro) {
            $('grReasonBox').hidden = true;
        }
        $('grReassign').hidden = !lead;
        var note = $('grLock');
        note.hidden = !ro;
        note.textContent = ro
            ? 'อ่านอย่างเดียว · ' + (cur.ga ? 'คำตอบนี้รับผิดชอบโดย ' + graderName(cur) : 'คำตอบนี้ยังไม่มอบหมายผู้ตรวจ') + ' · แก้คะแนนได้เฉพาะผู้ตรวจที่ได้รับมอบหมาย เจ้าของชุดสอบ และผู้ประสานรายวิชา'
            : '';
    }

    function loadRole() {
        return Api.get('/exams/' + encodeURIComponent(examId)).then(function (res) {
            if (!res.ok) {
                return null;
            }
            var x = res.data.exam || res.data;
            (res.data.questions || []).forEach(function (q) {
                orderOf[q.id_exam_questions] = Number(q.sort_order);
            });
            if (String(x.created_by) === me) {
                lead = true;
                return x;
            }
            return Promise.all((res.data.sections || []).map(function (s) {
                return Api.get('/sections/' + encodeURIComponent(s.sections_id) + '/staff');
            })).then(function (rs) {
                lead = rs.some(function (r) {
                    return r.ok && (r.data.staff || []).some(function (s) { return String(s.user_id) === me && s.staff_role === 'coordinator'; });
                });
                return x;
            });
        }).then(function (x) {
            if (cur) {
                lockForm();
                renderGrid(visible());
            }
            return x;
        });
    }

    function firstToOpen(list) {
        var wait = list.filter(function (a) { return stateOf(a) === 'wait'; });
        return wait.filter(canEdit)[0] || wait[0] || list[0] || null;
    }

    // ---------- คำตอบถัดไปที่ต้องตรวจ ----------
    function questionOf(a) {
        for (var i = 0; i < questions.length; i++) {
            if (questions[i].items.indexOf(a) !== -1) {
                return i;
            }
        }
        return qIndex;
    }

    function nextToGrade(was, onlyMine) {
        var here = questionOf(was);
        var order = questions.slice(here).concat(questions.slice(0, here)).reduce(function (all, q) { return all.concat(q.items); }, []);
        var at = order.indexOf(was);
        var items = questions[here].items;
        var rest = items.slice(at + 1).concat(items.slice(0, at), order.slice(items.length));
        return rest.filter(function (a) {
            return stateOf(a) !== 'done' && (isMine(a) || (!onlyMine && !a.ga && canEdit(a)));
        })[0] || null;
    }

    function graderName(a) {
        return a.ga ? a.ga.grader_name || 'ผู้ตรวจ' : 'ยังไม่มอบหมายผู้ตรวจ';
    }

    function stateOf(a) {
        if (a.score !== null || (a.ga && a.ga.status === 'completed')) {
            return 'done';
        }
        if (a.ga && a.ga.status === 'in_progress' && !isMine(a)) {
            return 'busy';
        }
        return 'wait';
    }

    function qLabel(i) {
        var q = questions[i];
        var no = orderOf[q.qid];
        return (no ? 'ข้อ ' + no : 'ข้อเขียน ' + (i + 1)) + (typeNames[q.type] ? ' (' + typeNames[q.type] + ')' : '') + ' · ' + num(q.max) + ' คะแนน';
    }

    function visible() {
        var q = questions[qIndex];
        if (!q) {
            return [];
        }
        return q.items.filter(function (a) { return !$('grMine').checked || isMine(a); });
    }

    // ---------- โหลดข้อมูล ----------
    function load(keepId) {
        var base = '/exams/' + encodeURIComponent(examId);
        return Promise.all([Api.get(base + '/essay-answers'), Api.get(base + '/grading-assignments'), role]).then(function (rs) {
            var res = rs[0];
            if (!res.ok) {
                $('grWork').hidden = true;
                empty('โหลดคำตอบข้อเขียนไม่สำเร็จ', res.error.message);
                return;
            }
            var gaOf = {};
            (rs[1].ok ? rs[1].data.assignments || [] : []).forEach(function (ga) {
                var k = ga.attempt_answer_id;
                if (ACTIVE.indexOf(ga.status) !== -1 && (!gaOf[k] || Number(ga.id_grading_assignments) > Number(gaOf[k].id_grading_assignments))) {
                    gaOf[k] = ga;
                }
            });
            var byAnswer = {};
            (res.data.answers || []).forEach(function (r) {
                var k = r.id_attempt_answers;
                if (!byAnswer[k]) {
                    byAnswer[k] = {
                        id: k,
                        ga: gaOf[k] || null,
                        text: r.answer_text,
                        score: r.score === null ? null : Number(r.score),
                        max: Number(r.max_score),
                        qid: r.exam_question_id,
                        question: r.question_text,
                        type: r.question_type
                    };
                }
            });
            answers = Object.keys(byAnswer).map(function (k) { return byAnswer[k]; }).sort(function (a, b) { return a.id - b.id; });
            var groups = {};
            questions = [];
            answers.forEach(function (a) {
                if (!groups[a.qid]) {
                    groups[a.qid] = { qid: a.qid, text: a.question || '', max: a.max, type: a.type, items: [] };
                    questions.push(groups[a.qid]);
                }
                groups[a.qid].items.push(a);
            });
            questions.sort(function (x, y) { return (orderOf[x.qid] || 0) - (orderOf[y.qid] || 0); });
            var waiting = answers.filter(function (a) { return stateOf(a) !== 'done'; }).length;
            if (tabBtn) {
                Array.prototype.forEach.call(tabBtn.querySelectorAll('.gr-badge'), function (b) { b.remove(); });
                tabBtn.removeAttribute('aria-label');
            }
            if (tabBtn && waiting) {
                tabBtn.appendChild(el('span', 'gr-badge', String(waiting)));
                tabBtn.setAttribute('aria-label', 'ตรวจข้อเขียน รอตรวจ ' + waiting + ' คำตอบ');
            }
            if (qIndex >= questions.length) {
                qIndex = 0;
            }
            renderSide();
            var list = visible();
            var next = keepId ? list.filter(function (a) { return String(a.id) === String(keepId); })[0] : null;
            open(next || firstToOpen(list));
        });
    }

    // ---------- แถบซ้าย ----------
    // ---------- อัปเดตสถานะเอง ไม่รีเซ็ตฟอร์มที่กำลังกรอก ----------
    var REFRESH_SEC = 10;
    var watcher = Api.gradingWatcher(examId);
    watcher.prime();

    function refreshQuiet() {
        var base = '/exams/' + encodeURIComponent(examId);
        Promise.all([Api.get(base + '/essay-answers'), Api.get(base + '/grading-assignments')]).then(function (rs) {
            if (!rs[0].ok) {
                return;
            }
            var gaOf = {};
            (rs[1].ok ? rs[1].data.assignments || [] : []).forEach(function (ga) {
                var k = ga.attempt_answer_id;
                if (ACTIVE.indexOf(ga.status) !== -1 && (!gaOf[k] || Number(ga.id_grading_assignments) > Number(gaOf[k].id_grading_assignments))) {
                    gaOf[k] = ga;
                }
            });
            var rows = {};
            (rs[0].data.answers || []).forEach(function (r) { rows[r.id_attempt_answers] = r; });
            var fresh = Object.keys(rows).some(function (k) { return !answers.some(function (a) { return String(a.id) === String(k); }); });
            if (fresh && !cur) {
                load();
                return;
            }
            answers.forEach(function (a) {
                var r = rows[a.id];
                if (!r) {
                    return;
                }
                var score = r.score === null ? null : Number(r.score);
                if (a === cur && score !== null && a.score === null && a.notified !== score) {
                    a.notified = score;
                    var by = gaOf[a.id] && String(gaOf[a.id].grader_id) !== me ? gaOf[a.id].grader_name : 'ผู้ตรวจคนอื่น';
                    UI.toast(by + ' เพิ่งบันทึกคะแนนคำตอบนี้ ' + num(score) + ' / ' + num(a.max) + ' คะแนน', 'info');
                }
                if (a !== cur) {
                    a.score = score;
                }
                a.ga = gaOf[a.id] || null;
            });
            renderSide();
            if (cur) {
                renderGrid(visible());
                $('grWho').textContent = (cur.ga ? 'ผู้ตรวจ: ' : '') + graderName(cur) + ' · ซ่อนชื่อนิสิตระหว่างตรวจ';
            }
        });
    }

    window.setInterval(function () {
        if (!document.hidden && !panel.hidden && !$('grModal').classList.contains('is-open')) {
            watcher.check().then(function (hasChange) {
                if (hasChange) {
                    refreshQuiet();
                }
            });
        }
    }, REFRESH_SEC * 1000);

    function renderHeadProgress() {
        if (!solo) {
            return;
        }
        var mine = answers.filter(isMine);
        var done = mine.filter(function (a) { return stateOf(a) === 'done'; }).length;
        var pct = mine.length ? Math.round(done / mine.length * 100) : 0;
        $('gwProg').hidden = !mine.length;
        $('gwDone').textContent = done;
        $('gwAll').textContent = mine.length;
        $('gwBar').style.width = pct + '%';
        $('gwBarBox').setAttribute('aria-valuenow', String(pct));
        $('gwProg').classList.toggle('is-done', mine.length > 0 && done === mine.length);
    }

    function renderSide() {
        renderHeadProgress();
        var box = $('grQs');
        box.textContent = '';
        if (!questions.length) {
            box.appendChild(el('p', 'muted', 'ยังไม่มีคำตอบข้อเขียน'));
        }
        questions.forEach(function (q, i) {
            var done = q.items.filter(function (a) { return stateOf(a) === 'done'; }).length;
            var b = el('button', 'gr-q' + (i === qIndex ? ' is-on' : ''));
            b.type = 'button';
            b.dataset.q = i;
            b.setAttribute('aria-pressed', String(i === qIndex));
            b.appendChild(el('b', '', qLabel(i)));
            b.appendChild(el('span', 'muted', q.text.length > 60 ? q.text.slice(0, 58) + '…' : q.text));
            b.appendChild(el('small', '', 'ตรวจแล้ว ' + done + ' / ' + q.items.length));
            var bar = el('span', 'rc-meter');
            var fill = el('span', 'rc-meter__fill');
            fill.style.width = (q.items.length ? 100 * done / q.items.length : 0) + '%';
            bar.appendChild(fill);
            b.appendChild(bar);
            box.appendChild(b);
        });
        var gl = $('grGraders');
        gl.textContent = '';
        var q = questions[qIndex];
        var per = {};
        (q ? q.items : []).forEach(function (a) {
            var k = graderName(a);
            per[k] = per[k] || { n: 0, done: 0 };
            per[k].n++;
            if (stateOf(a) === 'done') {
                per[k].done++;
            }
        });
        Object.keys(per).forEach(function (k) {
            var li = el('li');
            li.appendChild(el('span', '', k));
            li.appendChild(el('span', 'muted', per[k].done + ' / ' + per[k].n));
            gl.appendChild(li);
        });
        if (!gl.children.length) {
            gl.appendChild(el('li', 'muted', '—'));
        }
        $('grWord').href = Api.url('/reports/exams/' + encodeURIComponent(examId) + '/subjective-export');
    }

    // ---------- กันคะแนนที่ยังไม่บันทึกหาย ----------
    var dirty = false;

    function leaveOk() {
        if (!dirty) {
            return Promise.resolve(true);
        }
        return UI.ask('คะแนนที่กรอกไว้ของคำตอบนี้ยังไม่ได้บันทึก\nต้องการทิ้งคะแนนนี้แล้วไปต่อหรือไม่?').then(function (yes) {
            if (yes) {
                dirty = false;
            }
            return yes;
        });
    }

    // ---------- เริ่มตรวจเมื่อกรอกคะแนน ----------
    var starting = Promise.resolve();

    function touch() {
        if (!cur) {
            return;
        }
        dirty = true;
        var a = cur;
        if (a.starting || a.score !== null || !isMine(a) || a.ga.status !== 'assigned') {
            return;
        }
        a.starting = true;
        starting = Api.post('/grading-assignments/' + encodeURIComponent(a.ga.id_grading_assignments) + '/status', { status: 'in_progress' }, { quiet: true }).then(function (r) {
            a.starting = false;
            if (r.ok) {
                a.ga.status = 'in_progress';
            }
        });
    }

    $('grForm').addEventListener('input', touch);

    window.addEventListener('beforeunload', function (e) {
        if (dirty) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    $('grQs').addEventListener('click', function (e) {
        var b = e.target.closest('[data-q]');
        if (!b) {
            return;
        }
        leaveOk().then(function (go) {
            if (!go) {
                return;
            }
            qIndex = Number(b.dataset.q);
            renderSide();
            open(firstToOpen(visible()));
        });
    });

    $('grMine').addEventListener('change', function () {
        var box = this;
        leaveOk().then(function (go) {
            if (!go) {
                box.checked = !box.checked;
                return;
            }
            open(firstToOpen(visible()));
        });
    });

    // ---------- เปิดคำตอบ ----------
    function open(a) {
        cur = a;
        dirty = false;
        setAlert('grError', '');
        if (!a) {
            $('grWork').hidden = true;
            if (!answers.length) {
                emptyNoQueue();
            } else {
                empty('ไม่มีคำตอบที่มอบหมายให้คุณในข้อนี้', solo ? 'เลือกข้ออื่นจากรายการด้านซ้ายเพื่อตรวจต่อ' : 'เอาเครื่องหมายออกจาก "เฉพาะงานที่มอบหมายให้ฉัน" เพื่อดูทั้งหมด');
            }
            return;
        }
        empty('');
        $('grWork').hidden = false;
        var q = questions[qIndex];
        var list = visible();
        $('grQHead').textContent = qLabel(qIndex);
        $('grStem').textContent = q.text;
        renderGrid(list);
        $('grCur').textContent = 'คำตอบที่ ' + (list.indexOf(a) + 1) + ' จาก ' + list.length;
        $('grWho').textContent = (a.ga ? 'ผู้ตรวจ: ' : '') + graderName(a) + ' · ซ่อนชื่อนิสิตระหว่างตรวจ';
        $('grReassign').textContent = a.ga ? 'เปลี่ยนผู้ตรวจ' : 'มอบหมายผู้ตรวจ';
        lockForm();
        $('grAnswer').textContent = a.text && String(a.text).trim() ? a.text : '(ไม่ได้ตอบ)';
        $('grAnswer').classList.toggle('muted', !(a.text && String(a.text).trim()));
        $('grPrev').disabled = list.indexOf(a) <= 0;
        $('grCrit').textContent = '';
        $('grSum').textContent = '…';
        Api.get('/attempt-answers/' + encodeURIComponent(a.id) + '/grading').then(function (res) {
            if (cur !== a) {
                return;
            }
            detail = res.ok ? res.data : null;
            a.seen = detail ? (detail.score_versions || []).length : 0;
            var crit = detail && detail.rubric_details && detail.rubric_details.length
                ? detail.rubric_details.map(function (r) { return { name: r.criterion_name, max: Number(r.max_score), score: Number(r.score_given), comments: r.comments || '' }; })
                : a.score !== null
                    ? [{ name: 'คะแนนรวม', max: a.max, score: Number(a.score), comments: '' }]
                    : savedCriteria(q.text, a.max);
            renderCrit(crit);
            lockForm();
            $('grComment').value = crit[0] && crit[0].comments ? crit[0].comments : '';
            var scored = a.score !== null;
            $('grReasonBox').hidden = !scored || !canEdit(a);
            $('grReason').value = '';
            $('grReasonError').hidden = true;
            $('grReason').removeAttribute('aria-invalid');
            $('grSave').textContent = scored ? 'บันทึกการแก้คะแนน ›' : 'บันทึก แล้วไปคำตอบถัดไป ›';
            renderHistory(detail ? detail.score_versions || [] : []);
        });
    }

    function renderGrid(list) {
        var box = $('grGrid');
        box.textContent = '';
        var count = { done: 0, busy: 0, wait: 0 };
        var mine = 0;
        list.forEach(function (a, i) {
            var st = stateOf(a);
            count[st]++;
            var own = isMine(a);
            if (own) {
                mine++;
            }
            var b = el('button', 'gr-cell gr-cell--' + st + (own ? ' gr-cell--mine' : '') + (a === cur ? ' is-on' : ''));
            b.type = 'button';
            b.dataset.answer = a.id;
            var tip = 'คำตอบที่ ' + (i + 1) + ' · ' + (st === 'done' ? 'ตรวจแล้ว ได้ ' + num(a.score) + ' จาก ' + num(a.max) + ' คะแนน' + (a.ga ? ' โดย ' + graderName(a) : '') : st === 'busy' ? graderName(a) + ' กำลังตรวจ' : 'รอตรวจ') + (own ? ' · งานของฉัน' : '');
            b.title = tip;
            b.setAttribute('aria-label', tip);
            if (a === cur) {
                b.setAttribute('aria-current', 'true');
            }
            b.appendChild(el('span', 'gr-cell__no', '#' + (i + 1)));
            var s = el('span', 'gr-cell__st');
            if (st === 'done') {
                s.appendChild(el('b', '', num(a.score)));
                s.appendChild(el('small', '', '/' + num(a.max)));
            } else {
                s.textContent = st === 'busy' ? 'กำลังตรวจ' : 'รอตรวจ';
            }
            b.appendChild(s);
            box.appendChild(b);
        });
        var total = list.length;
        $('grCount').textContent = total ? '· ' + total + ' คำตอบ' : '';
        var lg = $('grLegend');
        lg.textContent = '';
        [['done', 'ตรวจแล้ว'], ['busy', 'คนอื่นกำลังตรวจ'], ['wait', 'รอตรวจ']].forEach(function (k) {
            var li = el('li', 'gr-legend__item' + (count[k[0]] ? '' : ' is-zero'));
            li.appendChild(el('i', 'gr-dot gr-dot--' + k[0]));
            li.appendChild(document.createTextNode(k[1] + ' '));
            li.appendChild(el('b', '', String(count[k[0]])));
            lg.appendChild(li);
        });
        if (mine) {
            var li = el('li', 'gr-legend__item');
            li.appendChild(el('i', 'gr-dot gr-dot--mine'));
            li.appendChild(document.createTextNode('งานของฉัน '));
            li.appendChild(el('b', '', String(mine)));
            lg.appendChild(li);
        }
        var bar = $('grBar');
        bar.hidden = !total;
        bar.querySelector('.gr-bar__done').style.width = total ? count.done / total * 100 + '%' : '0';
        bar.querySelector('.gr-bar__busy').style.width = total ? count.busy / total * 100 + '%' : '0';
    }

    $('grGrid').addEventListener('click', function (e) {
        var b = e.target.closest('[data-answer]');
        if (!b || (cur && String(cur.id) === b.dataset.answer)) {
            return;
        }
        leaveOk().then(function (go) {
            if (go) {
                open(answers.filter(function (a) { return String(a.id) === b.dataset.answer; })[0]);
            }
        });
    });

    // ---------- เกณฑ์คะแนน ----------
    function criteriaKey(text) {
        return 'grCrit:' + examId + ':' + text.slice(0, 80);
    }

    function savedCriteria(text, max) {
        try {
            var v = JSON.parse(window.localStorage.getItem(criteriaKey(text)) || 'null');
            if (Array.isArray(v) && v.length) {
                return v.map(function (c) { return { name: c.name, max: c.max, score: null, comments: '' }; });
            }
        } catch (e) { /* ไม่มีที่เก็บ */ }
        return [{ name: 'คะแนนรวม', max: max, score: null, comments: '' }];
    }

    function renderCrit(list) {
        var box = $('grCrit');
        box.textContent = '';
        list.forEach(function (c, i) {
            var row = el('div', 'gr-crit__row');
            var top = el('div', 'gr-crit__top');
            top.appendChild(el('span', 'gr-crit__no', String(i + 1)));
            var name = el('input', 'input gr-crit__input');
            name.value = c.name;
            name.maxLength = 155;
            name.placeholder = 'ชื่อเกณฑ์ เช่น ความถูกต้องของเนื้อหา';
            name.dataset.f = 'name';
            name.setAttribute('aria-label', 'ชื่อเกณฑ์ที่ ' + (i + 1));
            top.appendChild(name);
            var del = el('button', 'gr-del');
            del.type = 'button';
            del.dataset.del = i;
            del.title = 'ลบเกณฑ์';
            del.setAttribute('aria-label', 'ลบเกณฑ์ที่ ' + (i + 1));
            del.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
            del.hidden = list.length === 1;
            top.appendChild(del);
            row.appendChild(top);

            var bottom = el('div', 'gr-crit__bottom');
            var pts = el('div', 'gr-pts');
            var score = el('input', 'input gr-num gr-num--score');
            score.type = 'number';
            score.min = '0';
            score.step = '0.5';
            score.inputMode = 'decimal';
            score.value = c.score === null ? '' : c.score;
            score.dataset.f = 'score';
            score.setAttribute('aria-label', 'คะแนนที่ให้ เกณฑ์ที่ ' + (i + 1));
            var max = el('input', 'input gr-num gr-num--max');
            max.type = 'number';
            max.min = '0';
            max.step = '0.5';
            max.inputMode = 'decimal';
            max.value = c.max;
            max.dataset.f = 'max';
            max.setAttribute('aria-label', 'คะแนนเต็ม เกณฑ์ที่ ' + (i + 1));
            pts.appendChild(el('span', 'gr-pts__label', 'ให้'));
            pts.appendChild(score);
            pts.appendChild(el('span', 'gr-pts__sep', '/'));
            pts.appendChild(el('span', 'gr-pts__label', 'เต็ม'));
            pts.appendChild(max);
            pts.appendChild(el('span', 'gr-pts__label', 'คะแนน'));
            bottom.appendChild(pts);
            var quick = el('div', 'gr-seg');
            quick.setAttribute('role', 'group');
            quick.setAttribute('aria-label', 'ให้คะแนนเร็ว เกณฑ์ที่ ' + (i + 1));
            [[0, '0'], [0.5, 'ครึ่ง'], [1, 'เต็ม']].forEach(function (q) {
                var btn = el('button', 'gr-seg__btn', q[1]);
                btn.type = 'button';
                btn.dataset.frac = q[0];
                btn.setAttribute('aria-pressed', 'false');
                quick.appendChild(btn);
            });
            bottom.appendChild(quick);
            row.appendChild(bottom);
            box.appendChild(row);
        });
        updateSum();
    }

    function readCrit() {
        return Array.prototype.map.call($('grCrit').querySelectorAll('.gr-crit__row'), function (row) {
            var v = function (f) { return row.querySelector('[data-f="' + f + '"]').value; };
            return { name: v('name').trim(), max: v('max') === '' ? NaN : Number(v('max')), score: v('score') === '' ? null : Number(v('score')), row: row };
        });
    }

    function updateSum() {
        var list = readCrit();
        var sum = list.reduce(function (s, c) { return s + (c.score || 0); }, 0);
        var max = list.reduce(function (s, c) { return s + (isNaN(c.max) ? 0 : c.max); }, 0);
        $('grSum').textContent = num(sum) + ' / ' + num(cur ? cur.max : max);
        $('grSum').classList.toggle('is-bad', !!cur && sum > cur.max);
        list.forEach(function (c) {
            Array.prototype.forEach.call(c.row.querySelectorAll('[data-frac]'), function (b) {
                var on = c.score !== null && !isNaN(c.max) && Math.abs(c.score - Math.round(c.max * Number(b.dataset.frac) * 2) / 2) < 0.001;
                b.classList.toggle('is-on', on);
                b.setAttribute('aria-pressed', String(on));
            });
        });
    }

    $('grCrit').addEventListener('input', updateSum);
    $('grCrit').addEventListener('click', function (e) {
        var q = e.target.closest('[data-frac]');
        if (q) {
            touch();
            var row = q.closest('.gr-crit__row');
            var max = Number(row.querySelector('[data-f="max"]').value) || 0;
            row.querySelector('[data-f="score"]').value = Math.round(max * Number(q.dataset.frac) * 2) / 2;
            updateSum();
            return;
        }
        var d = e.target.closest('[data-del]');
        if (d) {
            touch();
            var list = readCrit().map(function (c) { return { name: c.name, max: c.max, score: c.score }; });
            list.splice(Number(d.dataset.del), 1);
            renderCrit(list);
        }
    });

    $('grAddCrit').addEventListener('click', function () {
        touch();
        var list = readCrit().map(function (c) { return { name: c.name, max: c.max, score: c.score }; });
        list.push({ name: '', max: 1, score: null });
        renderCrit(list);
        var inputs = $('grCrit').querySelectorAll('[data-f="name"]');
        inputs[inputs.length - 1].focus();
    });

    // ---------- บันทึก ----------
    $('grForm').addEventListener('submit', function (e) {
        e.preventDefault();
        if (!cur || !canEdit(cur)) {
            return;
        }
        setAlert('grError', '');
        var list = readCrit();
        var bad = list.filter(function (c) { return !c.name || isNaN(c.max) || c.max < 0 || c.score === null || c.score < 0 || c.score > c.max; })[0];
        if (bad) {
            setAlert('grError', !bad.name ? 'กรอกชื่อเกณฑ์ให้ครบ' : bad.score === null ? 'ให้คะแนนทุกเกณฑ์ก่อนบันทึก' : 'คะแนนแต่ละเกณฑ์ต้องอยู่ระหว่าง 0 ถึงคะแนนเต็มของเกณฑ์');
            var f = bad.row.querySelector(!bad.name ? '[data-f="name"]' : '[data-f="score"]');
            f.focus();
            return;
        }
        var names = list.map(function (c) { return c.name.toLowerCase(); });
        if (names.some(function (n, i) { return names.indexOf(n) !== i; })) {
            setAlert('grError', 'ชื่อเกณฑ์ซ้ำกัน');
            return;
        }
        var sum = list.reduce(function (s, c) { return s + c.score; }, 0);
        if (sum > cur.max + 0.001) {
            setAlert('grError', 'คะแนนรวม ' + num(sum) + ' เกินคะแนนเต็มของข้อ (' + num(cur.max) + ')');
            return;
        }
        var btn = $('grSave');
        btn.disabled = true;
        checkFresh(cur).then(function (go) {
            btn.disabled = false;
            if (go) {
                saveScores(list, sum);
            }
        });
    });

    // ---------- กันบันทึกทับคะแนนของผู้ตรวจคนอื่น ----------
    function checkFresh(a) {
        return Api.get('/attempt-answers/' + encodeURIComponent(a.id) + '/grading').then(function (res) {
            if (cur !== a) {
                return false;
            }
            if (!res.ok) {
                setAlert('grError', 'ยังไม่ได้บันทึกคะแนน · ' + res.error.message);
                return false;
            }
            var vs = res.data.score_versions || [];
            if (vs.length <= (a.seen || 0)) {
                return true;
            }
            var last = vs[0];
            var now = res.data.answer ? res.data.answer.score : last.new_score;
            a.seen = vs.length;
            return UI.ask('ระหว่างที่คุณตรวจ ' + (last.graded_by_name || 'ผู้ตรวจคนอื่น') + ' บันทึกคะแนนคำตอบนี้แล้ว ' + num(now) + ' / ' + num(a.max) + ' คะแนน (' + when(last.created_at) + ')\nต้องการบันทึกคะแนนของคุณทับหรือไม่?').then(function (yes) {
                if (!yes) {
                    load(a.id);
                    return false;
                }
                if (a.score === null) {
                    a.score = Number(now);
                    $('grReasonBox').hidden = false;
                    $('grSave').textContent = 'บันทึกการแก้คะแนน ›';
                }
                if (!$('grReason').value.trim()) {
                    $('grReasonError').textContent = 'ระบุเหตุผลที่บันทึกทับคะแนนของ ' + (last.graded_by_name || 'ผู้ตรวจคนอื่น');
                    $('grReasonError').hidden = false;
                    $('grReason').setAttribute('aria-invalid', 'true');
                    $('grReason').focus();
                    return false;
                }
                return true;
            });
        });
    }

    function saveScores(list, sum) {
        var reason = $('grReason').value.trim();
        if (cur.score !== null && !reason) {
            $('grReasonError').textContent = 'ระบุเหตุผลทุกครั้งที่แก้คะแนน';
            $('grReasonError').hidden = false;
            $('grReason').setAttribute('aria-invalid', 'true');
            $('grReason').focus();
            return;
        }
        $('grReasonError').hidden = true;
        $('grReason').removeAttribute('aria-invalid');
        var comment = $('grComment').value.trim();
        var body = {
            criteria: list.map(function (c, i) { return { criterion_name: c.name, max_score: c.max, score_given: c.score, comments: i === 0 && comment ? comment : null }; }),
            reason: reason || null,
            mark_completed: true
        };
        var mine = isMine(cur);
        if (mine) {
            body.grading_assignment_id = Number(cur.ga.id_grading_assignments);
        }
        try {
            window.localStorage.setItem(criteriaKey(questions[qIndex].text), JSON.stringify(list.map(function (c) { return { name: c.name, max: c.max }; })));
        } catch (err) { /* ไม่มีที่เก็บ */ }
        var btn = $('grSave');
        btn.disabled = true;
        var was = cur;
        starting.then(function () {
            return Api.post('/attempt-answers/' + encodeURIComponent(was.id) + '/rubric-grade', body);
        }).then(function (res) {
            btn.disabled = false;
            if (!res.ok) {
                setAlert('grError', res.error.message);
                return;
            }
            dirty = false;
            try {
                Object.keys(window.sessionStorage).forEach(function (k) {
                    if (k.indexOf('topBell:') === 0) {
                        window.sessionStorage.removeItem(k);
                    }
                });
            } catch (err) { /* ไม่มีที่เก็บ */ }
            UI.toast('บันทึกคะแนน ' + num(sum) + ' / ' + num(was.max) + ' แล้ว' + (mine || !was.ga ? '' : ' (ตรวจแทนผู้ตรวจที่ได้รับมอบหมาย)'));
            var list2 = visible();
            var after = list2.slice(list2.indexOf(was) + 1).filter(function (a) { return stateOf(a) === 'wait'; })[0];
            var first = was.score === null;
            var next = first ? nextToGrade(was, mine || $('grMine').checked) : null;
            if (solo && first && !next) {
                load(was.id).then(showDone);
                return;
            }
            if (next) {
                qIndex = questionOf(next);
            }
            load(next ? next.id : first && after ? after.id : was.id);
        });
    }

    $('grPrev').addEventListener('click', function () {
        var list = visible();
        var i = list.indexOf(cur);
        if (i > 0) {
            leaveOk().then(function (go) {
                if (go) {
                    open(list[i - 1]);
                }
            });
        }
    });

    // ---------- ทางลัดคีย์บอร์ด ----------
    function step(dir) {
        var list = visible();
        var i = list.indexOf(cur);
        var next = list[i + dir];
        if (!next) {
            return;
        }
        leaveOk().then(function (go) {
            if (go) {
                open(next);
                var cell = $('grGrid').querySelector('[aria-current="true"]');
                if (cell) {
                    cell.focus();
                }
            }
        });
    }

    if (/Mac/i.test(navigator.platform || '')) {
        var ctrlKey = $('grKeys').querySelector('kbd');
        ctrlKey.textContent = '⌘';
    }

    document.addEventListener('keydown', function (e) {
        if (!cur || panel.hidden || $('grWork').hidden || document.querySelector('.modal.is-open')) {
            return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            if (!$('grSave').disabled && !$('grSave').hidden) {
                $('grSave').click();
            }
            return;
        }
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) {
            return;
        }
        var t = e.target;
        if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) {
            return;
        }
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            step(1);
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            step(-1);
        }
    });

    function renderHistory(list) {
        var box = $('grHist');
        box.textContent = '';
        $('grHistBox').hidden = !list.length;
        list.slice().reverse().forEach(function (v) {
            var li = el('li');
            var t = el('div');
            t.appendChild(el('b', 'block', (v.old_score === null ? '—' : num(v.old_score)) + ' → ' + num(v.new_score) + ' คะแนน'));
            t.appendChild(el('small', 'muted', when(v.created_at) + ' · ' + (v.graded_by_name || '') + (v.reason ? ' · ' + v.reason : '')));
            li.appendChild(t);
            box.appendChild(li);
        });
    }

    // ---------- เปลี่ยนผู้ตรวจ ----------
    var modal = $('grModal');
    var lastTrigger = null;

    function closeModal() {
        modal.classList.remove('is-open');
        document.body.classList.remove('modal-open');
        if (lastTrigger) {
            lastTrigger.focus();
        }
    }

    $('grReassign').addEventListener('click', function () {
        if (!cur) {
            return;
        }
        lastTrigger = this;
        setAlert('grModalError', '');
        $('grModalTitle').textContent = cur.ga ? 'เปลี่ยนผู้ตรวจ' : 'มอบหมายผู้ตรวจ';
        modal.querySelector('.modal__head p').textContent = cur.ga
            ? 'คำตอบนี้จะย้ายไปให้ผู้ตรวจที่เลือก · ผู้ตรวจเดิมจะไม่เห็นงานนี้อีก'
            : 'คำตอบนี้จะขึ้นในหน้า "งานตรวจของฉัน" ของผู้ตรวจที่เลือก';
        var sel = $('grGrader');
        sel.textContent = '';
        var fill = function () {
            sel.textContent = '';
            staff.filter(function (s) { return !cur.ga || String(s.user_id) !== String(cur.ga.grader_id); }).forEach(function (s) {
                var o = el('option', '', s.display_name);
                o.value = s.user_id;
                sel.appendChild(o);
            });
            if (!sel.options.length) {
                var o = el('option', '', 'ไม่มีอาจารย์คนอื่นในกลุ่มเรียนของชุดสอบนี้');
                o.value = '';
                sel.appendChild(o);
            }
        };
        if (staff.length) {
            fill();
        } else {
            Api.get('/exams/' + encodeURIComponent(examId)).then(function (r) {
                var secs = r.ok ? r.data.sections || [] : [];
                return Promise.all(secs.map(function (s) { return Api.get('/sections/' + encodeURIComponent(s.sections_id) + '/staff'); }));
            }).then(function (rs) {
                var seen = {};
                (rs || []).forEach(function (r) {
                    (r.ok ? r.data.staff || [] : []).forEach(function (s) {
                        if (!seen[s.user_id]) {
                            seen[s.user_id] = true;
                            staff.push(s);
                        }
                    });
                });
                fill();
            });
        }
        modal.classList.add('is-open');
        document.body.classList.add('modal-open');
        sel.focus();
    });

    modal.addEventListener('click', function (e) {
        if (e.target === modal || e.target.closest('[data-modal-close]')) {
            closeModal();
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && modal.classList.contains('is-open')) {
            closeModal();
        }
    });

    $('grModalForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var gid = $('grGrader').value;
        if (!gid) {
            setAlert('grModalError', 'เลือกผู้ตรวจ');
            return;
        }
        var old = cur;
        Api.post('/exams/' + encodeURIComponent(examId) + '/grading-assignments', { attempt_answer_id: Number(old.id), grader_id: Number(gid) }).then(function (res) {
            if (!res.ok) {
                setAlert('grModalError', res.error.message);
                return null;
            }
            if (!old.ga) {
                return res;
            }
            return Api.post('/grading-assignments/' + encodeURIComponent(old.ga.id_grading_assignments) + '/status', { status: 'reassigned', note: 'เปลี่ยนผู้ตรวจ' });
        }).then(function (r) {
            if (!r) {
                return;
            }
            closeModal();
            UI.toast(old.ga ? 'เปลี่ยนผู้ตรวจแล้ว' : 'มอบหมายผู้ตรวจแล้ว');
            load(old.id);
        });
    });

    // ---------- เริ่มต้น: มาจากหน้างานตรวจของฉัน ----------
    if (new URLSearchParams(window.location.search).get('mine') === '1') {
        $('grMine').checked = true;
    }
    var role = loadRole();
    if (solo) {
        role.then(function (x) {
            if (!x || !x.title) {
                return;
            }
            $('gwTitle').textContent = x.title;
            $('gwCrumb').textContent = x.title;
            var kinds = { quiz: 'สอบย่อย', midterm: 'สอบกลางภาค', final: 'สอบปลายภาค', pre_post: 'สอบก่อน/หลังเรียน' };
            if (x.kind) {
                var pill = $('gwKind');
                pill.className = 'qb-pill ex-kind--' + x.kind;
                pill.textContent = kinds[x.kind] || x.kind;
            }
            document.title = 'ตรวจข้อเขียน ' + x.title + document.title.replace(/^[^·]*/, ' ');
        });
    }
    load();
})();
