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

    var toastTimer = null;

    function toast(text) {
        var box = $('qToast');
        box.textContent = text;
        box.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { box.hidden = true; }, 3500);
    }

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function code(id) {
        return 'Q-' + pad4(id);
    }

    function pad4(n) {
        return String(n).padStart(4, '0');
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
    var picked = [];
    var members = [];
    var sectionsById = {};
    var titleTouched = false;
    var timeTouched = false;
    var copyId = new URLSearchParams(window.location.search).get('copy');
    copyId = copyId && /^\d+$/.test(copyId) ? copyId : null;
    var offeringSel = $('ebOffering');

    function currentOffering() {
        return offerings[offeringSel.value] || null;
    }

    function checkedSections() {
        return Array.prototype.filter.call($('ebSections').querySelectorAll('input'), function (n) { return n.checked; })
            .map(function (n) { return sectionsById[n.value]; });
    }

    // ---------- ชื่อชุดสอบ ----------
    function autoTitle() {
        if (titleTouched) {
            return;
        }
        var o = currentOffering();
        if (!o) {
            $('ebTitle').value = '';
            return;
        }
        var secs = checkedSections().map(function (s) { return s.section_no; });
        $('ebTitle').value = [kindTitle[radio('kind')], o.course_code, secs.length ? 'กลุ่ม ' + secs.join(', ') : '', o.term_no + '/' + o.academic_year]
            .filter(Boolean).join(' ');
    }

    $('ebTitle').addEventListener('input', function () {
        titleTouched = true;
        setFieldError($('ebTitle'), '');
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

    var offeringsReady = Api.get('/course-offerings').then(function (res) {
        offeringSel.textContent = '';
        if (!res.ok) {
            offeringSel.appendChild(option('', 'โหลดรายวิชาไม่สำเร็จ'));
            setFieldError(offeringSel, res.error.message);
            return;
        }
        var list = (res.data.course_offerings || []).filter(function (o) { return o.status === 'open'; });
        list.forEach(function (o) { offerings[o.id_course_offerings] = o; });
        offeringSel.appendChild(option('', list.length ? 'เลือกรายวิชา' : 'ยังไม่มีรายวิชาที่เปิดสอนอยู่'));
        list.forEach(function (o) {
            offeringSel.appendChild(option(o.id_course_offerings, o.course_code + ' ' + o.course_name + ' · ' + o.term_no + '/' + o.academic_year));
        });
        var offeringParam = new URLSearchParams(window.location.search).get('offering');
        if (!copyId && offeringParam && offerings[offeringParam]) {
            offeringSel.value = offeringParam;
            return loadOffering();
        }
        if (!copyId && list.length === 1) {
            offeringSel.value = String(list[0].id_course_offerings);
            return loadOffering();
        }
    });

    function loadOffering(keepSections) {
        setFieldError(offeringSel, '');
        var o = currentOffering();
        var box = $('ebSections');
        box.textContent = '';
        members = [];
        sectionsById = {};
        chapters = [];
        bank = [];
        want = {};
        picked = [];
        if (!o) {
            renderAll();
            return Promise.resolve();
        }
        var id = String(o.id_course_offerings);
        var pSections = Api.get('/course-offerings/' + encodeURIComponent(id) + '/sections').then(function (res) {
            var list = res.ok ? res.data.sections || [] : [];
            return Promise.all(list.map(function (s) {
                return Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/members').then(function (r) {
                    s.members = (r.ok ? r.data.members || [] : []).filter(function (m) { return m.enrollment_status === 'enrolled' && !m.dropped_at; });
                    return s;
                });
            }));
        });
        var pChapters = Api.get('/courses/' + encodeURIComponent(o.courses_id) + '/chapters').then(function (res) {
            return res.ok ? (res.data.chapters || []).filter(function (c) { return !c.status || c.status === 'active'; }) : [];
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
            $('ebPeople').hidden = radio('who') !== 'some';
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
                && String(q.bloom_levels_code).toLowerCase() === bloomCode;
        }).length;
    }

    function cellKey(r, b) {
        return r + '|' + b;
    }

    function wantTotal() {
        return Object.keys(want).reduce(function (s, k) { return s + want[k]; }, 0);
    }

    function shortages() {
        return Object.keys(want).filter(function (k) {
            var p = k.split('|');
            return want[k] > have(p[0], p[1]);
        });
    }

    function planDefault() {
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
        var target = Math.min(kindDefaults[radio('kind')][1], available);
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

    function renderGrid() {
        var body = $('ebGrid');
        body.textContent = '';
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
            tr.appendChild(el('th', '', ch ? 'บทที่ ' + ch.chapters_no + ' ' + ch.name : 'ไม่ระบุบท'));
            var rowTotal = 0;
            bloomCodes.forEach(function (b) {
                var k = cellKey(r, b);
                var w = want[k] || 0;
                var h = have(r, b);
                rowTotal += w;
                var td = el('td', w > h ? 'is-short' : '');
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
            tr.appendChild(el('td', 'eb-grid__total', String(rowTotal)));
            body.appendChild(tr);
        });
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
        return q.manual_max_score !== null && q.manual_max_score !== undefined && q.manual_max_score !== '' ? Number(q.manual_max_score) : 1;
    }

    function renderPick() {
        var list = $('ebPickList');
        var term = $('ebPickSearch').value.trim().toLowerCase();
        list.textContent = '';
        var shown = bank.filter(function (q) {
            return term === '' || String(q.text).toLowerCase().indexOf(term) !== -1 || code(q.id_questions).toLowerCase().indexOf(term) !== -1;
        });
        if (!shown.length) {
            list.appendChild(el('li', 'qf-hint', bank.length ? 'ไม่พบข้อสอบตามคำค้น' : 'รายวิชานี้ยังไม่มีข้อสอบที่เผยแพร่'));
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
            text.appendChild(el('b', '', code(q.id_questions)));
            text.appendChild(el('span', '', q.text));
            label.appendChild(text);
            label.appendChild(el('span', 'qb-pill qb-bloom--' + String(q.bloom_levels_code).toLowerCase(), bloom[String(q.bloom_levels_code).toLowerCase()] || q.bloom_levels_code));
            label.appendChild(el('span', 'eb-pick__score', questionScore(q) + ' คะแนน'));
            li.appendChild(label);
            list.appendChild(li);
        });
        $('ebPickCount').textContent = 'เลือกแล้ว ' + picked.length + ' จาก ' + bank.length + ' ข้อ';
    }

    $('ebPickSearch').addEventListener('input', renderPick);

    $('ebPickList').addEventListener('change', function (e) {
        var id = e.target.value;
        if (e.target.checked) {
            picked.push(id);
        } else {
            picked = picked.filter(function (x) { return x !== id; });
        }
        $('ebPickCount').textContent = 'เลือกแล้ว ' + picked.length + ' จาก ' + bank.length + ' ข้อ';
        renderSummary();
    });

    // ---------- ผู้มีสิทธิ์ ----------
    var excluded = {};

    function renderPeople() {
        var list = $('ebPeople');
        list.textContent = '';
        members = [];
        checkedSections().forEach(function (s) {
            s.members.forEach(function (m) { members.push({ user: m, section: s }); });
        });
        members.forEach(function (p) {
            var li = el('li');
            var label = el('label', 'eb-pick__item');
            var box = el('input');
            box.type = 'checkbox';
            box.value = p.user.user_id;
            box.checked = !excluded[p.user.user_id];
            label.appendChild(box);
            var text = el('span', 'eb-pick__text');
            text.appendChild(el('b', '', p.user.student_code || '—'));
            text.appendChild(el('span', '', p.user.display_name));
            label.appendChild(text);
            label.appendChild(el('span', 'muted', 'กลุ่ม ' + p.section.section_no));
            li.appendChild(label);
            list.appendChild(li);
        });
        if (!members.length) {
            list.appendChild(el('li', 'qf-hint', 'กลุ่มที่เลือกยังไม่มีนิสิต'));
        }
    }

    $('ebPeople').addEventListener('change', function (e) {
        if (e.target.checked) {
            delete excluded[e.target.value];
        } else {
            excluded[e.target.value] = true;
        }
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

    // ---------- สรุป ----------
    function renderSummary() {
        var mode = radio('mode');
        var n = mode === 'blueprint' ? wantTotal() : picked.length;
        var score = mode === 'blueprint' ? n : picked.reduce(function (s, id) {
            var q = bank.filter(function (x) { return String(x.id_questions) === id; })[0];
            return s + (q ? questionScore(q) : 0);
        }, 0);
        $('ebQValue').textContent = n + ' ข้อ · ' + score + ' คะแนน · ' + (mode === 'blueprint' ? 'สุ่มตามสัดส่วน' : 'เลือกเอง');
        var short = mode === 'blueprint' ? shortages() : [];
        var note = $('ebQNote');
        note.className = short.length ? 'eb-warn' : '';
        note.textContent = short.length
            ? '⚠ ' + short.length + ' ช่องมีข้อในคลังไม่พอ · กดปุ่มด้านล่างครั้งเดียว ระบบแก้ให้'
            : (currentOffering() ? 'คลังมีข้อที่เผยแพร่แล้ว ' + bank.length + ' ข้อในวิชานี้' : 'เลือกรายวิชาก่อน');
        $('ebFix').hidden = !short.length;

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

        var pinOn = radio('pin') === '1';
        $('ebAValue').textContent = 'แสดงเฉลย: ' + showLabels[radio('show')] + ' · สอบได้ ' + $('ebAttempts').value + ' ครั้ง · '
            + (radio('shuffle') === '1' ? 'สลับทุกข้อ' : 'ไม่สลับ') + (pinOn ? ' · มีรหัสเข้าสอบ' : '') + (radio('loc') === '1' ? ' · บันทึกพิกัด' : '');
        var o = currentOffering();
        $('ebANote').textContent = o && o.pass_percent !== null && o.pass_percent !== undefined ? 'เกณฑ์ผ่าน ' + Number(o.pass_percent) + '% ตามรายวิชา' : '';
        $('ebShuffleNote').textContent = radio('shuffle') === '1' ? 'บันทึกการตั้งค่าไว้แล้ว แต่ตอนนี้ระบบยังไม่ได้สลับลำดับข้อให้ตอนสอบ' : 'ทุกคนได้ลำดับข้อเหมือนกัน';
        $('ebPinNote').textContent = pinOn ? 'ผู้คุมสอบสร้างรหัส 5 ตัว (A–Z และ 0–9) ตอนเริ่มสอบ · หมดอายุใน ' + $('ebTtl').value + ' นาที' : 'นิสิตกดเริ่มสอบได้เลยเมื่อถึงเวลา';
        $('ebLocNote').textContent = radio('loc') === '1' ? 'นิสิตต้องกดยินยอมก่อนเริ่ม · ระบบเก็บพิกัดไว้ตรวจสอบย้อนหลัง' : 'ไม่เก็บพิกัด';
    }

    ['ebAttempts', 'ebGrace', 'ebTtl'].forEach(function (id) { $(id).addEventListener('change', renderSummary); });

    function renderAll() {
        renderGrid();
        renderExamples();
        renderSummary();
    }

    // ---------- เปิด/ปิดการ์ด ----------
    root.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-toggle]');
        if (!btn) {
            return;
        }
        var body = $('eb' + btn.dataset.toggle.toUpperCase() + 'Body');
        var open = body.hidden;
        body.hidden = !open;
        btn.setAttribute('aria-expanded', String(open));
        btn.firstChild.textContent = open ? 'เสร็จ' : 'แก้';
    });

    // ---------- บันทึก ----------
    function validate(publish) {
        var problems = [];
        setFieldError(offeringSel, '');
        setFieldError($('ebTitle'), '');
        setFieldError($('ebClose'), '');
        setFieldError($('ebDate'), '');
        if (!currentOffering()) {
            setFieldError(offeringSel, 'กรุณาเลือกรายวิชา');
            problems.push(offeringSel);
        }
        if ($('ebTitle').value.trim() === '') {
            setFieldError($('ebTitle'), 'กรุณาตั้งชื่อชุดสอบ');
            problems.push($('ebTitle'));
        }
        var start = startDate();
        var close = closeDate();
        if (!start || !close) {
            openCard('t');
            setFieldError($('ebDate'), 'กรุณาเลือกวันและเวลาเริ่ม');
            problems.push($('ebDate'));
        } else if (addMinutes(start, Number($('ebDuration').value)) > close) {
            openCard('t');
            setFieldError($('ebClose'), 'เวลาปิดต้องไม่น้อยกว่าเวลาเริ่ม + เวลาทำข้อสอบ');
            problems.push($('ebClose'));
        }
        if (publish) {
            if (!checkedSections().length) {
                problems.push($('ebSections').querySelector('input') || offeringSel);
                toast('เลือกกลุ่มเรียนอย่างน้อย 1 กลุ่มก่อนเปิดสอบ');
            } else if (!chosenPeople().length) {
                openCard('w');
                problems.push($('ebPeople'));
                toast('ยังไม่มีนิสิตที่มีสิทธิ์สอบ');
            }
            var n = radio('mode') === 'blueprint' ? wantTotal() : picked.length;
            if (!n) {
                openCard('q');
                problems.push($('ebQValue'));
                toast('ยังไม่มีข้อสอบในชุด');
            } else if (radio('mode') === 'blueprint' && shortages().length) {
                openCard('q');
                problems.push($('ebFix'));
                toast('มีช่องที่คลังมีข้อไม่พอ กด "แก้ให้อัตโนมัติ" ก่อน');
            }
        }
        return problems;
    }

    function openCard(key) {
        var body = $('eb' + key.toUpperCase() + 'Body');
        if (body.hidden) {
            root.querySelector('[data-toggle="' + key + '"]').click();
        }
    }

    function progress(text) {
        $('ebProgress').textContent = text;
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

    function save(publish) {
        setAlert($('ebError'), '');
        var problems = validate(publish);
        if (problems.length) {
            if (problems[0].focus) {
                problems[0].focus();
            }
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

        step('สร้างชุดสอบ', Api.post('/exams', {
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
            var path = '/exams/' + encodeURIComponent(examId);
            if (mode === 'blueprint') {
                var rules = Object.keys(want).filter(function (k) { return want[k] > 0; }).map(function (k) {
                    var p = k.split('|');
                    return { chapters_id: p[0] === 'none' ? null : Number(p[0]), bloom_levels_code: p[1], question_count: want[k], score_per_question: 1 };
                });
                if (!rules.length) {
                    return null;
                }
                return step('บันทึกตารางสุ่ม', Api.post(path + '/blueprint', { title: 'Blueprint - ' + $('ebTitle').value.trim(), rules: rules }))
                    .then(function () { return step('สุ่มข้อสอบ', Api.post(path + '/blueprint/generate', {})); });
            }
            if (!picked.length) {
                return null;
            }
            return step('ใส่ข้อสอบ', Api.post(path + '/questions', {
                questions: picked.map(function (id, i) {
                    var q = bank.filter(function (x) { return String(x.id_questions) === id; })[0];
                    return { question_version_id: q.latest_version_id, sort_order: i + 1, score: questionScore(q) };
                })
            }));
        }).then(function () {
            var people = chosenPeople();
            var path = '/exams/' + encodeURIComponent(examId) + '/eligibilities';
            return people.reduce(function (p, person, i) {
                return p.then(function () {
                    return step('เพิ่มสิทธิ์สอบ ' + (i + 1) + '/' + people.length, Api.post(path, { users_id: person.user.user_id, sections_id: person.section.id_sections }));
                });
            }, Promise.resolve());
        }).then(function () {
            if (!publish) {
                return null;
            }
            return step('เปิดสอบ', Api.post('/exams/' + encodeURIComponent(examId) + '/publish', {}));
        }).then(function () {
            done(publish, null);
        }, function (err) {
            buttons.forEach(function (b) { b.disabled = false; });
            progress('');
            var msg = (err && err.step ? err.step + 'ไม่สำเร็จ: ' : '') + ((err && err.message) || 'เกิดข้อผิดพลาด');
            if (!examId) {
                setAlert($('ebError'), msg);
                $('ebError').scrollIntoView({ block: 'center' });
                return;
            }
            done(false, msg);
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
            setAlert(note, 'ชุดสอบนี้ต้องใช้รหัสเข้าสอบ · ผู้คุมสอบสร้างรหัสตอนเริ่มสอบ');
        }
        box.focus();
        window.scrollTo(0, 0);
    }

    $('ebDraft').addEventListener('click', function () { save(false); });
    $('ebPublish').addEventListener('click', function () { save(true); });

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
        return Promise.all([offeringsReady, Api.get('/exams/' + encodeURIComponent(copyId))]).then(function (r) {
            if (r[1].ok && r[1].data.exam.mode === 'blueprint') {
                return Api.get('/exams/' + encodeURIComponent(copyId) + '/blueprint').then(function (bp) { return [r[0], r[1], bp]; });
            }
            return [r[0], r[1], { ok: false }];
        }).then(function (r) {
            var res = r[1];
            if (!res.ok) {
                setAlert($('ebError'), res.error.message);
                return;
            }
            var x = res.data.exam;
            $('ebIntro').textContent = 'คัดลอกจาก "' + x.title + '" · ตรวจรายวิชา กลุ่มเรียน และเวลาสอบก่อนบันทึก';
            setRadio('kind', x.kind);
            setRadio('mode', x.mode);
            setRadio('show', x.show_answer || 'after_announce');
            setRadio('shuffle', Number(x.shuffle_questions));
            setRadio('pin', Number(x.require_exam_code));
            setRadio('resume', Number(x.require_code_on_resume));
            setRadio('loc', Number(x.require_location_consent));
            $('ebAttempts').value = String(Math.min(3, x.max_attempts));
            $('ebGrace').value = String([0, 5, 10].indexOf(Number(x.grace_period_min)) !== -1 ? x.grace_period_min : 5);
            $('ebTtl').value = String(x.access_code_ttl_min || 10);
            if (!$('ebDuration').querySelector('option[value="' + x.duration_min + '"]')) {
                $('ebDuration').appendChild(option(x.duration_min, x.duration_min + ' นาที'));
            }
            $('ebDuration').value = String(x.duration_min);
            timeTouched = true;
            var open = parseSql(x.open_at);
            var close = parseSql(x.close_at);
            if (open && close) {
                $('ebStart').value = hm(open);
                $('ebClose').value = hm(close);
            }
            $('ebTitle').value = x.title + ' (สำเนา)';
            titleTouched = true;
            if (!offerings[x.course_offerings_id]) {
                return;
            }
            offeringSel.value = String(x.course_offerings_id);
            var keep = (res.data.sections || []).map(function (s) { return String(s.sections_id); });
            return loadOffering(keep).then(function () {
                if (x.mode === 'fixed') {
                    var ids = bank.map(function (q) { return String(q.id_questions); });
                    picked = (res.data.questions || []).map(function (q) { return String(q.questions_id); }).filter(function (id) { return ids.indexOf(id) !== -1; });
                    renderPick();
                } else if (r[2].ok && r[2].data.rules) {
                    want = {};
                    r[2].data.rules.forEach(function (rule) {
                        var k = cellKey(rule.chapters_id ? String(rule.chapters_id) : 'none', String(rule.bloom_levels_code || '').toLowerCase());
                        want[k] = (want[k] || 0) + Number(rule.question_count);
                    });
                }
                $('ebGridBox').hidden = radio('mode') !== 'blueprint';
                $('ebPickBox').hidden = radio('mode') !== 'fixed';
                renderAll();
                dirty = false;
            });
        });
    }

    // ---------- เริ่มต้น ----------
    var tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    $('ebDate').value = dateKey(tomorrow);
    $('ebStart').value = '09:00';
    $('ebDuration').value = String(kindDefaults[radio('kind')][0]);
    setDefaultClose();
    $('ebPinBox').hidden = radio('pin') !== '1';
    renderAll();
    if (copyId) {
        loadCopy();
    }
})();
