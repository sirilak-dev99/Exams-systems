(function () {
    'use strict';

    var root = document.getElementById('importQuestions');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var bloom = JSON.parse(root.dataset.bloom || '{}');
    var typeLabels = { multiple_choice: 'เลือกตอบ', true_false: 'ถูกผิด', short_answer: 'ตอบสั้น', essay: 'เขียนตอบ', matching: 'จับคู่', ordering: 'ไม่รองรับ' };
    var KEY = 'iqLast';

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

    function setAlert(text) {
        var box = $('iqError');
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
        if (text) {
            box.scrollIntoView({ block: 'nearest' });
        }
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

    // ---------- สถานะ ----------
    var preview = null;
    var courseSel = $('iqCourse');
    var chapterSel = $('iqChapter');

    // ---------- รายวิชาและบท ----------
    Api.get('/courses').then(function (res) {
        courseSel.textContent = '';
        var list = (res.ok ? res.data.courses || [] : []).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
        courseSel.appendChild(option('', list.length ? 'เลือกวิชา' : 'ยังไม่มีรายวิชา'));
        list.forEach(function (c) { courseSel.appendChild(option(c.id_courses, c.code + ' ' + c.name)); });
        var param = new URLSearchParams(window.location.search).get('course');
        var last = remember();
        var pick = param || (last && last.course);
        if (pick && courseSel.querySelector('option[value="' + String(pick).replace(/\D/g, '') + '"]')) {
            courseSel.value = String(pick);
            $('iqRemember').hidden = !!param || !last;
            loadChapters(last && String(last.course) === String(pick) ? last.chapter : '');
        }
    });

    function loadChapters(keep) {
        var id = courseSel.value;
        chapterSel.textContent = '';
        chapterSel.disabled = true;
        if (!id) {
            chapterSel.appendChild(option('', 'เลือกวิชาก่อน'));
            return;
        }
        chapterSel.appendChild(option('', 'กำลังโหลด…'));
        Api.get('/courses/' + encodeURIComponent(id) + '/chapters').then(function (res) {
            if (courseSel.value !== id) {
                return;
            }
            var list = (res.ok ? res.data.chapters || [] : []).filter(function (c) { return !c.status || c.status === 'active'; });
            chapterSel.textContent = '';
            chapterSel.appendChild(option('', list.length ? 'ไม่ระบุบท' : 'รายวิชานี้ยังไม่มีบท'));
            list.sort(function (a, b) { return a.chapters_no - b.chapters_no; }).forEach(function (c) {
                chapterSel.appendChild(option(c.id_chapters, 'บทที่ ' + c.chapters_no + ' ' + c.name));
            });
            chapterSel.disabled = !list.length;
            if (keep && chapterSel.querySelector('option[value="' + String(keep).replace(/\D/g, '') + '"]')) {
                chapterSel.value = String(keep);
            }
        });
    }

    courseSel.addEventListener('change', function () {
        $('iqRemember').hidden = true;
        $('iqCourseError').hidden = true;
        courseSel.setAttribute('aria-invalid', 'false');
        loadChapters('');
    });

    // ---------- ตัวอย่าง ----------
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
        var rows = [
            ['ชนิด', 'หัวข้อ', 'ระดับ', 'โจทย์', 'ก', 'ข', 'ค', 'ง', 'เฉลย', 'คำอธิบาย', 'คะแนน'],
            ['เลือกตอบ', '1.2', 'เข้าใจ', 'พิมพ์โจทย์ที่นี่', 'ตัวเลือก ก', 'ตัวเลือก ข', 'ตัวเลือก ค', 'ตัวเลือก ง', 'ค', '', ''],
            ['หลายคำตอบ', '', '', 'พิมพ์โจทย์ที่นี่', 'ตัวเลือก ก', 'ตัวเลือก ข', 'ตัวเลือก ค', 'ตัวเลือก ง', 'ก,ค', '', ''],
            ['ถูกผิด', '', '', 'พิมพ์ข้อความให้ตัดสิน', '', '', '', '', 'ถูก', '', ''],
            ['ตอบสั้น', '', '', 'พิมพ์โจทย์เติมคำ', '', '', '', '', '20 | ยี่สิบ', '', ''],
            ['เขียนตอบ', '', '', 'พิมพ์โจทย์ให้เขียนตอบ', '', '', '', '', '', 'แนวคำตอบ', '5']
        ];
        var csv = rows.map(function (r) {
            return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(',');
        }).join('\r\n');
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
        a.download = 'แบบฟอร์มนำเข้าข้อสอบ.csv';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    });

    // ---------- เลือกไฟล์ ----------
    var drop = $('iqDrop');

    ['dragenter', 'dragover'].forEach(function (ev) {
        drop.addEventListener(ev, function (e) {
            e.preventDefault();
            drop.classList.add('is-over');
        });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
        drop.addEventListener(ev, function () { drop.classList.remove('is-over'); });
    });
    drop.addEventListener('drop', function (e) {
        e.preventDefault();
        if (e.dataTransfer.files.length) {
            upload(e.dataTransfer.files[0]);
        }
    });
    $('iqFile').addEventListener('change', function () {
        if (this.files.length) {
            upload(this.files[0]);
        }
        this.value = '';
    });

    function upload(file) {
        setAlert('');
        if (!courseSel.value) {
            $('iqCourseError').textContent = 'กรุณาเลือกวิชาก่อน';
            $('iqCourseError').hidden = false;
            courseSel.setAttribute('aria-invalid', 'true');
            courseSel.focus();
            return;
        }
        if (!/\.(docx|xlsx|csv)$/i.test(file.name)) {
            setAlert('รองรับเฉพาะไฟล์ .docx .xlsx หรือ .csv');
            return;
        }
        if (file.size > 10 * 1024 * 1024) {
            setAlert('ไฟล์ต้องมีขนาดไม่เกิน 10 MB');
            return;
        }
        remember({ course: courseSel.value, chapter: chapterSel.value });
        var fd = new FormData();
        fd.append('courses_id', courseSel.value);
        fd.append('chapters_id', chapterSel.value);
        fd.append('file', file);
        $('iqProgress').textContent = 'กำลังอ่าน ' + file.name + '…';
        drop.classList.add('is-busy');
        Api.upload('/questions/import', fd).then(function (res) {
            drop.classList.remove('is-busy');
            $('iqProgress').textContent = '';
            if (!res.ok) {
                setAlert(res.error.message);
                return;
            }
            preview = res.data;
            showReview();
        });
    }

    // ---------- ขั้นที่ 2 ----------
    function showReview() {
        $('iqPick').hidden = true;
        $('iqReview').hidden = false;
        $('iqStep1').className = 'is-done';
        $('iqStep2').className = 'is-current';
        renderRows();
        $('iqReview').scrollIntoView({ block: 'start' });
    }

    function renderRows() {
        var body = $('iqRows');
        body.textContent = '';
        preview.rows.forEach(function (r, i) {
            var bad = r.errors.length > 0;
            var tr = el('tr', bad ? 'is-bad' : '');
            tr.appendChild(el('td', '', String(r.no)));
            var ty = el('td');
            ty.appendChild(el('span', 'qb-pill' + (bad && r.type === 'ordering' ? ' is-bad' : ''), typeLabels[r.type] || r.type));
            tr.appendChild(ty);
            var q = el('td', 'iq-q');
            q.appendChild(el('b', 'block', r.text));
            if (r.options.length) {
                var ol = el('ul', 'iq-opts');
                r.options.forEach(function (o) {
                    ol.appendChild(el('li', o.is_correct ? 'is-right' : '', o.label + '. ' + o.text + (o.is_correct && r.type !== 'matching' && r.type !== 'short_answer' ? ' ✓' : '')));
                });
                q.appendChild(ol);
            } else if (r.type === 'essay') {
                q.appendChild(el('small', 'muted', 'คะแนนเต็ม ' + r.manual_max_score));
            }
            tr.appendChild(q);
            var lv = el('td');
            var sel = el('select', 'select iq-level');
            sel.setAttribute('aria-label', 'ระดับ Bloom ข้อ ' + r.no);
            Object.keys(bloom).forEach(function (k) { sel.appendChild(option(k, bloom[k])); });
            sel.value = r.bloom_levels_code;
            sel.disabled = bad;
            sel.addEventListener('change', function () {
                preview.rows[i].bloom_levels_code = sel.value;
                preview.rows[i].bloom_suggested = false;
                note.textContent = '';
            });
            lv.appendChild(sel);
            var note = el('small', 'iq-suggest', r.bloom_suggested && !bad ? 'ระบบแนะนำ · ตรวจอีกครั้ง' : '');
            lv.appendChild(note);
            tr.appendChild(lv);
            tr.appendChild(el('td', 'nowrap', r.topic ? r.topic + (r.sub_concept_id || r.main_concept_id ? '' : ' (ไม่พบ)') : '—'));
            var st = el('td', 'iq-status');
            if (bad) {
                r.errors.forEach(function (m) { st.appendChild(el('span', 'iq-err', '✕ ' + m)); });
                st.appendChild(el('small', 'muted', 'ข้ามข้อนี้ · แก้ในไฟล์แล้วนำเข้าใหม่'));
            } else {
                st.appendChild(el('span', 'iq-ok', '✓ พร้อมบันทึก'));
            }
            r.warnings.forEach(function (m) { st.appendChild(el('span', 'iq-warn', '! ' + m)); });
            tr.appendChild(st);
            body.appendChild(tr);
        });
        var ok = preview.rows.filter(function (r) { return !r.errors.length; }).length;
        var bad = preview.rows.length - ok;
        $('iqReviewSub').textContent = preview.file_name + ' · พบ ' + preview.rows.length + ' ข้อ · พร้อมบันทึก ' + ok + ' ข้อ' + (bad ? ' · มีปัญหา ' + bad + ' ข้อ (จะข้าม)' : '');
        $('iqSaveHint').textContent = ok ? 'บันทึก ' + ok + ' ข้อพร้อมกันทั้งหมด ถ้าข้อใดบันทึกไม่ได้ ระบบจะไม่บันทึกเลยสักข้อ' : 'ไม่มีข้อที่บันทึกได้ กรุณาแก้ไฟล์แล้วนำเข้าใหม่';
        $('iqSaveDraft').disabled = !ok;
        $('iqSavePub').disabled = !ok;
    }

    function reset() {
        preview = null;
        $('iqPick').hidden = false;
        $('iqReview').hidden = true;
        $('iqDone').hidden = true;
        $('iqStep1').className = 'is-current';
        $('iqStep2').className = '';
        setAlert('');
        drop.focus();
    }

    $('iqBack').addEventListener('click', reset);
    $('iqAgain').addEventListener('click', reset);

    // ---------- บันทึก ----------
    [$('iqSaveDraft'), $('iqSavePub')].forEach(function (btn) {
        btn.addEventListener('click', function () {
            var status = btn.dataset.status;
            var rows = preview.rows.filter(function (r) { return !r.errors.length; });
            var buttons = [$('iqSaveDraft'), $('iqSavePub')];
            buttons.forEach(function (b) { b.disabled = true; });
            setAlert('');
            $('iqSaveHint').textContent = 'กำลังบันทึก ' + rows.length + ' ข้อ…';
            Api.post('/questions/import', {
                courses_id: courseSel.value,
                chapters_id: chapterSel.value || null,
                status: status,
                rows: rows
            }).then(function (res) {
                if (!res.ok) {
                    buttons.forEach(function (b) { b.disabled = false; });
                    var detail = res.error.details && res.error.details.length
                        ? ' · ' + res.error.details.map(function (d) { return 'ข้อ ' + d.no + ': ' + d.errors.join(', '); }).join(' · ')
                        : '';
                    setAlert(res.error.message + detail);
                    renderRows();
                    return;
                }
                done(res.data, preview.rows.length - rows.length);
            });
        });
    });

    function done(result, skipped) {
        $('iqReview').hidden = true;
        $('iqStep2').className = 'is-done';
        var box = $('iqDone');
        box.hidden = false;
        var chapter = chapterSel.value ? chapterSel.options[chapterSel.selectedIndex].text : '';
        $('iqDoneText').textContent = 'เพิ่มข้อสอบ ' + result.created + ' ข้อ' + (chapter ? ' เข้า' + chapter : '') + ' แล้ว' + (result.status === 'published' ? ' และเผยแพร่แล้ว' : ' เป็นฉบับร่าง');
        $('iqDoneSkip').hidden = !skipped;
        $('iqDoneSkip').textContent = 'อีก ' + skipped + ' ข้อมีปัญหาจึงไม่ได้บันทึก แก้ในไฟล์แล้วนำเข้าเฉพาะข้อนั้นได้';
        $('iqDonePub').hidden = result.status !== 'published';
        $('iqToBank').href = Api.url('/questions?course=' + encodeURIComponent(courseSel.value));
        $('iqToExam').href = Api.url('/exams/create');
        $('iqToExam').hidden = result.status !== 'published' || !Api.can('exam.manage');
        box.focus();
    }
})();
