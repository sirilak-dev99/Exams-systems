(function () {
    'use strict';

    var root = document.getElementById('tracking');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ตัวช่วย ----------
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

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
        return (Number(v) || 0).toLocaleString('th-TH');
    }

    function when(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2})/.exec(v || '');
        return m ? Number(m[3]) + ' ' + months[Number(m[2]) - 1] + ' ' + (Number(m[1]) + 543) + ' · ' + m[4] + ' น.' : '—';
    }

    function setError(text) {
        $('tkError').querySelector('b').textContent = text || '';
        $('tkError').hidden = !text;
    }

    function emptyRow(text) {
        var tr = el('tr');
        var td = el('td');
        td.colSpan = 5;
        var box = el('div', 'empty');
        box.appendChild(el('b', '', text));
        td.appendChild(box);
        tr.appendChild(td);
        $('tkRows').textContent = '';
        $('tkRows').appendChild(tr);
    }

    // ---------- สรุป ----------
    function renderStats(o) {
        var ex = (o.summary || {}).exams || {};
        $('tkAll').textContent = num((+ex.draft || 0) + (+ex.published || 0) + (+ex.closed || 0) + (+ex.archived || 0));
        $('tkAllSub').textContent = 'ร่าง ' + num(ex.draft) + ' · เผยแพร่ ' + num(ex.published) + (+ex.archived ? ' · เก็บถาวร ' + num(ex.archived) : '');
        $('tkOpen').textContent = num((o.live_exams || []).length);
        $('tkActive').textContent = num((o.security || {}).active_attempts_now);
        $('tkClosed').textContent = num(ex.closed);
    }

    // ---------- ชุดสอบที่เปิดอยู่ ----------
    function renderRows(list) {
        if (!list.length) {
            emptyRow('ตอนนี้ไม่มีชุดสอบที่อยู่ในช่วงเปิดสอบ');
            return;
        }
        var body = $('tkRows');
        body.textContent = '';
        list.forEach(function (x) {
            var all = Number(x.eligible_count) || 0;
            var done = Number(x.submitted_count) || 0;
            var pct = all ? Math.min(100, Math.round(done / all * 100)) : 0;
            var tr = el('tr');
            var name = el('td');
            name.appendChild(el('b', 'block', x.exam_title));
            name.appendChild(el('small', 'muted', [x.course_code, x.course_name].filter(Boolean).join(' ')));
            tr.appendChild(name);
            tr.appendChild(el('td', 'nowrap', when(x.close_at)));
            tr.appendChild(el('td', 'center', num(all)));
            tr.appendChild(el('td', 'center', num(x.in_progress_count)));
            var sent = el('td', 'tk-sent');
            sent.appendChild(el('span', '', num(done) + ' จาก ' + num(all) + ' คน (' + pct + '%)'));
            var bar = el('div', 'dash-live__bar');
            bar.setAttribute('aria-hidden', 'true');
            var fill = el('span');
            fill.style.width = pct + '%';
            bar.appendChild(fill);
            sent.appendChild(bar);
            tr.appendChild(sent);
            body.appendChild(tr);
        });
    }

    // ---------- ผลคะแนน ----------
    var scoreSeq = 0;

    function fixed(v) {
        var n = Number(v);
        return v !== null && v !== undefined && isFinite(n) ? n.toLocaleString('th-TH', { maximumFractionDigits: 2 }) : '—';
    }

    function tableEmpty(body, cols, text) {
        var tr = el('tr');
        var td = el('td');
        td.colSpan = cols;
        var box = el('div', 'empty');
        box.appendChild(el('b', '', text));
        td.appendChild(box);
        tr.appendChild(td);
        body.textContent = '';
        body.appendChild(tr);
    }

    function yearMap(v) {
        return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    }

    function renderScoreSummary(list) {
        var withResult = list.filter(function (x) { return Number(x.submitted_count) > 0; });
        var sent = 0, eligible = 0, passed = 0, years = {};
        list.forEach(function (x) {
            eligible += Number(x.eligible_count) || 0;
            sent += Number(x.submitted_count) || 0;
            passed += Number(x.passed_count) || 0;
            var m = yearMap(x.failed_by_year_level);
            Object.keys(m).forEach(function (k) { years[k] = (years[k] || 0) + (Number(m[k]) || 0); });
        });
        $('tkSumExams').textContent = num(withResult.length) + ' จาก ' + num(list.length);
        $('tkSumSent').textContent = num(sent) + ' จาก ' + num(eligible) + ' คน';
        $('tkSumPass').textContent = sent ? num(passed) + ' คน (' + Math.round(passed / sent * 100) + '%)' : '—';
        var box = $('tkSumYear');
        box.textContent = '';
        var keys = Object.keys(years).filter(function (k) { return years[k] > 0; }).sort(function (a, b) { return a - b; });
        if (!keys.length) {
            box.textContent = sent ? 'ไม่มี' : '—';
        }
        keys.forEach(function (k) {
            box.appendChild(el('span', 'tag', (Number(k) ? 'ปี ' + k : 'ไม่ระบุชั้นปี') + ' · ' + num(years[k]) + ' คน'));
        });
        $('tkScoreSum').hidden = false;
    }

    function renderScoreRows(list) {
        var body = $('tkScoreRows');
        if (!list.length) {
            tableEmpty(body, 5, 'ยังไม่มีชุดสอบในภาคการศึกษานี้');
            return;
        }
        body.textContent = '';
        list.forEach(function (x) {
            var sent = Number(x.submitted_count) || 0;
            var pass = Number(x.passed_count) || 0;
            var fail = Number(x.failed_count) || 0;
            var tr = el('tr');
            var name = el('td');
            name.appendChild(el('b', 'block', x.title));
            name.appendChild(el('small', 'muted', [x.course_code, x.course_name].filter(Boolean).join(' ') + ' · เกณฑ์ผ่าน ' + fixed(x.pass_percent) + '%'));
            tr.appendChild(name);
            tr.appendChild(el('td', 'center', num(x.eligible_count)));
            var st = el('td', 'center nowrap', num(sent));
            if (Number(x.absent_count)) {
                st.appendChild(el('small', 'block muted', 'ไม่ได้สอบ ' + num(x.absent_count)));
            }
            tr.appendChild(st);
            var hasAvg = x.mean_score !== null && x.mean_score !== undefined;
            var avg = el('td', 'center nowrap', hasAvg ? fixed(x.mean_score) : '—');
            if (hasAvg) {
                avg.appendChild(el('small', 'block muted', 'ต่ำสุด ' + fixed(x.min_score) + ' · สูงสุด ' + fixed(x.max_score)));
            }
            tr.appendChild(avg);
            var res = el('td', 'tk-sent');
            if (!sent) {
                res.appendChild(el('span', 'muted', 'ยังไม่มีผู้ส่งคำตอบ'));
            } else {
                var pct = Math.round(pass / sent * 100);
                res.appendChild(el('span', 'nowrap', 'ผ่าน ' + num(pass) + ' · ไม่ผ่าน ' + num(fail) + ' · ' + pct + '%'));
                var bar = el('div', 'tk-pass');
                bar.setAttribute('aria-hidden', 'true');
                var fill = el('span');
                fill.style.width = pct + '%';
                bar.appendChild(fill);
                res.appendChild(bar);
            }
            tr.appendChild(res);
            body.appendChild(tr);
        });
    }

    // ---------- นิสิตต่ำกว่าเกณฑ์ ----------
    var riskList = [];

    function renderRisk() {
        var body = $('tkRiskRows');
        if (!body) {
            return;
        }
        var q = ($('tkRiskSearch').value || '').trim().toLowerCase();
        var list = riskList.filter(function (s) {
            if (!q) {
                return true;
            }
            var hay = [s.student_code, s.display_name, s.program_name].concat((s.at_risk_courses || []).map(function (c) { return c.course_code + ' ' + c.course_name; })).join(' ').toLowerCase();
            return hay.indexOf(q) !== -1;
        });
        $('tkRiskCount').textContent = num(riskList.length) + ' คน';
        $('tkRiskCount').hidden = !riskList.length;
        if (!list.length) {
            tableEmpty(body, 4, riskList.length ? 'ไม่พบนิสิตที่ตรงกับคำค้น' : 'ไม่มีนิสิตที่ผลสอบต่ำกว่าเกณฑ์');
            return;
        }
        body.textContent = '';
        list.forEach(function (s) {
            var tr = el('tr');
            var who = el('td');
            who.appendChild(el('b', 'block', s.display_name));
            who.appendChild(el('small', 'muted', s.student_code || '—'));
            tr.appendChild(who);
            tr.appendChild(el('td', '', s.program_name || '—'));
            tr.appendChild(el('td', 'center', s.current_year_level ? String(s.current_year_level) : '—'));
            var cs = el('td');
            var wrap = el('div', 'tk-courses');
            (s.at_risk_courses || []).forEach(function (c) {
                var t = el('span', 'tag tag--warm', c.course_code);
                t.title = c.course_name || '';
                wrap.appendChild(t);
            });
            cs.appendChild(wrap);
            tr.appendChild(cs);
            body.appendChild(tr);
        });
    }

    function loadScores() {
        var seq = ++scoreSeq;
        var term = $('tkTerm').value;
        var qs = term ? '?academic_terms_id=' + encodeURIComponent(term) : '';
        Api.get('/api/admin/reports/exam-summary' + qs).then(function (res) {
            if (seq !== scoreSeq) {
                return;
            }
            if (!res.ok) {
                $('tkScoreSum').hidden = true;
                tableEmpty($('tkScoreRows'), 5, 'โหลดสรุปผลคะแนนไม่สำเร็จ: ' + res.error.message);
                return;
            }
            var list = (res.data || {}).exams || [];
            renderScoreSummary(list);
            renderScoreRows(list);
        });
        if (!$('tkRisk')) {
            return;
        }
        Api.get('/api/admin/reports/at-risk-students' + qs).then(function (res) {
            if (seq !== scoreSeq) {
                return;
            }
            if (!res.ok) {
                riskList = [];
                $('tkRiskCount').hidden = true;
                tableEmpty($('tkRiskRows'), 4, 'โหลดรายชื่อไม่สำเร็จ: ' + res.error.message);
                return;
            }
            riskList = (res.data || {}).students || [];
            renderRisk();
        });
    }

    function loadTerms() {
        return Api.get('/academic-terms').then(function (res) {
            var sel = $('tkTerm');
            var terms = res.ok ? (res.data || {}).academic_terms || [] : [];
            terms.sort(function (a, b) { return b.academic_year - a.academic_year || b.term_no - a.term_no; });
            terms.forEach(function (t) {
                var o = el('option', '', 'ภาค ' + t.term_no + '/' + t.academic_year + (t.status === 'active' ? ' (ปัจจุบัน)' : ''));
                o.value = t.id_academic_terms;
                sel.appendChild(o);
            });
            var cur = terms.filter(function (t) { return t.status === 'active'; })[0];
            if (cur) {
                sel.value = String(cur.id_academic_terms);
            }
            sel.disabled = false;
        });
    }

    // ---------- โหลดข้อมูล ----------
    function load() {
        $('tkReload').disabled = true;
        Api.get('/api/admin/dashboard/overview').then(function (res) {
            $('tkReload').disabled = false;
            if (!res.ok) {
                setError('โหลดข้อมูลไม่สำเร็จ: ' + res.error.message);
                if (!$('tkAsOf').textContent) {
                    emptyRow('ไม่มีข้อมูล');
                }
                return;
            }
            setError('');
            renderStats(res.data || {});
            renderRows((res.data || {}).live_exams || []);
            var d = new Date();
            $('tkAsOf').textContent = 'ข้อมูลเมื่อ ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' น.';
        });
    }

    $('tkReload').addEventListener('click', function () {
        load();
        loadScores();
    });
    $('tkTerm').addEventListener('change', loadScores);
    if ($('tkRiskSearch')) {
        $('tkRiskSearch').addEventListener('input', renderRisk);
    }
    load();
    loadTerms().then(loadScores);
})();
