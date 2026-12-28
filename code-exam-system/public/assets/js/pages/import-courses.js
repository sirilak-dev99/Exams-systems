(function () {
    'use strict';

    var root = document.getElementById('importCourses');
    if (!window.Api || !window.ImportFile || !root || !document.getElementById('icFile')) {
        return;
    }

    // ---------- ค่าคงที่ ----------
    var MAX_MB = Number(root.dataset.maxMb) || 10;
    var PREVIEW = 10;
    var KEYS = ['code', 'name', 'course_groups_id', 'course_group_name', 'program_versions_id', 'year_level', 'semester_no', 'is_required'];
    var ALIAS = { code: ['code', 'course_code'], name: ['name', 'course_name'], semester_no: ['semester_no', 'semester'] };
    var NAMES = { code: 'รหัสวิชา', name: 'ชื่อวิชา', course_groups_id: 'กลุ่มวิชา', course_group_name: 'ชื่อกลุ่มวิชา', program_versions_id: 'หลักสูตร', year_level: 'ชั้นปี', semester_no: 'ภาคเรียน', is_required: 'ประเภทวิชา' };
    var file = null;
    var table = null;
    var sent = [];
    var rows = [];
    var filter = '';
    var showAll = false;
    var busy = false;
    var saving = false;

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

    function setAlert(text) {
        var box = $('icError');
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
        if (text) {
            box.scrollIntoView({ block: 'nearest' });
        }
    }

    function iconOf(name, className) {
        var span = el('span', className);
        span.setAttribute('aria-hidden', 'true');
        span.appendChild($('icIcons').content.querySelector('[data-icon="' + name + '"]').firstElementChild.cloneNode(true));
        return span;
    }

    function option(value, text) {
        var o = el('option', '', text);
        o.value = value;
        return o;
    }

    // ---------- กลุ่มวิชา ----------
    var groups = [];

    function loadGroups() {
        return Api.get('/course-groups').then(function (res) {
            if (!res.ok) {
                return;
            }
            groups = res.data.course_groups || [];
            var sel = $('icGroup');
            var chosen = sel.value;
            while (sel.options.length > 1) {
                sel.remove(1);
            }
            groups.forEach(function (g) { sel.appendChild(option(g.id_course_groups, g.name)); });
            sel.value = chosen;
            renderFile();
        });
    }

    function groupName(id) {
        var g = groups.filter(function (x) { return String(x.id_course_groups) === String(id); })[0];
        return g ? g.name : 'กลุ่มเลขที่ ' + id;
    }

    function groupByName(name) {
        return groups.filter(function (g) { return g.name.trim().toLowerCase() === name.trim().toLowerCase(); })[0];
    }

    function groupText(id, name) {
        return id ? groupName(id) : name ? name + (groupByName(name) ? '' : ' (สร้างใหม่)') : '';
    }

    // ---------- ฉบับหลักสูตร ----------
    var versions = {};

    Api.get('/programs').then(function (res) {
        var list = res.ok ? res.data.programs || [] : [];
        return Promise.all(list.map(function (p) {
            return Api.get('/programs/' + encodeURIComponent(p.id_programs) + '/versions').then(function (v) {
                return (v.ok ? v.data.versions || [] : []).map(function (ver) {
                    return { id: ver.id_program_versions, label: (p.code || p.name) + ' ฉบับ ' + ver.version_no, name: p.name, status: ver.status };
                });
            });
        })).then(function (lists) {
            var all = [].concat.apply([], lists);
            var ul = $('icPvList');
            ul.textContent = '';
            if (!all.length) {
                ul.appendChild(el('li', 'muted', res.ok ? 'ยังไม่มีฉบับหลักสูตรในระบบ' : 'โหลดรายการหลักสูตรไม่สำเร็จ'));
            }
            all.forEach(function (v) {
                versions[v.id] = v;
                $('icPv').appendChild(option(v.id, versionText(v)));
                var li = el('li');
                li.appendChild(el('b', 'code', String(v.id)));
                li.appendChild(el('span', '', v.label + ' · ' + v.name));
                ul.appendChild(li);
            });
            renderFile();
        });
    });

    function versionText(v) {
        return v.label + ' · ' + v.name + (v.status !== 'active' ? ' (ไม่ใช้งาน)' : '');
    }

    function planCell(d) {
        var td = el('td');
        if (!d.program_versions_id) {
            td.textContent = 'ไม่ผูกหลักสูตร';
            td.className = 'muted';
            return td;
        }
        var v = versions[d.program_versions_id];
        td.appendChild(el('span', 'block', v ? v.label : 'รหัส ' + d.program_versions_id));
        td.appendChild(el('small', 'block muted', [
            d.year_level ? 'ปี ' + d.year_level : 'ไม่ระบุปี',
            d.semester_no ? 'ภาค ' + d.semester_no : 'ไม่ระบุภาค',
            isElective(d.is_required) ? 'วิชาเลือก' : 'วิชาบังคับ'
        ].join(' · ')));
        return td;
    }

    function isElective(value) {
        return ['0', 'false', 'no', 'elective'].indexOf(String(value).toLowerCase()) !== -1;
    }

    // ---------- เลือกไฟล์ ----------
    var drop = $('icDrop');

    $('icFile').addEventListener('change', function () {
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

    function pick(f) {
        if (busy) {
            return;
        }
        setAlert('');
        if (!/\.(xlsx|csv)$/i.test(f.name)) {
            setAlert('รองรับเฉพาะไฟล์ .xlsx หรือ .csv (ถ้าเป็น .xls ให้บันทึกเป็น .xlsx ก่อน)');
            return;
        }
        if (f.size > MAX_MB * 1024 * 1024) {
            setAlert('ไฟล์ต้องมีขนาดไม่เกิน ' + MAX_MB + ' MB');
            return;
        }
        busy = true;
        $('icProgress').textContent = 'กำลังอ่าน ' + f.name + '…';
        ImportFile.read(f, ['course_groups_id', 'program_versions_id', 'year_level', 'semester_no', 'is_required']).then(function (lines) {
            return { table: toTable(lines) };
        }, function (err) {
            return { lost: err && err.name === 'NotReadableError' };
        }).then(function (r) {
            busy = false;
            $('icProgress').textContent = '';
            var problem = r.lost ? 'เปิดไฟล์นี้ไม่ได้ กรุณาปิดไฟล์ใน Excel แล้วเลือกอีกครั้ง' : r.table ? r.table.problem : '';
            if (problem) {
                setAlert(problem);
                return;
            }
            file = f;
            table = r.table || null;
            showAll = false;
            renderFile();
            $('icNext').focus({ preventScroll: true });
        });
    }

    // ---------- ข้อมูลในไฟล์ ----------
    function toTable(lines) {
        var head = lines[0] || [];
        var at = {};
        KEYS.forEach(function (k) {
            at[k] = (ALIAS[k] || [k]).map(function (n) { return head.indexOf(n); }).filter(function (i) { return i !== -1; })[0];
        });
        var missing = ['code', 'name'].filter(function (k) { return at[k] === undefined; });
        var list = [];
        lines.slice(1).forEach(function (cells, i) {
            var d = {};
            KEYS.forEach(function (k) {
                var v = at[k] === undefined ? '' : cells[at[k]];
                d[k] = String(v === undefined || v === null ? '' : v).trim();
            });
            if (cells.some(function (c, k) { return head[k] && String(c || '').trim() !== ''; })) {
                list.push({ no: i + 2, d: d, edited: false });
            }
        });
        return {
            rows: list,
            removed: [],
            touched: false,
            problem: missing.length ? 'ไฟล์นี้ไม่มีคอลัมน์ ' + missing.map(function (k) { return NAMES[k] + ' (' + k + ')'; }).join(', ') + ' · แถวแรกต้องเป็นชื่อคอลัมน์ตามแบบฟอร์ม'
                : list.length ? '' : 'ไม่พบรายวิชาในไฟล์ · ข้อมูลต้องเริ่มตั้งแต่แถวที่ 2'
        };
    }

    function dataOf(row) {
        var d = Object.assign({}, row.d);
        if (!row.edited) {
            d.program_versions_id = d.program_versions_id || $('icPv').value;
            if (!d.course_groups_id && !d.course_group_name) {
                d.course_groups_id = $('icGroup').value;
            }
        }
        return d;
    }

    // ---------- ไฟล์ที่เลือก ----------
    function renderFile() {
        drop.hidden = !!file;
        $('icPicked').hidden = !file;
        if (file) {
            $('icPickedName').textContent = file.name;
            $('icPickedSize').textContent = (table ? 'พบ ' + num(table.rows.length) + ' วิชา · ' : '') + ImportFile.sizeText(file.size);
        }
        $('icNext').disabled = !file || (!!table && !table.rows.length);
        if (!$('icPick').hidden) {
            $('icSaveHint').textContent = file ? 'ขั้นถัดไประบบจะตรวจรายวิชาให้ก่อน ยังไม่บันทึก' : 'เลือกไฟล์รายวิชาก่อน จึงจะไปขั้นถัดไปได้';
        }
        renderNotes();
        renderPreview();
    }

    function setNote(id, text) {
        $(id).textContent = text;
        $(id).hidden = !text;
    }

    function renderNotes() {
        if (!table) {
            setNote('icGroupNote', '');
            setNote('icPvNote', '');
            return;
        }
        var all = table.rows.length;
        var noGroup = table.rows.filter(function (r) { return !r.d.course_groups_id && !r.d.course_group_name; }).length;
        var noPv = table.rows.filter(function (r) { return !r.d.program_versions_id; }).length;
        setNote('icGroupNote', !noGroup ? 'ไฟล์ระบุกลุ่มวิชาครบทุกวิชาแล้ว'
            : $('icGroup').value ? 'ใช้กับ ' + num(noGroup) + ' จาก ' + num(all) + ' วิชาที่ไฟล์ไม่ได้ระบุ'
            : 'มี ' + num(noGroup) + ' วิชาที่ยังไม่มีกลุ่มวิชา · เลือกที่นี่เพื่อใส่ให้ทั้งหมด');
        setNote('icPvNote', !noPv ? 'ไฟล์ระบุหลักสูตรครบทุกวิชาแล้ว'
            : $('icPv').value ? 'ใช้กับ ' + num(noPv) + ' จาก ' + num(all) + ' วิชาที่ไฟล์ไม่ได้ระบุ'
            : num(noPv) + ' วิชาจะยังไม่ผูกกับหลักสูตร');
    }

    function renderPreview() {
        $('icPreview').hidden = !file;
        if (!file) {
            return;
        }
        var body = $('icPreviewRows');
        body.textContent = '';
        $('icPreviewTable').hidden = !table;
        $('icPreviewNote').textContent = table ? '' : 'เบราว์เซอร์นี้แสดงรายวิชาในไฟล์ไม่ได้ กด "ถัดไป" เพื่อให้ระบบตรวจไฟล์';
        $('icPreviewMore').hidden = !table || table.rows.length <= PREVIEW;
        if (!table) {
            return;
        }
        table.rows.slice(0, showAll ? undefined : PREVIEW).forEach(function (row) {
            var d = dataOf(row);
            var group = groupText(d.course_groups_id, d.course_group_name);
            var tr = el('tr');
            tr.appendChild(el('td', 'center', String(row.no)));
            tr.appendChild(el('td', 'nowrap', d.code || '—'));
            tr.appendChild(el('td', '', d.name || '—'));
            tr.appendChild(el('td', group ? '' : 'si-none', group || 'ยังไม่ระบุ'));
            tr.appendChild(planCell(d));
            body.appendChild(tr);
        });
        $('icPreviewMore').textContent = showAll ? 'แสดงเฉพาะ ' + PREVIEW + ' วิชาแรก' : 'ดูทั้งหมด ' + num(table.rows.length) + ' วิชา';
    }

    $('icPreviewMore').addEventListener('click', function () {
        showAll = !showAll;
        renderPreview();
    });

    ['icGroup', 'icPv'].forEach(function (id) {
        $(id).addEventListener('change', renderFile);
    });

    $('icChange').addEventListener('click', function () {
        (table && table.touched ? UI.confirm({
            title: 'เปลี่ยนไฟล์?',
            text: 'การแก้ไขที่ทำไว้ในหน้านี้จะหายไป',
            ok: 'เปลี่ยนไฟล์'
        }) : Promise.resolve(true)).then(function (ok) {
            if (ok) {
                $('icFile').click();
            }
        });
    });

    $('icNext').addEventListener('click', function () {
        if (!file || busy) {
            return;
        }
        setAlert('');
        var btn = this;
        busy = true;
        btn.disabled = true;
        $('icChange').disabled = true;
        btn.textContent = 'กำลังตรวจ…';
        check().then(function (res) {
            busy = false;
            btn.disabled = false;
            $('icChange').disabled = false;
            btn.textContent = 'ถัดไป: ตรวจข้อมูล';
            if (!res.ok) {
                setAlert(res.error.message || 'ตรวจไฟล์ไม่สำเร็จ');
                return;
            }
            filter = '';
            goStep(2);
            refreshReview();
            focusStep();
        });
    });

    // ---------- ส่งไฟล์ให้ระบบ ----------
    function send(dryRun) {
        var fd = new FormData();
        if (table) {
            sent = table.rows.slice();
            fd.append('file', ImportFile.toCsv([KEYS].concat(sent.map(function (row) {
                var d = dataOf(row);
                return KEYS.map(function (k) { return d[k]; });
            }))), file.name.replace(/\.(xlsx|csv)$/i, '') + '.csv');
        } else {
            fd.append('file', file, file.name);
            if ($('icGroup').value) {
                fd.append('course_groups_id', $('icGroup').value);
            }
            if ($('icPv').value) {
                fd.append('program_versions_id', $('icPv').value);
            }
        }
        fd.append('dry_run', dryRun ? '1' : '0');
        return Api.upload('/api/import/courses', fd, { quiet: true });
    }

    function check() {
        if (table && !table.rows.length) {
            rows = [];
            return Promise.resolve({ ok: true });
        }
        return send(true).then(function (res) {
            if (res.ok) {
                rows = merge(res.data, false);
            }
            return res;
        });
    }

    // ---------- ผลการตรวจ ----------
    function thaiReason(text) {
        if (/course_groups_id หรือ course_group_name/.test(text)) {
            return 'ยังไม่ได้ระบุกลุ่มวิชา';
        }
        return String(text).replace(/ ?\b([a-z]+(?:_[a-z]+)*)\b ?/g, function (all, w) {
            return NAMES.hasOwnProperty(w) ? NAMES[w] : all;
        }).replace(/ชื่อกลุ่มวิชา ?= ?|= /, ' ');
    }

    function kindOf(r, seen) {
        var key = String(r.code).toUpperCase();
        var again = seen[key];
        seen[key] = true;
        if (again || (r.existing_course_id && !r.course_groups_id && !r.new_group_name)) {
            return 'link';
        }
        return r.existing_course_id ? 'restore' : 'new';
    }

    function merge(data, done) {
        var list = [];
        var seen = {};
        (done ? data.inserted || [] : data.preview_valid || []).forEach(function (r) {
            var kind = done ? '' : kindOf(r, seen);
            var msgs = kind === 'link' ? ['มีวิชานี้แล้ว จะผูกเข้าหลักสูตรให้ · ชื่อและกลุ่มวิชาไม่เปลี่ยน']
                : kind === 'restore' ? ['วิชานี้เคยถูกลบ จะกู้คืนพร้อมชื่อใหม่ตามไฟล์' + (r.new_group_name ? ' · ใช้กลุ่มวิชาเดิม' : '')] : [];
            list.push({
                row: r.row_no,
                code: r.code,
                name: r.name,
                kind: kind,
                newGroup: kind === 'new' && r.new_group_name ? r.new_group_name : '',
                group: kind === 'link' || (kind === 'restore' && r.new_group_name) ? 'ตามวิชาเดิม' : groupText(r.course_groups_id, r.new_group_name),
                plan: r,
                state: done ? 'done' : 'ready',
                msgs: msgs
            });
        });
        (data.skipped || []).forEach(function (r) {
            list.push({ row: r.row_no, code: r.code, state: 'skip', msgs: [r.reason] });
        });
        (data.errors || []).forEach(function (r) {
            list.push({ row: r.row_no, code: r.code, state: 'bad', msgs: (r.reasons || []).map(thaiReason) });
        });
        list.forEach(function (r) {
            r.src = table ? sent[r.row - 2] : null;
            if (r.src) {
                r.row = r.src.no;
                r.name = r.name || r.src.d.name;
                r.edited = r.src.edited;
            }
        });
        var rank = done ? { done: 0, bad: 1, skip: 2 } : { bad: 0, skip: 1, ready: 2 };
        return list.sort(function (a, b) { return rank[a.state] - rank[b.state] || a.row - b.row; });
    }

    // ---------- ขั้นตอน ----------
    var stepItems = Array.prototype.slice.call($('icSteps').querySelectorAll('.eb-steps__item'));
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
        $('icStepPill').textContent = 'ขั้นที่ ' + n + ' จาก ' + stepItems.length;
        $('icStepTitle').textContent = stepItems[n - 1].dataset.title;
        $('icStepDesc').textContent = stepItems[n - 1].dataset.desc;
        $('icPick').hidden = n !== 1;
        $('icReview').hidden = n === 1;
        $('icBack').hidden = n === 1;
        $('icBack').disabled = false;
        $('icBack').textContent = n === 3 ? 'นำเข้าไฟล์อื่น' : 'ย้อนกลับ';
        $('icNext').hidden = n !== 1;
        $('icSave').hidden = n !== 2;
        $('icToList').hidden = n !== 3;
        $('icActHead').hidden = n !== 2;
        $('icFileNote').hidden = n !== 2;
        $('icPillWait').hidden = n !== 2;
        $('icPillDone').hidden = true;
        $('icRestore').hidden = true;
        $('icStats').hidden = false;
    }

    function focusStep() {
        $('icSteps').scrollIntoView({ block: 'start' });
        $('icStepNow').focus({ preventScroll: true });
    }

    // ---------- ตรวจข้อมูล ----------
    function countOf(state) {
        return rows.filter(function (r) { return r.state === state; }).length;
    }

    function kindCount(kind) {
        return rows.filter(function (r) { return (r.state === 'ready' || r.state === 'done') && r.kind === kind; }).length;
    }

    function setVerdict(tone, title, hint) {
        $('icPending').dataset.tone = tone;
        $('icVerdictIcon').textContent = '';
        $('icVerdictIcon').appendChild(iconOf(tone, ''));
        $('icVerdict').textContent = title;
        $('icVerdictHint').textContent = hint;
        $('icFileName').textContent = file.name;
    }

    function refreshReview() {
        var good = countOf('ready');
        var bad = countOf('bad');
        var skip = countOf('skip');
        if (filter && !countOf(filter)) {
            filter = '';
        }
        $('icRestore').hidden = !table || !table.removed.length;
        $('icRestore').textContent = 'คืนแถวที่นำออก (' + (table ? num(table.removed.length) : 0) + ')';
        $('icSave').textContent = 'นำเข้า ' + num(good) + ' วิชา';
        $('icSave').disabled = good === 0;
        $('icSaveHint').textContent = !good ? 'ยังไม่มีแถวที่พร้อมนำเข้า'
            : bad ? 'ถ้านำเข้าตอนนี้ แถวที่ต้องแก้ ' + num(bad) + ' แถวจะถูกข้าม' : 'บันทึกเฉพาะแถวที่พร้อมนำเข้า';
        if (!rows.length) {
            setVerdict('skip', 'ไม่มีรายวิชาเหลืออยู่', 'กดคืนแถวที่นำออก หรือย้อนกลับไปเลือกไฟล์ใหม่');
        } else if (bad) {
            setVerdict('bad', good ? 'พร้อมนำเข้า ' + num(good) + ' วิชา · ต้องแก้ ' + num(bad) + ' แถว' : 'ต้องแก้ ' + num(bad) + ' แถวก่อนนำเข้า',
                good ? 'แก้แถวที่ผิดก่อน หรือนำเข้าเฉพาะแถวที่พร้อมก็ได้' : 'กดรูปดินสอท้ายแถวเพื่อแก้ไข แล้วระบบจะตรวจให้ใหม่ทันที');
        } else if (!good) {
            setVerdict('skip', 'ไม่มีรายวิชาใหม่ให้นำเข้า', 'ทั้ง ' + num(skip) + ' แถวมีในระบบแล้วหรือซ้ำกันในไฟล์ · ถ้าต้องการผูกเข้าหลักสูตร ให้ย้อนกลับไปเลือกหลักสูตร');
        } else {
            setVerdict('ready', 'พร้อมนำเข้า ' + num(good) + ' วิชา', skip ? 'อีก ' + num(skip) + ' แถวมีในระบบแล้วหรือซ้ำกันในไฟล์ ระบบจะข้ามให้' : 'ข้อมูลครบทุกแถว กดนำเข้าได้เลย');
        }
        renderStats();
        renderRows();
    }

    function renderStats() {
        var done = step === 3;
        var okState = done ? 'done' : 'ready';
        var box = $('icStats');
        box.textContent = '';
        [['', 'ทั้งหมด', rows.length], [okState, done ? 'นำเข้าแล้ว' : 'พร้อมนำเข้า', countOf(okState)], ['bad', done ? 'ไม่ผ่าน' : 'ต้องแก้', countOf('bad')], ['skip', done ? 'ซ้ำ ข้ามแล้ว' : 'ซ้ำ จะข้าม', countOf('skip')]].filter(function (s) {
            return !done || s[2] > 0;
        }).forEach(function (s) {
            var b = el('button', 'si-stat si-stat--' + (s[0] || 'all'));
            b.type = 'button';
            b.dataset.filter = s[0];
            b.setAttribute('aria-pressed', String(filter === s[0]));
            b.disabled = s[0] !== '' && s[2] === 0;
            b.classList.toggle('is-zero', s[2] === 0);
            b.appendChild(iconOf(s[0] || 'all', 'si-stat__icon'));
            var text = el('span', 'si-stat__text');
            text.appendChild(el('b', '', num(s[2])));
            text.appendChild(el('span', '', s[1]));
            b.appendChild(text);
            box.appendChild(b);
        });
    }

    $('icStats').addEventListener('click', function (e) {
        var b = e.target.closest('[data-filter]');
        if (!b) {
            return;
        }
        filter = b.dataset.filter;
        this.querySelectorAll('[data-filter]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderRows();
    });

    var badges = {
        ready: { 'new': 'พร้อมนำเข้า', link: 'ผูกเข้าหลักสูตร', restore: 'กู้คืนวิชา' },
        done: { 'new': 'นำเข้าแล้ว', link: 'ผูกเข้าหลักสูตรแล้ว', restore: 'กู้คืนแล้ว' }
    };

    function badgeOf(r) {
        return r.state === 'bad' ? el('span', 'badge badge--closed', step === 3 ? 'ไม่ผ่าน' : 'ต้องแก้')
            : r.state === 'skip' ? el('span', 'badge badge--upcoming', 'ข้าม')
            : el('span', 'badge badge--active', badges[r.state][r.kind || 'new']);
    }

    function rowActions(r) {
        var td = el('td', 'qb-actions');
        if (!r.src) {
            return td;
        }
        [['edit', 'แก้ไข'], ['remove', 'นำออก']].forEach(function (a) {
            var b = el('button', 'qb-act');
            b.type = 'button';
            b.title = a[1];
            b.dataset[a[0]] = r.row;
            b.setAttribute('aria-label', a[1] + 'แถวที่ ' + r.row + ' ' + (r.name || r.code || ''));
            b.appendChild(iconOf(a[0], '').firstElementChild);
            td.appendChild(b);
        });
        return td;
    }

    function renderRows() {
        var body = $('icRows');
        body.textContent = '';
        if (!rows.length) {
            var tr0 = el('tr');
            var td0 = el('td', 'muted center', 'ไม่มีรายวิชาเหลืออยู่');
            td0.colSpan = 7;
            tr0.appendChild(td0);
            body.appendChild(tr0);
            return;
        }
        rows.filter(function (r) { return !filter || r.state === filter; }).forEach(function (r) {
            var tr = el('tr', r.state === 'bad' ? 'is-bad' : '');
            tr.appendChild(el('td', 'center', String(r.row)));
            var name = el('td');
            name.appendChild(el('b', '', r.name || '—'));
            tr.appendChild(name);
            var code = el('td', 'nowrap');
            code.appendChild(r.code ? el('span', 'cat-code', r.code) : document.createTextNode('—'));
            tr.appendChild(code);
            tr.appendChild(el('td', '', r.group || '—'));
            tr.appendChild(r.plan ? planCell(r.plan) : el('td', '', '—'));
            var st = el('td');
            st.appendChild(badgeOf(r));
            r.msgs.forEach(function (m) { st.appendChild(el('small', r.state === 'bad' ? 'block is-msg' : 'block muted', m)); });
            if (r.edited) {
                st.appendChild(el('small', 'block muted', 'แก้ไขในหน้านี้แล้ว'));
            }
            tr.appendChild(st);
            if (step === 2) {
                tr.appendChild(rowActions(r));
            }
            body.appendChild(tr);
        });
    }

    function recheck() {
        busy = true;
        $('icSave').disabled = true;
        $('icBack').disabled = true;
        $('icRows').setAttribute('aria-busy', 'true');
        return check().then(function (res) {
            busy = false;
            $('icBack').disabled = false;
            $('icRows').removeAttribute('aria-busy');
            refreshReview();
            return res;
        });
    }

    // ---------- แก้ไขแถว ----------
    var editDialog = UI.modal($('icEditModal'));
    var editing = null;
    var fields = { ceCode: 'code', ceName: 'name', ceGroup: 'course_groups_id', ceNew: 'course_group_name', cePv: 'program_versions_id', ceYear: 'year_level', ceTerm: 'semester_no', ceReq: 'is_required' };

    function markField(id, text) {
        $(id + 'Error').textContent = text || '';
        $(id + 'Error').hidden = !text;
        if (text) {
            $(id).setAttribute('aria-invalid', 'true');
        } else {
            $(id).removeAttribute('aria-invalid');
        }
    }

    function showReasons(r) {
        var ul = $('icEditReasons');
        ul.textContent = '';
        Object.keys(fields).forEach(function (id) { markField(id, ''); });
        r.msgs.forEach(function (m) {
            var id = r.state === 'bad' ? Object.keys(fields).filter(function (k) { return m.indexOf(NAMES[fields[k]]) !== -1; }).pop() : null;
            if (id && !$(id).closest('[hidden]')) {
                markField(id, m);
            } else {
                ul.appendChild(el('li', '', m));
            }
        });
        $('icEditError').hidden = !ul.children.length;
        return Object.keys(fields).filter(function (id) { return $(id).hasAttribute('aria-invalid'); })[0];
    }

    function fillSelect(id, options, raw, unknown) {
        var sel = $(id);
        sel.textContent = '';
        if (raw && !options.some(function (x) { return String(x[0]) === raw; })) {
            options = options.concat([[raw, unknown]]);
        }
        options.forEach(function (x) { sel.appendChild(option(x[0], x[1])); });
        sel.value = raw;
    }

    function syncEdit() {
        $('ceNewBox').hidden = $('ceGroup').value !== 'new';
        $('icEditForm').querySelectorAll('[data-plan]').forEach(function (box) { box.hidden = !$('cePv').value; });
    }

    function openEdit(r, trigger) {
        editing = r.src;
        var d = dataOf(editing);
        var known = !d.course_groups_id && d.course_group_name ? groupByName(d.course_group_name) : null;
        var group = d.course_groups_id || (known ? String(known.id_course_groups) : d.course_group_name ? 'new' : '');
        var required = d.is_required === '' || /^(true|yes|required)$/i.test(d.is_required) ? '1' : isElective(d.is_required) ? '0' : d.is_required;
        $('icEditSub').textContent = 'แถวที่ ' + r.row + ' ในไฟล์' + (r.name ? ' · ' + r.name : '');
        $('ceCode').value = d.code;
        $('ceName').value = d.name;
        fillSelect('ceGroup', [['', 'เลือกกลุ่มวิชา']].concat(groups.map(function (g) { return [g.id_course_groups, g.name]; }), [['new', 'สร้างกลุ่มวิชาใหม่…']]), group, 'เลขที่ ' + group + ' (ไม่พบในระบบ)');
        $('ceNew').value = group === 'new' ? d.course_group_name : '';
        fillSelect('cePv', [['', 'ไม่ผูกหลักสูตร']].concat(Object.keys(versions).map(function (id) { return [id, versionText(versions[id])]; })), d.program_versions_id, 'รหัส ' + d.program_versions_id + ' (ไม่พบในระบบ)');
        fillSelect('ceYear', [['', 'ไม่ระบุ']].concat([1, 2, 3, 4, 5, 6, 7, 8].map(function (n) { return [n, 'ชั้นปี ' + n]; })), d.year_level, d.year_level + ' (ใช้ไม่ได้)');
        fillSelect('ceTerm', [['', 'ไม่ระบุ']].concat([1, 2, 3].map(function (n) { return [n, 'ภาคเรียนที่ ' + n]; })), d.semester_no, d.semester_no + ' (ใช้ไม่ได้)');
        fillSelect('ceReq', [['1', 'วิชาบังคับ'], ['0', 'วิชาเลือก']], required, required + ' (ใช้ไม่ได้)');
        syncEdit();
        editDialog.open(trigger, $(showReasons(r) || 'ceCode'));
    }

    $('icEditForm').addEventListener('input', function (e) {
        if (e.target.hasAttribute('aria-invalid')) {
            markField(e.target.id, '');
        }
        syncEdit();
    });

    function editData() {
        var group = $('ceGroup').value;
        var plan = $('cePv').value !== '';
        return {
            code: $('ceCode').value.trim(),
            name: $('ceName').value.trim(),
            course_groups_id: group === 'new' ? '' : group,
            course_group_name: group === 'new' ? $('ceNew').value.trim() : '',
            program_versions_id: $('cePv').value,
            year_level: plan ? $('ceYear').value : '',
            semester_no: plan ? $('ceTerm').value : '',
            is_required: plan ? $('ceReq').value : ''
        };
    }

    function editBusy(on) {
        var btn = $('icEditSave');
        btn.disabled = on;
        btn.textContent = on ? 'กำลังตรวจ…' : 'บันทึกการแก้ไข';
    }

    $('icEditForm').addEventListener('submit', function (e) {
        e.preventDefault();
        if (busy) {
            return;
        }
        var d = editData();
        var blank = [['ceCode', d.code, 'กรอกรหัสวิชา'], ['ceName', d.name, 'กรอกชื่อวิชา'], ['ceNew', $('ceGroup').value !== 'new' || d.course_group_name, 'กรอกชื่อกลุ่มวิชาใหม่']].filter(function (x) {
            markField(x[0], x[1] ? '' : x[2]);
            return !x[1];
        });
        if (blank.length) {
            $(blank[0][0]).focus();
            return;
        }
        var row = editing;
        var before = { d: row.d, edited: row.edited, touched: table.touched };
        row.d = d;
        row.edited = true;
        table.touched = true;
        editBusy(true);
        recheck().then(function (res) {
            editBusy(false);
            if (!res.ok) {
                row.d = before.d;
                row.edited = before.edited;
                table.touched = before.touched;
                showReasons({ msgs: ['ยังไม่ได้แก้ไข · ' + (res.error.message || 'ตรวจข้อมูลไม่สำเร็จ')] });
                return;
            }
            var now = rows.filter(function (r) { return r.src === row; })[0];
            if (now && now.state !== 'ready') {
                var first = showReasons(now);
                if (first) {
                    $(first).focus();
                } else {
                    $('icEditError').scrollIntoView({ block: 'nearest' });
                }
                return;
            }
            editDialog.close();
            ($('icRows').querySelector('[data-edit="' + row.no + '"]') || $('icStepNow')).focus({ preventScroll: true });
            UI.toast('แก้ไขแถวที่ ' + row.no + ' แล้ว พร้อมนำเข้า');
        });
    });

    // ---------- นำแถวออก ----------
    $('icRows').addEventListener('click', function (e) {
        var b = e.target.closest('[data-edit], [data-remove]');
        if (!b || busy) {
            return;
        }
        var r = rows.filter(function (x) { return String(x.row) === (b.dataset.edit || b.dataset.remove); })[0];
        if (b.dataset.edit) {
            openEdit(r, b);
            return;
        }
        UI.confirm({
            title: 'นำ ' + (r.name || r.code || 'แถวที่ ' + r.row) + ' ออกจากรายการ?',
            text: 'แถวที่ ' + r.row + (r.code ? ' · รหัสวิชา ' + r.code : '') + ' จะไม่ถูกนำเข้า · ไฟล์ต้นฉบับไม่เปลี่ยน และกดคืนแถวได้ก่อนนำเข้า',
            ok: 'นำออก',
            danger: true
        }).then(function (ok) {
            if (ok && !busy) {
                changeRows(table.rows.filter(function (x) { return x !== r.src; }), table.removed.concat([r.src]), 'นำแถวที่ ' + r.row + ' ออกแล้ว');
            }
        });
    });

    $('icRestore').addEventListener('click', function () {
        if (!busy) {
            changeRows(table.rows.concat(table.removed).sort(function (a, b) { return a.no - b.no; }), [], 'คืนแถวที่นำออกแล้ว');
        }
    });

    function changeRows(list, removed, done) {
        var before = { rows: table.rows, removed: table.removed, touched: table.touched };
        table.rows = list;
        table.removed = removed;
        table.touched = true;
        setAlert('');
        recheck().then(function (res) {
            if (!res.ok) {
                table.rows = before.rows;
                table.removed = before.removed;
                table.touched = before.touched;
                refreshReview();
                setAlert(res.error.message || 'ตรวจข้อมูลไม่สำเร็จ');
                return;
            }
            $('icStepNow').focus({ preventScroll: true });
            UI.toast(done);
        });
    }

    // ---------- ย้อนกลับและออกจากหน้า ----------
    window.addEventListener('beforeunload', function (e) {
        if (saving || (table && table.touched)) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    $('icBack').addEventListener('click', function () {
        if (step === 3) {
            file = null;
            table = null;
            rows = [];
            $('icGroup').value = '';
            $('icPv').value = '';
        }
        setAlert('');
        goStep(1);
        renderFile();
        focusStep();
    });

    // ---------- นำเข้า ----------
    var saveDialog = UI.modal($('icSaveModal'));
    var saveAction = null;

    saveDialog.onclose = function () {
        if (step === 3) {
            window.setTimeout(function () { $('icStepNow').focus({ preventScroll: true }); }, 0);
        }
    };

    function saveState(o) {
        var wait = o.state === 'busy';
        $('icSaveBox').dataset.state = o.state;
        $('icSaveBox').setAttribute('aria-busy', String(wait));
        var icon = $('icSaveIcon');
        icon.textContent = '';
        icon.appendChild(wait ? el('span', 'si-save__spin') : o.state === 'fail' ? el('b', '', '!') : iconOf(o.icon, ''));
        $('icSaveTitle').textContent = o.title;
        $('icSaveText').textContent = o.text;
        var list = $('icSaveList');
        list.textContent = '';
        (o.list || []).forEach(function (x) {
            list.appendChild(el('dt', '', x[0]));
            list.appendChild(el('dd', x[2] || '', x[1]));
        });
        list.hidden = !list.children.length;
        $('icSaveFoot').hidden = wait;
        $('icSaveCancel').hidden = !o.cancel;
        $('icSaveCancel').textContent = o.cancel || '';
        $('icSaveOk').textContent = o.ok || '';
        saveAction = o.action || null;
        (wait ? $('icSaveTitle') : $('icSaveOk')).focus();
    }

    function kindList() {
        return [['วิชาใหม่', kindCount('new')], ['กู้คืนวิชาที่เคยลบ', kindCount('restore')], ['ผูกวิชาเดิมเข้าหลักสูตร', kindCount('link')]].filter(function (x) {
            return x[1];
        }).map(function (x) { return [x[0], num(x[1]) + ' วิชา']; });
    }

    function leftList() {
        var bad = countOf('bad');
        var skip = countOf('skip');
        return bad || skip ? [['ไม่นำเข้า', [bad ? (step === 3 ? 'ไม่ผ่าน ' : 'ต้องแก้ ') + num(bad) + ' แถว' : '', skip ? 'ซ้ำ ' + num(skip) + ' แถว' : ''].filter(Boolean).join(' · '), 'is-note']] : [];
    }

    function askSave() {
        var fresh = {};
        rows.forEach(function (r) {
            if (r.newGroup) {
                fresh[r.newGroup.toLowerCase()] = r.newGroup;
            }
        });
        var names = Object.keys(fresh).map(function (k) { return fresh[k]; });
        var list = kindList();
        if (names.length) {
            list.push(['สร้างกลุ่มวิชา', names.slice(0, 3).join(', ') + (names.length > 3 ? ' และอีก ' + num(names.length - 3) + ' กลุ่ม' : '')]);
        }
        return { state: 'ask', icon: 'ask', title: 'นำเข้า ' + num(countOf('ready')) + ' วิชา?', text: 'ระบบจะบันทึกรายวิชาทันที และยกเลิกจากหน้านี้ไม่ได้', list: list.concat(leftList()), cancel: 'กลับไปตรวจ', ok: 'ยืนยันนำเข้า', action: runSave };
    }

    $('icSave').addEventListener('click', function () {
        if (!file || busy || saving) {
            return;
        }
        setAlert('');
        saveDialog.open(this, $('icSaveTitle'));
        saveState(askSave());
    });

    $('icSaveOk').addEventListener('click', function () {
        if (saveAction && !saving) {
            saveAction();
        }
    });

    function checkAgain() {
        saveState({ state: 'busy', title: 'กำลังตรวจรายวิชา…', text: 'ดูว่ารายวิชาถูกบันทึกไปแล้วหรือยัง' });
        recheck().then(function (res) {
            if (!res.ok) {
                saveState({ state: 'fail', title: 'ยังตรวจไม่ได้', text: res.error.message || 'ตรวจรายวิชาไม่สำเร็จ', cancel: 'ปิด', ok: 'ตรวจอีกครั้ง', action: checkAgain });
                return;
            }
            saveState(countOf('ready') ? askSave() : { state: 'ask', icon: 'skip', title: 'ไม่มีรายวิชาที่ต้องนำเข้าแล้ว', text: 'รายวิชาที่ขึ้นว่าซ้ำมีอยู่ในระบบแล้ว', ok: 'ดูรายวิชา', action: saveDialog.close });
        });
    }

    function runSave() {
        saving = true;
        saveState({ state: 'busy', title: 'กำลังนำเข้า ' + num(countOf('ready')) + ' วิชา…', text: 'กรุณาอย่าปิดหรือรีเฟรชหน้านี้' });
        send(false).then(function (res) {
            saving = false;
            if (!res.ok) {
                var unsure = !res.status || res.status >= 500;
                saveState({
                    state: 'fail',
                    title: unsure ? 'ไม่ได้รับผลการนำเข้า' : 'นำเข้าไม่สำเร็จ',
                    text: ((res.error && res.error.message) || 'ระบบไม่ตอบกลับ') + (unsure ? ' · ตรวจรายวิชาอีกครั้งก่อนนำเข้าซ้ำ' : ' · ข้อมูลที่แก้ไว้ยังอยู่ครบ'),
                    cancel: 'กลับไปตรวจ',
                    ok: unsure ? 'ตรวจรายวิชาอีกครั้ง' : 'ลองใหม่',
                    action: unsure ? checkAgain : runSave
                });
                return;
            }
            showDone(res.data);
        });
    }

    // ---------- เสร็จสิ้น ----------
    function showDone(data) {
        var before = {};
        rows.forEach(function (r) { before[r.row] = r; });
        rows = merge(data, true);
        rows.forEach(function (r) {
            var prev = before[r.row];
            if (r.state === 'done' && prev) {
                r.kind = prev.kind || 'new';
                r.group = prev.group ? prev.group.replace('(สร้างใหม่)', '(กลุ่มใหม่)') : r.group;
                r.msgs = r.kind === 'link' ? ['ชื่อและกลุ่มวิชาไม่เปลี่ยน'] : [];
            }
        });
        if (table) {
            table.touched = false;
        }
        filter = '';
        goStep(3);
        var done = countOf('done');
        var left = rows.length - done;
        var title = done ? 'นำเข้าเรียบร้อย ' + num(done) + ' วิชา' : 'ไม่มีรายวิชาที่นำเข้าได้';
        setVerdict(done ? 'ready' : 'skip', title, left ? 'ไม่ได้นำเข้า ' + num(left) + ' แถว · ดูเหตุผลได้ในตาราง' : table && table.removed.length ? 'บันทึกครบทุกแถวที่เหลือ · นำออกไว้ ' + num(table.removed.length) + ' แถว' : 'ทุกแถวในไฟล์ถูกบันทึกเข้าระบบแล้ว');
        $('icPillDone').hidden = !done;
        $('icStats').hidden = !left;
        $('icSaveHint').textContent = '';
        renderStats();
        renderRows();
        focusStep();
        saveState({
            state: done ? 'done' : 'ask',
            icon: done ? 'done' : 'skip',
            title: title,
            text: done ? 'รายวิชาพร้อมใช้งานแล้ว' : 'ดูเหตุผลของแต่ละแถวได้ในตาราง',
            list: done ? kindList().concat(leftList()) : [],
            ok: 'ดูรายละเอียด',
            action: saveDialog.close
        });
        loadGroups();
    }

    loadGroups();
})();
