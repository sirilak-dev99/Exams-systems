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

    // ---------- แท็บ ----------
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
    var ink = el('span', 'cv-tabs__ink is-instant');
    ink.setAttribute('aria-hidden', 'true');
    tabs[0].parentNode.insertBefore(ink, tabs[0]);

    function placeInk(instant) {
        var on = tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0];
        ink.classList.toggle('is-instant', instant);
        ink.style.width = on.offsetWidth + 'px';
        ink.style.transform = 'translateX(' + on.offsetLeft + 'px)';
        ink.classList.add('is-ready');
    }

    var ready = false;

    function selectTab(tab, focus) {
        var panel = tab.getAttribute('aria-controls');
        tabs.forEach(function (t) {
            var on = t === tab;
            t.setAttribute('aria-selected', String(on));
            t.tabIndex = on ? 0 : -1;
            $(t.getAttribute('aria-controls')).hidden = !on;
        });
        root.querySelectorAll('[data-panel]').forEach(function (n) {
            n.hidden = n.dataset.panel.split(' ').indexOf(panel) === -1;
        });
        placeInk(false);
        if (ready) {
            syncClear();
        }
        if (focus) {
            tab.focus();
        }
        if (tab.scrollIntoView && tab.parentNode.scrollWidth > tab.parentNode.clientWidth) {
            tab.parentNode.scrollLeft = tab.offsetLeft - 16;
        }
    }

    tabs.forEach(function (t, i) {
        t.addEventListener('click', function () { selectTab(t); });
        t.addEventListener('keydown', function (e) {
            var n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (n) {
                e.preventDefault();
                selectTab(tabs[(i + n + tabs.length) % tabs.length], true);
            }
        });
    });

    window.addEventListener('resize', function () { placeInk(true); });
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () { placeInk(true); });
    }
    selectTab({ live: $('tabLive'), risk: $('tabRisk') }[new URLSearchParams(window.location.search).get('tab')] || tabs[0]);
    placeInk(true);

    function setCount(id, n) {
        $(id).textContent = num(n);
        $(id).hidden = !n;
        placeInk(true);
    }

    // ---------- สรุป ----------
    function renderStats(o) {
        var ex = (o.summary || {}).exams || {};
        $('tkAll').textContent = num((+ex.draft || 0) + (+ex.published || 0) + (+ex.closed || 0) + (+ex.archived || 0));
        $('tkOpen').textContent = num((o.live_exams || []).length);
        setCount('tkLiveCount', (o.live_exams || []).length);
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

    function passStat(x) {
        var sent = Number(x.submitted_count) || 0;
        var pass = Number(x.passed_count) || 0;
        var fail = Number(x.failed_count) || 0;
        var graded = pass + fail;
        return { sent: sent, pass: pass, fail: fail, graded: graded, pending: Math.max(0, sent - graded), pct: graded ? Math.round(pass / graded * 100) : null };
    }

    function sumStat(list) {
        var t = { submitted_count: 0, passed_count: 0, failed_count: 0 };
        list.forEach(function (x) {
            t.submitted_count += Number(x.submitted_count) || 0;
            t.passed_count += Number(x.passed_count) || 0;
            t.failed_count += Number(x.failed_count) || 0;
        });
        return passStat(t);
    }

    function renderScoreSummary(list) {
        var withResult = list.filter(function (x) { return Number(x.submitted_count) > 0; });
        var eligible = 0, years = {};
        list.forEach(function (x) {
            eligible += Number(x.eligible_count) || 0;
            var m = yearMap(x.failed_by_year_level);
            Object.keys(m).forEach(function (k) { years[k] = (years[k] || 0) + (Number(m[k]) || 0); });
        });
        var s = sumStat(list);
        var sent = s.sent;
        $('tkSumExams').textContent = num(withResult.length) + ' จาก ' + num(list.length);
        $('tkSumSent').textContent = num(sent) + ' จาก ' + num(eligible) + ' คน';
        $('tkSumPass').textContent = s.graded ? num(s.pass) + ' คน (' + s.pct + '%)' : (sent ? 'รอตรวจ' : '—');
        $('tkSumPassNote').hidden = !s.pending;
        $('tkSumPassNote').textContent = s.pending ? 'ตรวจแล้ว ' + num(s.graded) + ' คน · รอตรวจ ' + num(s.pending) + ' คน' : '';
        var box = $('tkSumYear');
        box.textContent = '';
        var keys = Object.keys(years).filter(function (k) { return years[k] > 0; }).sort(function (a, b) { return a - b; });
        if (!keys.length) {
            box.textContent = sent ? 'ไม่มี' : '—';
        }
        keys.forEach(function (k) {
            box.appendChild(el('span', 'tk-year', (Number(k) ? 'ปี ' + k : 'ไม่ระบุชั้นปี') + ' · ' + num(years[k]) + ' คน'));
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
            var card = $(prefix + 'Pager').closest('.cat-sheet');
            if (card.getBoundingClientRect().top < 0) {
                card.scrollIntoView({ block: 'start' });
            }
            var cur = $(prefix + 'Pager').querySelector('.is-current');
            if (cur) {
                cur.focus({ preventScroll: true });
            }
        });
    }

    function missText(x) {
        return [['กำลังทำ ', x.in_progress_count], ['ยังไม่ได้สอบ ', x.not_started_count], ['ขาดสอบ ', x.absent_count]].filter(function (p) {
            return Number(p[1]) > 0;
        }).map(function (p) { return p[0] + num(p[1]) + ' คน'; }).join(' · ');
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
            var ps = passStat(x);
            var sent = ps.sent;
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
            if (missText(x)) {
                st.appendChild(el('small', 'block muted', missText(x)));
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
            } else if (!ps.graded) {
                res.appendChild(el('span', 'tk-wait', 'รอตรวจ ' + num(ps.pending) + ' คน'));
            } else {
                res.appendChild(el('span', 'nowrap', 'ผ่าน ' + num(ps.pass) + ' · ไม่ผ่าน ' + num(ps.fail) + ' · ' + ps.pct + '%'));
                var bar = el('div', 'tk-pass');
                bar.setAttribute('aria-hidden', 'true');
                var fill = el('span');
                fill.style.width = ps.pct + '%';
                bar.appendChild(fill);
                res.appendChild(bar);
                if (ps.pending) {
                    res.appendChild(el('small', 'block tk-wait', 'รอตรวจ ' + num(ps.pending) + ' คน'));
                }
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
        var ps = passStat(x);
        var sent = ps.sent;
        $('tkExTitle').textContent = x.title || 'ภาพรวมชุดสอบ';
        $('tkExSub').textContent = [x.course_code, x.course_name].filter(Boolean).join(' ') + ' · เกณฑ์ผ่าน ' + fixed(x.pass_percent) + '%';

        var res = $('tkExResult');
        res.textContent = '';
        statBox(res, 'ผู้มีสิทธิ์สอบ', num(x.eligible_count) + ' คน');
        statBox(res, 'ส่งคำตอบแล้ว', num(sent) + ' คน', missText(x) || (Number(x.eligible_count) ? 'สอบครบทุกคน' : ''));
        var hasAvg = x.mean_score !== null && x.mean_score !== undefined;
        statBox(res, 'คะแนนเฉลี่ย', hasAvg ? fixed(x.mean_score) : '—', hasAvg ? 'ต่ำสุด ' + fixed(x.min_score) + ' · สูงสุด ' + fixed(x.max_score) : 'ยังไม่มีผลสอบ');
        statBox(res, 'ผ่านเกณฑ์', ps.graded ? ps.pct + '%' : (sent ? 'รอตรวจ' : '—'), sent
            ? 'ผ่าน ' + num(ps.pass) + ' · ไม่ผ่าน ' + num(ps.fail) + ' คน' + (ps.pending ? ' · รอตรวจ ' + num(ps.pending) + ' คน' : '')
            : '');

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
            var courseId = '';
            var n = riskList.filter(function (s) {
                return (s.at_risk_courses || []).some(function (c) {
                    var same = c.course_code === x.course_code;
                    courseId = same ? c.id_courses : courseId;
                    return same;
                });
            }).length;
            rb.hidden = !x.course_code || !n;
            rb.textContent = 'ดูนิสิตต่ำกว่าเกณฑ์ของวิชานี้ (' + num(n) + ' คน)';
            rb.dataset.code = x.course_code || '';
            rb.dataset.course = courseId;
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
            exDialog.close();
            $('tkRiskSearch').value = '';
            $('tkRiskYear').value = '';
            $('tkRiskProgram').value = '';
            selectTab($('tabRisk'));
            pickCourse(this.dataset.course, this.dataset.code);
            $('tkSheet').scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    }

    // ---------- นิสิตต่ำกว่าเกณฑ์ ----------
    var riskList = [];
    var riskShown = [];
    var riskCourse = null;

    function pickCourse(id, code) {
        var sel = $('tkCourse');
        sel.value = String(id);
        if (sel.value === String(id) && id) {
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            return;
        }
        sel.value = '';
        $('tkRiskSearch').value = code;
        filterRisk();
        syncClear();
    }

    function renderRiskCourse(shown) {
        $('tkRiskCourse').hidden = !riskCourse;
        if (riskCourse) {
            $('tkRiskCourseName').textContent = riskCourse.text;
            $('tkRiskCourseFound').textContent = 'ต่ำกว่าเกณฑ์ ' + num(riskList.length) + ' คน';
        }
        $('tkRiskShown').textContent = riskList.length && shown !== riskList.length ? 'พบ ' + num(shown) + ' จาก ' + num(riskList.length) + ' คน ตามตัวกรอง' : '';
    }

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
        setCount('tkRiskCount', riskList.length);
        renderRiskCourse(list.length);
        $('tkRiskExport').disabled = !list.length;
        if (!list.length) {
            $('tkRiskFoot').hidden = true;
            tableEmpty(body, canResults ? 5 : 4, riskList.length ? 'ไม่พบนิสิตที่ตรงกับเงื่อนไข' : 'ไม่มีนิสิต' + ({ first: 'ที่สอบครั้งแรกและ', retake: 'ที่สอบซ่อมและ' }[$('tkAttempt').value] || 'ที่') + 'ผลสอบต่ำกว่าเกณฑ์');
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
                var t = el(riskCourse ? 'span' : 'button', 'tag tag--warm' + (riskCourse ? '' : ' tk-pick'), c.course_code);
                t.title = c.course_name || '';
                if (!riskCourse) {
                    t.type = 'button';
                    t.title = 'ดูเฉพาะวิชา ' + c.course_code + ' ' + (c.course_name || '');
                    t.setAttribute('aria-label', t.title);
                    t.dataset.course = c.id_courses;
                    t.dataset.code = c.course_code;
                }
                wrap.appendChild(t);
            });
            cs.appendChild(wrap);
            tr.appendChild(cs);
            body.appendChild(tr);
            if (canResults) {
                resultToggle(tr, s);
            }
        });
    }

    // ---------- ผลสอบรายชุดของนิสิต ----------
    var canResults = !!$('tkRisk') && $('tkRisk').dataset.results === '1';
    var resultCache = {};
    var resultLabels = { passed: ['ผ่าน', 'published'], failed: ['ไม่ผ่าน', 'closed'], pending: ['รอตรวจ', 'draft'], absent: ['ขาดสอบ', 'archived'], in_progress: ['กำลังทำ', 'live'], notyet: ['ยังไม่ได้สอบ', 'draft'] };

    function resultStatus(r) {
        if (r.status === 'not_started') {
            return 'notyet';
        }
        if (r.status !== 'absent') {
            return r.status;
        }
        var exam = scoreList.filter(function (x) { return String(x.id_exams) === String(r.id_exams); })[0];
        if (exam && exam.status !== 'published') {
            return exam.status === 'draft' ? 'notyet' : 'absent';
        }
        var close = r.close_at ? new Date(String(r.close_at).replace(' ', 'T')) : null;
        return close && close > new Date() ? 'notyet' : 'absent';
    }
    var chevron = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

    function resultTable(list) {
        var wrap = el('div', 'table-wrap');
        var t = el('table', 'table tk-res');
        var head = el('tr');
        [['วิชา', ''], ['ชุดสอบ', ''], ['คะแนน', 'center'], ['เกณฑ์ผ่าน', 'center'], ['ผล', 'center']].forEach(function (h) {
            var th = el('th', h[1], h[0]);
            th.scope = 'col';
            head.appendChild(th);
        });
        var thead = el('thead');
        thead.appendChild(head);
        t.appendChild(thead);
        var tb = el('tbody');
        list.forEach(function (r) {
            var tr = el('tr', r.status === 'failed' ? 'is-fail' : '');
            var c = el('td', 'nowrap');
            c.appendChild(el('span', 'cat-code', r.course_code));
            c.title = r.course_name || '';
            tr.appendChild(c);
            var ex = el('td');
            ex.appendChild(el('span', 'block', r.exam_title));
            var meta = [r.term_label, r.attempt_count > 1 ? 'สอบ ' + r.attempt_count + ' ครั้ง' : '', r.make_up_status ? 'มีคำขอสอบชดเชย' : ''].filter(Boolean).join(' · ');
            if (meta) {
                ex.appendChild(el('small', 'muted', meta));
            }
            tr.appendChild(ex);
            tr.appendChild(el('td', 'center nowrap', r.percent === null || r.percent === undefined ? '—' : fixed(r.percent) + '%'));
            tr.appendChild(el('td', 'center nowrap', fixed(r.pass_percent) + '%'));
            var lab = resultLabels[resultStatus(r)] || [r.status, 'draft'];
            var st = el('td', 'center');
            st.appendChild(el('span', 'badge ex-status--' + lab[1], lab[0]));
            tr.appendChild(st);
            tb.appendChild(tr);
        });
        t.appendChild(tb);
        wrap.appendChild(t);
        return wrap;
    }

    function resultBox(box, s) {
        box.textContent = '';
        box.appendChild(el('p', 'muted', 'กำลังโหลดผลสอบ…'));
        var term = $('tkTerm').value;
        var key = s.id_users + '|' + term;
        if (!resultCache[key]) {
            resultCache[key] = Api.get('/api/admin/students/' + encodeURIComponent(s.id_users) + '/exam-results' + (term ? '?academic_terms_id=' + encodeURIComponent(term) : ''), { quiet: true });
        }
        resultCache[key].then(function (res) {
            box.textContent = '';
            if (!res.ok) {
                delete resultCache[key];
                box.appendChild(el('p', 'is-error', res.error && res.error.message ? res.error.message : 'โหลดผลสอบไม่สำเร็จ'));
                return;
            }
            var list = res.data.results || [];
            if (!list.length) {
                box.appendChild(el('p', 'muted', 'ยังไม่มีผลสอบในภาคการศึกษานี้'));
                return;
            }
            var count = function (st) { return list.filter(function (r) { return resultStatus(r) === st; }).length; };
            box.appendChild(el('p', 'tk-res__sum', 'ผลรายชุดสอบ ' + num(list.length) + ' ชุด · ผ่าน ' + num(count('passed')) + ' · ไม่ผ่าน ' + num(count('failed')) + ' · รอตรวจ ' + num(count('pending')) + ' · ขาดสอบ ' + num(count('absent')) + (count('in_progress') ? ' · กำลังทำ ' + num(count('in_progress')) : '') + (count('notyet') ? ' · ยังไม่ได้สอบ ' + num(count('notyet')) : '')));
            box.appendChild(resultTable(list));
            box.appendChild(el('small', 'muted', 'อ่านอย่างเดียว · ระบบบันทึกการเปิดดูข้อมูลนี้ไว้ตรวจสอบย้อนหลัง'));
        });
    }

    function resultToggle(tr, s) {
        var td = el('td', 'tk-col-more');
        var btn = el('button', 'sr-more sr-more--toggle');
        btn.type = 'button';
        btn.setAttribute('aria-expanded', 'false');
        btn.setAttribute('aria-label', 'ดูผลสอบรายชุดของ ' + s.display_name);
        btn.insertAdjacentHTML('beforeend', chevron);
        td.appendChild(btn);
        tr.appendChild(td);
        tr.classList.add('sr-row--more');
        var sub = null;
        tr.addEventListener('click', function (e) {
            if (e.target.closest('a') || (e.target.closest('button') && e.target.closest('button') !== btn)) {
                return;
            }
            var open = btn.getAttribute('aria-expanded') !== 'true';
            btn.setAttribute('aria-expanded', String(open));
            tr.classList.toggle('is-open', open);
            if (open) {
                sub = el('tr', 'sr-sub');
                var c = el('td');
                c.colSpan = tr.children.length;
                var box = el('div', 'sr-sub__box tk-res__box');
                box.setAttribute('aria-live', 'polite');
                c.appendChild(box);
                sub.appendChild(c);
                tr.parentNode.insertBefore(sub, tr.nextSibling);
                resultBox(box, s);
            } else if (sub) {
                sub.remove();
                sub = null;
            }
        });
    }

    function filterRisk() {
        riskPage = 1;
        renderRisk();
    }

    if ($('tkRisk')) {
        $('tkRiskRows').addEventListener('click', function (e) {
            var b = e.target.closest('.tk-pick');
            if (b) {
                pickCourse(b.dataset.course, b.dataset.code);
            }
        });
        $('tkRiskAll').addEventListener('click', function () {
            $('tkCourse').value = '';
            $('tkCourse').dispatchEvent(new Event('change', { bubbles: true }));
            $('tkCourse').focus({ preventScroll: true });
        });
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
        var course = $('tkCourse').value;
        var params = [];
        if (term) {
            params.push('academic_terms_id=' + encodeURIComponent(term));
        }
        if (course) {
            params.push('courses_id=' + encodeURIComponent(course));
        }
        if ($('tkAttempt').value !== 'all') {
            params.push('attempt_type=' + encodeURIComponent($('tkAttempt').value));
        }
        var qs = params.length ? '?' + params.join('&') : '';
        var chosenCourse = course ? { id: course, text: courseText() } : null;
        syncClear();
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
                setCount('tkRiskCount', 0);
                riskCourse = chosenCourse;
                renderRiskCourse(0);
                $('tkRiskCourse').hidden = true;
                $('tkRiskFoot').hidden = true;
                $('tkRiskExport').disabled = true;
                tableEmpty($('tkRiskRows'), 4, 'โหลดรายชื่อไม่สำเร็จ: ' + res.error.message);
                return;
            }
            riskList = (res.data || {}).students || [];
            riskCourse = chosenCourse;
            buildRiskFilters();
            renderRisk();
        });
    }

    // ---------- ส่งออก ----------
    var cell = Api.csvCell;

    function courseText() {
        var sel = $('tkCourse');
        return sel.value ? sel.options[sel.selectedIndex].textContent : 'ทุกรายวิชา';
    }

    function attemptText() {
        var sel = $('tkAttempt');
        return sel.options[sel.selectedIndex].textContent;
    }

    function termText() {
        var sel = $('tkTerm');
        return sel.value ? sel.options[sel.selectedIndex].textContent.replace(/\s*\(ปัจจุบัน\)$/, '') : 'ทุกภาคการศึกษา';
    }

    function plain(v) {
        var n = Number(v);
        return v !== null && v !== undefined && v !== '' && isFinite(n) ? Math.round(n * 100) / 100 : '';
    }

    function stamp() {
        var d = new Date();
        return d.getDate() + ' ' + months[d.getMonth()] + ' ' + (d.getFullYear() + 543) + ' เวลา '
            + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' น.';
    }

    function yearText(k) {
        return Number(k) ? 'ปี ' + k : 'ไม่ระบุชั้นปี';
    }

    var statusText = { draft: 'ร่าง', published: 'เผยแพร่', closed: 'ปิดสอบแล้ว', archived: 'เก็บถาวร' };
    var xDialog = window.UI && UI.modal ? UI.modal($('tkExport')) : null;
    var xSource = null;

    function radioSet(legend, name, options) {
        var fs = el('fieldset', 'sr-export__set');
        fs.appendChild(el('legend', '', legend));
        options.forEach(function (o, i) {
            var lab = el('label', 'sr-export__opt');
            var r = el('input');
            r.type = 'radio';
            r.name = name;
            r.value = o[0];
            r.checked = i === 0;
            lab.appendChild(r);
            lab.appendChild(document.createTextNode(' ' + o[1]));
            if (o[2]) {
                lab.appendChild(el('span', 'muted', '(' + o[2] + ')'));
            }
            fs.appendChild(lab);
        });
        return fs;
    }

    function checkSet(legend, name, options, list) {
        var fs = el('fieldset', 'sr-export__set');
        fs.appendChild(el('legend', '', legend));
        var box = el('div', list ? 'sr-export__pick' : '');
        if (list) {
            box.style.marginLeft = '0';
            var bar = el('div', 'sr-export__pickbar');
            [['เลือกทั้งหมด', true], ['ล้าง', false]].forEach(function (b) {
                var btn = el('button', 'btn btn--ghost btn--sm', b[0]);
                btn.type = 'button';
                btn.addEventListener('click', function () {
                    box.querySelectorAll('input').forEach(function (c) { c.checked = b[1]; });
                    updateCount();
                });
                bar.appendChild(btn);
            });
            box.appendChild(bar);
        }
        var wrap = el('div', list ? 'sr-export__picklist' : 'sr-export__checks');
        options.forEach(function (o) {
            var lab = el('label', 'sr-export__check');
            var c = el('input');
            c.type = 'checkbox';
            c.name = name;
            c.value = o[0];
            c.checked = true;
            lab.appendChild(c);
            lab.appendChild(el('span', '', o[1]));
            wrap.appendChild(lab);
        });
        box.appendChild(wrap);
        fs.appendChild(box);
        return fs;
    }

    function picked(name) {
        var m = {};
        $('tkXForm').querySelectorAll('input[name="' + name + '"]:checked').forEach(function (c) { m[c.value] = true; });
        return m;
    }

    function radio(name) {
        var c = $('tkXForm').querySelector('input[name="' + name + '"]:checked');
        return c ? c.value : '';
    }

    function allChecked(name) {
        var f = $('tkXForm');
        return f.querySelectorAll('input[name="' + name + '"]').length === f.querySelectorAll('input[name="' + name + '"]:checked').length;
    }

    function uniq(list, key, label) {
        var seen = {};
        var out = [];
        list.forEach(function (x) {
            var k = String(key(x));
            if (!seen[k]) {
                seen[k] = true;
                out.push([k, label(x)]);
            }
        });
        return out;
    }

    // ---------- แหล่งข้อมูลสรุปผลคะแนน ----------
    var scoreSource = {
        title: 'สรุปผลคะแนน',
        file: 'exam-summary',
        build: function (box) {
            box.appendChild(radioSet('ระดับรายละเอียด', 'level', [['summary', 'คอลัมน์หลัก', 'ชุดสอบ วิชา จำนวนผู้สอบ คะแนนเฉลี่ย ผ่าน/ไม่ผ่าน'], ['full', 'ครบทุกคอลัมน์', 'เพิ่มคะแนนต่ำสุด/สูงสุด หลักสูตร สถานะ และไม่ผ่านแยกตามชั้นปี']]));
            box.appendChild(radioSet('ชุดสอบ', 'result', [['all', 'ทุกชุดสอบ (' + num(scoreList.length) + ' ชุด)'], ['sent', 'เฉพาะชุดสอบที่มีผู้ส่งคำตอบแล้ว']]));
            var st = uniq(scoreList, function (x) { return x.status; }, function (x) { return statusText[x.status] || x.status; });
            if (st.length > 1) {
                box.appendChild(checkSet('สถานะชุดสอบ', 'status', st));
            }
            var cs = uniq(scoreList, function (x) { return x.course_code; }, function (x) { return [x.course_code, x.course_name].filter(Boolean).join(' '); });
            if (cs.length > 1) {
                box.appendChild(checkSet('รายวิชา', 'course', cs, true));
            }
        },
        items: function () {
            var res = radio('result');
            var st = picked('status');
            var cs = picked('course');
            var hasSt = $('tkXForm').querySelector('input[name="status"]');
            var hasCs = $('tkXForm').querySelector('input[name="course"]');
            return scoreList.filter(function (x) {
                return (res !== 'sent' || Number(x.submitted_count) > 0)
                    && (!hasSt || st[x.status])
                    && (!hasCs || cs[x.course_code]);
            });
        },
        wide: function () { return radio('level') === 'full'; },
        head: function () {
            return radio('level') === 'full'
                ? ['ชุดสอบ', 'รหัสวิชา', 'ชื่อวิชา', 'หลักสูตร', 'สถานะ', 'เกณฑ์ผ่าน (%)', 'ผู้มีสิทธิ์สอบ', 'ส่งคำตอบแล้ว', 'กำลังทำ', 'ยังไม่ได้สอบ', 'ขาดสอบ', 'คะแนนเฉลี่ย', 'คะแนนต่ำสุด', 'คะแนนสูงสุด', 'ผ่าน', 'ไม่ผ่าน', 'รอตรวจ', 'ร้อยละที่ผ่าน (จากที่ตรวจแล้ว)', 'ไม่ผ่านแยกตามชั้นปี']
                : ['ชุดสอบ', 'รหัสวิชา', 'ชื่อวิชา', 'ผู้มีสิทธิ์สอบ', 'ส่งคำตอบแล้ว', 'คะแนนเฉลี่ย', 'ผ่าน', 'ไม่ผ่าน', 'รอตรวจ', 'ร้อยละที่ผ่าน (จากที่ตรวจแล้ว)'];
        },
        rows: function (list) {
            var full = radio('level') === 'full';
            return list.map(function (x) {
                var ps = passStat(x);
                var sent = ps.sent;
                var pct = ps.pct === null ? '' : ps.pct;
                var wait = sent ? ps.pending : '';
                if (!full) {
                    return [x.title, x.course_code, x.course_name, plain(x.eligible_count), sent, plain(x.mean_score), plain(x.passed_count), plain(x.failed_count), wait, pct];
                }
                var m = yearMap(x.failed_by_year_level);
                var years = Object.keys(m).filter(function (k) { return Number(m[k]) > 0; }).sort(function (a, b) { return a - b; }).map(function (k) {
                    return yearText(k) + ': ' + m[k];
                }).join(' / ');
                return [x.title, x.course_code, x.course_name, x.program_name, statusText[x.status] || x.status, plain(x.pass_percent), plain(x.eligible_count), sent, plain(x.in_progress_count), plain(x.not_started_count), plain(x.absent_count), plain(x.mean_score), plain(x.min_score), plain(x.max_score), plain(x.passed_count), plain(x.failed_count), wait, pct, years];
            });
        },
        summary: function (list) {
            var t = sumStat(list);
            var out = [['ชุดสอบ', num(list.length) + ' ชุด'], ['ส่งคำตอบแล้ว', num(t.sent) + ' คน'], ['ผ่านเกณฑ์', num(t.pass) + ' คน' + (t.graded ? ' (' + t.pct + '%)' : '')], ['ไม่ผ่านเกณฑ์', num(t.fail) + ' คน']];
            if (t.pending) {
                out.push(['รอตรวจ', num(t.pending) + ' คน']);
            }
            return out;
        },
        conditions: function () {
            var parts = [];
            if (radio('result') === 'sent') {
                parts.push('เฉพาะชุดสอบที่มีผู้ส่งคำตอบแล้ว');
            }
            if ($('tkXForm').querySelector('input[name="status"]') && !allChecked('status')) {
                parts.push('สถานะ: ' + Object.keys(picked('status')).map(function (k) { return statusText[k] || k; }).join(', '));
            }
            if ($('tkXForm').querySelector('input[name="course"]') && !allChecked('course')) {
                parts.push('รายวิชา: ' + Object.keys(picked('course')).join(', '));
            }
            return parts;
        },
        unit: 'ชุดสอบ'
    };

    // ---------- แหล่งข้อมูลนิสิตต่ำกว่าเกณฑ์ ----------
    var riskSource = {
        title: 'นิสิตที่ผลสอบต่ำกว่าเกณฑ์',
        file: 'at-risk-students',
        build: function (box) {
            box.appendChild(radioSet('ระดับรายละเอียด', 'level', [['person', 'นิสิต 1 คนต่อ 1 แถว'], ['course', 'แยกรายวิชา', 'นิสิต 1 คนอาจมีหลายแถว เหมาะกับกรองใน Excel']]));
            var filtered = riskShown.length !== riskList.length;
            box.appendChild(radioSet('ขอบเขต', 'scope', filtered
                ? [['shown', 'ตามตัวกรองบนหน้า (' + num(riskShown.length) + ' คน)'], ['all', 'ทั้งหมด (' + num(riskList.length) + ' คน)']]
                : [['all', 'ทั้งหมด (' + num(riskList.length) + ' คน)']]));
            var ys = uniq(riskList.slice().sort(function (a, b) { return (Number(a.current_year_level) || 99) - (Number(b.current_year_level) || 99); }),
                function (s) { return s.current_year_level || ''; }, function (s) { return yearText(s.current_year_level); });
            if (ys.length > 1) {
                box.appendChild(checkSet('ชั้นปี', 'year', ys));
            }
            var max = riskList.reduce(function (m, s) { return Math.max(m, courseCount(s)); }, 0);
            if (max > 1) {
                var opts = [['1', 'ทุกคน']];
                for (var i = 2; i <= Math.min(max, 4); i++) {
                    opts.push([String(i), 'ต่ำกว่าเกณฑ์ตั้งแต่ ' + i + ' วิชาขึ้นไป']);
                }
                box.appendChild(radioSet('จำนวนวิชาที่ต่ำกว่าเกณฑ์', 'min', opts));
            }
        },
        items: function () {
            var base = radio('scope') === 'shown' ? riskShown : riskList;
            var ys = picked('year');
            var hasY = $('tkXForm').querySelector('input[name="year"]');
            var min = Number(radio('min')) || 1;
            return base.filter(function (s) {
                return (!hasY || ys[String(s.current_year_level || '')]) && courseCount(s) >= min;
            });
        },
        wide: function () { return false; },
        head: function () {
            return radio('level') === 'course'
                ? ['รหัสนิสิต', 'ชื่อ-นามสกุล', 'หลักสูตร', 'ชั้นปี', 'รหัสวิชา', 'ชื่อวิชา']
                : ['รหัสนิสิต', 'ชื่อ-นามสกุล', 'หลักสูตร', 'ชั้นปี', 'จำนวนวิชาที่ต่ำกว่าเกณฑ์', 'วิชาที่ต่ำกว่าเกณฑ์'];
        },
        rows: function (list) {
            var out = [];
            var byCourse = radio('level') === 'course';
            list.forEach(function (s) {
                var cs = s.at_risk_courses || [];
                if (byCourse) {
                    cs.forEach(function (c) { out.push([s.student_code, s.display_name, s.program_name, s.current_year_level || '', c.course_code, c.course_name || '']); });
                } else {
                    out.push([s.student_code, s.display_name, s.program_name, s.current_year_level || '', courseCount(s), cs.map(function (c) { return c.course_code + ' ' + (c.course_name || ''); }).join(' / ')]);
                }
            });
            return out;
        },
        summary: function (list) {
            var years = {};
            list.forEach(function (s) { var k = s.current_year_level || ''; years[k] = (years[k] || 0) + 1; });
            return [['นิสิตที่ต้องติดตาม', num(list.length) + ' คน']].concat(Object.keys(years).sort(function (a, b) { return (Number(a) || 99) - (Number(b) || 99); }).map(function (k) {
                return [yearText(k), num(years[k]) + ' คน'];
            }));
        },
        conditions: function () {
            var parts = [];
            if (radio('scope') === 'shown') {
                var q = $('tkRiskSearch').value.trim();
                var y = $('tkRiskYear');
                var pg = $('tkRiskProgram');
                if (q) {
                    parts.push('คำค้น "' + q + '"');
                }
                if (y.value) {
                    parts.push(y.options[y.selectedIndex].textContent);
                }
                if (pg.value) {
                    parts.push('หลักสูตร ' + pg.value);
                }
            }
            if ($('tkXForm').querySelector('input[name="year"]') && !allChecked('year')) {
                parts.push('ชั้นปี: ' + Object.keys(picked('year')).map(yearText).join(', '));
            }
            if (Number(radio('min')) > 1) {
                parts.push('ต่ำกว่าเกณฑ์ตั้งแต่ ' + radio('min') + ' วิชาขึ้นไป');
            }
            parts.push(radio('level') === 'course' ? 'แยกรายวิชา' : 'นิสิต 1 คนต่อ 1 แถว');
            return parts;
        },
        unit: 'คน'
    };

    // ---------- หน้าต่างส่งออก ----------
    function openExport(source, trigger) {
        if (!xDialog) {
            return;
        }
        xSource = source;
        $('tkXSub').textContent = source.title + ' · ' + termText() + ' · ' + courseText() + ' · ' + attemptText();
        var box = $('tkXBody');
        box.textContent = '';
        source.build(box);
        updateCount();
        xDialog.open(trigger);
    }

    function updateCount() {
        if (!xSource) {
            return;
        }
        var n = xSource.rows(xSource.items()).length;
        $('tkXCount').textContent = n ? 'จะส่งออก ' + num(n) + ' แถว' : 'ไม่มีข้อมูลตามเงื่อนไขที่เลือก';
        $('tkXCount').classList.toggle('is-empty', !n);
        $('tkXGo').disabled = !n;
        $('tkXGo').textContent = radio('format') === 'pdf' ? 'เปิดหน้าพิมพ์ / PDF' : 'ดาวน์โหลด Excel';
    }

    $('tkXForm').addEventListener('change', updateCount);
    $('tkXForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var list = xSource.items();
        var rows = xSource.rows(list);
        if (!rows.length) {
            return;
        }
        var meta = $('tkXForm').elements.meta.checked;
        var cond = ['ภาคการศึกษา: ' + termText(), 'รายวิชา: ' + courseText(), 'การสอบ: ' + attemptText()].concat(xSource.conditions());
        var head = xSource.head();
        xDialog.close();
        if (radio('format') === 'pdf') {
            printReport(head, rows, list, cond, meta);
        } else {
            downloadCsv(head, rows, cond, meta);
        }
    });

    function downloadCsv(head, rows, cond, meta) {
        var top = meta ? [[xSource.title], ['เงื่อนไข', cond.join(' · ')], ['ออกรายงานเมื่อ', stamp()],
            root.dataset.userName ? ['ผู้ออกรายงาน', root.dataset.userName] : null, []].filter(Boolean) : [];
        var csv = '\uFEFF' + top.concat([head], rows).map(function (r) { return r.map(cell).join(','); }).join('\r\n');
        var a = el('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        a.download = xSource.file + '-' + Api.localDay() + '.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        if (window.UI && UI.toast) {
            UI.toast('ดาวน์โหลดไฟล์ Excel แล้ว · ' + num(rows.length) + ' แถว');
        }
    }

    function printReport(head, rows, list, cond, meta) {
        var paper = el('div', 'srp' + (xSource.wide() ? ' srp--wide' : ''));
        paper.id = 'srPrint';
        if (meta) {
            var h = el('header', 'srp__head');
            h.appendChild(el('p', 'srp__org', 'ระบบคลังข้อสอบ คณะพยาบาลศาสตร์ มหาวิทยาลัยบูรพา'));
            h.appendChild(el('h1', '', xSource.title));
            h.appendChild(el('p', 'srp__sub', 'เงื่อนไข: ' + cond.join(' · ')));
            h.appendChild(el('p', 'srp__meta', 'ออกรายงานเมื่อ ' + stamp() + (root.dataset.userName ? ' · โดย ' + root.dataset.userName : '')));
            paper.appendChild(h);
        } else {
            paper.appendChild(el('h1', 'srp__plain', xSource.title));
        }
        var dl = el('dl', 'sr-sum');
        xSource.summary(list).forEach(function (it) {
            var d = el('div');
            d.appendChild(el('dt', '', it[0]));
            d.appendChild(el('dd', '', it[1]));
            dl.appendChild(d);
        });
        paper.appendChild(dl);
        var t = el('table', 'srp__table');
        var thead = el('thead');
        var hr = el('tr');
        head.forEach(function (x) { hr.appendChild(el('th', '', x)); });
        thead.appendChild(hr);
        t.appendChild(thead);
        var tb = el('tbody');
        rows.forEach(function (r) {
            var tr = el('tr');
            r.forEach(function (c) { tr.appendChild(el('td', typeof c === 'number' ? 'num' : '', c === null || c === undefined || c === '' ? '—' : String(c))); });
            tb.appendChild(tr);
        });
        t.appendChild(tb);
        paper.appendChild(t);
        paper.appendChild(el('p', 'srp__foot', (xSource === riskSource ? 'ไม่แสดงคะแนนรายบุคคล · ' : '') + 'ทั้งหมด ' + num(rows.length) + ' แถว'));
        document.body.appendChild(paper);
        document.body.classList.add('is-printing-report');
        var keepTitle = document.title;
        document.title = xSource.title + ' ' + Api.localDay();
        var cleanup = function () {
            window.removeEventListener('afterprint', cleanup);
            document.body.classList.remove('is-printing-report');
            document.title = keepTitle;
            paper.remove();
        };
        window.addEventListener('afterprint', cleanup);
        window.print();
    }

    $('tkScoreExport').addEventListener('click', function () {
        openExport(scoreSource, this);
    });

    if ($('tkRiskExport')) {
        $('tkRiskExport').addEventListener('click', function () {
            openExport(riskSource, this);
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
                Array.prototype.forEach.call(sel.options, function (o) { o.defaultSelected = o.value === String(cur.id_academic_terms); });
                sel.value = String(cur.id_academic_terms);
            }
            sel.disabled = false;
        });
    }

    var courseTerm = null;

    function loadCourses() {
        var sel = $('tkCourse');
        var keep = sel.value;
        var term = $('tkTerm').value;
        courseTerm = term;
        sel.disabled = true;
        return Api.get('/api/reports/tracking-courses' + (term ? '?academic_terms_id=' + encodeURIComponent(term) : ''), { quiet: true }).then(function (res) {
            var list = res.ok ? (res.data || {}).courses || [] : [];
            sel.textContent = '';
            var all = el('option', '', list.length ? 'ทุกรายวิชา (' + list.length + ')' : 'ทุกรายวิชา');
            all.value = '';
            sel.appendChild(all);
            list.forEach(function (c) {
                var o = el('option', '', (c.code ? c.code + ' ' : '') + (c.name || ''));
                o.value = c.id_courses;
                sel.appendChild(o);
            });
            sel.value = list.some(function (c) { return String(c.id_courses) === keep; }) ? keep : '';
            sel.disabled = !list.length;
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
        loadCourses().then(loadScores);
    });
    ['tkCourse', 'tkAttempt'].forEach(function (id) {
        $(id).addEventListener('change', function () {
            scorePage = 1;
            riskPage = 1;
            (courseTerm === $('tkTerm').value ? Promise.resolve() : loadCourses()).then(loadScores);
        });
    });
    if ($('tkRiskSearch')) {
        $('tkRiskSearch').addEventListener('input', filterRisk);
        ['tkRiskYear', 'tkRiskProgram', 'tkRiskSort'].forEach(function (id) {
            $(id).addEventListener('change', filterRisk);
        });
    }
    // ---------- ล้างตัวกรอง ----------
    function filterFields() {
        return ['tkTerm', 'tkCourse', 'tkAttempt', 'tkRiskYear', 'tkRiskProgram', 'tkRiskSort', 'tkRiskSearch'].map($).filter(function (f) { return f && !f.closest('[hidden]'); });
    }

    function baseOf(f) {
        if (f.tagName !== 'SELECT') {
            return '';
        }
        var d = Array.prototype.filter.call(f.options, function (o) { return o.defaultSelected; })[0] || f.options[0];
        return d ? d.value : '';
    }

    function syncClear() {
        $('tkClear').hidden = !filterFields().some(function (f) { return f.value !== baseOf(f); });
    }

    $('tkSheet').addEventListener('input', syncClear);
    $('tkSheet').addEventListener('change', syncClear);
    $('tkClear').addEventListener('click', function () {
        filterFields().forEach(function (f) { f.value = baseOf(f); });
        scorePage = 1;
        riskPage = 1;
        syncClear();
        loadCourses().then(loadScores);
        $('tkTerm').focus({ preventScroll: true });
    });
    ready = true;
    syncClear();
    load();
    loadTerms().then(loadCourses).then(loadScores);
})();
