(function () {
    'use strict';

    var root = document.getElementById('examResult');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var PAGE_SIZE = 10;
    var examId = root.dataset.id;
    var query = new URLSearchParams(window.location.search);
    var term = /^\d+$/.test(query.get('term') || '') ? query.get('term') : '';
    var attempt = ['first', 'retake'].indexOf(query.get('attempt')) !== -1 ? query.get('attempt') : 'all';
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var typeNames = { multiple_choice: 'ปรนัย', true_false: 'ถูก / ผิด', short_answer: 'ตอบสั้น', essay: 'อัตนัย', matching: 'จับคู่' };
    var bloomNames = { remember: 'จำ', understand: 'เข้าใจ', apply: 'นำไปใช้', analyze: 'วิเคราะห์', evaluate: 'ประเมินค่า', create: 'สร้างสรรค์' };
    var bloomOrder = ['remember', 'understand', 'apply', 'analyze', 'evaluate', 'create'];
    var statusNames = { draft: 'ฉบับร่าง', published: 'เผยแพร่แล้ว', closed: 'ปิดสอบแล้ว', archived: 'เก็บถาวร' };
    var items = [];
    var sample = 0;
    var page = 1;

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
        return (Number(v) || 0).toLocaleString('th-TH');
    }

    function val(v) {
        return v === null || v === undefined || v === '' || !isFinite(Number(v)) ? null : Number(v);
    }

    function fixed(v) {
        return val(v) === null ? '—' : val(v).toLocaleString('th-TH', { maximumFractionDigits: 2 });
    }

    function when(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2})/.exec(v || '');
        return m ? Number(m[3]) + ' ' + months[Number(m[2]) - 1] + ' ' + (Number(m[1]) + 543) + ' ' + m[4] + ' น.' : '';
    }

    function yearMap(v) {
        return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    }

    function params(list) {
        var q = list.filter(function (p) { return p[1]; }).map(function (p) { return p[0] + '=' + encodeURIComponent(p[1]); });
        return q.length ? '?' + q.join('&') : '';
    }

    // ---------- ลิงก์กลับ ----------
    var backQuery = '';
    try {
        backQuery = window.sessionStorage.getItem('tkBack') || '';
    } catch (e) {
        backQuery = '';
    }
    if (backQuery.indexOf('?view=results') === 0) {
        root.querySelectorAll('[data-back]').forEach(function (a) { a.href = Api.url('/' + backQuery); });
        document.querySelectorAll('.crumbs [data-back]').forEach(function (a) { a.href = Api.url('/' + backQuery); });
    }

    // ---------- ผลการสอบ ----------
    function renderNone(x, sent) {
        var miss = [['กำลังทำ ', x.in_progress_count], ['ยังไม่ได้สอบ ', x.not_started_count], ['ขาดสอบ ', x.absent_count]].filter(function (p) {
            return Number(p[1]) > 0;
        }).map(function (p) { return p[0] + num(p[1]) + ' คน'; }).join(' · ');
        $('xrNoneTitle').textContent = sent ? 'ส่งคำตอบแล้ว ' + num(sent) + ' คน กำลังรอตรวจ' : 'ยังไม่มีผลสอบ';
        $('xrNoneText').textContent = sent
            ? 'ผลสอบจะแสดงเมื่ออาจารย์ตรวจเสร็จ'
            : (Number(x.eligible_count) ? 'จากผู้มีสิทธิ์สอบ ' + num(x.eligible_count) + ' คน' + (miss ? ' · ' + miss : '') : 'ยังไม่มีผู้มีสิทธิ์สอบในชุดสอบนี้');
    }

    function renderYears(x) {
        var ok = yearMap(x.passed_by_year_level);
        var bad = yearMap(x.failed_by_year_level);
        var keys = Object.keys(Object.assign({}, ok, bad)).filter(function (k) {
            return Number(ok[k]) > 0 || Number(bad[k]) > 0;
        }).sort(function (a, b) { return (Number(a) || 99) - (Number(b) || 99); });
        var body = $('xrYearRows');
        body.textContent = '';
        keys.forEach(function (k) {
            var p = Number(ok[k]) || 0;
            var f = Number(bad[k]) || 0;
            var pct = Math.round(p / (p + f) * 100);
            var tr = el('tr');
            tr.appendChild(el('td', '', Number(k) ? 'ปี ' + k : 'ไม่ระบุชั้นปี'));
            [['ตรวจแล้ว', p + f], ['ผ่าน', p], ['ไม่ผ่าน', f]].forEach(function (c) {
                var td = el('td', 'center', num(c[1]) + ' คน');
                td.dataset.label = c[0];
                tr.appendChild(td);
            });
            var rate = el('td', 'xr-rate');
            rate.dataset.label = 'อัตราผ่าน';
            rate.appendChild(el('span', '', pct + '%'));
            var bar = el('div', 'tk-pass');
            bar.setAttribute('aria-hidden', 'true');
            var fill = el('span');
            fill.style.width = pct + '%';
            bar.appendChild(fill);
            rate.appendChild(bar);
            tr.appendChild(rate);
            body.appendChild(tr);
        });
        $('xrYears').hidden = !keys.length;
    }

    function renderExam(x) {
        var sent = Number(x.submitted_count) || 0;
        var pass = Number(x.passed_count) || 0;
        var fail = Number(x.failed_count) || 0;
        var graded = pass + fail;
        var wait = Math.max(0, sent - graded);
        var hasMean = val(x.mean_score) !== null;
        document.title = x.title + ' · ' + document.title;
        $('xrTitle').textContent = x.title || 'รายละเอียดผลสอบ';
        $('xrSub').textContent = [
            [x.course_code, x.course_name].filter(Boolean).join(' '),
            'เกณฑ์ผ่าน ' + fixed(x.pass_percent) + '%',
            statusNames[x.status] || '',
            x.close_at ? 'กำหนดปิดสอบ ' + when(x.close_at) : ''
        ].filter(Boolean).join(' · ');
        $('xrAll').textContent = num(x.eligible_count);
        $('xrSent').textContent = num(sent);
        $('xrWait').textContent = num(wait);
        $('xrMiss').textContent = num(x.absent_count);
        $('xrAttempt').hidden = attempt === 'all';
        $('xrAttempt').textContent = attempt === 'first' ? 'เฉพาะสอบครั้งแรก' : 'เฉพาะสอบซ่อม (ลงเรียนซ้ำ)';

        var has = graded > 0 || hasMean;
        $('xrNone').hidden = has;
        $('xrHas').hidden = !has;
        if (!has) {
            renderNone(x, sent);
            return;
        }
        $('xrMean').textContent = fixed(x.mean_score);
        $('xrMeanNote').textContent = Number(x.full_score) ? 'จากเต็ม ' + fixed(x.full_score) + ' คะแนน' : '';
        $('xrMax').textContent = fixed(x.max_score);
        $('xrMaxNote').textContent = 'ต่ำสุด ' + fixed(x.min_score);
        $('xrPass').textContent = graded ? num(pass) + ' คน' : 'รอตรวจ';
        $('xrPassNote').textContent = graded ? 'คิดเป็น ' + Math.round(pass / graded * 100) + '% ของที่ตรวจแล้ว' : '';
        $('xrFail').textContent = graded ? num(fail) + ' คน' : 'รอตรวจ';
        $('xrFailNote').textContent = wait ? 'ยังรอตรวจอีก ' + num(wait) + ' คน' : 'ตรวจครบทุกคนแล้ว';
        renderYears(x);
    }

    // ---------- นิสิตต่ำกว่าเกณฑ์ ----------
    function loadRisk(x) {
        if (!$('xrRisk') || !x.courses_id) {
            return;
        }
        Api.get('/api/admin/reports/at-risk-students' + params([['academic_terms_id', term], ['courses_id', x.courses_id], ['attempt_type', attempt === 'all' ? '' : attempt]])).then(function (res) {
            var n = res.ok ? ((res.data || {}).students || []).length : 0;
            $('xrRisk').hidden = !n;
            $('xrRiskText').textContent = 'วิชา ' + x.course_code + ' มีนิสิตต่ำกว่าเกณฑ์ ' + num(n) + ' คน (นับทุกชุดสอบของวิชานี้' + (term ? 'ในภาคที่เลือก' : '') + ')';
            $('xrRiskLink').href = Api.url('/' + params([['view', 'results'], ['tab', 'risk'], ['term', term || 'all'], ['course', x.courses_id], ['attempt', attempt === 'all' ? '' : attempt]]));
        });
    }

    // ---------- ระดับค่าสถิติ ----------
    function diffOf(it) {
        var p = val(it.p_value);
        return p === null ? null : p > 0.8 ? ['ง่าย', 'sky'] : p >= 0.2 ? ['ปานกลาง', 'ok'] : ['ยาก', 'warn'];
    }

    function discOf(it) {
        var r = val(it.r_value);
        return r === null ? null : r >= 0.4 ? ['ดี', 'ok'] : r >= 0.2 ? ['พอใช้', 'sky'] : ['ควรปรับปรุง', 'warn'];
    }

    function needCheck(it) {
        var p = val(it.p_value);
        var r = val(it.r_value);
        return (p !== null && (p > 0.8 || p < 0.2)) || (r !== null && r < 0.2);
    }

    function countBar(title, names, pick) {
        var parts = names.map(function (n) {
            return [n[0], items.filter(function (it) { var v = pick(it); return v && v[0] === n[0]; }).length, n[1]];
        });
        var total = parts.reduce(function (s, p) { return s + p[1]; }, 0);
        var wrap = el('div', 'tk-ex__dist');
        wrap.appendChild(el('h3', '', title));
        var bar = el('div', 'tk-ex__bar');
        bar.setAttribute('aria-hidden', 'true');
        var legend = el('ul', 'tk-ex__legend');
        parts.forEach(function (p) {
            if (p[1]) {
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

    // ---------- คุณภาพข้อสอบ ----------
    function noStat(title, text) {
        $('xrNoStat').hidden = false;
        $('xrStat').hidden = true;
        $('xrNoStatTitle').textContent = title;
        $('xrNoStatText').textContent = text || '';
    }

    function relText(v) {
        return val(v) === null ? 'คำนวณไม่ได้' : val(v) >= 0.7 ? 'อยู่ในเกณฑ์ดี' : 'ต่ำกว่า 0.70';
    }

    function renderQuality(data) {
        var st = data.current || data.statistics;
        if (!st || !Number(st.sample_size)) {
            noStat('ยังไม่มีค่าสถิติของชุดสอบนี้', 'จะแสดงเมื่ออาจารย์ตรวจข้อสอบเสร็จ');
            return;
        }
        items = data.item_statistics || [];
        sample = Number(st.sample_size) || 0;
        $('xrWhen').textContent = 'คำนวณเมื่อ ' + when(st.calculated_at);
        $('xrItems').textContent = num(items.length) + ' ข้อ';
        $('xrItemsNote').textContent = 'คำนวณจากผู้สอบ ' + num(sample) + ' คน';
        $('xrSd').textContent = fixed(st.sd_score);
        $('xrSdNote').textContent = 'คะแนนเฉลี่ย ' + fixed(st.mean_score);
        $('xrKr').textContent = fixed(st.reliability_kr20);
        $('xrKrNote').textContent = relText(st.reliability_kr20);
        $('xrAlpha').textContent = fixed(st.reliability_cronbach_alpha);
        $('xrAlphaNote').textContent = relText(st.reliability_cronbach_alpha);
        $('xrNoStat').hidden = true;
        $('xrStat').hidden = false;
        if (!items.length) {
            return;
        }
        var blooms = {};
        items.forEach(function (it) {
            var b = Api.bloomKey(it.bloom_levels_code);
            blooms[b] = (blooms[b] || 0) + 1;
        });
        var box = $('xrDists');
        box.textContent = '';
        box.appendChild(countBar('ความยาก (ค่า p)', [['ง่าย', 'sky'], ['ปานกลาง', 'ok'], ['ยาก', 'warn']], diffOf));
        box.appendChild(countBar('อำนาจจำแนก (ค่า r)', [['ดี', 'ok'], ['พอใช้', 'sky'], ['ควรปรับปรุง', 'warn']], discOf));
        var bw = el('div', 'tk-ex__dist');
        bw.appendChild(el('h3', '', 'ระดับ Bloom'));
        var tags = el('div', 'tk-courses');
        bloomOrder.concat(Object.keys(blooms).filter(function (k) { return bloomOrder.indexOf(k) === -1; })).forEach(function (k) {
            if (blooms[k]) {
                tags.appendChild(el('span', 'tag', (bloomNames[k] || k || 'ไม่ระบุ') + ' · ' + num(blooms[k]) + ' ข้อ'));
            }
        });
        bw.appendChild(tags);
        box.appendChild(bw);
        $('xrItemBox').hidden = false;
        $('xrShow').options[1].textContent = 'ข้อที่ควรตรวจสอบ (' + num(items.filter(needCheck).length) + ')';
        renderItems();
    }

    // ---------- รายข้อ ----------
    function levelCell(label, value, level) {
        var td = el('td');
        td.dataset.label = label;
        td.appendChild(el('span', 'xr-val', val(value) === null ? '—' : val(value).toFixed(2)));
        if (level) {
            td.appendChild(el('span', 'xr-level xr-level--' + level[1], level[0]));
        }
        return td;
    }

    function renderItems() {
        var sort = $('xrSort').value;
        var key = { hard: 'p_value', disc: 'r_value' }[sort];
        var list = items.map(function (it, i) { return { it: it, no: Number(it.sort_order) || i + 1 }; });
        if ($('xrShow').value) {
            list = list.filter(function (r) { return needCheck(r.it); });
        }
        list.sort(function (a, b) {
            if (key) {
                var x = val(a.it[key]), y = val(b.it[key]);
                if (x !== y) {
                    return x === null ? 1 : y === null ? -1 : x - y;
                }
            }
            return a.no - b.no;
        });
        var body = $('xrItemRows');
        body.textContent = '';
        var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
        page = Math.min(page, pages);
        var start = (page - 1) * PAGE_SIZE;
        if (!list.length) {
            var none = el('tr');
            var td = el('td');
            td.colSpan = 6;
            var box = el('div', 'empty');
            box.appendChild(el('b', '', 'ไม่มีข้อที่ควรตรวจสอบ'));
            td.appendChild(box);
            none.appendChild(td);
            body.appendChild(none);
        }
        list.slice(start, start + PAGE_SIZE).forEach(function (r) {
            var it = r.it;
            var tr = el('tr');
            tr.appendChild(el('td', 'nowrap xr-no', 'ข้อ ' + num(r.no)));
            tr.appendChild(el('td', '', typeNames[it.question_type] || it.question_type || '—'));
            tr.appendChild(el('td', '', bloomNames[Api.bloomKey(it.bloom_levels_code)] || it.bloom_levels_code || '—'));
            var ok = el('td', 'center nowrap', num(it.correct_count) + ' จาก ' + num(sample) + ' คน');
            ok.dataset.label = 'ได้คะแนนเต็มข้อ';
            tr.appendChild(ok);
            tr.appendChild(levelCell('ความยาก', it.p_value, diffOf(it)));
            tr.appendChild(levelCell('อำนาจจำแนก', it.r_value, discOf(it)));
            body.appendChild(tr);
        });
        $('xrFoot').hidden = !list.length;
        $('xrRange').textContent = 'แสดง ' + num(start + 1) + ' – ' + num(Math.min(start + PAGE_SIZE, list.length)) + ' จาก ' + num(list.length) + ' ข้อ';
        var nav = $('xrPager');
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
    }

    $('xrPager').addEventListener('click', function (e) {
        var b = e.target.closest('[data-page]');
        if (!b) {
            return;
        }
        page = Number(b.dataset.page);
        renderItems();
        $('xrItemBox').scrollIntoView({ block: 'start' });
        $('xrPager').querySelector('.is-current').focus({ preventScroll: true });
    });
    ['xrShow', 'xrSort'].forEach(function (id) {
        $(id).addEventListener('change', function () {
            page = 1;
            renderItems();
        });
    });

    // ---------- โหลดข้อมูล ----------
    function fail(res) {
        $('xrTitle').textContent = 'เปิดผลสอบไม่ได้';
        $('xrResult').hidden = true;
        $('xrQuality').hidden = true;
        UI.loadFailed($('xrError'), res, { href: '/?view=results', label: '← กลับไปผลสอบ', missing: 'ชุดสอบนี้อาจถูกลบไปแล้ว หรือลิงก์ไม่ถูกต้อง' });
    }

    function loadExam(termId) {
        return Api.get('/api/admin/reports/exam-summary' + params([['academic_terms_id', termId], ['attempt_type', attempt === 'all' ? '' : attempt]])).then(function (res) {
            if (!res.ok) {
                fail(res);
                return;
            }
            var x = ((res.data || {}).exams || []).filter(function (e) { return String(e.id_exams) === examId; })[0];
            if (!x && termId) {
                term = '';
                return loadExam('');
            }
            if (!x) {
                fail({ status: 404, error: { message: 'ไม่พบชุดสอบนี้' } });
                return;
            }
            renderExam(x);
            loadRisk(x);
        });
    }

    loadExam(term);
    Api.get('/exams/' + encodeURIComponent(examId) + '/statistics').then(function (res) {
        if (!res.ok) {
            if (res.status === 404) {
                renderQuality({});
            } else {
                noStat('โหลดค่าสถิติไม่สำเร็จ', res.error.message);
            }
            return;
        }
        renderQuality(res.data || {});
    });
})();
