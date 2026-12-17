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

    // ---------- แบ่งหน้า ----------
    var PAGE_SIZE = 10;
    var scorePage = 1;
    var riskPage = 1;

    function renderPager(prefix, page, total, unit) {
        var pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
        page = Math.min(Math.max(page, 1), pages);
        var nav = $(prefix + 'Pager');
        nav.textContent = '';
        for (var p = 1; p <= pages && pages > 1; p++) {
            var b = el('button', 'pager__btn' + (p === page ? ' is-current' : ''), String(p));
            b.type = 'button';
            b.dataset.page = p;
            b.setAttribute('aria-label', 'หน้า ' + p);
            if (p === page) {
                b.setAttribute('aria-current', 'page');
            }
            nav.appendChild(b);
        }
        var start = (page - 1) * PAGE_SIZE;
        $(prefix + 'Range').textContent = 'แสดง ' + num(start + 1) + ' – ' + num(Math.min(start + PAGE_SIZE, total)) + ' จาก ' + num(total) + ' ' + unit;
        $(prefix + 'Foot').hidden = !total;
        return page;
    }

    function onPager(prefix, go) {
        $(prefix + 'Pager').addEventListener('click', function (e) {
            var b = e.target.closest('[data-page]');
            if (!b) {
                return;
            }
            go(Number(b.dataset.page));
            var card = $(prefix + 'Pager').closest('.tk-card');
            if (card.getBoundingClientRect().top < 0) {
                card.scrollIntoView({ block: 'start' });
            }
            var cur = $(prefix + 'Pager').querySelector('.is-current');
            if (cur) {
                cur.focus({ preventScroll: true });
            }
        });
    }

    function renderScoreRows(list) {
        var body = $('tkScoreRows');
        if (!list.length) {
            $('tkScoreFoot').hidden = true;
            tableEmpty(body, 5, 'ยังไม่มีชุดสอบในภาคการศึกษานี้');
            return;
        }
        scorePage = renderPager('tkScore', scorePage, list.length, 'ชุดสอบ');
        var start = (scorePage - 1) * PAGE_SIZE;
        body.textContent = '';
        list.slice(start, start + PAGE_SIZE).forEach(function (x, n) {
            var i = start + n;
            var sent = Number(x.submitted_count) || 0;
            var pass = Number(x.passed_count) || 0;
            var fail = Number(x.failed_count) || 0;
            var tr = el('tr', 'tk-row');
            tr.dataset.i = i;
            var name = el('td');
            var open = el('button', 'tk-open', x.title);
            open.type = 'button';
            open.dataset.i = i;
            open.setAttribute('aria-haspopup', 'dialog');
            name.appendChild(open);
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

    // ---------- ภาพรวมรายชุดสอบ ----------
    var scoreList = [];
    var exSeq = 0;
    var exDialog = window.UI && UI.modal ? UI.modal($('tkExamModal')) : null;
    var bloomNames = { remember: 'จำ', understand: 'เข้าใจ', apply: 'นำไปใช้', analyze: 'วิเคราะห์', evaluate: 'ประเมินค่า', create: 'สร้างสรรค์' };
    var bloomOrder = ['remember', 'understand', 'apply', 'analyze', 'evaluate', 'create'];

    function statBox(box, label, value, sub) {
        var d = el('div');
        d.appendChild(el('dt', '', label));
        d.appendChild(el('dd', '', value));
        if (sub) {
            d.appendChild(el('small', '', sub));
        }
        box.appendChild(d);
    }

    function countBar(title, parts) {
        var wrap = el('div', 'tk-ex__dist');
        wrap.appendChild(el('h4', '', title));
        var total = parts.reduce(function (s, p) { return s + p[1]; }, 0);
        var bar = el('div', 'tk-ex__bar');
        bar.setAttribute('aria-hidden', 'true');
        var legend = el('ul', 'tk-ex__legend');
        parts.forEach(function (p) {
            if (total && p[1]) {
                var seg = el('span', 'tk-ex__seg tk-ex__seg--' + p[2]);
                seg.style.width = (p[1] / total * 100) + '%';
                bar.appendChild(seg);
            }
            var li = el('li');
            li.appendChild(el('i', 'tk-ex__dot tk-ex__dot--' + p[2]));
            li.appendChild(document.createTextNode(p[0] + ' ' + num(p[1]) + ' ข้อ'));
            legend.appendChild(li);
        });
        wrap.appendChild(bar);
        wrap.appendChild(legend);
        return wrap;
    }

    function renderQuality(box, data) {
        box.textContent = '';
        var st = data && (data.current || data.statistics);
        if (!st) {
            box.appendChild(el('p', 'muted tk-ex__empty', 'อาจารย์ยังไม่ได้คำนวณสถิติของชุดสอบนี้'));
            return;
        }
        var items = data.item_statistics || [];
        var grid = el('dl', 'tk-ex__grid');
        statBox(grid, 'จำนวนข้อ', num(items.length) + ' ข้อ', 'คำนวณจาก ' + num(st.sample_size) + ' คน');
        statBox(grid, 'ส่วนเบี่ยงเบนมาตรฐาน', fixed(st.sd_score), 'เฉลี่ย ' + fixed(st.mean_score));
        statBox(grid, 'ความเชื่อมั่น KR-20', fixed(st.reliability_kr20), Number(st.reliability_kr20) >= 0.7 ? 'อยู่ในเกณฑ์ดี' : 'ต่ำกว่า 0.70');
        statBox(grid, 'Cronbach’s alpha', fixed(st.reliability_cronbach_alpha), when(st.calculated_at));
        box.appendChild(grid);
        if (!items.length) {
            return;
        }
        var diff = [0, 0, 0], disc = [0, 0, 0], blooms = {};
        items.forEach(function (it) {
            var p = Number(it.p_value);
            var r = Number(it.r_value);
            diff[p > 0.8 ? 0 : p >= 0.2 ? 1 : 2]++;
            disc[r >= 0.4 ? 0 : r >= 0.2 ? 1 : 2]++;
            var b = Api.bloomKey(it.bloom_levels_code);
            blooms[b] = (blooms[b] || 0) + 1;
        });
        var dists = el('div', 'tk-ex__dists');
        dists.appendChild(countBar('ความยาก (ค่า p)', [['ง่าย', diff[0], 'sky'], ['ปานกลาง', diff[1], 'ok'], ['ยาก', diff[2], 'warn']]));
        dists.appendChild(countBar('อำนาจจำแนก (ค่า r)', [['ดี', disc[0], 'ok'], ['พอใช้', disc[1], 'sky'], ['ควรปรับปรุง', disc[2], 'warn']]));
        box.appendChild(dists);
        var bw = el('div', 'tk-ex__blooms');
        bw.appendChild(el('h4', '', 'ระดับ Bloom'));
        var tags = el('div', 'tk-courses');
        bloomOrder.concat(Object.keys(blooms).filter(function (k) { return bloomOrder.indexOf(k) === -1; })).forEach(function (k) {
            if (blooms[k]) {
                tags.appendChild(el('span', 'tag', (bloomNames[k] || k) + ' · ' + num(blooms[k]) + ' ข้อ'));
            }
        });
        bw.appendChild(tags);
        box.appendChild(bw);
    }

    function openExam(x, trigger) {
        if (!exDialog || !x) {
            return;
        }
        var seq = ++exSeq;
        var sent = Number(x.submitted_count) || 0;
        var pass = Number(x.passed_count) || 0;
        var fail = Number(x.failed_count) || 0;
        $('tkExTitle').textContent = x.title || 'ภาพรวมชุดสอบ';
        $('tkExSub').textContent = [x.course_code, x.course_name].filter(Boolean).join(' ') + ' · เกณฑ์ผ่าน ' + fixed(x.pass_percent) + '%';

        var res = $('tkExResult');
        res.textContent = '';
        statBox(res, 'ผู้มีสิทธิ์สอบ', num(x.eligible_count) + ' คน');
        statBox(res, 'ส่งคำตอบแล้ว', num(sent) + ' คน', Number(x.absent_count) ? 'ไม่ได้สอบ ' + num(x.absent_count) + ' คน' : 'สอบครบทุกคน');
        var hasAvg = x.mean_score !== null && x.mean_score !== undefined;
        statBox(res, 'คะแนนเฉลี่ย', hasAvg ? fixed(x.mean_score) : '—', hasAvg ? 'ต่ำสุด ' + fixed(x.min_score) + ' · สูงสุด ' + fixed(x.max_score) : 'ยังไม่มีผลสอบ');
        statBox(res, 'ผ่านเกณฑ์', sent ? Math.round(pass / sent * 100) + '%' : '—', sent ? 'ผ่าน ' + num(pass) + ' · ไม่ผ่าน ' + num(fail) + ' คน' : '');

        var pb = $('tkExPass');
        pb.textContent = '';
        var m = yearMap(x.failed_by_year_level);
        var keys = Object.keys(m).filter(function (k) { return Number(m[k]) > 0; }).sort(function (a, b) { return a - b; });
        if (sent) {
            pb.appendChild(el('span', 'tk-ex__label', 'ไม่ผ่านเกณฑ์ แยกตามชั้นปี'));
            var tags = el('div', 'tk-courses');
            if (!keys.length) {
                tags.appendChild(el('span', 'muted', 'ไม่มี'));
            }
            keys.forEach(function (k) {
                tags.appendChild(el('span', 'tag tag--warm', (Number(k) ? 'ปี ' + k : 'ไม่ระบุชั้นปี') + ' · ' + num(m[k]) + ' คน'));
            });
            pb.appendChild(tags);
        }
        pb.hidden = !sent;

        var rb = $('tkExRisk');
        if (rb) {
            var n = riskList.filter(function (s) {
                return (s.at_risk_courses || []).some(function (c) { return c.course_code === x.course_code; });
            }).length;
            rb.hidden = !x.course_code || !n;
            rb.textContent = 'ดูนิสิตต่ำกว่าเกณฑ์ของวิชานี้ (' + num(n) + ' คน)';
            rb.dataset.code = x.course_code || '';
        }

        var q = $('tkExQuality');
        q.textContent = '';
        q.appendChild(el('p', 'muted tk-ex__empty', 'กำลังโหลด…'));
        exDialog.open(trigger);
        Api.get('/exams/' + encodeURIComponent(x.id_exams) + '/statistics').then(function (r) {
            if (seq !== exSeq) {
                return;
            }
            if (!r.ok) {
                q.textContent = '';
                q.appendChild(el('p', 'muted tk-ex__empty', r.status === 404 ? 'อาจารย์ยังไม่ได้คำนวณสถิติของชุดสอบนี้' : 'โหลดสถิติไม่สำเร็จ: ' + r.error.message));
                return;
            }
            renderQuality(q, r.data || {});
        });
    }

    onPager('tkScore', function (p) {
        scorePage = p;
        renderScoreRows(scoreList);
    });

    $('tkScoreRows').addEventListener('click', function (e) {
        var row = e.target.closest('.tk-row');
        if (!row) {
            return;
        }
        openExam(scoreList[Number(row.dataset.i)], row.querySelector('.tk-open'));
    });

    if ($('tkExRisk')) {
        $('tkExRisk').addEventListener('click', function () {
            var code = this.dataset.code;
            exDialog.close();
            $('tkRiskSearch').value = code;
            $('tkRiskYear').value = '';
            $('tkRiskProgram').value = '';
            filterRisk();
            $('tkRisk').scrollIntoView({ behavior: 'smooth', block: 'start' });
            $('tkRiskSearch').focus({ preventScroll: true });
        });
    }

    // ---------- นิสิตต่ำกว่าเกณฑ์ ----------
    var riskList = [];
    var riskShown = [];

    function courseCount(s) {
        return Number(s.at_risk_course_count) || (s.at_risk_courses || []).length;
    }

    function fillSelect(sel, values, label) {
        var keep = sel.value;
        while (sel.options.length > 1) {
            sel.remove(1);
        }
        values.forEach(function (v) {
            var o = el('option', '', label(v));
            o.value = v;
            sel.appendChild(o);
        });
        sel.value = values.indexOf(keep) !== -1 ? keep : '';
    }

    function buildRiskFilters() {
        var years = {}, programs = {};
        riskList.forEach(function (s) {
            years[s.current_year_level ? String(s.current_year_level) : '0'] = true;
            if (s.program_name) {
                programs[s.program_name] = true;
            }
        });
        fillSelect($('tkRiskYear'), Object.keys(years).sort(function (a, b) { return (Number(a) || 99) - (Number(b) || 99); }), function (v) {
            return Number(v) ? 'ปี ' + v : 'ไม่ระบุชั้นปี';
        });
        fillSelect($('tkRiskProgram'), Object.keys(programs).sort(function (a, b) { return a.localeCompare(b, 'th'); }), function (v) { return v; });
    }

    function filteredRisk() {
        var q = ($('tkRiskSearch').value || '').trim().toLowerCase();
        var year = $('tkRiskYear').value;
        var prog = $('tkRiskProgram').value;
        var sort = $('tkRiskSort').value;
        var list = riskList.filter(function (s) {
            if (year && String(s.current_year_level || 0) !== year) {
                return false;
            }
            if (prog && s.program_name !== prog) {
                return false;
            }
            if (!q) {
                return true;
            }
            var hay = [s.student_code, s.display_name, s.program_name].concat((s.at_risk_courses || []).map(function (c) { return c.course_code + ' ' + c.course_name; })).join(' ').toLowerCase();
            return hay.indexOf(q) !== -1;
        });
        var byCode = function (a, b) { return String(a.student_code || '').localeCompare(String(b.student_code || '')); };
        list.sort(function (a, b) {
            if (sort === 'count') {
                return courseCount(b) - courseCount(a) || byCode(a, b);
            }
            if (sort === 'year') {
                return (Number(a.current_year_level) || 99) - (Number(b.current_year_level) || 99) || byCode(a, b);
            }
            return byCode(a, b);
        });
        return list;
    }

    function renderRisk() {
        var body = $('tkRiskRows');
        if (!body) {
            return;
        }
        var list = riskShown = filteredRisk();
        $('tkRiskCount').textContent = num(riskList.length) + ' คน';
        $('tkRiskCount').hidden = !riskList.length;
        $('tkRiskShown').textContent = riskList.length && list.length !== riskList.length ? 'พบ ' + num(list.length) + ' จาก ' + num(riskList.length) + ' คน' : '';
        $('tkRiskExport').disabled = !list.length;
        if (!list.length) {
            $('tkRiskFoot').hidden = true;
            tableEmpty(body, 4, riskList.length ? 'ไม่พบนิสิตที่ตรงกับเงื่อนไข' : 'ไม่มีนิสิตที่ผลสอบต่ำกว่าเกณฑ์');
            return;
        }
        riskPage = renderPager('tkRisk', riskPage, list.length, 'คน');
        var start = (riskPage - 1) * PAGE_SIZE;
        body.textContent = '';
        list.slice(start, start + PAGE_SIZE).forEach(function (s) {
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

    function filterRisk() {
        riskPage = 1;
        renderRisk();
    }

    if ($('tkRiskPager')) {
        onPager('tkRisk', function (p) {
            riskPage = p;
            renderRisk();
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
                scoreList = [];
                $('tkScoreExport').disabled = true;
                $('tkScoreSum').hidden = true;
                tableEmpty($('tkScoreRows'), 5, 'โหลดสรุปผลคะแนนไม่สำเร็จ: ' + res.error.message);
                return;
            }
            var list = (res.data || {}).exams || [];
            scoreList = list;
            $('tkScoreExport').disabled = !list.length;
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
                riskShown = [];
                buildRiskFilters();
                $('tkRiskCount').hidden = true;
                $('tkRiskShown').textContent = '';
                $('tkRiskFoot').hidden = true;
                $('tkRiskExport').disabled = true;
                tableEmpty($('tkRiskRows'), 4, 'โหลดรายชื่อไม่สำเร็จ: ' + res.error.message);
                return;
            }
            riskList = (res.data || {}).students || [];
            buildRiskFilters();
            renderRisk();
        });
    }

    // ---------- ส่งออก ----------
    function cell(v) {
        var s = String(v === null || v === undefined ? '' : v);
        if (/^[=+\-@\t\r]/.test(s)) {
            s = "'" + s;
        }
        return '"' + s.replace(/"/g, '""') + '"';
    }

    function termText() {
        var sel = $('tkTerm');
        return sel.value ? sel.options[sel.selectedIndex].textContent.replace(/\s*\(ปัจจุบัน\)$/, '') : 'ทุกภาคการศึกษา';
    }

    function download(name, rows) {
        var csv = '﻿' + rows.map(function (r) { return r.map(cell).join(','); }).join('\r\n');
        var a = el('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        a.download = name + '-' + new Date().toISOString().slice(0, 10) + '.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    }

    function plain(v) {
        var n = Number(v);
        return v !== null && v !== undefined && v !== '' && isFinite(n) ? Math.round(n * 100) / 100 : '';
    }

    $('tkScoreExport').addEventListener('click', function () {
        var rows = [['ภาคการศึกษา', 'ชุดสอบ', 'รหัสวิชา', 'ชื่อวิชา', 'หลักสูตร', 'สถานะ', 'เกณฑ์ผ่าน (%)', 'ผู้มีสิทธิ์สอบ', 'ส่งคำตอบแล้ว', 'ไม่ได้สอบ', 'คะแนนเฉลี่ย', 'คะแนนต่ำสุด', 'คะแนนสูงสุด', 'ผ่าน', 'ไม่ผ่าน', 'ร้อยละที่ผ่าน', 'ไม่ผ่านแยกตามชั้นปี']];
        var term = termText();
        var statusText = { draft: 'ร่าง', published: 'เผยแพร่', closed: 'ปิดสอบแล้ว', archived: 'เก็บถาวร' };
        scoreList.forEach(function (x) {
            var sent = Number(x.submitted_count) || 0;
            var m = yearMap(x.failed_by_year_level);
            var years = Object.keys(m).filter(function (k) { return Number(m[k]) > 0; }).sort(function (a, b) { return a - b; }).map(function (k) {
                return (Number(k) ? 'ปี ' + k : 'ไม่ระบุชั้นปี') + ': ' + m[k];
            }).join(' / ');
            rows.push([term, x.title, x.course_code, x.course_name, x.program_name, statusText[x.status] || x.status, plain(x.pass_percent), plain(x.eligible_count), sent, plain(x.absent_count), plain(x.mean_score), plain(x.min_score), plain(x.max_score), plain(x.passed_count), plain(x.failed_count), sent ? Math.round((Number(x.passed_count) || 0) / sent * 100) : '', years]);
        });
        download('exam-summary', rows);
    });

    if ($('tkRiskExport')) {
        $('tkRiskExport').addEventListener('click', function () {
            var rows = [['ภาคการศึกษา', 'รหัสนิสิต', 'ชื่อ-นามสกุล', 'หลักสูตร', 'ชั้นปี', 'จำนวนวิชาที่ต่ำกว่าเกณฑ์', 'วิชาที่ต่ำกว่าเกณฑ์']];
            var term = termText();
            riskShown.forEach(function (s) {
                rows.push([term, s.student_code, s.display_name, s.program_name, s.current_year_level || '', courseCount(s), (s.at_risk_courses || []).map(function (c) { return c.course_code + ' ' + (c.course_name || ''); }).join(' / ')]);
            });
            download('at-risk-students', rows);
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
        $('tkReload').classList.add('is-busy');
        Api.get('/api/admin/dashboard/overview').then(function (res) {
            $('tkReload').disabled = false;
            $('tkReload').classList.remove('is-busy');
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
            $('tkAsOf').textContent = 'อัปเดตล่าสุด ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' น.';
        });
    }

    $('tkReload').addEventListener('click', function () {
        load();
        loadScores();
    });
    $('tkTerm').addEventListener('change', function () {
        scorePage = 1;
        riskPage = 1;
        loadScores();
    });
    if ($('tkRiskSearch')) {
        $('tkRiskSearch').addEventListener('input', filterRisk);
        ['tkRiskYear', 'tkRiskProgram', 'tkRiskSort'].forEach(function (id) {
            $(id).addEventListener('change', filterRisk);
        });
    }
    load();
    loadTerms().then(loadScores);
})();
