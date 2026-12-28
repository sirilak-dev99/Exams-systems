(function () {
    'use strict';

    var root = document.getElementById('examBuilder');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var bloom = JSON.parse(root.dataset.bloom || '{}');
    var bloomCodes = Object.keys(bloom);
    var kindTitle = { quiz: 'สอบเก็บคะแนน', midterm: 'สอบกลางภาค', final: 'สอบปลายภาค', pre_post: 'Pre/Post-test' };
    var kindDefaults = { quiz: [30, 10], midterm: [60, 35], final: [120, 50], pre_post: [20, 10] };
    var showLabels = { after_announce: 'เมื่ออาจารย์ประกาศผล', after_submit: 'ทันทีหลังส่ง', after_close: 'หลังปิดการสอบ', never: 'ไม่แสดง' };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text !== undefined && text !== null) {
            node.textContent = text;
        }
        return node;
    }

    function option(value, label) {
        var o = el('option', '', label);
        o.value = value;
        return o;
    }

    function radio(name) {
        var on = root.querySelector('input[name="' + name + '"]:checked');
        return on ? on.value : '';
    }

    function setRadio(name, value) {
        var input = Array.prototype.filter.call(root.querySelectorAll('input[name="' + name + '"]'), function (n) { return n.value === String(value); })[0];
        if (input) {
            input.checked = true;
        }
    }

    function setFieldError(input, text) {
        var box = $(input.id + 'Error');
        input.setAttribute('aria-invalid', text ? 'true' : 'false');
        if (box) {
            box.textContent = text || '';
            box.hidden = !text;
        }
    }

    function setAlert(box, text) {
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }


    function toast(text, kind) {
        UI.toast(text, kind || 'info');
    }

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function code(id) {
        return Api.questionCode(id);
    }

    function dateKey(d) {
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }

    function hm(d) {
        return pad(d.getHours()) + ':' + pad(d.getMinutes());
    }

    function dayText(d) {
        var today = new Date();
        var tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
        if (dateKey(d) === dateKey(today)) {
            return 'วันนี้';
        }
        if (dateKey(d) === dateKey(tomorrow)) {
            return 'พรุ่งนี้';
        }
        return d.getDate() + ' ' + months[d.getMonth()] + ' ' + (d.getFullYear() + 543);
    }

    function addMinutes(d, m) {
        return new Date(d.getTime() + m * 60000);
    }

    function sql(d) {
        return dateKey(d) + ' ' + hm(d) + ':00';
    }

    function parseSql(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(value || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
    }

    // ---------- สถานะ ----------
    var offerings = {};
    var allQuestions = null;
    var chapters = [];
    var bank = [];
    var want = {};
    var perScore = 1;
    var ruleScore = {};
    var picked = [];
    var members = [];
    var sectionsById = {};
    var titleTouched = false;
    var timeTouched = false;
    var copyId = new URLSearchParams(window.location.search).get('copy');
    copyId = copyId && /^\d+$/.test(copyId) ? copyId : null;
    var editId = new URLSearchParams(window.location.search).get('edit');
    editId = editId && /^\d+$/.test(editId) ? editId : null;
    var sourceId = editId || copyId;
    var makeup = !!copyId && new URLSearchParams(window.location.search).get('makeup') === '1';
    var capOn = makeup;
    var makeupTags = {};
    var allOfferings = {};
    var pulledScore = {};
    var scoreOverride = {};
    var orderDirty = false;
    var existingElig = [];
    var editStatus = 'draft';
    var lockQuestions = false;
    var lockSections = false;
    var readOnly = false;
    var createdId = null;
    var originalSections = [];
    var originalQ = {};
    var originalOrder = '';
    var offeringSel = $('ebOffering');

    function currentOffering() {
        return offerings[offeringSel.value] || null;
    }

    function checkedSections() {
        return Array.prototype.filter.call($('ebSections').querySelectorAll('input'), function (n) { return n.checked; })
            .map(function (n) { return sectionsById[n.value]; });
    }

    // ---------- ชื่อชุดสอบ ----------
    function showName() {
        var name = $('ebTitle').value.trim();
        $('ebName').hidden = !name;
        $('ebNameText').textContent = name;
        $('ebNameEdit').hidden = $('ebTitle').disabled;
    }

    function autoTitle() {
        if (titleTouched) {
            return;
        }
        var o = currentOffering();
        if (!o) {
            $('ebTitle').value = '';
            showName();
            return;
        }
        var secs = checkedSections().map(function (s) { return s.section_no; });
        $('ebTitle').value = [kindTitle[radio('kind')], o.course_code, secs.length ? 'กลุ่ม ' + secs.join(', ') : '', o.term_no + '/' + o.academic_year]
            .filter(Boolean).join(' ');
        setFieldError($('ebTitle'), '');
        showName();
    }

    root.addEventListener('input', function (e) {
        if (e.target.getAttribute('aria-invalid') === 'true' && String(e.target.value).trim() !== '') {
            setFieldError(e.target, '');
        }
    });

    $('ebTitle').addEventListener('input', function () {
        titleTouched = true;
        setFieldError($('ebTitle'), '');
        showName();
    });

    // ---------- แก้ชื่อชุดสอบ ----------
    var nameDialog = UI.modal($('ebNameModal'));

    function applyName() {
        var name = $('ebNameInput').value.trim();
        if (!name) {
            setFieldError($('ebNameInput'), 'กรุณาตั้งชื่อชุดสอบ');
            $('ebNameInput').focus();
            return;
        }
        if (name !== $('ebTitle').value.trim()) {
            $('ebTitle').value = name;
            $('ebTitle').dispatchEvent(new Event('input', { bubbles: true }));
        }
        nameDialog.close();
    }

    $('ebNameEdit').addEventListener('click', function () {
        $('ebNameInput').value = $('ebTitle').value;
        setFieldError($('ebNameInput'), '');
        nameDialog.open(this, $('ebNameInput'));
    });
    $('ebNameOk').addEventListener('click', applyName);
    $('ebNameInput').addEventListener('input', function () { setFieldError(this, ''); });
    $('ebNameInput').addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault();
            applyName();
        }
    });

    // ---------- โหลดรายวิชา ----------
    function loadQuestionsOnce() {
        if (allQuestions) {
            return Promise.resolve(allQuestions);
        }
        return Api.get('/questions').then(function (res) {
            allQuestions = res.ok ? res.data.questions || [] : [];
            return allQuestions;
        });
    }

    var mineSections = null;
    var offeringsReady = Promise.all([Api.get('/course-offerings'), Api.get('/me/teaching-sections')]).then(function (all) {
        var res = all[0];
        var mineOfferings = null;
        if (all[1].ok) {
            mineSections = {};
            mineOfferings = {};
            (all[1].data.sections || []).forEach(function (s) {
                mineSections[s.id_sections] = true;
                mineOfferings[s.id_course_offerings] = true;
            });
        }
        offeringSel.textContent = '';
        if (!res.ok) {
            offeringSel.appendChild(option('', 'โหลดรายวิชาไม่สำเร็จ'));
            setFieldError(offeringSel, res.error.message);
            return;
        }
        (res.data.course_offerings || []).forEach(function (o) { allOfferings[o.id_course_offerings] = o; });
        var list = (res.data.course_offerings || []).filter(function (o) { return o.status === 'open' && (!mineOfferings || mineOfferings[o.id_course_offerings]); });
        list.forEach(function (o) { offerings[o.id_course_offerings] = o; });
        offeringSel.appendChild(option('', list.length ? 'เลือกรายวิชา' : 'ยังไม่มีรายวิชาที่คุณสอนและเปิดสอนอยู่'));
        list.forEach(function (o) {
            offeringSel.appendChild(option(o.id_course_offerings, o.course_code + ' ' + o.course_name + ' · ' + o.term_no + '/' + o.academic_year));
        });
        var offeringParam = new URLSearchParams(window.location.search).get('offering');
        if (!sourceId && offeringParam && offerings[offeringParam]) {
            offeringSel.value = offeringParam;
            return loadOffering();
        }
        if (!sourceId && list.length === 1) {
            offeringSel.value = String(list[0].id_course_offerings);
            return loadOffering();
        }
    });

    function loadOffering(keepSections) {
        setFieldError(offeringSel, '');
        var o = currentOffering();
        var box = $('ebSections');
        box.textContent = '';
        $('ebSectionsLabel').hidden = true;
        members = [];
        sectionsById = {};
        chapters = [];
        bank = [];
        want = {};
        ruleScore = {};
        picked = [];
        pulledScore = {};
        if (!o) {
            renderAll();
            return Promise.resolve();
        }
        var id = String(o.id_course_offerings);
        var pSections = Api.get('/course-offerings/' + encodeURIComponent(id) + '/sections').then(function (res) {
            var list = (res.ok ? res.data.sections || [] : []).filter(function (s) { return editId || !mineSections || mineSections[s.id_sections]; });
            return Promise.all(list.map(function (s) {
                if (mineSections && !mineSections[s.id_sections]) {
                    s.members = [];
                    return s;
                }
                return Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/members').then(function (r) {
                    s.members = (r.ok ? r.data.members || [] : []).filter(function (m) { return m.enrollment_status === 'enrolled' && !m.dropped_at; });
                    return s;
                });
            }));
        });
        var pChapters = Api.get('/courses/' + encodeURIComponent(o.courses_id) + '/chapters').then(function (res) {
            return res.ok ? (res.data.chapters || []) : [];
        });
        return Promise.all([pSections, pChapters, loadQuestionsOnce()]).then(function (r) {
            if (offeringSel.value !== id) {
                return;
            }
            r[0].forEach(function (s) {
                sectionsById[s.id_sections] = s;
                var label = el('label', 'qf-chip');
                var input = el('input');
                input.type = 'checkbox';
                input.value = s.id_sections;
                input.checked = keepSections ? keepSections.indexOf(String(s.id_sections)) !== -1 : true;
                label.appendChild(input);
                label.appendChild(el('span', '', 'กลุ่ม ' + s.section_no + ' · ' + s.members.length + ' คน'));
                box.appendChild(label);
            });
            if (!r[0].length) {
                box.appendChild(el('span', 'qf-hint', 'รายวิชานี้ยังไม่มีกลุ่มเรียน'));
            }
            $('ebSectionsLabel').hidden = !r[0].length;
            chapters = r[1].sort(function (a, b) { return a.chapters_no - b.chapters_no; });
            bank = r[2].filter(function (q) { return String(q.courses_id) === String(o.courses_id) && q.status === 'published'; });
            planDefault();
            renderPeople();
            renderPick();
            autoTitle();
            renderAll();
        });
    }

    offeringSel.addEventListener('change', function () {
        loadOffering();
    });

    $('ebSections').addEventListener('change', function () {
        renderPeople();
        autoTitle();
        renderAll();
    });

    root.addEventListener('change', function (e) {
        var name = e.target.name;
        if (name === 'kind') {
            if (!timeTouched) {
                $('ebDuration').value = String(kindDefaults[radio('kind')][0]);
                setDefaultClose();
            }
            planDefault();
            autoTitle();
        } else if (name === 'mode') {
            $('ebGridBox').hidden = radio('mode') !== 'blueprint';
            $('ebPickBox').hidden = radio('mode') !== 'fixed';
        } else if (name === 'who') {
            $('ebPeopleBox').hidden = radio('who') !== 'some';
        } else if (name === 'pin') {
            $('ebPinBox').hidden = radio('pin') !== '1';
        }
        renderAll();
    });

    // ---------- ตารางสุ่ม ----------
    function rowKeys() {
        var keys = chapters.map(function (c) { return String(c.id_chapters); });
        if (bank.some(function (q) { return !q.chapters_id; })) {
            keys.push('none');
        }
        return keys;
    }

    function have(rowKey, bloomCode) {
        return bank.filter(function (q) {
            return (rowKey === 'none' ? !q.chapters_id : String(q.chapters_id) === rowKey)
                && Api.bloomKey(q.bloom_levels_code) === bloomCode;
        }).length;
    }

    function cellKey(r, b) {
        return r + '|' + b;
    }

    function wantTotal() {
        return Object.keys(want).reduce(function (s, k) { return s + want[k]; }, 0);
    }

    function cellScore(k) {
        return ruleScore[k] !== undefined ? ruleScore[k] : perScore;
    }

    function wantScore() {
        return Math.round(Object.keys(want).reduce(function (s, k) { return s + want[k] * cellScore(k); }, 0) * 100) / 100;
    }

    function shortages() {
        return Object.keys(want).filter(function (k) {
            var p = k.split('|');
            return want[k] > have(p[0], p[1]);
        });
    }

    function planDefault(total) {
        want = {};
        var cells = [];
        rowKeys().forEach(function (r) {
            bloomCodes.forEach(function (b) {
                var h = have(r, b);
                if (h) {
                    cells.push({ key: cellKey(r, b), have: h });
                }
            });
        });
        var available = cells.reduce(function (s, c) { return s + c.have; }, 0);
        var target = Math.min(total === undefined ? kindDefaults[radio('kind')][1] : total, available);
        cells.forEach(function (c) { want[c.key] = Math.floor(target * c.have / (available || 1)); });
        var left = target - wantTotal();
        cells.sort(function (a, b) { return b.have - a.have; });
        for (var i = 0; left > 0 && cells.length; i = (i + 1) % cells.length) {
            if (want[cells[i].key] < cells[i].have) {
                want[cells[i].key]++;
                left--;
            }
        }
    }

    function fixShortages() {
        var extra = 0;
        Object.keys(want).forEach(function (k) {
            var p = k.split('|');
            var h = have(p[0], p[1]);
            if (want[k] > h) {
                extra += want[k] - h;
                want[k] = h;
            }
        });
        rowKeys().forEach(function (r) {
            bloomCodes.forEach(function (b) {
                var k = cellKey(r, b);
                var spare = have(r, b) - (want[k] || 0);
                var add = Math.min(spare, extra);
                if (add > 0) {
                    want[k] = (want[k] || 0) + add;
                    extra -= add;
                }
            });
        });
        renderAll();
        toast(extra > 0 ? 'คลังมีข้อไม่พอ ลดจำนวนลง ' + extra + ' ข้อ' : 'ย้ายจำนวนไปช่องที่มีข้อพอแล้ว จำนวนรวมเท่าเดิม');
    }

    $('ebFix').addEventListener('click', fixShortages);

    function gridRules() {
        return Object.keys(want).filter(function (k) { return want[k] > 0; }).map(function (k) {
            var p = k.split('|');
            return { chapters_id: p[0] === 'none' ? null : Number(p[0]), bloom_levels_code: Api.bloomCode(p[1]), question_count: want[k], score_per_question: cellScore(k) };
        });
    }

    // ---------- ลองสุ่มตัวอย่าง ----------
    var tryDialog = UI.modal($('ebTry'));
    var tryTypes = { multiple_choice: 'ปรนัย', true_false: 'ถูก/ผิด', short_answer: 'ตอบสั้น', essay: 'อัตนัย', matching: 'จับคู่' };

    function ruleLabel(chapterId, bloomCode) {
        var ch = chapters.filter(function (c) { return String(c.id_chapters) === String(chapterId); })[0];
        var b = bloom[Api.bloomKey(bloomCode)] || bloomCode || 'ทุกระดับ';
        return (chapterId ? (ch ? Api.chapterLabel(ch) : 'บท #' + chapterId) : 'ไม่ระบุบท') + ' · ' + b;
    }

    function tryShortages(list) {
        var body = $('ebTryBody');
        var head = el('div', 'eb-try__alert');
        head.appendChild(el('b', '', 'คลังมีข้อไม่พอ ' + list.length + ' ช่อง'));
        head.appendChild(el('span', '', 'ถ้าบันทึกตอนนี้ ระบบจะสุ่มไม่สำเร็จ · ลดจำนวนในช่องเหล่านี้ หรือกด "แก้ให้อัตโนมัติ"'));
        body.appendChild(head);
        var table = el('table', 'table eb-try__short');
        table.innerHTML = '<thead><tr><th scope="col">ช่อง</th><th scope="col" class="num">ต้องการ</th><th scope="col" class="num">มีในคลัง</th><th scope="col" class="num">ขาด</th></tr></thead>';
        var tb = el('tbody');
        list.forEach(function (s) {
            var tr = el('tr');
            tr.appendChild(el('td', '', ruleLabel(s.chapters_id, s.bloom_levels_code)));
            tr.appendChild(el('td', 'num', String(s.required)));
            tr.appendChild(el('td', 'num', String(s.available)));
            tr.appendChild(el('td', 'num is-short', String(s.missing)));
            tb.appendChild(tr);
        });
        table.appendChild(tb);
        body.appendChild(table);
        $('ebTryAgainText').textContent = 'แก้ให้อัตโนมัติ';
        $('ebTryAgain').dataset.fix = '1';
    }

    function tryQuestion(q, no, bloomKey) {
        var info = bank.filter(function (x) { return String(x.id_questions) === String(q.questions_id); })[0];
        var li = el('li');
        li.appendChild(el('span', 'eb-try__no', String(no)));
        var main = el('div', 'eb-try__q');
        var text = info ? String(info.text || '') : '';
        main.appendChild(el('p', '', text ? (text.length > 140 ? text.slice(0, 140) + '…' : text) : 'ข้อนี้ไม่อยู่ในรายการที่โหลดไว้ · กดรหัสข้อเพื่อดู'));
        var tags = el('div', 'eb-try__top');
        var link = el('a', 'eb-try__code', code(q.questions_id));
        link.href = Api.url('/questions/' + encodeURIComponent(q.questions_id));
        link.target = '_blank';
        link.rel = 'noopener';
        link.setAttribute('aria-label', 'เปิดข้อ ' + code(q.questions_id) + ' ในแท็บใหม่');
        tags.appendChild(link);
        if (info && info.type) {
            tags.appendChild(el('span', 'qb-pill qb-pill--' + info.type, tryTypes[info.type] || info.type));
        }
        tags.appendChild(el('span', 'qb-pill qb-bloom--' + bloomKey, bloom[bloomKey] || bloomKey));
        main.appendChild(tags);
        li.appendChild(main);
        li.appendChild(el('span', 'eb-try__score', q.score + ' คะแนน'));
        return li;
    }

    function tryResult(data, rules) {
        var body = $('ebTryBody');
        var qs = data.questions || [];
        var at = 0;
        var groups = {};
        rules.forEach(function (r) {
            var key = r.chapters_id ? String(r.chapters_id) : 'none';
            groups[key] = groups[key] || [];
            qs.slice(at, at + r.question_count).forEach(function (q) {
                groups[key].push({ q: q, bloom: Api.bloomKey(r.bloom_levels_code) });
            });
            at += r.question_count;
        });
        var keys = rowKeys().filter(function (k) { return groups[k]; });
        var stats = el('ul', 'eb-try__stats');
        [[data.total_questions, 'ข้อ'], [data.total_score, 'คะแนนเต็ม'], [keys.filter(function (k) { return k !== 'none'; }).length, 'บท']].forEach(function (x) {
            var box = el('li');
            box.appendChild(el('b', '', String(x[0])));
            box.appendChild(el('span', '', x[1]));
            stats.appendChild(box);
        });
        body.appendChild(stats);
        var no = 0;
        keys.forEach(function (k) {
            var ch = chapters.filter(function (c) { return String(c.id_chapters) === k; })[0];
            var sec = el('section', 'eb-try__group');
            var h = el('h3', '', ch ? Api.chapterLabel(ch) : 'ไม่ระบุบท');
            h.appendChild(el('span', 'eb-try__count', groups[k].length + ' ข้อ'));
            sec.appendChild(h);
            var ol = el('ol', 'eb-try__list');
            groups[k].forEach(function (x) {
                no += 1;
                ol.appendChild(tryQuestion(x.q, no, x.bloom));
            });
            sec.appendChild(ol);
            body.appendChild(sec);
        });
        $('ebTryAgainText').textContent = 'สุ่มใหม่';
        delete $('ebTryAgain').dataset.fix;
    }

    function runTry() {
        var rules = gridRules();
        var body = $('ebTryBody');
        var again = $('ebTryAgain');
        body.textContent = '';
        body.appendChild(el('p', 'eb-try__loading', 'กำลังสุ่มจากคลัง…'));
        again.disabled = true;
        var path = editId ? '/exams/' + encodeURIComponent(editId) : '/courses/' + encodeURIComponent(currentOffering().courses_id);
        return Api.post(path + '/blueprint/preview', { rules: rules }, { quiet: true }).then(function (res) {
            again.disabled = false;
            body.textContent = '';
            if (res.ok) {
                tryResult(res.data, rules);
            } else if (res.error && res.error.code === 'INSUFFICIENT_QUESTION_BANK') {
                tryShortages(res.error.shortages || []);
            } else {
                body.appendChild(el('p', 'eb-try__alert', (res.error && res.error.message) || 'สุ่มตัวอย่างไม่สำเร็จ ลองใหม่อีกครั้ง'));
            }
        });
    }

    $('ebTryBtn').addEventListener('click', function () {
        tryDialog.open(this, $('ebTryAgain'));
        runTry();
    });

    $('ebTryAgain').addEventListener('click', function () {
        if (this.dataset.fix) {
            tryDialog.close();
            fixShortages();
            return;
        }
        runTry();
    });

    // ---------- สุ่มแบบง่าย ----------
    function bankTotal() {
        return rowKeys().reduce(function (s, r) {
            return s + bloomCodes.reduce(function (t, b) { return t + have(r, b); }, 0);
        }, 0);
    }

    function setQuick(n) {
        var max = bankTotal();
        n = Math.max(0, Math.min(max, Math.round(Number(n) || 0)));
        planDefault(n);
        renderAll();
        return n;
    }

    function renderQuick() {
        var max = bankTotal();
        var n = wantTotal();
        var input = $('ebQuickN');
        if (document.activeElement !== input) {
            input.value = String(n);
        }
        input.max = String(max);
        input.disabled = lockQuestions || !max;
        root.querySelectorAll('[data-quick]').forEach(function (b) {
            var d = Number(b.dataset.quick);
            b.disabled = input.disabled || (d < 0 ? n <= 0 : n >= max);
        });
        $('ebQuickHint').textContent = !currentOffering() ? 'เลือกรายวิชาก่อน'
            : !max ? 'คลังของรายวิชานี้ยังไม่มีข้อที่เผยแพร่'
            : 'จากคลังที่มี ' + max + ' ข้อ';
        var per = $('ebPerScore');
        var mixed = Object.keys(ruleScore).length > 0;
        if (document.activeElement !== per) {
            per.value = mixed ? '' : String(perScore);
            per.setAttribute('aria-invalid', 'false');
        }
        per.placeholder = mixed ? 'ต่างกัน' : '';
        per.disabled = input.disabled;
        $('ebPerTotal').textContent = 'คะแนน · เต็ม ' + wantScore() + ' คะแนน';
    }

    function readPerScore(raw) {
        var v = String(raw).trim() === '' ? NaN : Math.round(Number(raw) * 100) / 100;
        return v > 0 && v <= 100 ? v : null;
    }

    $('ebPerScore').addEventListener('input', function () {
        var v = readPerScore(this.value);
        this.setAttribute('aria-invalid', String(v === null));
        if (v === null) {
            return;
        }
        perScore = v;
        ruleScore = {};
        renderAll();
    });

    $('ebPerScore').addEventListener('change', function () {
        var v = readPerScore(this.value);
        if (v === null) {
            this.value = Object.keys(ruleScore).length ? '' : String(perScore);
            this.setAttribute('aria-invalid', 'false');
            toast('คะแนนต่อข้อต้องมากกว่า 0 และไม่เกิน 100');
        }
    });

    root.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-quick]');
        if (!btn) {
            return;
        }
        setQuick(wantTotal() + Number(btn.dataset.quick));
        if (btn.disabled) {
            $('ebQuickN').focus();
        }
    });

    $('ebQuickN').addEventListener('change', function () {
        var asked = Number(this.value);
        var n = setQuick(this.value);
        this.value = String(n);
        if (asked > n) {
            toast('คลังมีข้อที่เผยแพร่แล้วเพียง ' + n + ' ข้อ ระบบตั้งให้เท่าที่มี');
        }
    });

    // ---------- ตรวจกับคลังจริง ----------
    var checkTimer = null;
    var checkSeq = 0;

    function setCheck(kind, title, text, fix) {
        var box = $('ebCheck');
        box.hidden = !kind;
        box.className = 'eb-check' + (kind ? ' is-' + kind : '');
        $('ebCheckTitle').textContent = title || '';
        $('ebCheckText').textContent = text || '';
        $('ebCheckFix').hidden = !fix;
        $('ebTryBtn').hidden = kind !== 'ok' && kind !== 'wait' && kind !== 'error';
        $('ebTryBtn').disabled = kind === 'wait';
    }

    function scheduleCheck() {
        window.clearTimeout(checkTimer);
        var o = currentOffering();
        var rules = gridRules();
        checkSeq++;
        if (radio('mode') !== 'blueprint' || (!editId && !o)) {
            setCheck('');
            return;
        }
        if (lockQuestions || !rules.length) {
            setCheck('idle', lockQuestions ? 'มีนิสิตเข้าสอบแล้ว จึงสุ่มใหม่ไม่ได้' : 'ใส่จำนวนข้อก่อน', '');
            return;
        }
        setCheck('wait', 'กำลังตรวจกับคลังข้อสอบ…', '');
        var seq = ++checkSeq;
        checkTimer = window.setTimeout(function () {
            var path = editId ? '/exams/' + encodeURIComponent(editId) : '/courses/' + encodeURIComponent(o.courses_id);
            Api.post(path + '/blueprint/preview', { rules: rules }, { quiet: true }).then(function (res) {
                if (seq !== checkSeq) {
                    return;
                }
                if (res.ok) {
                    setCheck('ok', 'คลังมีข้อพอทุกบท', 'สุ่มได้ครบ ' + res.data.total_questions + ' ข้อ · เต็ม ' + Number(res.data.total_score) + ' คะแนน · ยังไม่บันทึก');
                } else if (res.error && res.error.code === 'INSUFFICIENT_QUESTION_BANK') {
                    var short = res.error.shortages || [];
                    var miss = short.reduce(function (t, s) { return t + Number(s.missing || 0); }, 0);
                    setCheck('short', 'คลังมีข้อไม่พอ ขาด ' + miss + ' ข้อ', short.slice(0, 3).map(function (s) { return ruleLabel(s.chapters_id, s.bloom_levels_code) + ' ขาด ' + s.missing; }).join(' · ') + (short.length > 3 ? ' · และอีก ' + (short.length - 3) + ' ช่อง' : ''), true);
                } else {
                    setCheck('error', 'ตรวจกับคลังข้อสอบไม่สำเร็จ', 'กดดูตัวอย่างเพื่อลองอีกครั้ง');
                }
            });
        }, 500);
    }

    $('ebCheckFix').addEventListener('click', fixShortages);

    $('ebPresets').addEventListener('click', function (e) {
        var b = e.target.closest('[data-preset]');
        if (b && !b.disabled) {
            setQuick(b.dataset.preset === 'all' ? bankTotal() : Number(b.dataset.preset));
        }
    });

    function renderPresets() {
        var max = bankTotal();
        var n = wantTotal();
        root.querySelectorAll('[data-preset]').forEach(function (b) {
            var v = b.dataset.preset === 'all' ? max : Number(b.dataset.preset);
            b.disabled = lockQuestions || !max || v > max;
            b.setAttribute('aria-pressed', String(!!max && v === n));
        });
    }

    function renderGrid() {
        renderQuick();
        renderPresets();
        scheduleCheck();
        var body = $('ebGrid');
        body.textContent = '';
        $('ebGridFoot').textContent = '';
        var keys = rowKeys();
        if (!keys.length) {
            var tr0 = el('tr');
            var td0 = el('td', '', currentOffering() ? 'รายวิชานี้ยังไม่มีบท และยังไม่มีข้อสอบที่เผยแพร่' : 'เลือกรายวิชาก่อน');
            td0.colSpan = bloomCodes.length + 2;
            tr0.appendChild(td0);
            body.appendChild(tr0);
            return;
        }
        keys.forEach(function (r) {
            var tr = el('tr');
            var ch = chapters.filter(function (c) { return String(c.id_chapters) === r; })[0];
            tr.appendChild(el('th', '', ch ? Api.chapterLabel(ch) : 'ไม่ระบุบท'));
            var rowTotal = 0;
            var rowHave = 0;
            bloomCodes.forEach(function (b) {
                var k = cellKey(r, b);
                var w = want[k] || 0;
                var h = have(r, b);
                rowTotal += w;
                rowHave += h;
                var td = el('td', (w > h ? 'is-short' : w ? '' : 'is-zero') + (h || w ? '' : ' is-empty'));
                td.dataset.label = bloom[b];
                var ctl = el('div', 'eb-step');
                var dec = el('button', '', '−');
                dec.type = 'button';
                dec.dataset.cell = k;
                dec.dataset.step = '-1';
                dec.disabled = w === 0;
                dec.setAttribute('aria-label', 'ลด ' + bloom[b] + ' ' + (ch ? 'บทที่ ' + ch.chapters_no : 'ไม่ระบุบท'));
                var inc = el('button', '', '+');
                inc.type = 'button';
                inc.dataset.cell = k;
                inc.dataset.step = '1';
                inc.setAttribute('aria-label', 'เพิ่ม ' + bloom[b] + ' ' + (ch ? 'บทที่ ' + ch.chapters_no : 'ไม่ระบุบท'));
                ctl.appendChild(dec);
                ctl.appendChild(el('b', '', String(w)));
                ctl.appendChild(inc);
                td.appendChild(ctl);
                td.appendChild(el('small', '', 'มี ' + h));
                tr.appendChild(td);
            });
            var sum = el('td', 'eb-grid__total' + (rowTotal > rowHave ? ' is-short' : ''), String(rowTotal));
            sum.dataset.label = 'รวม';
            sum.appendChild(el('small', '', 'มี ' + rowHave));
            tr.appendChild(sum);
            body.appendChild(tr);
        });
        var foot = $('ebGridFoot');
        var ft = el('tr');
        ft.appendChild(el('th', '', 'รวม'));
        bloomCodes.forEach(function (bc) {
            var fc = el('td', '', String(keys.reduce(function (t, r) { return t + (want[cellKey(r, bc)] || 0); }, 0)));
            fc.dataset.label = bloom[bc];
            ft.appendChild(fc);
        });
        ft.appendChild(el('td', 'eb-grid__total', String(wantTotal())));
        foot.appendChild(ft);
    }

    $('ebGrid').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-cell]');
        if (!btn) {
            return;
        }
        var k = btn.dataset.cell;
        want[k] = Math.max(0, (want[k] || 0) + Number(btn.dataset.step));
        renderAll();
        var again = $('ebGrid').querySelector('[data-cell="' + k + '"][data-step="' + btn.dataset.step + '"]');
        if (again && !again.disabled) {
            again.focus();
        }
    });

    // ---------- เลือกข้อเอง ----------
    function questionScore(q) {
        var o = originalQ[String(q.id_questions)];
        if (o) {
            return o.score;
        }
        if (pulledScore[String(q.id_questions)] !== undefined) {
            return pulledScore[String(q.id_questions)];
        }
        return q.manual_max_score !== null && q.manual_max_score !== undefined && q.manual_max_score !== '' ? Number(q.manual_max_score) : 1;
    }

    function scoreOf(id) {
        if (scoreOverride[id] !== undefined) {
            return scoreOverride[id];
        }
        var q = bank.filter(function (x) { return String(x.id_questions) === id; })[0];
        return q ? questionScore(q) : 0;
    }

    function pickTags(id, q) {
        var tags = el('span', 'eb-own__tags');
        tags.appendChild(el('b', '', code(id)));
        if (q && q.type) {
            tags.appendChild(el('span', 'qb-pill qb-pill--' + q.type, tryTypes[q.type] || q.type));
        }
        if (q && q.bloom_levels_code) {
            var bk = Api.bloomKey(q.bloom_levels_code);
            tags.appendChild(el('span', 'qb-pill qb-bloom--' + bk, bloom[bk] || q.bloom_levels_code));
        }
        return tags;
    }

    // ---------- ลำดับและคะแนนรายข้อ ----------
    function renderOrder() {
        var list = $('ebOrderList');
        list.textContent = '';
        $('ebOrderHint').hidden = !picked.length;
        if (!picked.length) {
            var none = el('li', 'eb-own__none');
            none.appendChild(el('b', '', 'ยังไม่ได้เลือกข้อ'));
            none.appendChild(el('span', '', 'ติ๊กข้อจากคลังด้านบน ข้อที่เลือกจะมาเรียงที่นี่'));
            list.appendChild(none);
        }
        picked.forEach(function (id, i) {
            var q = bank.filter(function (x) { return String(x.id_questions) === id; })[0];
            var li = el('li', 'eb-order__item');
            li.dataset.id = id;
            var grip = el('span', 'eb-order__grip');
            grip.title = 'ลากเพื่อเรียงลำดับ';
            grip.setAttribute('aria-hidden', 'true');
            grip.insertAdjacentHTML('beforeend', '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>');
            li.appendChild(grip);
            li.appendChild(el('span', 'eb-order__no', String(i + 1)));
            var text = el('span', 'eb-order__text');
            text.appendChild(el('span', '', q ? q.text : 'ข้อนี้ไม่อยู่ในคลังที่เผยแพร่แล้ว'));
            text.appendChild(pickTags(id, q));
            li.appendChild(text);
            var sc = el('label', 'eb-order__score');
            var input = el('input', 'input');
            input.type = 'number';
            input.min = '0';
            input.step = '0.5';
            input.inputMode = 'decimal';
            input.value = String(scoreOf(id));
            input.dataset.score = id;
            input.setAttribute('aria-label', 'คะแนนข้อที่ ' + (i + 1) + ' ' + code(id));
            sc.appendChild(input);
            sc.appendChild(el('span', 'muted', 'คะแนน'));
            li.appendChild(sc);
            var acts = el('span', 'eb-order__acts');
            [['up', '↑', 'เลื่อนข้อที่ ' + (i + 1) + ' ขึ้น', i === 0], ['down', '↓', 'เลื่อนข้อที่ ' + (i + 1) + ' ลง', i === picked.length - 1], ['remove', '✕', 'นำข้อที่ ' + (i + 1) + ' ออก', false]].forEach(function (a) {
                var b = el('button', 'qb-act qb-act--mini' + (a[0] === 'remove' ? ' qb-act--danger' : ''), a[1]);
                b.type = 'button';
                b.dataset.move = a[0];
                b.disabled = a[3];
                b.title = a[2];
                b.setAttribute('aria-label', a[2]);
                acts.appendChild(b);
            });
            li.appendChild(acts);
            list.appendChild(li);
        });
        orderSum();
    }

    function orderSum() {
        var total = picked.reduce(function (s, id) { return s + scoreOf(id); }, 0);
        $('ebOrderSum').textContent = picked.length + ' ข้อ · รวม ' + (Math.round(total * 100) / 100) + ' คะแนน';
    }

    $('ebOrderList').addEventListener('click', function (e) {
        var b = e.target.closest('[data-move]');
        if (!b) {
            return;
        }
        var id = b.closest('li').dataset.id;
        var i = picked.indexOf(id);
        if (b.dataset.move === 'remove') {
            picked.splice(i, 1);
        } else {
            var j = b.dataset.move === 'up' ? i - 1 : i + 1;
            if (j < 0 || j >= picked.length) {
                return;
            }
            picked[i] = picked[j];
            picked[j] = id;
        }
        orderDirty = true;
        renderPick();
        renderSummary();
        var again = $('ebOrderList').querySelector('li[data-id="' + id + '"] [data-move="' + b.dataset.move + '"]');
        var focusTo = again && !again.disabled ? again : $('ebOrderList').querySelector('li[data-id="' + id + '"] input') || $('ebPickSearch');
        focusTo.focus();
        $('ebOrderSum').textContent = (b.dataset.move === 'remove' ? 'นำ ' + code(id) + ' ออกแล้ว · ' : code(id) + ' อยู่ข้อที่ ' + (picked.indexOf(id) + 1) + ' · ') + $('ebOrderSum').textContent;
    });

    // ---------- ลากเรียงลำดับ ----------
    var dragId = null;

    function dropMark(li, after) {
        $('ebOrderList').querySelectorAll('.is-drop-before, .is-drop-after').forEach(function (n) { n.classList.remove('is-drop-before', 'is-drop-after'); });
        if (li) {
            li.classList.add(after ? 'is-drop-after' : 'is-drop-before');
        }
    }

    $('ebOrderList').addEventListener('mousedown', function (e) {
        var g = e.target.closest('.eb-order__grip');
        if (g) {
            g.closest('li').draggable = true;
        }
    });
    $('ebOrderList').addEventListener('dragstart', function (e) {
        var li = e.target.closest('li[data-id]');
        if (!li || !li.draggable) {
            e.preventDefault();
            return;
        }
        dragId = li.dataset.id;
        li.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', dragId);
    });
    $('ebOrderList').addEventListener('dragover', function (e) {
        if (!dragId) {
            return;
        }
        var li = e.target.closest('li[data-id]');
        e.preventDefault();
        if (!li || li.dataset.id === dragId) {
            dropMark(null);
            return;
        }
        var r = li.getBoundingClientRect();
        dropMark(li, e.clientY > r.top + r.height / 2);
    });
    $('ebOrderList').addEventListener('drop', function (e) {
        if (!dragId) {
            return;
        }
        e.preventDefault();
        var li = $('ebOrderList').querySelector('.is-drop-before, .is-drop-after');
        var id = dragId;
        if (li) {
            var after = li.classList.contains('is-drop-after');
            picked.splice(picked.indexOf(id), 1);
            picked.splice(picked.indexOf(li.dataset.id) + (after ? 1 : 0), 0, id);
            orderDirty = true;
            renderPick();
            renderSummary();
            $('ebOrderSum').textContent = code(id) + ' อยู่ข้อที่ ' + (picked.indexOf(id) + 1) + ' · ' + $('ebOrderSum').textContent;
        }
    });
    $('ebOrderList').addEventListener('dragend', function () {
        dragId = null;
        dropMark(null);
        $('ebOrderList').querySelectorAll('li[data-id]').forEach(function (n) {
            n.draggable = false;
            n.classList.remove('is-dragging');
        });
    });

    $('ebOrderList').addEventListener('change', function (e) {
        if (e.target.dataset.score) {
            var v = e.target.value.trim() === '' ? NaN : Number(e.target.value);
            e.target.setAttribute('aria-invalid', String(isNaN(v) || v < 0));
        }
    });

    $('ebOrderList').addEventListener('input', function (e) {
        var id = e.target.dataset.score;
        if (!id) {
            return;
        }
        var v = e.target.value === '' ? NaN : Number(e.target.value);
        var bad = isNaN(v) || v < 0;
        e.target.setAttribute('aria-invalid', String(bad));
        if (bad) {
            return;
        }
        scoreOverride[id] = Math.round(v * 100) / 100;
        orderDirty = true;
        orderSum();
        renderSummary();
    });

    function pickChapters() {
        var sel = $('ebPickChapter');
        var keys = rowKeys();
        if (sel.dataset.keys === keys.join(',')) {
            return;
        }
        sel.dataset.keys = keys.join(',');
        sel.textContent = '';
        sel.appendChild(option('', 'ทุกบท'));
        keys.forEach(function (k) {
            var ch = chapters.filter(function (c) { return String(c.id_chapters) === k; })[0];
            sel.appendChild(option(k, ch ? Api.chapterLabel(ch) : 'ไม่ระบุบท'));
        });
    }

    function pickCount() {
        $('ebPickCount').textContent = 'เลือกแล้ว ' + picked.length + ' จาก ' + bank.length + ' ข้อ';
    }

    function renderPick() {
        var list = $('ebPickList');
        var term = $('ebPickSearch').value.trim().toLowerCase();
        var top = list.scrollTop;
        pickChapters();
        var chapter = $('ebPickChapter').value;
        var level = $('ebPickBloom').value;
        var type = $('ebPickType').value;
        list.textContent = '';
        var shown = bank.filter(function (q) {
            return (!chapter || (chapter === 'none' ? !q.chapters_id : String(q.chapters_id) === chapter))
                && (!level || Api.bloomKey(q.bloom_levels_code) === level)
                && (!type || q.type === type);
        }).filter(function (q) {
            return term === '' || String(q.text).toLowerCase().indexOf(term) !== -1 || code(q.id_questions).toLowerCase().indexOf(term) !== -1;
        });
        if (!shown.length) {
            list.appendChild(el('li', 'eb-own__none', bank.length ? 'ไม่พบข้อสอบตามตัวกรอง' : 'รายวิชานี้ยังไม่มีข้อสอบที่เผยแพร่'));
        }
        shown.forEach(function (q) {
            var li = el('li');
            var label = el('label', 'eb-pick__item');
            var box = el('input');
            box.type = 'checkbox';
            box.value = q.id_questions;
            box.checked = picked.indexOf(String(q.id_questions)) !== -1;
            label.appendChild(box);
            var text = el('span', 'eb-pick__text');
            text.appendChild(el('span', '', q.text));
            text.appendChild(pickTags(q.id_questions, q));
            label.appendChild(text);
            label.appendChild(el('span', 'eb-pick__score', questionScore(q) + ' คะแนน'));
            li.appendChild(label);
            list.appendChild(li);
        });
        list.scrollTop = top;
        pickCount();
        $('ebPickShown').textContent = shown.length < bank.length ? 'แสดง ' + shown.length + ' ข้อตามตัวกรอง' : '';
        renderOrder();
    }

    $('ebPickSearch').addEventListener('input', renderPick);
    ['ebPickChapter', 'ebPickBloom', 'ebPickType'].forEach(function (id) {
        $(id).addEventListener('change', renderPick);
    });

    $('ebPickList').addEventListener('change', function (e) {
        var id = e.target.value;
        if (e.target.checked) {
            picked.push(id);
        } else {
            picked = picked.filter(function (x) { return x !== id; });
        }
        orderDirty = true;
        pickCount();
        renderOrder();
        renderSummary();
    });

    // ---------- ดึงข้อจากชุดเดิม ----------
    var pullDialog = UI.modal($('ebPull'));
    var pullExams = null;
    var pullRows = [];

    function pullBoxes() {
        return Array.prototype.filter.call($('ebPullList').querySelectorAll('input'), function (n) { return !n.disabled; });
    }

    function pullChecked() {
        return pullBoxes().filter(function (n) { return n.checked; }).map(function (n) { return n.value; });
    }

    function updatePullOk() {
        var n = pullChecked().length;
        $('ebPullOk').disabled = !n;
        $('ebPullOk').textContent = n ? 'เพิ่ม ' + n + ' ข้อ' : 'เพิ่มข้อสอบ';
    }

    function resetPull(text) {
        $('ebPullList').textContent = '';
        $('ebPullInfo').textContent = text || '';
        $('ebPullAll').checked = false;
        $('ebPullAll').disabled = true;
        pullRows = [];
        updatePullOk();
    }

    $('ebPullBtn').addEventListener('click', function () {
        var o = currentOffering();
        if (!o) {
            toast('เลือกรายวิชาก่อน', 'danger');
            offeringSel.focus();
            return;
        }
        var sel = $('ebPullSource');
        sel.textContent = '';
        sel.appendChild(option('', 'กำลังโหลด…'));
        resetPull('');
        pullDialog.open(this, sel);
        var ready = pullExams ? Promise.resolve(pullExams) : Api.get('/exams').then(function (res) {
            pullExams = res.ok ? res.data.exams || [] : [];
            return pullExams;
        });
        ready.then(function (list) {
            var mine = list.filter(function (e) {
                return String(e.courses_id) === String(o.courses_id) && String(e.id_exams) !== String(editId) && Number(e.total_questions) > 0;
            });
            sel.textContent = '';
            sel.appendChild(option('', mine.length ? 'เลือกชุดต้นทาง' : 'รายวิชานี้ยังไม่มีชุดที่มีข้อสอบ'));
            mine.forEach(function (e) {
                var eo = allOfferings[e.course_offerings_id];
                sel.appendChild(option(e.id_exams, e.title + ' · ' + Number(e.total_questions) + ' ข้อ' + (eo ? ' · ' + eo.term_no + '/' + eo.academic_year : '')));
            });
        });
    });

    $('ebPullSource').addEventListener('change', function () {
        var id = this.value;
        resetPull(id ? 'กำลังโหลดข้อสอบ…' : '');
        if (!id) {
            return;
        }
        Api.get('/exams/' + encodeURIComponent(id)).then(function (res) {
            if ($('ebPullSource').value !== id) {
                return;
            }
            if (!res.ok) {
                resetPull(res.error.message);
                return;
            }
            var list = $('ebPullList');
            var qs = (res.data.questions || []).slice().sort(function (a, b) { return a.sort_order - b.sort_order; });
            var count = { ok: 0, dup: 0, gone: 0, newer: 0 };
            list.textContent = '';
            qs.forEach(function (q) {
                var qid = String(q.questions_id);
                var inBank = bank.filter(function (x) { return String(x.id_questions) === qid; })[0];
                var state = picked.indexOf(qid) !== -1 ? 'dup' : !inBank ? 'gone' : 'ok';
                var newer = state === 'ok' && String(inBank.latest_version_id) !== String(q.question_version_id);
                count[state]++;
                if (newer) {
                    count.newer++;
                }
                pullRows.push({ id: qid, score: Number(q.score) });
                var li = el('li');
                var label = el('label', 'eb-pick__item' + (state === 'ok' ? '' : ' is-off'));
                var box = el('input');
                box.type = 'checkbox';
                box.value = qid;
                box.checked = state === 'ok';
                box.disabled = state !== 'ok';
                label.appendChild(box);
                var text = el('span', 'eb-pick__text');
                text.appendChild(el('b', '', code(qid)));
                text.appendChild(el('span', '', (inBank && inBank.text) || q.text || ''));
                label.appendChild(text);
                if (state === 'dup') {
                    label.appendChild(el('span', 'qb-pill', 'มีในชุดแล้ว'));
                } else if (state === 'gone') {
                    label.appendChild(el('span', 'qb-pill eb-pull__gone', 'ไม่อยู่ในคลังที่เผยแพร่'));
                } else if (newer) {
                    label.appendChild(el('span', 'qb-pill eb-pull__new', 'มีเวอร์ชันใหม่'));
                }
                label.appendChild(el('span', 'eb-pick__score', Number(q.score) + ' คะแนน'));
                li.appendChild(label);
                list.appendChild(li);
            });
            $('ebPullInfo').textContent = qs.length + ' ข้อในชุดนี้ · เพิ่มได้ ' + count.ok + ' ข้อ'
                + (count.dup ? ' · มีในชุดแล้ว ' + count.dup + ' ข้อ' : '')
                + (count.gone ? ' · ไม่อยู่ในคลังที่เผยแพร่ ' + count.gone + ' ข้อ (ถูกปิดหรือลบ)' : '')
                + (count.newer ? ' · ' + count.newer + ' ข้อมีเวอร์ชันใหม่ ระบบใช้เวอร์ชันล่าสุด' : '');
            $('ebPullAll').disabled = !count.ok;
            $('ebPullAll').checked = count.ok > 0;
            updatePullOk();
        });
    });

    $('ebPullList').addEventListener('change', function () {
        var boxes = pullBoxes();
        $('ebPullAll').checked = boxes.length > 0 && boxes.every(function (n) { return n.checked; });
        updatePullOk();
    });

    $('ebPullAll').addEventListener('change', function () {
        var on = this.checked;
        pullBoxes().forEach(function (n) { n.checked = on; });
        updatePullOk();
    });

    $('ebPullOk').addEventListener('click', function () {
        var ids = pullChecked();
        var sel = $('ebPullSource');
        var source = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].textContent.split(' · ')[0] : '';
        ids.forEach(function (id) {
            if (picked.indexOf(id) !== -1) {
                return;
            }
            picked.push(id);
            var row = pullRows.filter(function (r) { return r.id === id; })[0];
            if (row && !originalQ[id]) {
                pulledScore[id] = row.score;
            }
        });
        pullDialog.close();
        dirty = true;
        renderPick();
        renderSummary();
        toast('เพิ่ม ' + ids.length + ' ข้อจาก "' + source + '" · รวม ' + picked.length + ' ข้อ');
    });

    // ---------- ผู้มีสิทธิ์ ----------
    var excluded = {};

    function initialOf(name) {
        var n = String(name || '').replace(/^(นางสาว|นาย|นาง|น\.ส\.)\s*/, '').replace(/^[เแโใไ]/, '');
        return n.charAt(0) || '?';
    }

    function renderPeople() {
        var list = $('ebPeople');
        list.textContent = '';
        members = [];
        checkedSections().forEach(function (s) {
            s.members.forEach(function (m) { members.push({ user: m, section: s }); });
        });
        members.forEach(function (p) {
            var on = !excluded[p.user.user_id];
            var li = el('li', 'eb-roster__row' + (on ? '' : ' is-off'));
            li.dataset.find = ((p.user.student_code || '') + ' ' + (p.user.display_name || '')).toLowerCase();
            var label = el('label');
            var box = el('input');
            box.type = 'checkbox';
            box.value = p.user.user_id;
            box.checked = on;
            label.appendChild(box);
            var av = el('span', 'eb-roster__avatar', initialOf(p.user.display_name));
            av.setAttribute('aria-hidden', 'true');
            label.appendChild(av);
            var who = el('span', 'eb-roster__who');
            who.appendChild(el('b', '', p.user.display_name || '—'));
            who.appendChild(el('small', '', p.user.student_code || '—'));
            label.appendChild(who);
            if (makeupTags[p.user.user_id]) {
                label.appendChild(el('span', 'badge', makeupTags[p.user.user_id]));
            }
            label.appendChild(el('span', 'eb-roster__sec', 'กลุ่ม ' + p.section.section_no));
            li.appendChild(label);
            list.appendChild(li);
        });
        if (!members.length) {
            list.appendChild(el('li', 'eb-roster__none', 'กลุ่มที่เลือกยังไม่มีนิสิต'));
        }
        filterPeople();
        countPeople();
    }

    function countPeople() {
        var on = members.filter(function (p) { return !excluded[p.user.user_id]; }).length;
        $('ebPeopleCount').textContent = 'เลือกแล้ว ' + on + ' จาก ' + members.length + ' คน';
    }

    function filterPeople() {
        var q = $('ebPeopleSearch').value.trim().toLowerCase();
        var shown = 0;
        $('ebPeople').querySelectorAll('.eb-roster__row').forEach(function (li) {
            li.hidden = q !== '' && li.dataset.find.indexOf(q) === -1;
            shown += li.hidden ? 0 : 1;
        });
        $('ebPeopleEmpty').hidden = !members.length || shown > 0;
    }

    function setPeople(on) {
        $('ebPeople').querySelectorAll('.eb-roster__row').forEach(function (li) {
            if (li.hidden) {
                return;
            }
            var box = li.querySelector('input');
            box.checked = on;
            li.classList.toggle('is-off', !on);
            if (on) {
                delete excluded[box.value];
            } else {
                excluded[box.value] = true;
            }
        });
        countPeople();
        renderSummary();
    }

    $('ebPeopleSearch').addEventListener('input', filterPeople);
    $('ebPeopleAll').addEventListener('click', function () { setPeople(true); });
    $('ebPeopleNone').addEventListener('click', function () { setPeople(false); });

    $('ebPeople').addEventListener('change', function (e) {
        if (e.target.checked) {
            delete excluded[e.target.value];
        } else {
            excluded[e.target.value] = true;
        }
        e.target.closest('li').classList.toggle('is-off', !e.target.checked);
        countPeople();
        renderSummary();
    });

    function chosenPeople() {
        return radio('who') === 'some' ? members.filter(function (p) { return !excluded[p.user.user_id]; }) : members;
    }

    // ---------- เวลา ----------
    function setDefaultClose() {
        var start = startDate();
        if (start) {
            $('ebClose').value = hm(addMinutes(start, Number($('ebDuration').value) + 30));
        }
    }

    function startDate() {
        var d = $('ebDate').value;
        var t = $('ebStart').value;
        return d && t ? parseSql(d + ' ' + t) : null;
    }

    function closeDate() {
        var start = startDate();
        if (!start || !$('ebClose').value) {
            return null;
        }
        var close = parseSql($('ebDate').value + ' ' + $('ebClose').value);
        return close <= start ? addMinutes(close, 24 * 60) : close;
    }

    ['ebDate', 'ebStart', 'ebDuration'].forEach(function (id) {
        $(id).addEventListener('change', function () {
            timeTouched = true;
            setDefaultClose();
            setFieldError($('ebClose'), '');
            renderAll();
        });
    });
    $('ebClose').addEventListener('change', function () {
        timeTouched = true;
        setFieldError($('ebClose'), '');
        renderAll();
    });

    function renderExamples() {
        var box = $('ebExamples');
        box.textContent = '';
        var start = startDate();
        var close = closeDate();
        if (!start || !close) {
            return;
        }
        var dur = Number($('ebDuration').value);
        [0, 5, Math.max(10, dur - 15)].forEach(function (offset) {
            var enter = addMinutes(start, offset);
            if (enter >= close) {
                return;
            }
            var end = addMinutes(enter, dur);
            var capped = end > close;
            var item = el('div', 'eb-example');
            item.appendChild(el('span', '', 'เข้าสอบ ' + hm(enter)));
            item.appendChild(el('b', '', 'หมดเวลา ' + hm(capped ? close : end) + (capped ? ' (เวลาปิด)' : '')));
            box.appendChild(item);
        });
    }

    // ---------- เพดานคะแนนสอบซ่อม ----------
    var capLabels = { full: 'ตามที่ทำได้จริง', half: 'ไม่เกินครึ่งของคะแนนเต็ม', pass_threshold: 'ไม่เกินเกณฑ์ผ่าน' };

    function renderCap(score) {
        $('ebCapSet').hidden = !capOn;
        if (!capOn) {
            return;
        }
        var policy = radio('cap');
        var o = currentOffering();
        var pass = o && Number(o.pass_percent) > 0 ? Number(o.pass_percent) : 50;
        var percent = policy === 'half' ? 50 : pass;
        $('ebCapHint').textContent = policy === 'full'
            ? 'ได้ตามที่ทำได้จริง เหมือนนิสิตที่สอบรอบแรก'
            : 'ได้ไม่เกิน ' + percent + '%' + (score ? ' คือ ' + Math.round(score * percent) / 100 + ' จาก ' + score + ' คะแนน' : ' ของคะแนนเต็ม') + ' · ถ้าทำได้น้อยกว่านี้ จะได้ตามที่ทำได้จริง';
    }

    function activeGrants(e) {
        return (e.grants || []).filter(function (g) { return g.status === 'active'; });
    }

    function detectCap(x) {
        var grants = [];
        existingElig.forEach(function (e) {
            if (e.status === 'eligible') {
                grants = grants.concat(activeGrants(e));
            }
        });
        var repairs = grants.filter(function (g) { return g.grant_type === 'make_up'; });
        var isRound = !!x.parent_exam_id && (x.title.indexOf('สอบซ่อม') !== -1 || (grants.length > 0 && repairs.length === grants.length));
        capOn = isRound && (x.status === 'draft' || (repairs.length > 0 && repairs.length === grants.length));
        if (repairs.length) {
            setRadio('cap', repairs[0].score_cap_policy || 'full');
        }
        root.querySelectorAll('input[name="cap"]').forEach(function (n) { n.disabled = x.status !== 'draft'; });
    }

    // ---------- สรุป ----------
    function renderSummary() {
        var mode = radio('mode');
        var n = mode === 'blueprint' ? wantTotal() : picked.length;
        var score = mode === 'blueprint' ? wantScore() : Math.round(picked.reduce(function (s, id) { return s + scoreOf(id); }, 0) * 100) / 100;
        $('ebQValue').textContent = n + ' ข้อ · ' + score + ' คะแนน · ' + (mode === 'blueprint' ? 'สุ่มตามสัดส่วน' : 'เลือกเอง');
        var short = mode === 'blueprint' ? shortages() : [];
        var note = $('ebQNote');
        note.className = short.length ? 'eb-warn' : '';
        note.textContent = short.length
            ? '⚠ ' + short.length + ' ช่องมีข้อในคลังไม่พอ · กดปุ่มนี้ครั้งเดียว ระบบแก้ให้'
            : '';
        if (lockQuestions) {
            note.className = '';
            note.textContent = 'มีนิสิตเข้าสอบแล้ว จึงแก้รายการข้อสอบไม่ได้ (เปลี่ยนข้อได้ที่หน้าคุมสอบ)';
        }
        $('ebFix').hidden = !short.length || lockQuestions;
        if (short.length && !lockQuestions) {
        }
        $('ebQNoteBox').hidden = !note.textContent;

        var start = startDate();
        var close = closeDate();
        $('ebTValue').textContent = start && close
            ? 'เปิด ' + dayText(start) + ' ' + hm(start) + ' · ปิดรับ ' + (dateKey(close) === dateKey(start) ? '' : dayText(close) + ' ') + hm(close) + ' · ทำได้คนละ ' + $('ebDuration').value + ' นาที'
            : 'ยังไม่ตั้งเวลา';

        var secs = checkedSections();
        var people = chosenPeople();
        $('ebWValue').textContent = !secs.length ? 'ยังไม่ได้เลือกกลุ่มเรียน'
            : radio('who') === 'some' ? 'เลือกรายคน · ' + people.length + ' คน'
            : 'ทั้งกลุ่ม ' + secs.map(function (s) { return s.section_no; }).join(', ') + ' · ' + people.length + ' คน';
        renderCap(score);

        var pinOn = radio('pin') === '1';
        $('ebAValue').textContent = 'สอบได้ ' + $('ebAttempts').value + ' ครั้ง · ' + (pinOn ? 'ใช้รหัสเข้าสอบ' : 'ไม่ใช้รหัสเข้าสอบ')
            + ' · ' + (radio('shuffle') === '1' ? 'สลับลำดับข้อ' : 'ไม่สลับลำดับข้อ') + (radio('loc') === '1' ? ' · บันทึกพิกัด' : '')
            + ' · แสดงคะแนน: ' + showLabels[radio('show')];
        var essays = mode === 'blueprint' ? bank.filter(function (q) { return q.type === 'essay'; }) : [];
        var essayMax = essays.reduce(function (m, q) { return Math.max(m, Number(q.manual_max_score) || 0); }, 0);
        $('ebEssayNote').hidden = !essays.length || essayMax <= perScore;
        $('ebEssayNote').textContent = '';
        if (essays.length) {
            var essayText = el('span');
            essayText.appendChild(el('b', '', 'คลังมีข้ออัตนัย ' + essays.length + ' ข้อ ถ้าสุ่มได้จะคิดข้อละ ' + perScore + ' คะแนน'));
            essayText.appendChild(el('span', '', 'อยากให้คิดเต็ม ' + essayMax + ' คะแนน ให้ใช้ "เลือกข้อเอง"'));
            $('ebEssayNote').appendChild(essayText);
        }
        var o = currentOffering();
        $('ebANote').textContent = o && o.pass_percent !== null && o.pass_percent !== undefined ? 'เกณฑ์ผ่าน ' + Number(o.pass_percent) + '% ตามรายวิชา' : '';
        $('ebShuffleNote').textContent = radio('shuffle') === '1' ? 'นิสิตแต่ละคนได้ลำดับข้อต่างกัน · ข้อในสถานการณ์เดียวกันยังอยู่ติดกัน' : 'ทุกคนได้ลำดับข้อเหมือนกัน';
        $('ebPinNote').textContent = pinOn ? 'ผู้คุมสอบสร้างรหัส 5 ตัว (A–Z และ 0–9) ตอนเริ่มสอบ · หมดอายุใน ' + $('ebTtl').value + ' นาที' : 'นิสิตกดเริ่มสอบได้เลยเมื่อถึงเวลา';
        $('ebLocNote').textContent = radio('loc') === '1' ? 'นิสิตต้องกดยินยอมก่อนเริ่ม · ระบบเก็บพิกัดไว้ตรวจสอบย้อนหลัง' : 'ไม่เก็บพิกัด';
        queueRefresh();
    }

    ['ebAttempts', 'ebGrace', 'ebTtl'].forEach(function (id) { $(id).addEventListener('change', renderSummary); });

    function renderAll() {
        renderGrid();
        renderExamples();
        renderSummary();
    }

    // ---------- ขั้นตอน ----------
    var STEPS = 6;
    var stepNow = 1;
    var stepReached = 1;
    var backToReview = false;
    var canPublish = true;
    var stepRefreshTimer = null;
    var stepItems = Array.prototype.slice.call(root.querySelectorAll('.eb-steps__item'));
    var stepPanes = Array.prototype.slice.call(root.querySelectorAll('.eb-stage'));
    var stateText = { current: 'กำลังทำ', done: 'เสร็จแล้ว', todo: 'ยังไม่ถึง', warn: 'ควรตรวจ', error: 'ยังไม่ครบ' };

    function stepTitle(n) {
        return stepItems[n - 1].querySelector('.eb-steps__name').textContent;
    }

    function issuesOf(n, publish) {
        var list = [];
        function add(node, msg, kind) {
            list.push({ node: node, msg: msg, kind: kind, step: n });
        }
        if (n === 1) {
            if (!currentOffering()) {
                add(offeringSel, 'กรุณาเลือกรายวิชา', 'field');
            } else if (publish && !checkedSections().length) {
                add($('ebSections').querySelector('input') || offeringSel, 'เลือกกลุ่มเรียนอย่างน้อย 1 กลุ่มก่อนเปิดสอบ', 'toast');
            }
        } else if (n === STEPS) {
            if ($('ebTitle').value.trim() === '') {
                add($('ebTitle'), 'กรุณาตั้งชื่อชุดสอบ', 'field');
            }
        } else if (n === 2) {
            var start = startDate();
            var close = closeDate();
            if (!start || !close) {
                add($('ebDate'), 'กรุณาเลือกวันและเวลาเริ่ม', 'field');
            } else if (addMinutes(start, Number($('ebDuration').value)) > close) {
                add($('ebClose'), 'เวลาปิดต้องไม่น้อยกว่าเวลาเริ่ม + เวลาทำข้อสอบ', 'field');
            } else if (publish && editStatus === 'closed' && close <= new Date()) {
                add($('ebDate'), 'เวลาสอบผ่านไปแล้ว กรุณาเลือกวันและเวลาใหม่ก่อนเปิดสอบอีกครั้ง', 'field');
            }
        } else if (n === 3) {
            if (publish && checkedSections().length && !chosenPeople().length) {
                add($('ebPeopleSearch'), 'ยังไม่มีนิสิตที่มีสิทธิ์สอบ', 'toast');
            }
        } else if (n === 5) {
            var badScore = radio('mode') === 'fixed' && !lockQuestions ? Array.prototype.filter.call($('ebOrderList').querySelectorAll('input'), function (x) {
                var bad = x.value.trim() === '' || isNaN(Number(x.value)) || Number(x.value) < 0;
                x.setAttribute('aria-invalid', String(bad));
                return bad;
            })[0] : null;
            if (badScore) {
                add(badScore, 'คะแนนรายข้อต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป', 'toast');
            }
            if (publish) {
                var count = radio('mode') === 'blueprint' ? wantTotal() : picked.length;
                if (lockQuestions) {
                    count = count || 1;
                }
                if (!count) {
                    add(radio('mode') === 'blueprint' ? $('ebQuickN') : $('ebPickSearch'), 'ยังไม่มีข้อสอบในชุด', 'toast');
                } else if (!lockQuestions && radio('mode') === 'blueprint' && shortages().length) {
                    add($('ebFix'), 'มีช่องที่คลังมีข้อไม่พอ กด "แก้ให้อัตโนมัติ" ก่อน', 'toast');
                }
            }
        }
        return list;
    }

    function clearErrors() {
        [offeringSel, $('ebTitle'), $('ebClose'), $('ebDate')].forEach(function (x) { setFieldError(x, ''); });
    }

    function showIssues(list) {
        list.forEach(function (i) {
            if (i.kind === 'field') {
                setFieldError(i.node, i.msg);
            } else {
                toast(i.msg, 'danger');
            }
        });
    }

    function focusIssue(issue) {
        if (issue.step !== stepNow) {
            goStep(issue.step, false);
        }
        if (issue.node && issue.node.focus) {
            issue.node.focus();
        }
    }

    function stepState(n) {
        if (n === stepNow) {
            return 'current';
        }
        if (n > stepReached) {
            return 'todo';
        }
        if (n === STEPS) {
            return 'done';
        }
        if (issuesOf(n, false).length) {
            return 'error';
        }
        return issuesOf(n, canPublish).length ? 'warn' : 'done';
    }

    function refreshSteps() {
        if (!stepItems || !stepItems.length) {
            return;
        }
        stepItems.forEach(function (item, i) {
            var n = i + 1;
            var state = stepState(n);
            var btn = item.querySelector('button');
            item.dataset.state = state;
            item.querySelector('.eb-steps__state').textContent = stateText[state];
            item.querySelector('.eb-steps__num').textContent = state === 'done' ? '✓' : state === 'warn' || state === 'error' ? '!' : String(n);
            btn.disabled = state === 'todo';
            btn.title = state === 'todo' ? 'ทำขั้นก่อนหน้าให้ครบก่อน' : '';
            if (state === 'current') {
                btn.setAttribute('aria-current', 'step');
            } else {
                btn.removeAttribute('aria-current');
            }
        });
        if (stepNow === STEPS) {
            renderReview();
        }
        lockView();
    }

    // ---------- ดูอย่างเดียว ----------
    function lockView() {
        if (!readOnly) {
            return;
        }
        root.querySelectorAll('.eb-stage input, .eb-stage select, .eb-stage textarea, .eb-stage button:not([data-review])').forEach(function (n) { n.disabled = true; });
    }

    function queueRefresh() {
        clearTimeout(stepRefreshTimer);
        stepRefreshTimer = setTimeout(refreshSteps, 150);
    }

    function updateNav() {
        var last = stepNow === STEPS;
        $('ebPrev').hidden = stepNow === 1;
        $('ebNext').hidden = last;
        $('ebNext').textContent = backToReview && !last ? 'กลับไปหน้าสรุป' : 'ถัดไป';
        $('ebPublish').hidden = !last || !canPublish;
        $('ebDraft').hidden = readOnly;
        $('ebDraft').className = 'btn btn--lg ' + (last && !canPublish ? 'btn--primary' : 'btn--secondary');
        var head = $('ebStepNow');
        head.textContent = '';
        head.appendChild(el('span', 'eb-head__pill', 'ขั้นที่ ' + stepNow + ' จาก ' + STEPS));
        head.appendChild(el('span', '', stepTitle(stepNow)));
        $('ebStepDesc').textContent = stepItems[stepNow - 1].dataset.desc || '';
    }

    function goStep(n, focusHead) {
        n = Math.max(1, Math.min(STEPS, n));
        stepNow = n;
        stepReached = Math.max(stepReached, n);
        if (n === STEPS) {
            backToReview = false;
        }
        stepPanes.forEach(function (pane) { pane.hidden = Number(pane.dataset.step) !== n; });
        refreshSteps();
        updateNav();
        lockView();
        if (focusHead !== false) {
            $('ebStepsNav').scrollIntoView({ block: 'start', behavior: 'smooth' });
            $('ebStepNow').focus({ preventScroll: true });
        }
    }

    function renderReview() {
        var o = currentOffering();
        var secs = checkedSections();
        var list = $('ebReview');
        list.textContent = '';
        [
            [1, 'รายวิชา', o ? o.course_code + ' ' + o.course_name + ' · ' + o.term_no + '/' + o.academic_year : 'ยังไม่ได้เลือก'],
            [1, 'ประเภทการสอบ', kindTitle[radio('kind')] || '—'],
            [1, 'กลุ่มเรียน', secs.length ? 'กลุ่ม ' + secs.map(function (s) { return s.section_no; }).join(', ') : 'ยังไม่ได้เลือก'],
            [2, 'วันและเวลา', $('ebTValue').textContent],
            [3, 'ผู้มีสิทธิ์สอบ', $('ebWValue').textContent],
            [3, 'คะแนนสอบซ่อม', capOn ? capLabels[radio('cap')] : ''],
            [4, 'กติกา', $('ebAValue').textContent],
            [5, 'ข้อสอบ', $('ebQValue').textContent]
        ].filter(function (row) { return row[2]; }).forEach(function (row) {
            var d = el('div', 'eb-review__row');
            d.appendChild(el('dt', '', row[1]));
            d.appendChild(el('dd', '', row[2]));
            var btn = el('button', 'btn btn--secondary btn--sm eb-review__edit', readOnly ? 'ดู' : 'แก้');
            btn.type = 'button';
            btn.dataset.review = row[0];
            btn.appendChild(el('span', 'sr-only', ' ' + row[1]));
            var cell = el('dd', 'eb-review__act');
            cell.appendChild(btn);
            d.appendChild(cell);
            list.appendChild(d);
        });
        var issues = [];
        if (canPublish) {
            for (var n = 1; n <= STEPS; n++) {
                issues = issues.concat(issuesOf(n, true));
            }
        }
        var ul = $('ebReviewIssues');
        ul.textContent = '';
        issues.forEach(function (i) {
            ul.appendChild(el('li', '', 'ขั้นที่ ' + i.step + ' ' + stepTitle(i.step) + ' · ' + i.msg));
        });
        $('ebReviewWarn').hidden = !issues.length;
        $('ebHelpPublish').hidden = !canPublish;
        var help = $('ebHelpDraft');
        help.hidden = readOnly;
        help.textContent = '';
        help.appendChild(el('b', '', $('ebDraft').textContent));
        help.appendChild(document.createTextNode(editStatus === 'closed' ? ' · ชุดสอบยังปิดอยู่ นิสิตเข้าสอบไม่ได้' : ' · นิสิตยังไม่เห็นชุดสอบนี้ กลับมาแก้ต่อได้ภายหลัง'));
    }

    $('ebReview').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-review]');
        if (!btn) {
            return;
        }
        backToReview = true;
        goStep(Number(btn.dataset.review));
    });

    $('ebStepsNav').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-goto]');
        if (!btn || btn.disabled) {
            return;
        }
        goStep(Number(btn.dataset.goto));
    });

    $('ebNext').addEventListener('click', function () {
        clearErrors();
        var list = readOnly ? [] : issuesOf(stepNow, false);
        if (list.length) {
            showIssues(list);
            focusIssue(list[0]);
            return;
        }
        goStep(backToReview ? STEPS : stepNow + 1);
    });

    $('ebPrev').addEventListener('click', function () {
        backToReview = false;
        goStep(stepNow - 1);
    });

    root.addEventListener('change', queueRefresh);
    root.addEventListener('input', queueRefresh);

    // ---------- บันทึก ----------
    function validate(publish) {
        clearErrors();
        var all = [];
        for (var n = 1; n <= STEPS; n++) {
            all = all.concat(issuesOf(n, publish));
        }
        showIssues(all);
        refreshSteps();
        return all;
    }

    function progress(text) {
        $('ebProgress').textContent = text;
    }

    function quietPost(path, body) {
        return Api.post(path, body, { quiet: true });
    }

    function step(label, promise) {
        progress(label + '…');
        return promise.then(function (res) {
            if (res && res.ok === false) {
                var err = res.error || {};
                err.step = label;
                return Promise.reject(err);
            }
            return res;
        });
    }

    // ---------- สิทธิ์สอบ ----------
    function addCapGrant(eligId) {
        return quietPost('/eligibilities/' + encodeURIComponent(eligId) + '/grants', {
            grant_type: 'make_up',
            grant_source: 'direct',
            max_attempts: Number($('ebAttempts').value),
            score_cap_policy: radio('cap'),
            reason: 'รอบสอบซ่อม'
        });
    }

    function addPerson(path, person) {
        var body = { users_id: person.user.user_id, sections_id: person.section.id_sections };
        if (!capOn) {
            return quietPost(path, body);
        }
        body.create_default_grant = false;
        return quietPost(path, body).then(function (res) {
            return res.ok ? addCapGrant(res.data.eligibility.id_exam_eligibilities) : res;
        });
    }

    function syncCapGrants(list) {
        return list.reduce(function (p, e) {
            var active = activeGrants(e);
            var match = active.filter(function (g) {
                return g.grant_type === 'make_up' && g.score_cap_policy === radio('cap') && Number(g.max_attempts) === Number($('ebAttempts').value);
            });
            if (editStatus !== 'draft' ? active.length : match.length && active.length === 1) {
                return p;
            }
            var stale = active.filter(function (g) { return g !== match[0]; });
            return p.then(function () {
                return match.length ? null : step('ปรับเพดานคะแนนสอบซ่อม', addCapGrant(e.id_exam_eligibilities));
            }).then(function () {
                return stale.reduce(function (q, g) {
                    return q.then(function () {
                        return step('ปรับเพดานคะแนนสอบซ่อม', quietPost('/eligibility-grants/' + encodeURIComponent(g.id_exam_eligibility_grants) + '/revoke', { reason: 'เปลี่ยนเพดานคะแนนสอบซ่อม' }));
                    });
                }, Promise.resolve());
            });
        }, Promise.resolve());
    }

    function save(publish) {
        if (readOnly) {
            return;
        }
        setAlert($('ebError'), '');
        var problems = validate(publish);
        if (problems.length) {
            focusIssue(problems[0]);
            return;
        }
        var buttons = [$('ebDraft'), $('ebPublish')];
        buttons.forEach(function (b) { b.disabled = true; });
        var o = currentOffering();
        var secs = checkedSections();
        var start = startDate();
        var close = closeDate();
        var mode = radio('mode');
        var examId = null;
        if (editId) {
            saveEdit(publish, buttons, secs, start, close, mode);
            return;
        }

        step('สร้างชุดสอบ', quietPost('/exams', {
            course_offerings_id: o.id_course_offerings,
            parent_exam_id: copyId,
            section_ids: secs.map(function (s) { return Number(s.id_sections); }),
            title: $('ebTitle').value.trim(),
            kind: radio('kind'),
            mode: mode,
            duration_min: Number($('ebDuration').value),
            max_attempts: Number($('ebAttempts').value),
            grace_period_min: Number($('ebGrace').value),
            open_at: sql(start),
            close_at: sql(close),
            show_answer: radio('show'),
            status: 'draft',
            shuffle_questions: Number(radio('shuffle')),
            require_exam_code: Number(radio('pin')),
            access_code_ttl_min: Number($('ebTtl').value),
            require_code_on_resume: Number(radio('resume')),
            require_location_consent: Number(radio('loc'))
        })).then(function (res) {
            examId = res.data.exam.id_exams;
            createdId = examId;
            var path = '/exams/' + encodeURIComponent(examId);
            if (mode === 'blueprint') {
                var rules = gridRules();
                if (!rules.length) {
                    return null;
                }
                return step('บันทึกตารางสุ่ม', quietPost(path + '/blueprint', { title: 'Blueprint - ' + $('ebTitle').value.trim(), rules: rules }))
                    .then(function () { return step('สุ่มข้อสอบ', quietPost(path + '/blueprint/generate', {})); });
            }
            if (!picked.length) {
                return null;
            }
            return step('ใส่ข้อสอบ', quietPost(path + '/questions', {
                questions: picked.map(function (id, i) {
                    var q = bank.filter(function (x) { return String(x.id_questions) === id; })[0];
                    var keep = originalQ[id];
                    return { question_version_id: keep ? keep.version : q.latest_version_id, sort_order: i + 1, score: scoreOf(id) };
                })
            }));
        }).then(function () {
            var people = chosenPeople();
            var path = '/exams/' + encodeURIComponent(examId) + '/eligibilities';
            return people.reduce(function (p, person, i) {
                return p.then(function () {
                    return step('เพิ่มสิทธิ์สอบ ' + (i + 1) + '/' + people.length, addPerson(path, person));
                });
            }, Promise.resolve());
        }).then(function () {
            if (!publish) {
                return null;
            }
            return step('เปิดสอบ', quietPost('/exams/' + encodeURIComponent(examId) + '/publish', {}));
        }).then(function () {
            done(publish, null);
        }, function (err) {
            buttons.forEach(function (b) { b.disabled = false; });
            progress('');
            var msg = (err && err.step ? err.step + 'ไม่สำเร็จ: ' : '') + ((err && err.message) || 'เกิดข้อผิดพลาด');
            UI.toast(msg, 'danger');
            if (!examId) {
                setAlert($('ebError'), msg);
                $('ebError').scrollIntoView({ block: 'center' });
                return;
            }
            done(false, msg);
        });
    }

    function saveContent(examId, mode) {
        var path = '/exams/' + encodeURIComponent(examId);
        if (mode === 'blueprint') {
            var rules = gridRules();
            if (!rules.length) {
                return Promise.resolve(null);
            }
            return step('บันทึกตารางสุ่ม', quietPost(path + '/blueprint', { title: 'Blueprint - ' + $('ebTitle').value.trim(), rules: rules }))
                .then(function () { return step('สุ่มข้อสอบ', quietPost(path + '/blueprint/generate', {})); });
        }
        if (editId && picked.join(',') === originalOrder && !orderDirty) {
            return Promise.resolve(null);
        }
        return step('บันทึกรายการข้อสอบ', quietPost(path + '/questions', {
            questions: picked.map(function (id, i) {
                var q = bank.filter(function (x) { return String(x.id_questions) === id; })[0];
                var o = originalQ[id] || null;
                return { question_version_id: o ? o.version : q.latest_version_id, sort_order: i + 1, score: scoreOf(id) };
            })
        }));
    }

    // ---------- บันทึกการแก้ไข ----------
    function saveEdit(publish, buttons, secs, start, close, mode) {
        var path = '/exams/' + encodeURIComponent(editId);
        step('บันทึกเวลาและเงื่อนไข', quietPost(path + '/schedule', {
            open_at: sql(start),
            close_at: sql(close),
            duration_min: Number($('ebDuration').value),
            grace_period_min: Number($('ebGrace').value),
            max_attempts: Number($('ebAttempts').value),
            show_answer: radio('show'),
            require_exam_code: Number(radio('pin')),
            access_code_ttl_min: Number($('ebTtl').value),
            require_code_on_resume: Number(radio('resume')),
            require_location_consent: Number(radio('loc'))
        })).then(function () {
            var now = secs.map(function (x) { return String(x.id_sections); }).sort();
            if (lockSections || now.join(',') === originalSections.join(',')) {
                return null;
            }
            return step('บันทึกกลุ่มเรียน', quietPost(path + '/sections', { section_ids: now.map(Number) }));
        }).then(function () {
            return lockQuestions ? null : saveContent(editId, mode);
        }).then(function () {
            var people = chosenPeople();
            var keep = {};
            people.forEach(function (p) { keep[p.user.user_id] = String(p.section.id_sections); });
            var have = {};
            var revoke = [];
            var kept = [];
            existingElig.forEach(function (e) {
                if (e.status !== 'eligible') {
                    return;
                }
                var k = String(e.users_id);
                if (keep[k] === String(e.sections_id)) {
                    have[k] = true;
                    kept.push(e);
                } else if (!keep[k] && editStatus === 'draft') {
                    revoke.push(e);
                }
            });
            var add = people.filter(function (p) { return !have[String(p.user.user_id)]; });
            var chain = add.reduce(function (p, person, i) {
                return p.then(function () {
                    return step('เพิ่มสิทธิ์สอบ ' + (i + 1) + '/' + add.length, addPerson(path + '/eligibilities', person));
                });
            }, capOn ? syncCapGrants(kept) : Promise.resolve());
            return revoke.reduce(function (p, e, i) {
                return p.then(function () {
                    return step('ยกเลิกสิทธิ์สอบ ' + (i + 1) + '/' + revoke.length, quietPost('/eligibilities/' + encodeURIComponent(e.id_exam_eligibilities) + '/revoke', { reason: 'แก้ไขชุดสอบ: ไม่อยู่ในกลุ่มหรือรายชื่อที่สอบแล้ว' }));
                });
            }, chain);
        }).then(function () {
            return publish ? step('เปิดสอบ', quietPost(path + '/publish', {})) : null;
        }).then(function () {
            dirty = false;
            UI.flash(publish ? 'เปิดสอบเรียบร้อยแล้ว' : 'บันทึกการแก้ไขชุดสอบแล้ว');
            window.location.href = Api.url('/exams?exam=' + encodeURIComponent(editId));
        }, function (err) {
            buttons.forEach(function (b) { b.disabled = false; });
            progress('');
            UI.toast((err && err.step ? err.step + 'ไม่สำเร็จ: ' : '') + ((err && err.message) || 'เกิดข้อผิดพลาด'), 'danger');
            setAlert($('ebError'), (err && err.step ? err.step + 'ไม่สำเร็จ: ' : '') + ((err && err.message) || 'เกิดข้อผิดพลาด') + ' · ส่วนที่บันทึกก่อนหน้านี้ถูกบันทึกแล้ว');
            $('ebError').scrollIntoView({ block: 'center' });
        });
    }

    function done(published, warning) {
        dirty = false;
        $('ebMain').hidden = true;
        var box = $('ebDone');
        box.hidden = false;
        $('ebDoneTitle').textContent = published ? 'เปิดสอบแล้ว' : 'บันทึกเป็นร่างแล้ว';
        $('ebDoneText').textContent = [$('ebTitle').value.trim(), $('ebTValue').textContent, $('ebWValue').textContent].join(' · ');
        var note = $('ebDoneNote');
        if (warning) {
            note.className = 'alert alert--danger';
            setAlert(note, warning + ' · ชุดสอบถูกบันทึกเป็นร่างแล้ว แก้ต่อได้ที่หน้าชุดสอบ');
        } else if (published && radio('pin') === '1') {
            note.className = 'alert';
            setAlert(note, 'ชุดสอบนี้ต้องใช้รหัสเข้าสอบ · สร้างรหัสได้ที่หน้าคุมสอบตอนเริ่มสอบ แล้วแจ้งนิสิตในห้องสอบ');
        }
        if (createdId) {
            $('ebDoneDetail').href = Api.url('/exams?exam=' + encodeURIComponent(createdId));
            $('ebDoneDetail').hidden = false;
        }
        if (published && createdId && !warning) {
            $('ebShareLink').value = Api.url('/student/exams?exam=' + encodeURIComponent(createdId));
            $('ebShare').hidden = false;
        }
        if (!warning) {
            UI.toast(published ? 'เปิดสอบเรียบร้อยแล้ว' : 'บันทึกชุดสอบเป็นร่างแล้ว');
        }
        box.focus();
        UI.scrollTop();
    }

    $('ebShareCopy').addEventListener('click', function () {
        UI.copy($('ebShareLink').value, 'คัดลอกลิงก์เข้าสอบแล้ว · ส่งให้นิสิตเปิดด้วยบัญชีของตัวเอง (บัญชีอาจารย์เปิดไม่ได้)');
    });

    // ---------- ยืนยันเปิดสอบ ----------
    var confirmBox = $('ebConfirm');
    var confirmFrom = null;

    function openConfirm() {
        setAlert($('ebError'), '');
        var problems = validate(true);
        if (problems.length) {
            focusIssue(problems[0]);
            return;
        }
        var o = currentOffering();
        if (editStatus === 'closed') {
            $('ebConfirmLead').textContent = 'นิสิตที่มีสิทธิ์และยังสอบไม่ครบจำนวนครั้ง จะเข้าสอบได้ตามเวลาที่ตั้งไว้ · คะแนนและคำตอบเดิมยังอยู่'
                + (radio('show') === 'after_announce' || radio('show') === 'after_close' ? ' แต่นิสิตจะไม่เห็นคะแนนจนกว่าจะปิดการสอบอีกครั้ง' : '');
        }
        var list = $('ebConfirmList');
        list.textContent = '';
        [
            ['รายวิชา', o ? o.course_code + ' ' + o.course_name : '—'],
            ['วันและเวลา', $('ebTValue').textContent],
            ['ผู้มีสิทธิ์สอบ', $('ebWValue').textContent],
            ['กติกา', $('ebAValue').textContent],
            ['ชุดสอบ', $('ebTitle').value.trim()],
            ['ข้อสอบ', $('ebQValue').textContent]
        ].forEach(function (row) {
            var d = el('div');
            d.appendChild(el('dt', '', row[0]));
            d.appendChild(el('dd', '', row[1]));
            list.appendChild(d);
        });
        confirmFrom = document.activeElement;
        confirmBox.classList.add('is-open');
        document.body.classList.add('modal-open');
        $('ebConfirmOk').focus();
    }

    function closeConfirm() {
        confirmBox.classList.remove('is-open');
        document.body.classList.remove('modal-open');
        if (confirmFrom && confirmFrom.focus) {
            confirmFrom.focus();
        }
    }

    confirmBox.addEventListener('click', function (e) {
        if (e.target === confirmBox || e.target.closest('[data-confirm-close]')) {
            closeConfirm();
        }
    });

    confirmBox.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            closeConfirm();
            return;
        }
        if (e.key === 'Tab') {
            var items = confirmBox.querySelectorAll('button');
            var first = items[0];
            var last = items[items.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        }
    });

    $('ebConfirmOk').addEventListener('click', function () {
        confirmBox.classList.remove('is-open');
        document.body.classList.remove('modal-open');
        save(true);
    });

    $('ebDraft').addEventListener('click', function () { save(false); });
    $('ebPublish').addEventListener('click', openConfirm);

    // ---------- เตือนก่อนออกจากหน้า ----------
    var dirty = false;
    root.addEventListener('change', function () { dirty = true; });
    root.addEventListener('input', function () { dirty = true; });
    window.addEventListener('beforeunload', function (e) {
        if (dirty) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    // ---------- คัดลอกจากชุดเดิม ----------
    function loadCopy() {
        return Promise.all([offeringsReady, Api.get('/exams/' + encodeURIComponent(sourceId)), editId ? Api.get('/exams/' + encodeURIComponent(editId) + '/eligibilities') : Promise.resolve({ ok: false }), editId ? Api.get('/reports/exams/' + encodeURIComponent(editId) + '/scores') : Promise.resolve({ ok: false }), editId ? Api.get('/exams/' + encodeURIComponent(editId) + '/access-codes') : Promise.resolve({ ok: false }), editId ? Api.get('/exams/' + encodeURIComponent(editId) + '/version-releases') : Promise.resolve({ ok: false })]).then(function (r) {
            existingElig = r[2].ok ? r[2].data.eligibilities || [] : [];
            var sm = r[3].ok ? r[3].data.summary || {} : {};
            var attempted = Number(sm.submitted_count || 0) + Number(sm.in_progress_count || 0) > 0;
            var codeCount = r[4].ok ? (r[4].data.access_codes || []).length : 0;
            var releaseCount = r[5].ok ? (r[5].data.releases || []).length : 0;
            lockQuestions = attempted || releaseCount > 0;
            lockSections = existingElig.length > 0 || codeCount > 0 || attempted;
            if (r[1].ok && r[1].data.exam.mode === 'blueprint') {
                return Api.get('/exams/' + encodeURIComponent(sourceId) + '/blueprint').then(function (bp) { return [r[0], r[1], bp]; });
            }
            return [r[0], r[1], { ok: false }];
        }).then(function (r) {
            var res = r[1];
            if (!res.ok) {
                setAlert($('ebError'), res.error.message);
                return;
            }
            var x = res.data.exam;
            if (editId && x.status === 'archived') {
                setAlert($('ebError'), 'ชุดสอบนี้เก็บถาวรแล้ว แก้ไขไม่ได้ · ใช้ "คัดลอกเป็นชุดใหม่" แทน');
                $('ebMain').querySelectorAll('section').forEach(function (n) { n.hidden = true; });
                return;
            }
            editStatus = editId ? x.status : 'draft';
            var stText = { draft: 'แก้ไขฉบับร่าง', published: 'ชุดสอบนี้เผยแพร่อยู่ · ดูการตั้งค่าได้อย่างเดียว', closed: 'ชุดสอบที่ปิดแล้ว · แก้วันและเวลา แล้วเปิดสอบอีกครั้งได้ที่ขั้นสุดท้าย' };
            readOnly = editStatus === 'published';
            if (readOnly) {
                $('ebLocks').querySelector('b').textContent = 'ต้องปิดการสอบก่อนจึงจะแก้ได้';
                var closeItem = el('li', '', 'กด "ปิดการสอบ" ที่');
                var closeLink = el('a', '', 'หน้ารายละเอียดชุดสอบ');
                closeLink.href = Api.url('/exams?exam=' + encodeURIComponent(editId));
                closeItem.appendChild(closeLink);
                closeItem.appendChild(document.createTextNode(' แก้ไขแล้วเปิดสอบอีกครั้งได้'));
                $('ebLockList').textContent = '';
                $('ebLockList').appendChild(closeItem);
                $('ebLocks').hidden = false;
            } else if (editId) {
                var locks = [];
                if (lockQuestions) {
                    locks.push('รายการข้อสอบ · มีการสอบหรือการแก้ข้อระหว่างสอบแล้ว (เปลี่ยนข้อได้ที่หน้าคุมสอบ)');
                }
                if (lockSections) {
                    locks.push('กลุ่มเรียน · มีผู้มีสิทธิ์สอบหรือรหัสเข้าสอบแล้ว');
                }
                locks.push('รายวิชา ชื่อ ประเภท รูปแบบการจัดข้อ และการสลับข้อ · กำหนดได้ตอนสร้างเท่านั้น');
                var lockList = $('ebLockList');
                lockList.textContent = '';
                locks.forEach(function (t) {
                    var li = document.createElement('li');
                    li.textContent = t;
                    lockList.appendChild(li);
                });
                $('ebLocks').hidden = false;
            }
            $('ebIntro').textContent = editId
                ? stText[x.status] || 'แก้ไขชุดสอบ'
                : makeup ? 'รอบสอบซ่อมของ "' + x.title + '" · เลือกเฉพาะนิสิตที่ต้องสอบซ่อม คนที่ไม่ได้เลือกจะไม่เห็นชุดนี้ · คะแนนและสถิติแยกจากชุดเดิม'
                : 'คัดลอกจาก "' + x.title + '" · ตรวจรายวิชา กลุ่มเรียน และเวลาสอบก่อนบันทึก';
            if (makeup) {
                document.title = 'สร้างรอบสอบซ่อม · ' + document.title.split('·').slice(1).join('·').trim();
                $('ebHeading').textContent = 'สร้างรอบสอบซ่อม';
                $('ebCrumb').textContent = 'สอบซ่อม ' + x.title;
            }
            setRadio('kind', x.kind);
            setRadio('mode', x.mode);
            setRadio('show', x.show_answer || 'after_announce');
            setRadio('shuffle', Number(x.shuffle_questions));
            setRadio('pin', Number(x.require_exam_code));
            setRadio('resume', Number(x.require_code_on_resume));
            setRadio('loc', Number(x.require_location_consent));
            if (!$('ebAttempts').querySelector('option[value="' + Number(x.max_attempts) + '"]')) {
                $('ebAttempts').appendChild(option(Number(x.max_attempts), Number(x.max_attempts) + ' ครั้ง'));
            }
            $('ebAttempts').value = String(Number(x.max_attempts));
            if (!$('ebGrace').querySelector('option[value="' + Number(x.grace_period_min) + '"]')) {
                $('ebGrace').appendChild(option(Number(x.grace_period_min), Number(x.grace_period_min) + ' นาที'));
            }
            $('ebGrace').value = String(Number(x.grace_period_min));
            var ttl = Number(x.access_code_ttl_min) || 10;
            if (!$('ebTtl').querySelector('option[value="' + ttl + '"]')) {
                $('ebTtl').appendChild(option(ttl, ttl + ' นาที'));
            }
            $('ebTtl').value = String(ttl);
            if (!$('ebDuration').querySelector('option[value="' + x.duration_min + '"]')) {
                $('ebDuration').appendChild(option(x.duration_min, x.duration_min + ' นาที'));
            }
            $('ebDuration').value = String(x.duration_min);
            timeTouched = true;
            var open = parseSql(x.open_at);
            var close = parseSql(x.close_at);
            if (open && close) {
                if (editId) {
                    $('ebDate').value = dateKey(open);
                }
                $('ebStart').value = hm(open);
                $('ebClose').value = hm(close);
            }
            $('ebTitle').value = editId ? x.title : x.title + (makeup ? ' (สอบซ่อม)' : ' (สำเนา)');
            if (editId) {
                detectCap(x);
                lockForEdit(x);
            }
            titleTouched = true;
            showName();
            if (!offerings[x.course_offerings_id]) {
                if (editId) {
                    setAlert($('ebError'), 'รายวิชาของชุดสอบนี้ไม่ได้เปิดสอนอยู่ จึงแก้ไขในหน้านี้ไม่ได้');
                }
                return;
            }
            offeringSel.value = String(x.course_offerings_id);
            var keep = (res.data.sections || []).map(function (s) { return String(s.sections_id); });
            return loadOffering(keep).then(function () {
                applySource(x, res, r, keep);
            });
        });
    }

    function applySource(x, res, r, keep) {
        if (x.mode === 'fixed') {
            var ids = bank.map(function (q) { return String(q.id_questions); });
            var srcQs = (res.data.questions || []).slice().sort(function (a, b) { return a.sort_order - b.sort_order; });
            if (editId) {
                srcQs.forEach(function (q) {
                    if (ids.indexOf(String(q.questions_id)) === -1) {
                        var full = (allQuestions || []).filter(function (z) { return String(z.id_questions) === String(q.questions_id); })[0];
                        bank.push(full || { id_questions: q.questions_id, text: q.text, type: q.type, bloom_levels_code: q.bloom_levels_code, latest_version_id: q.question_version_id, courses_id: q.courses_id });
                        ids.push(String(q.questions_id));
                    }
                });
            }
            picked = srcQs.map(function (q) { return String(q.questions_id); }).filter(function (id) { return ids.indexOf(id) !== -1; });
            if (editId) {
                srcQs.forEach(function (q) { originalQ[String(q.questions_id)] = { version: Number(q.question_version_id), score: Number(q.score) }; });
                originalOrder = srcQs.map(function (q) { return String(q.questions_id); }).join(',');
            } else {
                srcQs.forEach(function (q) { scoreOverride[String(q.questions_id)] = Number(q.score); });
            }
            if (editId && picked.length < srcQs.length) {
                toast((srcQs.length - picked.length) + ' ข้อในชุดเดิมไม่ได้อยู่ในคลังที่เผยแพร่แล้ว จะถูกนำออกเมื่อบันทึก');
            }
            renderPick();
        } else if (r && r[2].ok && r[2].data.rules) {
            want = {};
            r[2].data.rules.forEach(function (rule) {
                var k = cellKey(rule.chapters_id ? String(rule.chapters_id) : 'none', Api.bloomKey(rule.bloom_levels_code));
                want[k] = (want[k] || 0) + Number(rule.question_count);
                ruleScore[k] = Number(rule.score_per_question);
            });
            var scores = Object.keys(ruleScore).map(function (k) { return ruleScore[k]; });
            if (scores.length && scores.every(function (s) { return s === scores[0] && s > 0; })) {
                perScore = scores[0];
                ruleScore = {};
            }
        }
        $('ebGridBox').hidden = radio('mode') !== 'blueprint';
        $('ebPickBox').hidden = radio('mode') !== 'fixed';
        if (editId) {
            originalSections = keep.slice().sort();
            applyExistingPeople();
            if (lockSections) {
                $('ebSections').querySelectorAll('input').forEach(function (n) {
                    n.disabled = true;
                    n.closest('label').title = 'มีผู้มีสิทธิ์สอบหรือรหัสเข้าสอบแล้ว จึงเปลี่ยนกลุ่มเรียนไม่ได้';
                });
            }
        }
        renderAll();
        lockView();
        dirty = false;
        if (makeup) {
            applyMakeup();
        }
    }

    // ---------- รอบสอบซ่อม ----------
    function applyMakeup() {
        var path = '/exams/' + encodeURIComponent(copyId);
        return Promise.all([Api.get(path + '/make-up-requests'), Api.get('/reports' + path + '/scores')]).then(function (r) {
            var approved = {};
            (r[0].ok ? r[0].data.make_up_requests || [] : []).forEach(function (m) {
                if (m.status === 'approved') {
                    approved[m.student_id] = true;
                }
            });
            makeupTags = {};
            (r[1].ok ? r[1].data.students || [] : []).forEach(function (s) {
                makeupTags[s.users_id] = approved[s.users_id] ? 'อนุมัติสอบซ่อมแล้ว'
                    : s.participation_status === 'not_taken' ? 'ขาดสอบ'
                    : s.score !== null && s.score !== undefined ? 'สอบแล้ว · ' + Number(s.score) + '/' + Number(s.max_score) + ' คะแนน'
                    : 'สอบแล้ว';
            });
            Object.keys(approved).forEach(function (id) {
                makeupTags[id] = 'อนุมัติสอบซ่อมแล้ว';
            });
            excluded = {};
            members.forEach(function (p) {
                if (!approved[p.user.user_id]) {
                    excluded[p.user.user_id] = true;
                }
            });
            setRadio('who', 'some');
            $('ebPeopleBox').hidden = false;
            renderPeople();
            renderSummary();
            dirty = false;
        });
    }

    function lockForEdit(x) {
        var verb = readOnly ? 'การตั้งค่า' : 'แก้ไข';
        document.title = verb + ' ' + x.title + ' · ' + document.title.split('·').slice(1).join('·').trim();
        $('ebHeading').textContent = verb + 'ชุดสอบ';
        $('ebCrumb').textContent = verb + ' ' + x.title;
        $('ebDraft').textContent = 'บันทึกการแก้ไข';
        canPublish = !readOnly;
        if (x.status === 'closed') {
            $('ebPublish').textContent = 'บันทึกและเปิดสอบอีกครั้ง';
            $('ebHelpPublish').querySelector('b').textContent = 'บันทึกและเปิดสอบอีกครั้ง';
            $('ebConfirmTitle').textContent = 'ตรวจก่อนเปิดสอบอีกครั้ง';
        }
        if (lockQuestions) {
            $('ebQBody').hidden = true;
        }
        stepReached = STEPS;
        updateNav();
        refreshSteps();
        titleTouched = true;
        [offeringSel, $('ebTitle')].forEach(function (n) { n.disabled = true; });
        ['kind', 'mode', 'shuffle'].forEach(function (name) {
            root.querySelectorAll('input[name="' + name + '"]').forEach(function (n) { n.disabled = true; });
        });
    }

    function applyExistingPeople() {
        var eligible = existingElig.filter(function (e) { return e.status === 'eligible'; });
        var on = {};
        eligible.forEach(function (e) { on[e.users_id + '|' + e.sections_id] = true; });
        var missing = members.filter(function (p) { return !on[p.user.user_id + '|' + p.section.id_sections]; });
        if (eligible.length && missing.length && missing.length < members.length) {
            setRadio('who', 'some');
            missing.forEach(function (p) { excluded[p.user.user_id] = true; });
        }
    }

    // ---------- เริ่มต้น ----------
    var tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    $('ebDate').value = dateKey(tomorrow);
    $('ebStart').value = '09:00';
    root.querySelectorAll('[data-kind-default]').forEach(function (n) {
        var d = kindDefaults[n.dataset.kindDefault];
        n.textContent = sourceId || !d ? '' : d[0] + ' นาที · ' + d[1] + ' ข้อ';
    });
    $('ebDuration').value = String(kindDefaults[radio('kind')][0]);
    setDefaultClose();
    $('ebPinBox').hidden = radio('pin') !== '1';
    renderAll();
    Api.loadQuestionCodes().then(renderAll);
    if (sourceId) {
        stepReached = STEPS;
    }
    goStep(1, false);
    if (sourceId) {
        loadCopy();
    }
})();
