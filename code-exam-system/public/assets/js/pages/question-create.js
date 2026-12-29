(function () {
    'use strict';

    var studentVisible = 1;

    var form = document.getElementById('questionForm');
    if (!window.Api || !form) {
        return;
    }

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

    function setBusy(btn, busy) {
        btn.disabled = busy;
        if (busy) {
            btn.setAttribute('aria-busy', 'true');
        } else {
            btn.removeAttribute('aria-busy');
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

    function store(key, value) {
        try {
            if (value === null) {
                localStorage.removeItem(key);
            } else {
                localStorage.setItem(key, value);
            }
        } catch (e) {
            return;
        }
    }

    function recall(key) {
        try {
            return localStorage.getItem(key);
        } catch (e) {
            return null;
        }
    }

    // ---------- ค่าพื้นฐาน ----------
    var courseSel  = $('qCourse');
    var chapterSel = $('qChapter');
    var mainSel    = $('qMain');
    var subSel     = $('qSub');
    var scPick     = $('qScPick');
    var list       = $('qOptions');
    var MAX_OPTIONS = 6;
    var COURSE_KEY = 'qfCourse:' + ((document.querySelector('meta[name="user-id"]') || {}).content || '0');
    var withMarks  = { multiple_choice: true, true_false: true };
    var withRows   = { multiple_choice: true, true_false: true, short_answer: true, matching: true };
    var subParent  = {};
    var scenarios  = {};
    var scenarioCount = {};
    var editId     = new URLSearchParams(window.location.search).get('edit');
    var returnTo   = new URLSearchParams(window.location.search).get('return') || '';
    if (!/^\/exams\?[\w=&%.-]*$/.test(returnTo)) {
        returnTo = '';
    }
    if (returnTo) {
        var trailLink = document.querySelector('[data-crumbs] li:nth-child(2) a');
        if (trailLink) {
            trailLink.href = Api.url(returnTo);
            trailLink.textContent = 'คุมสอบ';
        }
    }
    var editScenario = null;
    editId = editId && /^\d+$/.test(editId) ? editId : null;
    var fromVersion = new URLSearchParams(window.location.search).get('from');
    fromVersion = editId && fromVersion && /^\d+$/.test(fromVersion) ? fromVersion : null;

    function currentType() {
        return form.querySelector('input[name="type"]:checked').value;
    }

    function scenarioMode() {
        return form.querySelector('input[name="scenarioMode"]:checked').value;
    }

    // ---------- รายวิชา ----------
    var coursesReady = Promise.all([Api.get('/courses'), Api.get('/me/teaching-sections')]).then(function (r) {
        var res = r[0];
        courseSel.textContent = '';
        if (!res.ok || !r[1].ok) {
            courseSel.appendChild(option('', 'โหลดรายวิชาไม่สำเร็จ'));
            setFieldError(courseSel, (res.ok ? r[1] : res).error.message);
            return;
        }
        var taught = {};
        (r[1].data.sections || []).forEach(function (s) { taught[s.id_courses] = true; });
        var courses = (res.data.courses || []).filter(function (c) { return taught[c.id_courses]; })
            .sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
        courseSel.appendChild(option('', courses.length ? 'เลือกรายวิชา' : 'ท่านยังไม่ได้เป็นผู้สอนรายวิชาใด'));
        courses.forEach(function (c) { courseSel.appendChild(option(c.id_courses, c.code + ' ' + c.name)); });
        var last = (new URLSearchParams(window.location.search).get('course') || '').replace(/\D/g, '') || recall(COURSE_KEY);
        if (!editId && last && courseSel.querySelector('option[value="' + last.replace(/\D/g, '') + '"]')) {
            courseSel.value = last;
            var wantScenario = (new URLSearchParams(window.location.search).get('scenario') || '').replace(/\D/g, '');
            loadCourse().then(function () {
                if (wantScenario && scPick.querySelector('option[value="' + wantScenario + '"]')) {
                    setRadio('scenarioMode', 'old');
                    scPick.value = wantScenario;
                    updateScenario();
                }
            });
        }
    });

    Api.get('/questions').then(function (res) {
        (res.ok ? res.data.questions || [] : []).forEach(function (q) {
            if (q.scenario_id) {
                scenarioCount[q.scenario_id] = (scenarioCount[q.scenario_id] || 0) + 1;
            }
        });
        updateScenarioNote();
    });

    function resetSelect(sel, text) {
        sel.textContent = '';
        sel.appendChild(option('', text));
        sel.disabled = true;
    }

    function loadCourse() {
        setFieldError(courseSel, '');
        var id = courseSel.value;
        store(COURSE_KEY, id || null);
        subParent = {};
        scenarios = {};
        if (!id) {
            resetSelect(chapterSel, 'เลือกรายวิชาก่อน');
            resetSelect(mainSel, 'เลือกรายวิชาก่อน');
            resetSelect(subSel, 'เลือกรายวิชาก่อน');
            resetSelect(scPick, 'เลือกรายวิชาก่อน');
            updatePreview();
            return Promise.resolve();
        }
        resetSelect(chapterSel, 'กำลังโหลด…');
        resetSelect(mainSel, 'กำลังโหลด…');
        resetSelect(subSel, 'กำลังโหลด…');
        resetSelect(scPick, 'กำลังโหลด…');

        var pChapters = Api.get('/courses/' + encodeURIComponent(id) + '/chapters').then(function (res) {
            if (courseSel.value !== id) {
                return;
            }
            var chapters = res.ok ? (res.data.chapters || []) : [];
            resetSelect(chapterSel, chapters.length ? 'ไม่ระบุ' : 'รายวิชานี้ยังไม่มีบท');
            chapters.sort(function (a, b) { return a.chapters_no - b.chapters_no; }).forEach(function (c) {
                chapterSel.appendChild(option(c.id_chapters, Api.chapterLabel(c)));
            });
            chapterSel.disabled = chapters.length === 0;
        });

        var pConcepts = Api.get('/courses/' + encodeURIComponent(id) + '/main-concepts').then(function (res) {
            if (courseSel.value !== id) {
                return;
            }
            var mains = res.ok ? res.data.main_concepts || [] : [];
            resetSelect(mainSel, mains.length ? 'ไม่ระบุ' : 'รายวิชานี้ยังไม่มีแนวคิด');
            resetSelect(subSel, mains.length ? 'ไม่ระบุ' : 'รายวิชานี้ยังไม่มีแนวคิด');
            mains.forEach(function (m) { mainSel.appendChild(option(m.id_main_concepts, m.code + ' ' + m.name)); });
            mainSel.disabled = mains.length === 0;
            return Promise.all(mains.map(function (m) {
                return Api.get('/main-concepts/' + encodeURIComponent(m.id_main_concepts) + '/sub-concepts').then(function (r) {
                    return { main: m, subs: r.ok ? r.data.sub_concepts || [] : [] };
                });
            })).then(function (groups) {
                if (courseSel.value !== id) {
                    return;
                }
                var any = false;
                groups.forEach(function (g) {
                    if (!g.subs.length) {
                        return;
                    }
                    var og = document.createElement('optgroup');
                    og.label = g.main.code + ' ' + g.main.name;
                    g.subs.forEach(function (s) {
                        subParent[s.id_sub_concepts] = String(g.main.id_main_concepts);
                        og.appendChild(option(s.id_sub_concepts, s.code + ' ' + s.name));
                    });
                    subSel.appendChild(og);
                    any = true;
                });
                subSel.disabled = !any;
            });
        });

        var pScenarios = Api.get('/question-scenarios?courses_id=' + encodeURIComponent(id)).then(function (res) {
            if (courseSel.value !== id) {
                return;
            }
            var items = (res.ok ? res.data.scenarios || [] : []).filter(function (s) {
                return s.status !== 'archived' || (editScenario && String(editScenario.id) === String(s.id_question_scenarios));
            });
            resetSelect(scPick, items.length ? 'เลือกกลุ่มสถานการณ์' : 'รายวิชานี้ยังไม่มีกลุ่มสถานการณ์');
            items.forEach(function (s) {
                scenarios[s.id_question_scenarios] = s;
                scPick.appendChild(option(s.id_question_scenarios, s.title));
            });
            scPick.disabled = items.length === 0;
            updateScenarioNote();
        });
        updatePreview();
        return Promise.all([pChapters, pConcepts, pScenarios]);
    }

    courseSel.addEventListener('change', function () {
        loadCourse();
    });

    subSel.addEventListener('change', function () {
        var parent = subParent[subSel.value];
        if (parent && mainSel.value !== parent) {
            mainSel.value = parent;
            toast('เลือกแนวคิดหลัก ' + mainSel.options[mainSel.selectedIndex].text + ' ให้อัตโนมัติ');
        }
    });

    mainSel.addEventListener('change', function () {
        if (subSel.value && subParent[subSel.value] !== mainSel.value) {
            subSel.value = '';
        }
    });

    // ---------- ระดับการวัด ----------
    var bloomWords = [
        ['create', ['วางแผน', 'ออกแบบ', 'เสนอแนวทาง', 'สร้าง']],
        ['evaluate', ['เหมาะสมที่สุด', 'ดีที่สุด', 'ตัดสิน', 'ประเมินว่า']],
        ['analyze', ['วิเคราะห์', 'เปรียบเทียบ', 'บ่งชี้', 'สาเหตุ', 'แยกแยะ']],
        ['apply', ['ควรทำ', 'ปฏิบัติ', 'คำนวณ', 'ให้การพยาบาล', 'ทำสิ่งใดก่อน']],
        ['understand', ['อธิบาย', 'เพราะเหตุใด', 'หมายถึง', 'ความแตกต่าง']],
        ['remember', ['ค่าปกติ', 'คืออะไร', 'ข้อใดคือ', 'ชื่อ']]
    ];

    function bloomInput(code) {
        return form.querySelector('input[name="bloom"][value="' + code + '"]');
    }

    function updateBloom() {
        var on = form.querySelector('input[name="bloom"]:checked');
        $('qBloomHint').textContent = on ? on.nextElementSibling.textContent + ' = ' + on.dataset.desc : '';
        var stem = $('qText').value;
        var hit = null;
        bloomWords.some(function (row) {
            var word = row[1].filter(function (w) { return stem.indexOf(w) !== -1; })[0];
            if (word) {
                hit = { code: row[0], word: word };
            }
            return !!word;
        });
        var box = $('qBloomSuggest');
        if (!hit || (on && on.value === hit.code)) {
            box.hidden = true;
            return;
        }
        var label = bloomInput(hit.code).nextElementSibling.textContent;
        $('qBloomSuggestText').textContent = 'ระบบแนะนำ "' + label + '" จากคำว่า "' + hit.word + '" ในโจทย์ · อาจารย์เป็นคนตัดสินสุดท้าย';
        box.dataset.code = hit.code;
        box.hidden = false;
    }

    $('qBloomSuggestUse').addEventListener('click', function () {
        var input = bloomInput($('qBloomSuggest').dataset.code);
        if (input) {
            input.checked = true;
            setFieldError($('qBloom'), '');
            updateBloom();
            toast('ตั้งระดับเป็น ' + input.nextElementSibling.textContent + ' แล้ว');
        }
    });

    // ---------- สถานการณ์ ----------
    function updateScenarioNote() {
        var id = scPick.value;
        var n = scenarioCount[id] || 0;
        if (editScenario && String(editScenario.id) === id) {
            $('qScPickNote').textContent = 'ข้อนี้เป็นข้อที่ ' + editScenario.order + ' ในกลุ่มนี้';
            return;
        }
        $('qScPickNote').textContent = id ? 'ข้อนี้จะเป็นข้อที่ ' + (n + 1) + ' จาก 5 ข้อที่ใส่ได้ในกลุ่มนี้' : '';
    }

    function updateScenario() {
        var mode = scenarioMode();
        $('qScenarioNew').hidden = mode !== 'new';
        $('qScenarioOld').hidden = mode !== 'old';
        updateScenarioNote();
        updatePreview();
    }

    scPick.addEventListener('change', function () {
        setFieldError(scPick, '');
        updateScenarioNote();
        updatePreview();
    });

    // ---------- ตัวเลือก ----------
    function relabel() {
        var type = currentType();
        Array.prototype.forEach.call(list.children, function (li, i) {
            var label = String(i + 1);
            li.querySelector('.qf-option__label').textContent = label;
            var input = li.querySelector('.qf-option__text');
            input.setAttribute('aria-label', 'ตัวเลือก ' + label);
            if (type === 'short_answer') {
                input.placeholder = 'คำตอบที่ยอมรับแบบที่ ' + (i + 1);
            } else if (type === 'matching') {
                input.placeholder = 'คู่ที่ ' + (i + 1) + ' เช่น SpO₂ ปกติ = 95–100%';
            } else if (type !== 'true_false') {
                input.placeholder = 'ตัวเลือก ' + label;
            }
            var mark = li.querySelector('.qf-option__mark input');
            if (mark) {
                mark.setAttribute('aria-label', 'ตั้ง ' + label + ' เป็นคำตอบที่ถูก');
            }
            li.querySelector('.qf-option__remove').setAttribute('aria-label', 'ลบตัวเลือก ' + label);
        });
        var fixed = type === 'true_false';
        list.querySelectorAll('.qf-option__remove').forEach(function (b) { b.hidden = fixed || list.children.length <= (type === 'short_answer' ? 1 : 2); });
        $('qOptionAdd').hidden = fixed || list.children.length >= MAX_OPTIONS;
        syncMarks();
    }

    function syncMarks() {
        Array.prototype.forEach.call(list.children, function (li) {
            var mark = li.querySelector('.qf-option__mark input');
            var on = mark ? mark.checked : true;
            li.classList.toggle('is-correct', on && !!mark);
            if (mark) {
                mark.nextElementSibling.textContent = on ? '✓ ถูก' : 'ถูก?';
            }
        });
        var right = currentType() === 'multiple_choice' ? list.querySelectorAll('input[name="correct"]:checked').length : 0;
        var note = $('qMultiNote');
        note.hidden = right < 2;
        note.textContent = right < 2 ? '' : 'ข้อนี้มีคำตอบถูก ' + right + ' ตัวเลือก นิสิตจะเห็นว่า "เลือกได้มากกว่า 1 ข้อ" · ได้คะแนนเต็มเมื่อเลือกถูกครบทุกตัวและไม่เลือกตัวที่ผิด ถ้าขาดหรือเกินแม้ข้อเดียวได้ 0 คะแนน (ไม่มีคะแนนบางส่วน)';
        updatePreview();
    }

    function addOption(text, correct) {
        var type = currentType();
        var li   = el('li', 'qf-option');
        if (withMarks[type]) {
            var mark = el('label', 'qf-option__mark');
            var box  = el('input');
            box.type = type === 'multiple_choice' ? 'checkbox' : 'radio';
            box.name = 'correct';
            box.checked = !!correct;
            mark.appendChild(box);
            mark.appendChild(el('span', '', ''));
            li.appendChild(mark);
        } else {
            li.appendChild(el('span', 'qf-option__tick', '✓'));
        }
        li.appendChild(el('b', 'qf-option__label'));
        var input = el('input', 'input qf-option__text');
        input.type = 'text';
        input.value = text || '';
        input.readOnly = type === 'true_false';
        li.appendChild(input);
        var remove = el('button', 'qf-option__remove', '✕');
        remove.type = 'button';
        li.appendChild(remove);
        list.appendChild(li);
        relabel();
        return input;
    }

    function resetOptions() {
        var type = currentType();
        list.textContent = '';
        setAlert($('qOptionsError'), '');
        if (type === 'true_false') {
            addOption('ถูก', true);
            addOption('ผิด', false);
        } else if (type === 'short_answer') {
            addOption('', true);
            addOption('', true);
        } else if (withRows[type]) {
            for (var i = 0; i < 4; i++) {
                addOption('', false);
            }
        }
        var hints = {
            multiple_choice: 'กด "ถูก?" ที่คำตอบที่ถูก · ถูกได้มากกว่า 1 ข้อ',
            true_false: 'กด "ถูก?" ที่คำตอบที่ถูก',
            short_answer: 'ใส่คำตอบที่ยอมรับได้หลายแบบ ระบบตรวจให้อัตโนมัติ',
            matching: 'พิมพ์แต่ละคู่เป็น "ซ้าย = ขวา" ระบบสลับฝั่งขวาให้นิสิตจับคู่'
        };
        $('qOptionsHint').textContent = hints[type] || '';
        $('qOptionsCard').hidden = !withRows[type];
        $('qManualCard').hidden = type !== 'essay';
        $('qScoringField').hidden = type !== 'multiple_choice';
        $('qShuffleField').hidden = type !== 'multiple_choice' && type !== 'matching';
        updatePreview();
    }

    list.addEventListener('click', function (e) {
        var btn = e.target.closest('.qf-option__remove');
        if (btn) {
            btn.closest('li').remove();
            relabel();
            var first = list.querySelector('.qf-option__text');
            if (first) {
                first.focus();
            }
        }
    });

    list.addEventListener('change', function (e) {
        if (e.target.name === 'correct') {
            setAlert($('qOptionsError'), '');
            syncMarks();
        }
    });

    list.addEventListener('input', updatePreview);

    $('qOptionAdd').addEventListener('click', function () {
        addOption('', currentType() === 'short_answer').focus();
    });

    form.addEventListener('change', function (e) {
        if (e.target.name === 'type') {
            resetOptions();
        } else if (e.target.name === 'bloom') {
            setFieldError($('qBloom'), '');
            updateBloom();
        } else if (e.target.name === 'scenarioMode') {
            updateScenario();
        }
    });

    $('qText').addEventListener('input', function () {
        updateBloom();
        updatePreview();
    });

    $('qScContent').addEventListener('input', updatePreview);

    // ---------- ภาพประกอบโจทย์ ----------
    var qImage = '';
    var imgBusy = false;
    var IMG_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

    function setImage(url) {
        qImage = url || '';
        var src = Api.mediaUrl(qImage);
        $('qImagePreview').hidden = !src;
        $('qImageRemove').hidden = !src;
        $('qImagePick').querySelector('span').textContent = src ? 'เปลี่ยนรูป' : 'แนบรูปภาพ';
        if (src) {
            $('qImageImg').src = src;
            $('qPreviewImg').src = src;
        } else {
            $('qImageImg').removeAttribute('src');
            $('qPreviewImg').removeAttribute('src');
        }
        $('qPreviewImg').hidden = !src;
    }

    function imageError(text) {
        $('qImageError').textContent = text || '';
        $('qImageError').hidden = !text;
    }

    $('qImagePick').addEventListener('click', function () {
        if (!imgBusy) {
            $('qImageFile').click();
        }
    });

    $('qImageFile').addEventListener('change', function () {
        var input = this;
        var f = input.files && input.files[0];
        input.value = '';
        if (!f) {
            return;
        }
        imageError('');
        if (IMG_TYPES.indexOf(f.type) === -1) {
            imageError('รองรับเฉพาะไฟล์ JPG, PNG, WebP หรือ GIF');
            return;
        }
        if (f.size > 5 * 1024 * 1024) {
            imageError('รูปภาพต้องมีขนาดไม่เกิน 5 MB');
            return;
        }
        var fd = new FormData();
        fd.append('image', f);
        var pick = $('qImagePick');
        var label = pick.querySelector('span');
        imgBusy = true;
        pick.disabled = true;
        pick.setAttribute('aria-busy', 'true');
        label.textContent = 'กำลังอัปโหลด…';
        Api.upload('/questions/upload-image', fd, { quiet: true }).then(function (res) {
            imgBusy = false;
            pick.disabled = false;
            pick.setAttribute('aria-busy', 'false');
            if (!res.ok) {
                setImage(qImage);
                imageError(res.error && res.error.message ? res.error.message : 'อัปโหลดรูปไม่สำเร็จ ลองอีกครั้ง');
                pick.focus();
                return;
            }
            setImage(res.data.image_url);
            dirty = true;
            pick.focus();
        });
    });

    $('qImageRemove').addEventListener('click', function () {
        setImage('');
        imageError('');
        dirty = true;
        $('qImagePick').focus();
    });

    // ---------- ตัวอย่าง ----------
    function updatePreview() {
        var type = currentType();
        var stem = $('qText').value.trim();
        $('qPreviewStem').textContent = stem || '[โจทย์]';

        var mode = scenarioMode();
        var scenarioText = mode === 'new' ? $('qScContent').value.trim()
            : (mode === 'old' && scenarios[scPick.value] ? scenarios[scPick.value].content : '');
        var sc = $('qPreviewScenario');
        sc.textContent = scenarioText;
        sc.hidden = !scenarioText;

        var hints = {
            multiple_choice: 'นิสิตเห็นข้อความ "เลือกได้มากกว่า 1 ข้อ" เมื่อมีคำตอบถูกหลายข้อ',
            true_false: 'นิสิตเลือกถูกหรือผิด',
            short_answer: 'นิสิตพิมพ์คำตอบสั้น ๆ',
            essay: 'นิสิตพิมพ์คำตอบในช่องข้อความ',
            matching: 'นิสิตเลือกคู่จากรายการ'
        };
        var multi = type === 'multiple_choice' && list.querySelectorAll('input[name="correct"]:checked').length > 1;
        $('qPreviewHint').textContent = type === 'multiple_choice' && !multi && $('qShuffle').checked
            ? 'ลำดับตัวเลือกสลับในแต่ละคน'
            : hints[type];

        var box = $('qPreviewOptions');
        box.textContent = '';
        if (type === 'essay' || type === 'short_answer') {
            box.appendChild(el('span', 'qf-preview__answer', '[ช่องพิมพ์คำตอบ]'));
            return;
        }
        Array.prototype.forEach.call(list.children, function (li, i) {
            var text = li.querySelector('.qf-option__text').value.trim();
            if (type === 'matching') {
                text = text.split('=')[0].trim();
            }
            box.appendChild(el('span', 'qf-preview__option', (multi ? '☐ ' : '○ ') + (i + 1) + '. ' + (text || '[ตัวเลือก ' + (i + 1) + ']')));
        });
    }

    $('qShuffle').addEventListener('change', updatePreview);

    // ---------- วางจาก Word ----------
    $('qPasteApply').addEventListener('click', function () {
        var lines = $('qPaste').value.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
        var stem = [];
        var opts = [];
        var lettered = /^\*?\s*[ก-ฮa-zA-Z]\s*[.)]\s*.+$/;
        var numbered = /^(\*?)\s*(\d{1,2})\s*[.)]\s*(.+)$/;
        var pattern = lines.slice(1).some(function (l) { return lettered.test(l); }) ? /^(\*?)\s*([ก-ฮa-zA-Z])\s*[.)]\s*(.+)$/ : numbered;
        lines.forEach(function (line) {
            var m = pattern.exec(line);
            if (m && (opts.length || stem.length)) {
                opts.push({ text: m[3].trim(), correct: m[1] === '*' });
            } else if (!opts.length) {
                stem.push(line.replace(/^\d+\s*[.)]\s*/, ''));
            }
        });
        if (!stem.length || opts.length < 2) {
            toast('แยกข้อสอบไม่ได้ ต้องมีโจทย์และตัวเลือกอย่างน้อย 2 ตัวเลือก เช่น "1. ข้อความ"', 'danger');
            return;
        }
        form.querySelector('input[name="type"][value="multiple_choice"]').checked = true;
        resetOptions();
        list.textContent = '';
        opts.slice(0, MAX_OPTIONS).forEach(function (o) { addOption(o.text, o.correct); });
        $('qText').value = stem.join('\n');
        dirty = true;
        updateBloom();
        updatePreview();
        $('qPasteBox').open = false;
        toast('เติมโจทย์และตัวเลือก ' + Math.min(opts.length, MAX_OPTIONS) + ' ข้อให้แล้ว ตรวจอีกครั้งก่อนบันทึก');
        $('qText').focus();
    });

    // ---------- เตือนก่อนออกจากหน้า ----------
    var dirty = false;

    function markDirty(e) {
        if (e.target !== courseSel) {
            dirty = true;
        }
    }

    form.addEventListener('input', markDirty);
    form.addEventListener('change', markDirty);

    window.addEventListener('beforeunload', function (e) {
        if (!dirty) {
            return;
        }
        e.preventDefault();
        e.returnValue = '';
    });

    // ---------- ตรวจข้อมูล ----------
    function collectRows(type) {
        return Array.prototype.map.call(list.children, function (li, i) {
            var mark = li.querySelector('.qf-option__mark input');
            return {
                label: String(i + 1),
                text: li.querySelector('.qf-option__text').value.trim(),
                is_correct: mark ? (mark.checked ? 1 : 0) : 1,
                sort_order: i + 1
            };
        }).filter(function (r) { return type !== 'short_answer' || r.text !== ''; });
    }

    function validate(type, rows) {
        var invalid = [];
        function fail(input, text) {
            setFieldError(input, text);
            invalid.push(input);
        }
        if (!courseSel.value) {
            fail(courseSel, 'กรุณาเลือกรายวิชา');
        }
        if (!form.querySelector('input[name="bloom"]:checked')) {
            setFieldError($('qBloom'), 'กรุณาเลือกระดับการวัด');
            invalid.push(form.querySelector('input[name="bloom"]'));
        }
        var mode = scenarioMode();
        if (mode === 'new') {
            if ($('qScTitle').value.trim() === '') {
                fail($('qScTitle'), 'กรุณาตั้งชื่อสถานการณ์');
            }
            if ($('qScContent').value.trim() === '') {
                fail($('qScContent'), 'กรุณาพิมพ์โจทย์สถานการณ์');
            }
        } else if (mode === 'old' && !scPick.value) {
            fail(scPick, 'กรุณาเลือกกลุ่มสถานการณ์');
        }
        if ($('qText').value.trim() === '') {
            fail($('qText'), 'กรุณาพิมพ์โจทย์');
        }
        if (withRows[type]) {
            var problem = '';
            if (type === 'short_answer') {
                if (!rows.length) {
                    problem = 'ใส่คำตอบที่ยอมรับได้อย่างน้อย 1 แบบ';
                }
            } else {
                var filled = rows.filter(function (r) { return r.text !== ''; });
                if (filled.length < 2) {
                    problem = 'ต้องมีตัวเลือกที่กรอกข้อความอย่างน้อย 2 ตัวเลือก';
                } else if (filled.length !== rows.length) {
                    problem = 'มีตัวเลือกที่ยังว่าง กรอกข้อความหรือลบตัวเลือกนั้นออก';
                } else if (type === 'matching' && rows.some(function (r) { return r.text.indexOf('=') < 1 || /=\s*$/.test(r.text); })) {
                    problem = 'พิมพ์แต่ละคู่เป็น "ซ้าย = ขวา" ให้ครบทุกบรรทัด';
                } else if (withMarks[type] && !rows.some(function (r) { return r.is_correct; })) {
                    problem = 'กรุณากด "ถูก?" ที่คำตอบที่ถูกอย่างน้อย 1 ข้อ';
                }
            }
            if (problem) {
                setAlert($('qOptionsError'), problem);
                invalid.push(list.querySelector('.qf-option__text') || $('qOptionAdd'));
            }
        }
        if (type === 'essay') {
            var max = $('qMaxScore').value.trim();
            if (max === '' || !(Number(max) > 0)) {
                fail($('qMaxScore'), 'คะแนนเต็มต้องมากกว่า 0');
            }
        }
        return invalid;
    }

    // ---------- บันทึก ----------
    var savedCount = 0;

    function saveScenario(status) {
        var mode = scenarioMode();
        if (mode === 'none') {
            return Promise.resolve(null);
        }
        if (mode === 'old') {
            if (editScenario && String(editScenario.id) === scPick.value) {
                return Promise.resolve({ id: Number(editScenario.id), order: editScenario.order });
            }
            return Promise.resolve({ id: Number(scPick.value), order: (scenarioCount[scPick.value] || 0) + 1 });
        }
        return Api.post('/question-scenarios', {
            courses_id: courseSel.value,
            title: $('qScTitle').value.trim(),
            content: $('qScContent').value.trim(),
            status: status
        }).then(function (res) {
            if (!res.ok) {
                return Promise.reject(res.error);
            }
            var s = res.data.scenario;
            scenarios[s.id_question_scenarios] = s;
            scPick.appendChild(option(s.id_question_scenarios, s.title));
            scPick.disabled = false;
            return { id: Number(s.id_question_scenarios), order: 1, created: true };
        });
    }

    function saveConcepts(created) {
        var mainId = mainSel.value;
        var subId = subSel.value;
        if (!mainId && !subId) {
            return Promise.resolve();
        }
        var mains = [mainId || subParent[subId]].filter(Boolean).map(Number);
        var subs = subId ? [Number(subId)] : [];
        var qid = created.question.id_questions;
        var vid = created.version.id_question_versions;
        return Api.post('/questions/' + encodeURIComponent(qid) + '/versions/' + encodeURIComponent(vid) + '/concepts', {
            main_concept_ids: mains,
            sub_concept_ids: subs
        }, { quiet: true }).then(function (res) {
            if (!res.ok) {
                UI.toast('บันทึกข้อสอบแล้ว แต่ผูกแนวคิดไม่สำเร็จ: ' + res.error.message, 'danger');
            }
        });
    }

    function resetForNext(scenario) {
        $('qText').value = '';
        $('qExplain').value = '';
        $('qPaste').value = '';
        resetOptions();
        if (scenario) {
            scenarioCount[scenario.id] = (scenarioCount[scenario.id] || 0) + 1;
            if (scenario.created) {
                form.querySelector('input[name="scenarioMode"][value="old"]').checked = true;
                scPick.value = String(scenario.id);
                $('qScTitle').value = '';
                $('qScContent').value = '';
            }
        }
        updateScenario();
        updateBloom();
        dirty = false;
        $('qText').focus();
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        form.querySelectorAll('[aria-invalid="true"]').forEach(function (n) { setFieldError(n, ''); });
        setAlert($('questionFormError'), '');
        setAlert($('qOptionsError'), '');

        var submitter = e.submitter && e.submitter.dataset.after ? e.submitter : form.querySelector('[data-status="draft"][data-after="list"]');
        var after  = submitter.dataset.after;
        var status = submitter.dataset.status;
        var type   = currentType();
        var rows   = collectRows(type);
        var invalid = validate(type, rows);
        if (invalid.length) {
            invalid[0].focus();
            return;
        }

        var buttons = form.querySelectorAll('button[type="submit"]');
        buttons.forEach(function (b) { setBusy(b, true); });
        var scenario = null;

        saveScenario(status).then(function (sc) {
            scenario = sc;
            return Api.post(editId ? '/questions/' + encodeURIComponent(editId) : '/questions', {
                courses_id: courseSel.value,
                chapters_id: chapterSel.value || null,
                scenario_id: sc ? sc.id : null,
                scenario_sort_order: sc ? sc.order : null,
                bloom_levels_code: Api.bloomCode(form.querySelector('input[name="bloom"]:checked').value),
                type: type,
                text: $('qText').value.trim(),
                image: qImage || '',
                explanation: $('qExplain').value.trim(),
                options: withRows[type] ? rows : [],
                manual_max_score: type === 'essay' ? Number($('qMaxScore').value) : null,
                scoring_logic: type === 'multiple_choice' ? $('qScoring').value : 'all_or_nothing',
                shuffle_options: (type === 'multiple_choice' || type === 'matching') && $('qShuffle').checked ? 1 : 0,
                student_visible: studentVisible,
                status: status
            });
        }).then(function (res) {
            if (!res.ok) {
                return Promise.reject(res.error);
            }
            return saveConcepts(res.data).then(function () { return res.data; });
        }).then(function (created) {
            dirty = false;
            savedCount++;
            if (after === 'list') {
                window.location.href = returnTo
                    ? Api.url(returnTo)
                    : Api.url('/questions?' + (editId ? 'updated=' : 'new=') + encodeURIComponent(created.question.id_questions));
                return;
            }
            buttons.forEach(function (b) { setBusy(b, false); });
            resetForNext(scenario);
            toast('บันทึกข้อที่ ' + savedCount + ' แล้ว · ฟอร์มว่างพร้อมพิมพ์ข้อต่อไป (ชนิด บท และระดับเดิมคงไว้)', 'success');
        }, function (err) {
            buttons.forEach(function (b) { setBusy(b, false); });
            if (scenario && scenario.created) {
                form.querySelector('input[name="scenarioMode"][value="old"]').checked = true;
                scPick.value = String(scenario.id);
                updateScenario();
            }
            setAlert($('questionFormError'), (err && err.message) || 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
            $('questionFormError').scrollIntoView({ block: 'center' });
        });
    });

    // ---------- แก้ไขข้อเดิม ----------
    function setRadio(name, value) {
        var input = Array.prototype.filter.call(form.querySelectorAll('input[name="' + name + '"]'), function (n) { return n.value === value; })[0];
        if (input) {
            input.checked = true;
        }
        return !!input;
    }

    function setIfOption(sel, value) {
        if (value !== null && value !== undefined && sel.querySelector('option[value="' + String(value).replace(/"/g, '') + '"]')) {
            sel.value = String(value);
        }
    }

    function loadForEdit() {
        var buttons = form.querySelectorAll('button[type="submit"]');
        var baseTitle = document.title.replace(/^[^·]*/, ' ');
        Api.loadQuestionCodes().then(function () {
            var label = Api.questionCode(editId);
            document.title = 'แก้ไขข้อสอบ ' + label + baseTitle;
            $('qfTitle').textContent = 'แก้ไขข้อสอบ ' + label;
            $('qfCrumb').textContent = 'แก้ไข ' + label;
        });
        $('qfDest').textContent = 'บันทึกเป็นฉบับใหม่ · ชุดสอบเดิมยังใช้ฉบับเดิม';
        $('qPasteBox').hidden = true;
        form.querySelector('[data-after="next"]').hidden = true;
        buttons.forEach(function (b) { b.disabled = true; });

        Promise.all([
            coursesReady,
            Api.get('/questions/' + encodeURIComponent(editId)),
            fromVersion ? Api.get('/questions/' + encodeURIComponent(editId) + '/versions') : null
        ]).then(function (r) {
            var res = r[1];
            if (!res.ok) {
                setAlert($('questionFormError'), res.error.message);
                return;
            }
            var q = res.data.question;
            var v = res.data.version || {};
            var options = res.data.options || [];
            var conceptVersion = v.id_question_versions;

            // กู้คืนจากฉบับเก่า
            var src = r[2] && r[2].ok ? (r[2].data.versions || []).filter(function (x) { return String(x.id_question_versions) === fromVersion; })[0] : null;
            if (fromVersion && !src) {
                setAlert($('questionFormError'), 'ไม่พบฉบับที่ต้องการกู้คืน · แสดงเนื้อหาฉบับล่าสุดแทน');
            }
            if (src) {
                var snap = src.content_snapshot && typeof src.content_snapshot === 'object' ? src.content_snapshot.question || {} : {};
                q = Object.assign({}, q, snap, { bloom_levels_code: src.bloom_levels_code || snap.bloom_levels_code || q.bloom_levels_code });
                options = src.options || [];
                conceptVersion = src.id_question_versions;
                $('qfDest').textContent = 'กู้คืนจากฉบับที่ ' + src.version_no + ' · ตรวจแล้วกดบันทึกเป็นฉบับใหม่ ประวัติเดิมไม่หาย';
            }
            var statusText = { draft: 'ร่าง', published: 'เผยแพร่', archived: 'เก็บถาวร' };
            $('qfStatus').textContent = (statusText[q.status] || q.status) + ' → ตามปุ่มที่กดบันทึก';
            $('qfVersion').textContent = (Number(v.version_no || 0) + 1) + ' (ฉบับใหม่)';

            setRadio('type', q.type);
            resetOptions();
            list.textContent = '';
            options.forEach(function (o) { addOption(o.text, Number(o.is_correct) === 1); });
            if (!list.children.length) {
                resetOptions();
            }
            setRadio('bloom', Api.bloomKey(q.bloom_levels_code));
            $('qText').value = q.text || '';
            setImage(q.image || '');
            $('qExplain').value = q.explanation || '';
            if (q.manual_max_score !== null && q.manual_max_score !== undefined) {
                $('qMaxScore').value = Number(q.manual_max_score);
            }
            setIfOption($('qScoring'), q.scoring_logic);
            $('qShuffle').checked = Number(q.shuffle_options) === 1;
            studentVisible = Number(q.student_visible) === 1 ? 1 : 0;
            if (q.scenario_id) {
                editScenario = { id: q.scenario_id, order: q.scenario_sort_order || 1 };
                setRadio('scenarioMode', 'old');
            }

            setIfOption(courseSel, q.courses_id);
            var ready = courseSel.value ? loadCourse() : Promise.resolve();
            return ready.then(function () {
                setIfOption(chapterSel, q.chapters_id);
                if (editScenario) {
                    setIfOption(scPick, editScenario.id);
                }
                updateScenario();
                return conceptVersion
                    ? Api.get('/questions/' + encodeURIComponent(editId) + '/versions/' + encodeURIComponent(conceptVersion) + '/concepts')
                    : null;
            }).then(function (c) {
                if (c && c.ok) {
                    setIfOption(mainSel, (c.data.main_concept_ids || [])[0]);
                    setIfOption(subSel, (c.data.sub_concept_ids || [])[0]);
                }
                updateBloom();
                updatePreview();
                dirty = !!src;
                buttons.forEach(function (b) { b.disabled = false; });
            });
        });
    }

    // ---------- เริ่มต้น ----------
    resetOptions();
    updateBloom();
    updateScenario();
    if (editId) {
        loadForEdit();
    }
})();
