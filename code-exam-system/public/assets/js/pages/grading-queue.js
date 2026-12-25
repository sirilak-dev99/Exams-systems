(function () {
    'use strict';

    var root = document.getElementById('gradingQueue');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var ACTIVE = ['assigned', 'in_progress', 'completed'];
    var POOL = 4;
    var LATE_DAYS = 7;
    var AUTO_NOTES = ['สร้างอัตโนมัติ', 'มอบหมายอัตโนมัติ'];
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var kindLabels = { quiz: 'สอบย่อย', midterm: 'สอบกลางภาค', final: 'สอบปลายภาค', pre_post: 'สอบก่อน/หลังเรียน' };
    var stateLabels = { wait: 'รอตรวจ', doing: 'กำลังตรวจ', done: 'ตรวจแล้ว' };
    var statusBadge = { wait: ['รอตรวจ', 'badge--closed'], doing: ['กำลังตรวจ', 'ex-status--live'], done: ['ตรวจครบแล้ว', 'badge--published'] };
    var typeLabels = { essay: 'อัตนัย', short_answer: 'ตอบสั้น', matching: 'จับคู่', multiple_choice: 'ปรนัย', true_false: 'ถูก/ผิด' };
    var groups = [];
    var courses = {};
    var open = {};

    var kpis = Array.prototype.slice.call(root.querySelectorAll('[data-gq-status]'));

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

    function when(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) : '';
    }

    function toDate(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
    }

    function daysSince(v) {
        var d = toDate(v);
        if (!d) {
            return null;
        }
        var start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        var now = new Date();
        var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        return Math.max(0, Math.round((today - start) / 86400000));
    }

    function plain(text) {
        return String(text || '').replace(/\s+/g, ' ').trim();
    }

    function stateOf(ga) {
        if (ga.status === 'completed' || ga.current_score !== null) {
            return 'done';
        }
        return ga.status === 'in_progress' ? 'doing' : 'wait';
    }

    function emptyRows(title, sub) {
        var body = $('gqRows');
        body.textContent = '';
        var tr = el('tr');
        var td = el('td');
        td.colSpan = 6;
        var box = el('div', 'empty');
        box.appendChild(el('b', '', title));
        if (sub) {
            box.appendChild(el('span', 'muted', sub));
        }
        td.appendChild(box);
        tr.appendChild(td);
        body.appendChild(tr);
    }

    function setAlert(text) {
        $('gqError').querySelector('b').textContent = text || '';
        $('gqError').hidden = !text;
    }

    var icons = {
        eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
        pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
        chev: '<path d="m6 9 6 6 6-6"/>'
    };

    function svg(name, size) {
        var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        s.setAttribute('width', String(size || 20));
        s.setAttribute('height', String(size || 20));
        s.setAttribute('viewBox', '0 0 24 24');
        s.setAttribute('fill', 'none');
        s.setAttribute('stroke', 'currentColor');
        s.setAttribute('stroke-width', '2');
        s.setAttribute('stroke-linecap', 'round');
        s.setAttribute('stroke-linejoin', 'round');
        s.setAttribute('aria-hidden', 'true');
        s.innerHTML = icons[name];
        return s;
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

    // ---------- โหลดทีละไม่กี่ชุดสอบ ----------
    function eachLimited(list, fn) {
        var i = 0;
        function next() {
            if (i >= list.length) {
                return Promise.resolve();
            }
            var item = list[i++];
            return fn(item).then(next);
        }
        var runners = [];
        for (var k = 0; k < Math.min(POOL, list.length); k++) {
            runners.push(next());
        }
        return Promise.all(runners);
    }

    function load() {
        Promise.all([Api.get('/exams'), Api.get('/courses')]).then(function (rs) {
            var res = rs[0];
            if (!res.ok) {
                emptyRows('โหลดงานตรวจไม่สำเร็จ');
                setAlert(res.error.message || 'โหลดรายการชุดสอบไม่สำเร็จ');
                return;
            }
            (rs[1].ok ? rs[1].data.courses || [] : []).forEach(function (c) { courses[c.id_courses] = c; });
            var exams = (res.data.exams || []).filter(function (x) { return x.status !== 'draft'; });
            var done = 0;
            $('gqProgress').textContent = 'กำลังค้นหางานจาก ' + exams.length + ' ชุดสอบ…';
            return eachLimited(exams, function (x) {
                return Api.get('/exams/' + encodeURIComponent(x.id_exams) + '/grading-assignments?grader_id=self').then(function (r) {
                    done++;
                    $('gqProgress').textContent = 'กำลังค้นหางาน ' + done + '/' + exams.length + ' ชุดสอบ…';
                    var list = r.ok ? (r.data.assignments || []).filter(function (ga) {
                        return ACTIVE.indexOf(ga.status) !== -1 && String(ga.exams_id) === String(x.id_exams);
                    }) : [];
                    if (list.length) {
                        groups.push(build(x, list));
                    }
                });
            }).then(function () {
                fillCourses();
                var pending = groups.some(function (g) { return g.counts.wait; });
                if (!pending && groups.length && $('gqStatus').value === 'wait') {
                    $('gqStatus').value = '';
                }
                groups.sort(function (a, b) {
                    var la = a.counts.wait + a.counts.doing;
                    var lb = b.counts.wait + b.counts.doing;
                    if (!la !== !lb) {
                        return la ? -1 : 1;
                    }
                    if (la) {
                        return String(a.oldest).localeCompare(String(b.oldest));
                    }
                    return String(b.finished).localeCompare(String(a.finished));
                });
                render();
            });
        });
    }

    // ---------- งานที่ยังไม่มีผู้ตรวจ ----------
    function loadFree() {
        return Api.get('/me/grading-summary').then(function (res) {
            var list = (res.ok ? res.data.exams || [] : []).filter(function (x) {
                return Number(x.pending_answers_count) > Number(x.assigned_to_me_count);
            });
            var found = [];
            return eachLimited(list, function (x) {
                var base = '/exams/' + encodeURIComponent(x.id_exams);
                return Promise.all([Api.get(base + '/essay-answers'), Api.get(base + '/grading-assignments')]).then(function (rs) {
                    if (!rs[0].ok || !rs[1].ok) {
                        return;
                    }
                    var taken = {};
                    (rs[1].data.assignments || []).forEach(function (ga) {
                        if (ACTIVE.indexOf(ga.status) !== -1) {
                            taken[ga.attempt_answer_id] = true;
                        }
                    });
                    var free = {};
                    (rs[0].data.answers || []).forEach(function (a) {
                        if (a.score === null && !taken[a.id_attempt_answers]) {
                            free[a.id_attempt_answers] = true;
                        }
                    });
                    var n = Object.keys(free).length;
                    if (n) {
                        found.push({ exam: x, n: n });
                    }
                });
            }).then(function () { renderFree(found); });
        });
    }

    function renderFree(found) {
        var box = $('gqFree');
        box.hidden = !found.length;
        if (!found.length) {
            return;
        }
        found.sort(function (a, b) { return b.n - a.n; });
        var total = found.reduce(function (s, f) { return s + f.n; }, 0);
        $('gqFreeTitle').textContent = 'มี ' + total + ' คำตอบยังไม่มีผู้ตรวจ';
        var ul = $('gqFreeList');
        ul.textContent = '';
        found.slice(0, 3).forEach(function (f) {
            var li = el('li');
            li.appendChild(el('span', '', f.exam.course_code + ' · ' + f.exam.exam_title + ' (' + f.n + ' คำตอบ)'));
            var go = el('a', 'btn btn--secondary btn--sm', 'มอบหมายผู้ตรวจ');
            go.href = Api.url('/exams?view=grading&manage=' + encodeURIComponent(f.exam.id_exams));
            go.setAttribute('aria-label', 'มอบหมายผู้ตรวจ ' + f.exam.exam_title);
            li.appendChild(go);
            ul.appendChild(li);
        });
        if (found.length > 3) {
            var more = el('li');
            var link = el('a', '', 'และอีก ' + (found.length - 3) + ' ชุดสอบ ดูที่จัดการผู้ตรวจ');
            link.href = Api.url('/exams?view=grading&tab=manage');
            more.appendChild(link);
            ul.appendChild(more);
        }
    }

    // ---------- จัดกลุ่มตามชุดสอบและโจทย์ ----------
    function build(exam, list) {
        var latest = {};
        list.forEach(function (ga) {
            var k = ga.attempt_answer_id;
            if (!latest[k] || Number(ga.id_grading_assignments) > Number(latest[k].id_grading_assignments)) {
                latest[k] = ga;
            }
        });
        var counts = { wait: 0, doing: 0, done: 0 };
        var byQ = {};
        var questions = [];
        var oldest = '';
        var finished = '';
        var notes = [];
        Object.keys(latest).map(function (k) { return latest[k]; }).sort(function (a, b) {
            return Number(a.attempt_answer_id) - Number(b.attempt_answer_id);
        }).forEach(function (ga) {
            var st = stateOf(ga);
            counts[st]++;
            if (st !== 'done' && ga.assigned_at && (!oldest || ga.assigned_at < oldest)) {
                oldest = ga.assigned_at;
            }
            if (st === 'done' && ga.completed_at && ga.completed_at > finished) {
                finished = ga.completed_at;
            }
            var note = String(ga.note || '').trim();
            if (st !== 'done' && note && !AUTO_NOTES.some(function (a) { return note.indexOf(a) === 0; }) && notes.indexOf(note) === -1) {
                notes.push(note);
            }
            var key = ga.question_text;
            if (!byQ[key]) {
                byQ[key] = { no: questions.length + 1, text: plain(ga.question_text), type: ga.question_type, max: Number(ga.max_score), counts: { wait: 0, doing: 0, done: 0 } };
                questions.push(byQ[key]);
            }
            byQ[key].counts[st]++;
        });
        var items = Object.keys(latest).map(function (k) { return latest[k]; }).sort(function (a, b) {
            return byQ[a.question_text].no - byQ[b.question_text].no || Number(a.attempt_answer_id) - Number(b.attempt_answer_id);
        }).map(function (ga) {
            return { ga: ga, no: byQ[ga.question_text].no, type: ga.question_type, st: stateOf(ga) };
        });
        var course = courses[exam.courses_id];
        return { exam: exam, course: course ? course.code : '', counts: counts, questions: questions, items: items, oldest: oldest, finished: finished, notes: notes };
    }

    // ---------- วาดหน้า ----------
    function fillCourses() {
        var sel = $('gqCourse');
        var seen = {};
        groups.forEach(function (g) {
            if (g.course && !seen[g.exam.courses_id]) {
                seen[g.exam.courses_id] = true;
                var c = courses[g.exam.courses_id];
                var o = el('option', '', c.code + ' ' + (c.name || ''));
                o.value = g.exam.courses_id;
                sel.appendChild(o);
            }
        });
    }

    function stateOfGroup(g) {
        if (g.counts.doing) {
            return 'doing';
        }
        return g.counts.wait ? 'wait' : 'done';
    }

    function render() {
        var total = { wait: 0, doing: 0, done: 0 };
        groups.forEach(function (g) {
            Object.keys(total).forEach(function (k) { total[k] += g.counts[k]; });
        });
        $('gqWait').textContent = total.wait;
        $('gqWait').closest('.qbk-kpi').classList.toggle('is-warn', total.wait > 0);
        $('gqDoing').textContent = total.doing;
        $('gqDone').textContent = total.done;
        $('gqExams').textContent = groups.length;
        Array.prototype.forEach.call($('gqStatus').options, function (o) {
            var n = o.value ? total[o.value] : total.wait + total.doing + total.done;
            o.textContent = { wait: 'รอตรวจ', doing: 'กำลังตรวจ', done: 'ตรวจแล้ว', '': 'ทั้งหมด' }[o.value] + ' (' + n + ')';
        });

        var st = $('gqStatus').value;
        kpis.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.gqStatus === st)); });
        var course = $('gqCourse').value;
        var q = $('gqSearch').value.trim().toLowerCase();
        var shown = groups.filter(function (g) {
            if (st && !g.counts[st]) {
                return false;
            }
            if (course && String(g.exam.courses_id) !== course) {
                return false;
            }
            if (!q) {
                return true;
            }
            return g.exam.title.toLowerCase().indexOf(q) !== -1
                || g.course.toLowerCase().indexOf(q) !== -1
                || g.questions.some(function (x) { return x.text.toLowerCase().indexOf(q) !== -1; });
        });

        var body = $('gqRows');
        $('gqCount').textContent = shown.length ? 'แสดง ' + shown.length + ' จาก ' + groups.length + ' ชุดสอบ' : '';
        if (!shown.length) {
            if (!groups.length) {
                emptyRows('ยังไม่มีงานตรวจที่มอบหมายให้คุณ', 'ถ้ากลุ่มเรียนมีอาจารย์หลายคน ต้องมอบหมายที่แท็บจัดการผู้ตรวจก่อน งานจึงจะขึ้นที่นี่');
            } else if (st === 'wait' && !q && !course) {
                emptyRows('ไม่มีงานรอตรวจ', 'ตรวจครบทุกคำตอบที่ได้รับมอบหมายแล้ว');
            } else {
                emptyRows('ไม่พบงานตามตัวกรอง');
            }
            return;
        }
        body.textContent = '';
        shown.forEach(function (g) {
            body.appendChild(row(g));
            if (open[g.exam.id_exams]) {
                body.appendChild(detailRow(g, st));
            }
        });
    }

    function row(g) {
        var x = g.exam;
        var all = g.counts.wait + g.counts.doing + g.counts.done;
        var left = g.counts.wait + g.counts.doing;
        var tr = el('tr', left ? '' : 'gq-row--done');

        var title = el('td', 'gq-exam');
        var head = el('div', 'gq-exam__head');
        head.appendChild(el('b', '', x.title));
        head.appendChild(el('span', 'qb-pill ex-kind--' + x.kind, kindLabels[x.kind] || x.kind));
        title.appendChild(head);
        title.appendChild(el('small', 'muted', [g.course, x.close_at ? 'ปิดสอบ ' + when(x.close_at) : ''].filter(Boolean).join(' · ')));
        g.notes.forEach(function (n) {
            title.appendChild(el('span', 'gq-note', 'หมายเหตุ: ' + n));
        });
        var more = el('button', 'gq-more', (open[x.id_exams] ? 'ซ่อนรายข้อ' : 'ดูรายข้อ (' + g.questions.length + ' ข้อ)'));
        more.type = 'button';
        more.setAttribute('aria-expanded', String(!!open[x.id_exams]));
        more.addEventListener('click', function () {
            open[x.id_exams] = !open[x.id_exams];
            render();
        });
        title.appendChild(more);
        tr.appendChild(title);

        var prog = el('td', 'gq-prog');
        prog.appendChild(bar(g.counts.done, all));
        prog.appendChild(el('small', 'muted', 'ตรวจแล้ว ' + g.counts.done + '/' + all));
        tr.appendChild(prog);

        var wait = el('td', 'center');
        wait.appendChild(el('b', left ? 'gq-left' : 'muted', String(left)));
        tr.appendChild(wait);

        var ageCell = el('td', 'nowrap');
        var age = left ? daysSince(g.oldest) : null;
        if (age !== null) {
            ageCell.appendChild(el('span', age >= LATE_DAYS ? 'gq-age gq-age--late' : 'gq-age', age ? age + ' วัน' : 'วันนี้'));
        } else if (g.finished) {
            ageCell.appendChild(el('span', 'muted', 'เสร็จ ' + when(g.finished)));
        } else {
            ageCell.textContent = '—';
        }
        tr.appendChild(ageCell);

        var stc = el('td');
        var sb = statusBadge[stateOfGroup(g)];
        stc.appendChild(el('span', 'badge ' + sb[1], sb[0]));
        tr.appendChild(stc);

        var act = el('td', 'qb-actions');
        var view = el('button', 'qb-act');
        view.type = 'button';
        view.title = 'ดูรายละเอียด';
        view.setAttribute('aria-label', 'ดูรายละเอียดงานตรวจ ' + x.title);
        view.appendChild(svg('eye'));
        view.addEventListener('click', function () { openDetail(g, view); });
        act.appendChild(view);
        var goLabel = g.counts.doing ? 'ตรวจต่อ' : left ? 'เริ่มตรวจ' : 'เปิดหน้าตรวจ / แก้คะแนน';
        var go = el('a', 'qb-act' + (left ? ' qb-act--go' : ''));
        go.href = Api.url('/exams?view=grading&exam=' + encodeURIComponent(x.id_exams));
        go.title = goLabel;
        go.setAttribute('aria-label', goLabel + ' ' + x.title);
        go.appendChild(svg('pencil'));
        act.appendChild(go);
        tr.appendChild(act);
        return tr;
    }

    // ---------- กล่องสรุปกดกรองสถานะ ----------
    kpis.forEach(function (b) {
        b.addEventListener('click', function () {
            $('gqStatus').value = b.dataset.gqStatus;
            $('gqStatus').dispatchEvent(new Event('change', { bubbles: true }));
        });
    });

    // ---------- หน้าต่างรายละเอียดงานตรวจ ----------
    var detailDialog = UI.modal($('gdModal'));

    function num(v) {
        return String(Math.round(Number(v) * 100) / 100);
    }

    function whenTime(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        return m ? when(v) + ' ' + m[4] + ':' + m[5] : '';
    }

    function openDetail(g, trigger) {
        var x = g.exam;
        var all = g.items.length;
        $('gdTitle').textContent = x.title;
        $('gdSub').textContent = [g.course, kindLabels[x.kind] || x.kind, 'ซ่อนชื่อนิสิต'].filter(Boolean).join(' · ');
        var done = g.items.filter(function (it) { return it.st === 'done'; });
        var got = done.reduce(function (s, it) { return s + Number(it.ga.current_score || 0); }, 0);
        var full = done.reduce(function (s, it) { return s + Number(it.ga.max_score || 0); }, 0);
        var sum = $('gdSum');
        sum.textContent = '';
        [
            ['ตรวจแล้ว', g.counts.done + ' / ' + all + ' คำตอบ'],
            ['รอตรวจ', String(g.counts.wait + g.counts.doing)],
            ['คะแนนเฉลี่ยที่ให้', done.length && full ? Math.round(got / full * 100) + '%' : '—']
        ].forEach(function (p) {
            var box = el('div', 'gd-sum__item');
            box.appendChild(el('small', 'muted', p[0]));
            box.appendChild(el('b', '', p[1]));
            sum.appendChild(box);
        });
        var body = $('gdRows');
        body.textContent = '';
        var perQ = {};
        g.items.forEach(function (it) {
            perQ[it.no] = (perQ[it.no] || 0) + 1;
            var ga = it.ga;
            var tr = el('tr', it.st === 'done' ? '' : 'gd-row--open');
            tr.appendChild(el('td', 'nowrap', 'คำตอบที่ ' + perQ[it.no]));
            var qc = el('td');
            qc.appendChild(el('b', '', 'ข้อ ' + it.no + ' '));
            if (typeLabels[it.type]) {
                qc.appendChild(el('span', 'gq-type', typeLabels[it.type]));
            }
            tr.appendChild(qc);
            var stc = el('td');
            stc.appendChild(el('span', 'gq-chip gq-chip--' + it.st, stateLabels[it.st]));
            tr.appendChild(stc);
            tr.appendChild(el('td', 'center nowrap', ga.current_score !== null ? num(ga.current_score) + ' / ' + num(ga.max_score) : '— / ' + num(ga.max_score)));
            tr.appendChild(el('td', 'nowrap muted', it.st === 'done' ? whenTime(ga.completed_at || ga.updated_at) || '—' : '—'));
            var vc = el('td', 'center');
            if (it.st === 'done') {
                var b = el('button', 'btn btn--secondary btn--sm gd-toggle');
                b.appendChild(document.createTextNode('ดูคะแนน '));
                b.appendChild(svg('chev', 16));
                b.type = 'button';
                b.setAttribute('aria-expanded', 'false');
                b.setAttribute('aria-label', 'ดูคะแนนข้อ ' + it.no + ' คำตอบที่ ' + perQ[it.no]);
                b.addEventListener('click', function () { toggleScore(tr, it, b); });
                vc.appendChild(b);
            } else {
                vc.appendChild(el('span', 'muted', '—'));
            }
            tr.appendChild(vc);
            body.appendChild(tr);
        });
        var go = $('gdGo');
        go.href = Api.url('/exams?view=grading&exam=' + encodeURIComponent(x.id_exams));
        go.textContent = g.counts.wait + g.counts.doing ? 'ไปตรวจต่อ ›' : 'เปิดหน้าตรวจ ›';
        detailDialog.open(trigger);
    }

    function toggleScore(tr, it, btn) {
        var next = tr.nextSibling;
        if (next && next.classList && next.classList.contains('gd-more')) {
            next.remove();
            btn.firstChild.textContent = 'ดูคะแนน ';
            btn.setAttribute('aria-expanded', 'false');
            tr.classList.remove('is-open');
            return;
        }
        btn.firstChild.textContent = 'ซ่อน ';
        btn.setAttribute('aria-expanded', 'true');
        tr.classList.add('is-open');
        var row = el('tr', 'gd-more');
        var td = el('td');
        td.colSpan = 6;
        td.appendChild(el('p', 'muted', 'กำลังโหลด…'));
        row.appendChild(td);
        tr.parentNode.insertBefore(row, tr.nextSibling);
        Api.get('/attempt-answers/' + encodeURIComponent(it.ga.attempt_answer_id) + '/grading').then(function (res) {
            td.textContent = '';
            if (!res.ok) {
                td.appendChild(el('p', 'field__error', res.error.message));
                return;
            }
            var d = res.data;
            var text = d.answer ? d.answer.answer_text : it.ga.answer_text;
            td.appendChild(el('b', 'gd-more__h', 'คำตอบของนิสิต'));
            td.appendChild(el('div', 'gr-answer gs-answer', text && String(text).trim() ? text : '(ไม่ได้ตอบ)'));
            var crit = d.rubric_details || [];
            td.appendChild(el('b', 'gd-more__h', 'คะแนนตามเกณฑ์'));
            if (!crit.length) {
                td.appendChild(el('p', 'muted', 'ให้คะแนนรวมโดยไม่แยกเกณฑ์'));
            } else {
                var ul = el('ul', 'gd-crit');
                crit.forEach(function (c) {
                    var li = el('li');
                    li.appendChild(el('span', '', c.criterion_name));
                    li.appendChild(el('b', '', num(c.score_given) + ' / ' + num(c.max_score)));
                    ul.appendChild(li);
                });
                td.appendChild(ul);
            }
            var note = crit.map(function (c) { return c.comments; }).filter(Boolean).join(' ');
            if (note) {
                td.appendChild(el('b', 'gd-more__h', 'ความเห็นถึงนิสิต'));
                td.appendChild(el('p', 'gr-detail__note', note));
            }
            var vs = d.score_versions || [];
            if (vs.length > 1) {
                td.appendChild(el('b', 'gd-more__h', 'ประวัติการแก้คะแนน'));
                var hl = el('ul', 'er-history');
                vs.forEach(function (v) {
                    var li = el('li');
                    var t = el('div');
                    t.appendChild(el('b', 'block', (v.old_score === null ? '—' : num(v.old_score)) + ' → ' + num(v.new_score) + ' คะแนน'));
                    t.appendChild(el('small', 'muted', whenTime(v.created_at) + ' · ' + (v.graded_by_name || '') + (v.reason ? ' · ' + v.reason : '')));
                    li.appendChild(t);
                    hl.appendChild(li);
                });
                td.appendChild(hl);
            }
        });
    }

    function detailRow(g, st) {
        var tr = el('tr', 'gq-detail');
        var td = el('td');
        td.colSpan = 6;
        var ul = el('ul', 'gq-qs');
        g.questions.filter(function (q) { return !st || q.counts[st]; }).forEach(function (q) {
            var li = el('li');
            li.appendChild(el('span', 'gq-qs__no', 'ข้อ ' + q.no));
            if (typeLabels[q.type]) {
                li.appendChild(el('span', 'gq-type', typeLabels[q.type]));
            }
            li.appendChild(el('span', 'gq-qs__text', q.text || '—'));
            var chips = el('span', 'gq-qs__chips');
            ['wait', 'doing', 'done'].forEach(function (k) {
                if (q.counts[k]) {
                    chips.appendChild(el('span', 'gq-chip gq-chip--' + k, stateLabels[k] + ' ' + q.counts[k]));
                }
            });
            li.appendChild(chips);
            ul.appendChild(li);
        });
        td.appendChild(ul);
        tr.appendChild(td);
        return tr;
    }

    // ---------- ตัวกรอง ----------
    $('gqStatus').addEventListener('change', render);
    $('gqCourse').addEventListener('change', render);
    $('gqSearch').addEventListener('input', render);

    // ---------- เริ่มต้น ----------
    load();
    loadFree();
})();
