(function () {
    'use strict';

    var root = document.getElementById('importQuestions');
    if (!window.Api || !window.ImportFile || !root) {
        return;
    }

    // ---------- ค่าคงที่ ----------
    var MAX_MB = Number(root.dataset.maxMb) || 10;
    var MAX_TEXT = 5000;
    var MAX_SCORE = 99999;
    var PREVIEW = 10;
    var KEY = 'iqLast';
    var LABELS = ['ก', 'ข', 'ค', 'ง', 'จ', 'ฉ', 'ช', 'ซ', 'ฌ', 'ญ'];
    var bloom = JSON.parse(root.dataset.bloom || '{}');
    var types = JSON.parse(root.dataset.types || '{}');
    var file = null;
    var rows = [];
    var removed = [];
    var filter = '';
    var showAll = false;
    var busy = false;
    var saving = false;
    var touched = false;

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

    function num(n) {
        return (Number(n) || 0).toLocaleString('th-TH');
    }

    function option(value, text) {
        var o = el('option', '', text);
        o.value = value;
        return o;
    }

    function setAlert(text) {
        var box = $('iqError');
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
        if (text) {
            box.scrollIntoView({ block: 'nearest' });
        }
    }

    function iconOf(name, className) {
        var span = el('span', className);
        span.setAttribute('aria-hidden', 'true');
        span.appendChild($('iqIcons').content.querySelector('[data-icon="' + name + '"]').firstElementChild.cloneNode(true));
        return span;
    }

    function remember(value) {
        try {
            if (value) {
                localStorage.setItem(KEY, JSON.stringify(value));
            }
            return JSON.parse(localStorage.getItem(KEY) || 'null');
        } catch (e) {
            return null;
        }
    }

    function plain(text) {
        return String(text || '').replace(/\s+/g, ' ').trim();
    }

    // ---------- รายวิชาและบท ----------
    var courseSel = $('iqCourse');
    var chapterSel = $('iqChapter');
    var concepts = null;
    var bank = null;
    var courseReady = Promise.resolve();

    Promise.all([Api.get('/courses'), Api.get('/me/teaching-sections')]).then(function (r) {
        var ok = r[0].ok && r[1].ok;
        var taught = {};
        courseSel.textContent = '';
        (ok ? r[1].data.sections || [] : []).forEach(function (s) { taught[s.id_courses] = true; });
        var list = (ok ? r[0].data.courses || [] : []).filter(function (c) { return taught[c.id_courses]; }).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
        courseSel.appendChild(option('', !ok ? 'โหลดรายวิชาไม่สำเร็จ' : list.length ? 'เลือกวิชา' : 'ท่านยังไม่ได้เป็นผู้สอนรายวิชาใด'));
        list.forEach(function (c) { courseSel.appendChild(option(c.id_courses, c.code + ' ' + c.name)); });
        var param = new URLSearchParams(window.location.search).get('course');
        var last = remember();
        var pick = String(param || (last && last.course) || '').replace(/\D/g, '');
        if (pick && courseSel.querySelector('option[value="' + pick + '"]')) {
            courseSel.value = pick;
            $('iqRemember').hidden = !!param;
            loadCourse(last && String(last.course) === pick ? last.chapter : '');
        }
    });

    function loadCourse(keep) {
        var id = courseSel.value;
        concepts = null;
        bank = null;
        chapterSel.textContent = '';
        chapterSel.disabled = true;
        chapterSel.appendChild(option('', id ? 'กำลังโหลด…' : 'เลือกวิชาก่อน'));
        if (!id) {
            courseReady = Promise.resolve();
            renderFile();
            return;
        }
        courseReady = Promise.all([loadChapters(id, keep), loadConcepts(id), loadBank(id)]).then(function () {
            if (courseSel.value === id) {
                rows.concat(removed).forEach(matchTopic);
            }
        });
        renderFile();
    }

    function loadChapters(id, keep) {
        return Api.get('/courses/' + encodeURIComponent(id) + '/chapters').then(function (res) {
            if (courseSel.value !== id) {
                return;
            }
            var list = res.ok ? res.data.chapters || [] : [];
            chapterSel.textContent = '';
            chapterSel.appendChild(option('', !res.ok ? 'โหลดบทไม่สำเร็จ' : list.length ? 'ไม่ระบุบท' : 'รายวิชานี้ยังไม่มีบท'));
            list.sort(function (a, b) { return a.chapters_no - b.chapters_no; }).forEach(function (c) {
                chapterSel.appendChild(option(c.id_chapters, Api.chapterLabel(c)));
            });
            chapterSel.disabled = !list.length;
            keep = String(keep || '').replace(/\D/g, '');
            if (keep && chapterSel.querySelector('option[value="' + keep + '"]')) {
                chapterSel.value = keep;
            }
        });
    }

    courseSel.addEventListener('change', function () {
        $('iqRemember').hidden = true;
        markCourse('');
        loadCourse('');
    });

    function markCourse(text) {
        $('iqCourseError').textContent = text;
        $('iqCourseError').hidden = !text;
        if (text) {
            courseSel.setAttribute('aria-invalid', 'true');
            courseSel.focus();
        } else {
            courseSel.removeAttribute('aria-invalid');
        }
    }

    // ---------- แนวคิดของรายวิชา ----------
    function loadConcepts(id) {
        return Api.get('/courses/' + encodeURIComponent(id) + '/main-concepts').then(function (res) {
            if (!res.ok) {
                return null;
            }
            return Promise.all((res.data.main_concepts || []).map(function (m) {
                return Api.get('/main-concepts/' + encodeURIComponent(m.id_main_concepts) + '/sub-concepts').then(function (r) {
                    return [m].concat(r.ok ? r.data.sub_concepts || [] : []);
                });
            }));
        }).then(function (groups) {
            if (courseSel.value === id) {
                concepts = groups;
            }
        });
    }

    function topicKey(code) {
        return String(code || '').trim().toUpperCase().replace(/^MC/, '');
    }

    function findConcept(code) {
        var key = topicKey(code);
        var list = [].concat.apply([], concepts || []);
        return key ? list.filter(function (c) { return topicKey(c.code) === key; })[0]
            || list.filter(function (c) { return topicKey(c.code) === 'SC' + key; })[0] : null;
    }

    function matchTopic(r) {
        var hit = findConcept(r.topicRaw);
        r.topic = hit ? hit.code : r.topicRaw;
    }

    // ---------- ข้อสอบที่มีในคลัง ----------
    function loadBank(id) {
        return Api.get('/questions?courses_id=' + encodeURIComponent(id)).then(function (res) {
            if (courseSel.value !== id) {
                return;
            }
            bank = null;
            if (res.ok) {
                bank = { last: 0, texts: {} };
                (res.data.questions || []).forEach(function (q) {
                    bank.last = Math.max(bank.last, Number(q.id_questions) || 0);
                    bank.texts[plain(q.text)] = true;
                });
            }
        });
    }

    // ---------- ตัวอย่างรูปแบบไฟล์ ----------
    var tabs = [$('iqTabWord'), $('iqTabExcel')];
    tabs.forEach(function (t, i) {
        t.addEventListener('click', function () { selectTab(i); });
        t.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                selectTab(1 - i);
                tabs[1 - i].focus();
            }
        });
    });

    function selectTab(i) {
        tabs.forEach(function (t, k) {
            t.setAttribute('aria-selected', String(k === i));
            t.tabIndex = k === i ? 0 : -1;
        });
        $('iqExWord').hidden = i !== 0;
        $('iqExExcel').hidden = i !== 1;
    }

    $('iqTemplate').addEventListener('click', function () {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(ImportFile.toCsv([
            ['ชนิด', 'หัวข้อ', 'ระดับ', 'โจทย์', 'ก', 'ข', 'ค', 'ง', 'เฉลย', 'คำอธิบาย', 'คะแนน'],
            ['เลือกตอบ', '', 'เข้าใจ', 'พิมพ์โจทย์ที่นี่', 'ตัวเลือก ก', 'ตัวเลือก ข', 'ตัวเลือก ค', 'ตัวเลือก ง', 'ค', '', ''],
            ['หลายคำตอบ', '', '', 'พิมพ์โจทย์ที่นี่', 'ตัวเลือก ก', 'ตัวเลือก ข', 'ตัวเลือก ค', 'ตัวเลือก ง', 'ก,ค', '', ''],
            ['ถูกผิด', '', '', 'พิมพ์ข้อความให้ตัดสิน', '', '', '', '', 'ถูก', '', ''],
            ['ตอบสั้น', '', '', 'พิมพ์โจทย์เติมคำ', '', '', '', '', '20 | ยี่สิบ', '', ''],
            ['จับคู่', '', '', 'พิมพ์คำสั่งให้จับคู่', 'ซ้าย 1 = ขวา 1', 'ซ้าย 2 = ขวา 2', '', '', '', '', ''],
            ['เขียนตอบ', '', '', 'พิมพ์โจทย์ให้เขียนตอบ', '', '', '', '', '', 'แนวคำตอบ', '5']
        ]));
        a.download = 'แบบฟอร์มนำเข้าข้อสอบ.csv';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    });

    // ---------- เลือกไฟล์ ----------
    var drop = $('iqDrop');

    $('iqFile').addEventListener('change', function () {
        if (this.files && this.files[0]) {
            pick(this.files[0]);
        }
        this.value = '';
    });
    ['dragenter', 'dragover'].forEach(function (t) {
        drop.addEventListener(t, function (e) {
            e.preventDefault();
            drop.classList.add('is-over');
        });
    });
    ['dragleave', 'drop'].forEach(function (t) {
        drop.addEventListener(t, function () { drop.classList.remove('is-over'); });
    });
    drop.addEventListener('drop', function (e) {
        e.preventDefault();
        if (e.dataTransfer.files[0]) {
            pick(e.dataTransfer.files[0]);
        }
    });

    function toUpload(f) {
        return f.arrayBuffer().then(function (buf) {
            return new Blob([/\.csv$/i.test(f.name) ? '\ufeff' + ImportFile.decode(buf) : buf]);
        });
    }

    function pick(f) {
        if (busy) {
            return;
        }
        setAlert('');
        if (!courseSel.value) {
            markCourse('เลือกวิชาก่อน แล้วเลือกไฟล์อีกครั้ง');
            return;
        }
        if (!/\.(docx|xlsx|csv)$/i.test(f.name)) {
            setAlert('รองรับเฉพาะไฟล์ .docx .xlsx หรือ .csv (ถ้าเป็น .doc หรือ .xls ให้บันทึกเป็นแบบใหม่ก่อน)');
            return;
        }
        if (f.size > MAX_MB * 1024 * 1024) {
            setAlert('ไฟล์ต้องมีขนาดไม่เกิน ' + MAX_MB + ' MB');
            return;
        }
        setReading(true, 'กำลังอ่าน ' + f.name + '…');
        toUpload(f).then(function (blob) {
            var fd = new FormData();
            fd.append('courses_id', courseSel.value);
            fd.append('file', blob, f.name);
            return Api.upload('/questions/import', fd, { quiet: true });
        }, function () {
            return { ok: false, error: { message: 'เปิดไฟล์นี้ไม่ได้ กรุณาปิดไฟล์ใน Word หรือ Excel แล้วเลือกอีกครั้ง' } };
        }).then(function (res) {
            return courseReady.then(function () { return res; });
        }).then(function (res) {
            setReading(false, '');
            if (!res.ok) {
                setAlert((res.error && res.error.message) || 'อ่านไฟล์ไม่สำเร็จ');
                return;
            }
            file = f;
            rows = (res.data.rows || []).map(toRow);
            removed = [];
            touched = false;
            showAll = false;
            renderFile();
            $('iqNext').focus({ preventScroll: true });
        });
    }

    function setReading(on, text) {
        busy = on;
        courseSel.disabled = on;
        $('iqChange').disabled = on;
        $('iqProgress').textContent = text;
        drop.classList.toggle('is-busy', on);
    }

    // ---------- ข้อมูลของแต่ละข้อ ----------
    function toRow(r) {
        var row = {
            no: r.no,
            type: r.type,
            text: r.text || '',
            options: r.options || [],
            explanation: r.explanation || '',
            bloom: Api.bloomKey(r.bloom_levels_code),
            suggested: !!r.bloom_suggested,
            topicRaw: r.topic || '',
            score: r.manual_max_score,
            errors: (r.errors || []).map(function (m) { return m.replace(/ \(ใส่ \* .*\)$/, ''); }),
            notes: (r.warnings || []).filter(function (m) { return m.indexOf('ไม่พบหัวข้อ') !== 0; }),
            edited: false
        };
        matchTopic(row);
        return row;
    }

    function rightOf(r) {
        return r.options.filter(function (o) { return Number(o.is_correct) === 1; });
    }

    function answerText(r) {
        if (r.type === 'essay') {
            return 'คะแนนเต็ม ' + Number(r.score).toLocaleString('th-TH', { maximumFractionDigits: 2 });
        }
        if (r.type === 'matching') {
            return num(r.options.length) + ' คู่';
        }
        var right = rightOf(r);
        return right.length ? right.map(function (o) { return r.type === 'multiple_choice' ? o.label : o.text; }).join(r.type === 'short_answer' ? ' หรือ ' : ', ') : '';
    }

    function problemsOf(r) {
        var list = [];
        var filled = r.options.filter(function (o) { return o.text !== ''; });
        if (!types[r.type]) {
            list.push(['qeType', 'ระบบยังไม่รองรับข้อสอบชนิดนี้']);
        }
        if (!r.text) {
            list.push(['qeText', 'กรอกโจทย์']);
        } else if (Array.from(r.text).length > MAX_TEXT) {
            list.push(['qeText', 'โจทย์ยาวเกิน ' + num(MAX_TEXT) + ' ตัวอักษร']);
        }
        if (r.type === 'multiple_choice') {
            if (filled.length < 2) {
                list.push(['qeOpts', 'ต้องมีตัวเลือกอย่างน้อย 2 ตัวเลือก']);
            } else if (!rightOf(r).length) {
                list.push(['qeOpts', 'ยังไม่ได้เลือกคำตอบที่ถูก']);
            }
        } else if (r.type === 'true_false' && !rightOf(r).length) {
            list.push(['qeTruthBox', 'เลือกเฉลยว่า ถูก หรือ ผิด']);
        } else if (r.type === 'short_answer' && !filled.length) {
            list.push(['qeOpts', 'กรอกคำตอบที่ถูกอย่างน้อย 1 แบบ']);
        } else if (r.type === 'matching') {
            if (filled.length < 2) {
                list.push(['qeOpts', 'ข้อจับคู่ต้องมีอย่างน้อย 2 คู่']);
            } else if (filled.some(function (o) { return !/^\s*\S.*=.*\S\s*$/.test(o.text); })) {
                list.push(['qeOpts', 'กรอกคู่ให้ครบทั้งสองฝั่ง']);
            }
        } else if (r.type === 'essay' && !(Number(r.score) > 0 && Number(r.score) <= MAX_SCORE)) {
            list.push(['qeScore', 'คะแนนเต็มต้องมากกว่า 0 และไม่เกิน ' + num(MAX_SCORE)]);
        }
        return list;
    }

    function review() {
        var seen = {};
        rows.slice().sort(function (a, b) { return a.no - b.no; }).forEach(function (r) {
            var key = plain(r.text);
            var errors = r.edited ? problemsOf(r).map(function (p) { return p[1]; }) : r.errors;
            var notes = r.notes.slice();
            if (r.topic && !findConcept(r.topic)) {
                notes.push(concepts ? 'ไม่พบแนวคิด "' + r.topic + '" ในรายวิชา จะบันทึกโดยไม่ผูกแนวคิด' : 'โหลดแนวคิดของรายวิชาไม่สำเร็จ จึงยังตรวจรหัส "' + r.topic + '" ไม่ได้');
            }
            if (key && seen[key]) {
                notes.push('โจทย์ซ้ำกับข้อ ' + seen[key] + ' ในไฟล์');
            } else if (key && bank && bank.texts[key]) {
                notes.push('มีโจทย์นี้ในคลังของวิชานี้แล้ว');
            }
            seen[key] = seen[key] || r.no;
            r.state = errors.length ? 'bad' : 'ready';
            r.look = !errors.length && notes.length > 0;
            r.msgs = errors;
            r.hints = notes;
        });
        rows.sort(function (a, b) { return (a.state === 'bad' ? 0 : 1) - (b.state === 'bad' ? 0 : 1) || a.no - b.no; });
    }

    // ---------- ไฟล์ที่เลือก ----------
    function renderFile() {
        drop.hidden = !!file;
        $('iqPicked').hidden = !file;
        if (file) {
            $('iqPickedName').textContent = file.name;
            $('iqPickedSize').textContent = 'พบ ' + num(rows.length) + ' ข้อ · ' + ImportFile.sizeText(file.size);
        }
        $('iqNext').disabled = !file || !courseSel.value;
        if (!$('iqPick').hidden) {
            $('iqSaveHint').textContent = !file ? 'เลือกไฟล์ข้อสอบก่อน จึงจะไปขั้นถัดไปได้'
                : courseSel.value ? 'ขั้นถัดไปตรวจเฉลยและแก้ไขได้ ยังไม่บันทึก' : 'เลือกวิชาก่อน จึงจะไปขั้นถัดไปได้';
        }
        renderPreview();
    }

    function renderPreview() {
        var body = $('iqPreviewRows');
        $('iqPreview').hidden = !file || !rows.length;
        body.textContent = '';
        rows.slice().sort(function (a, b) { return a.no - b.no; }).slice(0, showAll ? undefined : PREVIEW).forEach(function (r) {
            var answer = types[r.type] ? answerText(r) : '—';
            var tr = el('tr');
            tr.appendChild(el('td', 'center', String(r.no)));
            tr.appendChild(el('td', 'qi-text', r.text || '—'));
            tr.appendChild(el('td', 'nowrap', types[r.type] || 'ไม่รองรับ'));
            tr.appendChild(el('td', answer ? '' : 'si-none', answer || 'ยังไม่มีเฉลย'));
            body.appendChild(tr);
        });
        $('iqPreviewMore').hidden = rows.length <= PREVIEW;
        $('iqPreviewMore').textContent = showAll ? 'แสดงเฉพาะ ' + PREVIEW + ' ข้อแรก' : 'ดูทั้งหมด ' + num(rows.length) + ' ข้อ';
    }

    $('iqPreviewMore').addEventListener('click', function () {
        showAll = !showAll;
        renderPreview();
    });

    $('iqChange').addEventListener('click', function () {
        (touched ? UI.confirm({
            title: 'เปลี่ยนไฟล์?',
            text: 'การแก้ไขที่ทำไว้ในหน้านี้จะหายไป',
            ok: 'เปลี่ยนไฟล์'
        }) : Promise.resolve(true)).then(function (ok) {
            if (ok) {
                $('iqFile').click();
            }
        });
    });

    $('iqNext').addEventListener('click', function () {
        if (!file || busy || !courseSel.value) {
            return;
        }
        var btn = this;
        setAlert('');
        setReading(true, '');
        btn.disabled = true;
        btn.textContent = 'กำลังตรวจ…';
        courseReady.then(function () {
            setReading(false, '');
            btn.disabled = false;
            btn.textContent = 'ถัดไป: ตรวจข้อสอบ';
            remember({ course: courseSel.value, chapter: chapterSel.value });
            filter = '';
            goStep(2);
            refreshReview();
            focusStep();
        });
    });

    // ---------- ขั้นตอน ----------
    var stepItems = Array.prototype.slice.call($('iqSteps').querySelectorAll('.eb-steps__item'));
    var stateText = { current: 'กำลังทำ', done: 'เสร็จแล้ว', todo: 'ยังไม่ถึง' };
    var step = 1;

    function goStep(n) {
        step = n;
        stepItems.forEach(function (item, i) {
            var no = i + 1;
            var state = no < n || n === 3 ? 'done' : no === n ? 'current' : 'todo';
            item.dataset.state = state;
            item.querySelector('.eb-steps__num').textContent = state === 'done' ? '✓' : String(no);
            item.querySelector('.eb-steps__state').textContent = stateText[state];
            if (no === n) {
                item.setAttribute('aria-current', 'step');
            } else {
                item.removeAttribute('aria-current');
            }
        });
        $('iqStepPill').textContent = 'ขั้นที่ ' + n + ' จาก ' + stepItems.length;
        $('iqStepTitle').textContent = stepItems[n - 1].dataset.title;
        $('iqStepDesc').textContent = stepItems[n - 1].dataset.desc;
        $('iqPick').hidden = n !== 1;
        $('iqReview').hidden = n === 1;
        $('iqBack').hidden = n === 1;
        $('iqBack').textContent = n === 3 ? 'นำเข้าไฟล์อื่น' : 'ย้อนกลับ';
        $('iqNext').hidden = n !== 1;
        $('iqSave').hidden = n !== 2;
        $('iqToBank').hidden = n !== 3;
        $('iqToExam').hidden = true;
        $('iqActHead').hidden = n !== 2;
        $('iqPillWait').hidden = n !== 2;
        $('iqPillDone').hidden = n !== 3;
        $('iqRestore').hidden = true;
        $('iqStats').hidden = false;
    }

    function focusStep() {
        $('iqSteps').scrollIntoView({ block: 'start' });
        $('iqStepNow').focus({ preventScroll: true });
    }

    // ---------- ตรวจข้อสอบ ----------
    function inFilter(r, key) {
        return !key || (key === 'look' ? r.look : r.state === key);
    }

    function countOf(key) {
        return rows.filter(function (r) { return inFilter(r, key); }).length;
    }

    function targetText() {
        var course = courseSel.options[courseSel.selectedIndex].text;
        return 'เข้าคลังวิชา ' + course + (chapterSel.value ? ' · ' + chapterSel.options[chapterSel.selectedIndex].text : ' · ไม่ระบุบท');
    }

    function setVerdict(tone, title, hint) {
        $('iqVerdictBox').dataset.tone = tone;
        $('iqVerdictIcon').textContent = '';
        $('iqVerdictIcon').appendChild(iconOf(tone === 'skip' ? 'all' : tone, ''));
        $('iqVerdict').textContent = title;
        $('iqVerdictHint').textContent = hint;
        $('iqFileName').textContent = file.name;
        $('iqTarget').textContent = targetText();
    }

    function refreshReview() {
        review();
        if (!countOf(filter)) {
            filter = '';
        }
        var good = countOf('ready');
        var bad = countOf('bad');
        var look = countOf('look');
        $('iqRestore').hidden = !removed.length;
        $('iqRestore').textContent = 'คืนข้อที่นำออก (' + num(removed.length) + ')';
        $('iqSave').textContent = 'บันทึก ' + num(good) + ' ข้อ';
        $('iqSave').disabled = !good;
        $('iqSaveHint').textContent = !good ? 'ยังไม่มีข้อที่พร้อมบันทึก'
            : bad ? 'ถ้าบันทึกตอนนี้ ข้อที่ต้องแก้ ' + num(bad) + ' ข้อจะถูกข้าม' : 'เลือกได้ว่าจะเก็บเป็นร่างหรือเผยแพร่ทันที';
        if (!rows.length) {
            setVerdict('skip', 'ไม่มีข้อสอบเหลืออยู่', 'กดคืนข้อที่นำออก หรือย้อนกลับไปเลือกไฟล์ใหม่');
        } else if (bad) {
            setVerdict('bad', good ? 'พร้อมบันทึก ' + num(good) + ' ข้อ · ต้องแก้ ' + num(bad) + ' ข้อ' : 'ต้องแก้ ' + num(bad) + ' ข้อก่อนบันทึก',
                good ? 'แก้ข้อที่ผิดก่อน หรือบันทึกเฉพาะข้อที่พร้อมก็ได้' : 'กดรูปดินสอเพื่อแก้ไข แล้วระบบจะตรวจให้ใหม่ทันที');
        } else {
            setVerdict('ready', 'พร้อมบันทึก ' + num(good) + ' ข้อ', look ? 'มี ' + num(look) + ' ข้อที่ควรดูอีกครั้งก่อนบันทึก' : 'อ่านไฟล์ได้ครบทุกข้อ ตรวจเฉลยแล้วกดบันทึกได้เลย');
        }
        renderStats();
        renderRows();
    }

    function renderStats() {
        var done = step === 3;
        var ok = done ? 'done' : 'ready';
        var box = $('iqStats');
        box.textContent = '';
        [['', 'ทั้งหมด'], [ok, done ? 'บันทึกแล้ว' : 'พร้อมบันทึก'], ['bad', done ? 'ไม่ได้บันทึก' : 'ต้องแก้'], ['look', 'ควรดูอีกครั้ง']].filter(function (s) {
            return !done || s[0] !== 'look';
        }).forEach(function (s) {
            var n = countOf(s[0]);
            var b = el('button', 'si-stat si-stat--' + (s[0] || 'all'));
            b.type = 'button';
            b.dataset.filter = s[0];
            b.setAttribute('aria-pressed', String(filter === s[0]));
            b.disabled = s[0] !== '' && !n;
            b.classList.toggle('is-zero', !n);
            b.appendChild(iconOf(s[0] || 'all', 'si-stat__icon'));
            var text = el('span', 'si-stat__text');
            text.appendChild(el('b', '', num(n)));
            text.appendChild(el('span', '', s[1]));
            b.appendChild(text);
            box.appendChild(b);
        });
    }

    $('iqStats').addEventListener('click', function (e) {
        var b = e.target.closest('[data-filter]');
        if (!b) {
            return;
        }
        filter = b.dataset.filter;
        this.querySelectorAll('[data-filter]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderRows();
    });

    function questionCell(r) {
        var td = el('td', 'qi-q');
        td.appendChild(el('b', 'qi-text', r.text || '—'));
        if (r.type === 'multiple_choice' || r.type === 'matching') {
            var ul = el('ul', 'qi-list');
            r.options.forEach(function (o) {
                var right = r.type === 'multiple_choice' && Number(o.is_correct) === 1;
                var li = el('li', right ? 'is-right' : '', o.label + '. ' + o.text);
                if (right) {
                    li.appendChild(el('span', 'qi-right', 'เฉลย'));
                }
                ul.appendChild(li);
            });
            td.appendChild(ul);
        } else if (types[r.type] && answerText(r)) {
            td.appendChild(el('span', r.type === 'essay' ? 'qi-ans muted' : 'qi-ans is-right', (r.type === 'essay' ? '' : 'เฉลย: ') + answerText(r)));
        }
        if (r.explanation) {
            td.appendChild(el('small', 'qi-exp', 'คำอธิบาย: ' + r.explanation));
        }
        return td;
    }

    function bloomCell(r) {
        var td = el('td', 'qi-bloom');
        if (step === 3 || r.state === 'bad') {
            td.textContent = bloom[r.bloom] || '—';
            return td;
        }
        var sel = el('select', 'select');
        sel.setAttribute('aria-label', 'ระดับ Bloom ข้อ ' + r.no);
        Object.keys(bloom).forEach(function (k) { sel.appendChild(option(k, bloom[k])); });
        sel.value = r.bloom;
        td.appendChild(sel);
        var note = el('small', 'block muted', r.suggested ? 'ระบบแนะนำ' : '');
        td.appendChild(note);
        sel.addEventListener('change', function () {
            r.bloom = sel.value;
            r.suggested = false;
            touched = true;
            note.textContent = '';
        });
        return td;
    }

    function rowActions(r) {
        var td = el('td', 'qb-actions');
        [['edit', 'แก้ไข'], ['remove', 'นำออก']].forEach(function (a) {
            var b = el('button', 'qb-act');
            b.type = 'button';
            b.title = a[1];
            b.dataset[a[0]] = r.no;
            b.setAttribute('aria-label', a[1] + 'ข้อ ' + r.no);
            b.appendChild(iconOf(a[0], '').firstElementChild);
            td.appendChild(b);
        });
        return td;
    }

    function renderRows() {
        var body = $('iqRows');
        body.textContent = '';
        if (!rows.length) {
            var tr0 = el('tr');
            var td0 = el('td', 'muted center', 'ไม่มีข้อสอบเหลืออยู่');
            td0.colSpan = 7;
            tr0.appendChild(td0);
            body.appendChild(tr0);
            return;
        }
        rows.filter(function (r) { return inFilter(r, filter); }).forEach(function (r) {
            var bad = r.state === 'bad';
            var tr = el('tr', bad ? 'is-bad' : '');
            tr.appendChild(el('td', 'center', String(r.no)));
            tr.appendChild(questionCell(r));
            var ty = el('td');
            ty.appendChild(el('span', 'qb-pill' + (types[r.type] ? ' qb-pill--' + r.type : ' is-bad'), types[r.type] || 'ไม่รองรับ'));
            tr.appendChild(ty);
            tr.appendChild(bloomCell(r));
            var concept = findConcept(r.topic);
            var tc = el('td', concept ? 'qi-topic' : 'qi-topic is-none', concept ? concept.code : '—');
            if (concept) {
                tc.appendChild(el('small', 'block muted', concept.name));
            }
            tr.appendChild(tc);
            var st = el('td');
            st.appendChild(el('span', 'badge ' + (bad ? 'badge--closed' : 'badge--active'), step === 3 ? (bad ? 'ไม่ได้บันทึก' : 'บันทึกแล้ว') : bad ? 'ต้องแก้' : 'พร้อมบันทึก'));
            r.msgs.forEach(function (m) { st.appendChild(el('small', 'block is-msg', m)); });
            if (step === 2) {
                r.hints.forEach(function (m) { st.appendChild(el('small', 'block qi-hint', m)); });
                if (r.edited) {
                    st.appendChild(el('small', 'block muted', 'แก้ไขในหน้านี้แล้ว'));
                }
            }
            tr.appendChild(st);
            if (step === 2) {
                tr.appendChild(rowActions(r));
            }
            body.appendChild(tr);
        });
    }

    // ---------- แก้ไขข้อสอบ ----------
    var editDialog = UI.modal($('iqEditModal'));
    var editing = null;
    var draft = [];
    var optText = {
        multiple_choice: ['ตัวเลือก', 'ติ๊กหน้าตัวเลือกที่ถูก เลือกได้มากกว่า 1 ข้อ', 'เพิ่มตัวเลือก'],
        short_answer: ['คำตอบที่ถูก', 'ถ้ารับได้หลายแบบ ให้เพิ่มช่องละหนึ่งแบบ', 'เพิ่มคำตอบ'],
        matching: ['คู่ที่ถูกต้อง', 'กรอกฝั่งซ้ายและฝั่งขวาที่คู่กัน', 'เพิ่มคู่']
    };

    function splitPair(text) {
        var i = String(text).indexOf('=');
        return i === -1 ? [String(text).trim(), ''] : [text.slice(0, i).trim(), text.slice(i + 1).trim()];
    }

    function optInput(value, label, onInput) {
        var input = el('input', 'input');
        input.type = 'text';
        input.autocomplete = 'off';
        input.value = value;
        input.setAttribute('aria-label', label);
        input.addEventListener('input', function () { onInput(input.value); });
        return input;
    }

    function renderOpts(focusAt) {
        var type = $('qeType').value;
        var info = optText[type];
        $('qeOptsBox').hidden = !info;
        $('qeTruthBox').hidden = type !== 'true_false';
        $('qeScoreBox').hidden = type !== 'essay';
        if (!info) {
            return;
        }
        $('qeOptsTitle').textContent = info[0];
        $('qeOptsHint').textContent = info[1];
        $('qeAdd').textContent = '+ ' + info[2];
        $('qeAdd').disabled = draft.length >= LABELS.length;
        var box = $('qeOpts');
        box.textContent = '';
        draft.forEach(function (o, i) {
            var line = el('div', 'qi-opt');
            var name = info[0] + ' ' + LABELS[i];
            if (type === 'multiple_choice') {
                var tick = el('label', 'qi-opt__tick');
                var check = el('input');
                check.type = 'checkbox';
                check.checked = o.right;
                check.setAttribute('aria-label', name + ' เป็นคำตอบที่ถูก');
                check.addEventListener('change', function () { o.right = check.checked; });
                tick.appendChild(check);
                tick.appendChild(el('b', '', LABELS[i]));
                line.appendChild(tick);
            } else {
                line.appendChild(el('b', 'qi-opt__no', type === 'matching' ? LABELS[i] : String(i + 1)));
            }
            if (type === 'matching') {
                var pair = splitPair(o.text);
                var write = function () { o.text = pair[0].trim() || pair[1].trim() ? pair[0].trim() + ' = ' + pair[1].trim() : ''; };
                line.appendChild(optInput(pair[0], name + ' ฝั่งซ้าย', function (v) { pair[0] = v; write(); }));
                line.appendChild(el('span', '', '='));
                line.appendChild(optInput(pair[1], name + ' ฝั่งขวา', function (v) { pair[1] = v; write(); }));
            } else {
                line.appendChild(optInput(o.text, name, function (v) { o.text = v; }));
            }
            var del = el('button', 'qb-act');
            del.type = 'button';
            del.title = 'ลบ';
            del.setAttribute('aria-label', 'ลบ' + name);
            del.appendChild(iconOf('remove', '').firstElementChild);
            del.addEventListener('click', function () {
                draft.splice(i, 1);
                renderOpts(Math.min(i, draft.length - 1));
            });
            line.appendChild(del);
            box.appendChild(line);
        });
        if (focusAt !== undefined) {
            var target = box.children[focusAt];
            (target ? target.querySelector('.input') : $('qeAdd')).focus();
        }
    }

    function padDraft() {
        var least = { multiple_choice: 2, matching: 2, short_answer: 1 }[$('qeType').value] || 0;
        while (draft.length < least) {
            draft.push({ text: '', right: false });
        }
    }

    $('qeType').addEventListener('change', function () {
        padDraft();
        renderOpts();
    });

    $('qeAdd').addEventListener('click', function () {
        if (draft.length < LABELS.length) {
            draft.push({ text: '', right: false });
            renderOpts(draft.length - 1);
        }
    });

    function markFields(problems) {
        var ids = ['qeType', 'qeText', 'qeOpts', 'qeTruthBox', 'qeScore'];
        ids.forEach(function (id) { $(id).removeAttribute('aria-invalid'); });
        $('iqEditReasons').textContent = '';
        problems.forEach(function (p) {
            if (p[0]) {
                $(p[0]).setAttribute('aria-invalid', 'true');
            }
            $('iqEditReasons').appendChild(el('li', '', p[1]));
        });
        $('iqEditError').hidden = !problems.length;
    }

    $('iqEditForm').addEventListener('input', function (e) {
        var box = e.target.closest('[aria-invalid]');
        if (box) {
            box.removeAttribute('aria-invalid');
        }
    });

    function openEdit(r, trigger) {
        editing = r;
        var truth = r.type === 'true_false' ? rightOf(r)[0] : null;
        $('iqEditSub').textContent = 'ข้อ ' + r.no + ' ในไฟล์';
        $('qeType').value = types[r.type] ? r.type : 'multiple_choice';
        $('qeText').value = r.text;
        draft = r.type === 'true_false' ? [] : r.options.map(function (o) { return { text: o.text, right: Number(o.is_correct) === 1 }; });
        padDraft();
        document.querySelectorAll('[name="qeTruth"]').forEach(function (x) { x.checked = !!truth && (truth.text === 'ถูก') === (x.value === '1'); });
        $('qeScore').value = r.score === null || r.score === undefined ? 1 : Number(r.score);
        $('qeBloom').value = r.bloom;
        $('qeExp').value = r.explanation;
        fillTopics(r.topic);
        renderOpts();
        markFields(r.state === 'bad' ? r.msgs.map(function (m) { return ['', m]; }) : []);
        editDialog.open(trigger, $('qeText'));
    }

    function fillTopics(topic) {
        var sel = $('qeTopic');
        var hit = findConcept(topic);
        sel.textContent = '';
        sel.appendChild(option('', 'ไม่ระบุ'));
        (concepts || []).forEach(function (group) {
            var og = document.createElement('optgroup');
            og.label = group[0].code + ' ' + group[0].name;
            group.forEach(function (c) { og.appendChild(option(c.code, c.code + ' ' + c.name)); });
            sel.appendChild(og);
        });
        if (topic && !hit) {
            sel.appendChild(option(topic, topic + (concepts ? ' (ไม่พบในรายวิชา)' : '')));
        }
        sel.value = hit ? hit.code : topic;
    }

    function editData() {
        var type = $('qeType').value;
        var truth = document.querySelector('[name="qeTruth"]:checked');
        var list = type === 'true_false' ? ['ถูก', 'ผิด'].map(function (t, i) {
            return { text: t, right: !!truth && (truth.value === '1') === (i === 0) };
        }) : type === 'essay' ? [] : draft.map(function (o) {
            return { text: o.text.trim(), right: type === 'multiple_choice' ? o.right : true };
        }).filter(function (o) { return o.text !== ''; });
        return {
            type: type,
            text: $('qeText').value.trim(),
            options: list.map(function (o, i) { return { label: LABELS[i], text: o.text, is_correct: o.right ? 1 : 0, sort_order: i + 1 }; }),
            score: type === 'essay' ? $('qeScore').value : null,
            bloom: $('qeBloom').value,
            topic: $('qeTopic').value,
            explanation: $('qeExp').value.trim()
        };
    }

    $('iqEditForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var d = editData();
        var problems = problemsOf(d);
        markFields(problems);
        if (problems.length) {
            $('iqEditError').scrollIntoView({ block: 'nearest' });
            var box = $(problems[0][0]);
            (/^(INPUT|TEXTAREA|SELECT)$/.test(box.tagName) ? box : box.querySelector('input') || $('qeAdd')).focus({ preventScroll: true });
            return;
        }
        var row = editing;
        Object.assign(row, d, {
            topicRaw: d.topic,
            suggested: row.suggested && d.bloom === row.bloom,
            notes: [],
            edited: true
        });
        touched = true;
        editDialog.close();
        refreshReview();
        ($('iqRows').querySelector('[data-edit="' + row.no + '"]') || $('iqStepNow')).focus({ preventScroll: true });
        UI.toast('แก้ไขข้อ ' + row.no + ' แล้ว');
    });

    // ---------- นำข้อออก ----------
    $('iqRows').addEventListener('click', function (e) {
        var b = e.target.closest('[data-edit], [data-remove]');
        if (!b) {
            return;
        }
        var r = rows.filter(function (x) { return String(x.no) === (b.dataset.edit || b.dataset.remove); })[0];
        if (b.dataset.edit) {
            openEdit(r, b);
            return;
        }
        UI.confirm({
            title: 'นำข้อ ' + r.no + ' ออกจากรายการ?',
            text: 'ข้อนี้จะไม่ถูกบันทึก · ไฟล์ต้นฉบับไม่เปลี่ยน และกดคืนข้อได้ก่อนบันทึก',
            ok: 'นำออก',
            danger: true
        }).then(function (ok) {
            if (!ok) {
                return;
            }
            rows = rows.filter(function (x) { return x !== r; });
            removed.push(r);
            touched = true;
            refreshReview();
            $('iqStepNow').focus({ preventScroll: true });
            UI.toast('นำข้อ ' + r.no + ' ออกแล้ว');
        });
    });

    $('iqRestore').addEventListener('click', function () {
        rows = rows.concat(removed);
        removed = [];
        refreshReview();
        $('iqStepNow').focus({ preventScroll: true });
        UI.toast('คืนข้อที่นำออกแล้ว');
    });

    // ---------- ย้อนกลับและออกจากหน้า ----------
    window.addEventListener('beforeunload', function (e) {
        if (saving || touched) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    $('iqBack').addEventListener('click', function () {
        if (step === 3) {
            file = null;
            rows = [];
            removed = [];
            loadCourse(chapterSel.value);
        }
        setAlert('');
        goStep(1);
        renderFile();
        focusStep();
    });

    // ---------- บันทึก ----------
    var saveDialog = UI.modal($('iqSaveModal'));
    var saveAction = null;

    saveDialog.onclose = function () {
        if (step === 3) {
            window.setTimeout(function () { $('iqStepNow').focus({ preventScroll: true }); }, 0);
        }
    };

    function statusValue() {
        return document.querySelector('[name="iqStatus"]:checked').value;
    }

    function saveState(o) {
        var wait = o.state === 'busy';
        $('iqSaveBox').dataset.state = o.state;
        $('iqSaveBox').setAttribute('aria-busy', String(wait));
        var icon = $('iqSaveIcon');
        icon.textContent = '';
        icon.appendChild(wait ? el('span', 'si-save__spin') : o.state === 'fail' ? el('b', '', '!') : iconOf(o.icon, ''));
        $('iqSaveTitle').textContent = o.title;
        $('iqSaveText').textContent = o.text;
        $('iqStatus').hidden = !o.choose;
        var list = $('iqSaveList');
        list.textContent = '';
        (o.list || []).forEach(function (x) {
            list.appendChild(el('dt', '', x[0]));
            list.appendChild(el('dd', x[2] || '', x[1]));
        });
        list.hidden = !list.children.length;
        $('iqSaveFoot').hidden = wait;
        $('iqSaveCancel').hidden = !o.cancel;
        $('iqSaveCancel').textContent = o.cancel || '';
        $('iqSaveOk').textContent = o.ok || '';
        saveAction = o.action || null;
        (wait ? $('iqSaveTitle') : $('iqSaveOk')).focus();
    }

    function skippedList() {
        var bad = countOf('bad');
        return bad ? [['ไม่บันทึก', (step === 3 ? 'มีปัญหา ' : 'ต้องแก้ ') + num(bad) + ' ข้อ', 'is-note']] : [];
    }

    function askSave() {
        var good = countOf('ready');
        var guess = rows.filter(function (r) { return r.state === 'ready' && r.suggested; }).length;
        var list = [];
        if (countOf('look')) {
            list.push(['ควรดูอีกครั้ง', num(countOf('look')) + ' ข้อ', 'is-note']);
        }
        if (guess) {
            list.push(['ระดับ Bloom ที่ระบบแนะนำ', num(guess) + ' ข้อ']);
        }
        return { state: 'ask', icon: 'ask', title: 'บันทึก ' + num(good) + ' ข้อ?', text: targetText(), choose: true, list: list.concat(skippedList()), cancel: 'กลับไปตรวจ', ok: 'ยืนยันบันทึก', action: runSave };
    }

    $('iqSave').addEventListener('click', function () {
        if (saving || !countOf('ready')) {
            return;
        }
        setAlert('');
        saveDialog.open(this, $('iqSaveTitle'));
        saveState(askSave());
    });

    $('iqSaveOk').addEventListener('click', function () {
        if (saveAction && !saving) {
            saveAction();
        }
    });

    function payload() {
        return rows.filter(function (r) { return r.state === 'ready'; }).map(function (r) {
            return {
                no: r.no,
                type: r.type,
                text: r.text,
                options: r.options,
                explanation: r.explanation,
                bloom_levels_code: Api.bloomCode(r.bloom),
                topic: r.topic,
                manual_max_score: r.type === 'essay' ? Number(r.score) : null
            };
        });
    }

    function runSave() {
        var status = statusValue();
        var list = payload();
        saving = true;
        saveState({ state: 'busy', title: 'กำลังบันทึก ' + num(list.length) + ' ข้อ…', text: 'กรุณาอย่าปิดหรือรีเฟรชหน้านี้' });
        (bank ? Promise.resolve() : loadBank(courseSel.value)).then(function () {
            return bank ? Api.post('/questions/import', {
                courses_id: courseSel.value,
                chapters_id: chapterSel.value || null,
                status: status,
                rows: list
            }, { quiet: true }) : null;
        }).then(function (res) {
            saving = false;
            if (res && res.ok) {
                showDone(status);
                return;
            }
            var unsure = !!res && (!res.status || res.status >= 500);
            var error = (res && res.error) || {};
            var details = (error.details || []).map(function (d) { return ['ข้อ ' + d.no, d.errors.join(', ')]; });
            saveState({
                state: 'fail',
                title: unsure ? 'ไม่ได้รับผลการบันทึก' : 'บันทึกไม่สำเร็จ',
                text: (error.message || 'ติดต่อระบบไม่ได้') + (unsure ? ' · ตรวจในคลังก่อนบันทึกซ้ำ' : ' · ยังไม่มีข้อใดถูกบันทึก และข้อมูลที่แก้ไว้ยังอยู่ครบ'),
                list: details.slice(0, 5),
                cancel: 'กลับไปตรวจ',
                ok: unsure ? 'ตรวจในคลังข้อสอบ' : 'ลองใหม่',
                action: unsure ? function () { checkAgain(status); } : runSave
            });
        });
    }

    function checkAgain(status) {
        var list = payload();
        saving = true;
        saveState({ state: 'busy', title: 'กำลังตรวจคลังข้อสอบ…', text: 'ดูว่าข้อสอบถูกบันทึกไปแล้วหรือยัง' });
        Api.get('/questions?courses_id=' + encodeURIComponent(courseSel.value)).then(function (res) {
            saving = false;
            if (!res.ok) {
                saveState({ state: 'fail', title: 'ยังตรวจไม่ได้', text: (res.error && res.error.message) || 'ติดต่อระบบไม่ได้', cancel: 'ปิด', ok: 'ตรวจอีกครั้ง', action: function () { checkAgain(status); } });
                return;
            }
            var fresh = {};
            (res.data.questions || []).forEach(function (q) {
                if (Number(q.id_questions) > bank.last) {
                    fresh[plain(q.text)] = true;
                }
            });
            if (list.every(function (r) { return fresh[plain(r.text)]; })) {
                showDone(status);
                return;
            }
            var again = askSave();
            again.text = 'ตรวจแล้ว ข้อสอบชุดนี้ยังไม่ถูกบันทึก · ' + again.text;
            saveState(again);
        });
    }

    // ---------- เสร็จสิ้น ----------
    function showDone(status) {
        var published = status === 'published';
        touched = false;
        rows.forEach(function (r) { r.state = r.state === 'ready' ? 'done' : r.state; });
        rows.sort(function (a, b) { return (a.state === 'bad' ? 0 : 1) - (b.state === 'bad' ? 0 : 1) || a.no - b.no; });
        filter = '';
        goStep(3);
        var done = countOf('done');
        var bad = countOf('bad');
        var title = 'บันทึกเรียบร้อย ' + num(done) + ' ข้อ';
        var next = published ? 'เผยแพร่แล้ว พร้อมใช้จัดชุดสอบ' : 'เก็บเป็นฉบับร่างในคลังข้อสอบ';
        setVerdict('ready', title, next + (bad ? ' · ไม่ได้บันทึก ' + num(bad) + ' ข้อ ดูเหตุผลได้ในตาราง' : ''));
        $('iqStats').hidden = !bad;
        $('iqToBank').href = Api.url('/questions?course=' + encodeURIComponent(courseSel.value));
        $('iqToExam').hidden = !published || !Api.can('exam.manage');
        $('iqSaveHint').textContent = '';
        renderStats();
        renderRows();
        focusStep();
        saveState({ state: 'done', icon: 'done', title: title, text: next, list: skippedList(), ok: 'ดูรายละเอียด', action: saveDialog.close });
    }
})();
