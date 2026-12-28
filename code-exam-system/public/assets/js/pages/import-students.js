(function () {
    'use strict';

    var root = document.getElementById('importStudents');
    if (!window.Api || !root || !document.getElementById('isFile')) {
        return;
    }

    // ---------- ค่าคงที่ ----------
    var MAX_MB = Number(root.dataset.maxMb) || 10;
    var MAX_BYTES = MAX_MB * 1024 * 1024;
    var file = null;
    var unsaved = false;
    var rows = [];
    var versions = {};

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

    function thaiDay(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
        var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
        return m ? Number(m[3]) + ' ' + months[Number(m[2]) - 1] + ' ' + (Number(m[1]) + 543) : value;
    }

    function setAlert(text) {
        var box = $('isError');
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
        if (text) {
            box.scrollIntoView({ block: 'nearest' });
        }
    }

    // ---------- ฉบับหลักสูตรในระบบ ----------
    Api.get('/programs').then(function (res) {
        var list = res.ok ? res.data.programs || [] : [];
        return Promise.all(list.map(function (p) {
            return Api.get('/programs/' + encodeURIComponent(p.id_programs) + '/versions').then(function (v) {
                return (v.ok ? v.data.versions || [] : []).map(function (ver) {
                    return { id: ver.id_program_versions, label: (p.code || p.name) + ' ฉบับ ' + ver.version_no, name: p.name, status: ver.status };
                });
            });
        })).then(function (groups) {
            var all = [].concat.apply([], groups);
            var sel = $('isPv');
            var ul = $('isPvList');
            ul.textContent = '';
            if (!res.ok) {
                ul.appendChild(el('li', 'muted', 'โหลดรายการหลักสูตรไม่สำเร็จ'));
                return;
            }
            if (!all.length) {
                ul.appendChild(el('li', 'muted', 'ยังไม่มีฉบับหลักสูตรในระบบ'));
            }
            all.forEach(function (v) {
                versions[v.id] = v;
                var o = el('option', '', v.label + ' · ' + v.name + (v.status !== 'active' ? ' (ไม่ใช้งาน)' : ''));
                o.value = v.id;
                sel.appendChild(o);
                var li = el('li');
                li.appendChild(el('b', 'code', String(v.id)));
                li.appendChild(el('span', '', v.label + ' · ' + v.name));
                ul.appendChild(li);
            });
            var active = all.filter(function (v) { return v.status === 'active'; });
            if (active.length === 1) {
                sel.value = active[0].id;
            }
            renderPreview();
        });
    });

    $('isTemplate').href = Api.url('/api/import/students/template');

    // ---------- อ่าน CSV ----------
    function decodeText(buf) {
        try {
            return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, '');
        } catch (e) {
            return new TextDecoder('windows-874').decode(buf);
        }
    }

    function parseCsv(text) {
        var first = text.split(/\r?\n/)[0] || '';
        var sep = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : ',';
        var rows = [];
        var row = [];
        var cell = '';
        var quoted = false;
        for (var i = 0; i < text.length; i++) {
            var c = text[i];
            if (quoted) {
                if (c === '"' && text[i + 1] === '"') {
                    cell += '"';
                    i++;
                } else if (c === '"') {
                    quoted = false;
                } else {
                    cell += c;
                }
            } else if (c === '"') {
                quoted = true;
            } else if (c === sep) {
                row.push(cell);
                cell = '';
            } else if (c === '\n' || c === '\r') {
                if (c === '\r' && text[i + 1] === '\n') {
                    i++;
                }
                row.push(cell);
                rows.push(row);
                row = [];
                cell = '';
            } else {
                cell += c;
            }
        }
        if (cell !== '' || row.length) {
            row.push(cell);
            rows.push(row);
        }
        return rows;
    }

    // ---------- อ่าน XLSX ----------
    function unzip(buf) {
        var dv = new DataView(buf);
        var u8 = new Uint8Array(buf);
        var td = new TextDecoder();
        var e = u8.length - 22;
        while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) {
            e--;
        }
        if (e < 0) {
            throw new Error('zip');
        }
        var files = {};
        var off = dv.getUint32(e + 16, true);
        for (var i = 0, n = dv.getUint16(e + 10, true); i < n; i++) {
            var nl = dv.getUint16(off + 28, true);
            files[td.decode(u8.subarray(off + 46, off + 46 + nl))] = {
                method: dv.getUint16(off + 10, true),
                size: dv.getUint32(off + 20, true),
                local: dv.getUint32(off + 42, true)
            };
            off += 46 + nl + dv.getUint16(off + 30, true) + dv.getUint16(off + 32, true);
        }
        return function (name) {
            var f = files[name.replace(/^\//, '')];
            if (!f) {
                return Promise.resolve(null);
            }
            var start = f.local + 30 + dv.getUint16(f.local + 26, true) + dv.getUint16(f.local + 28, true);
            var data = u8.subarray(start, start + f.size);
            if (f.method === 0) {
                return Promise.resolve(td.decode(data));
            }
            return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
        };
    }

    function xml(text) {
        return new DOMParser().parseFromString(text || '<x/>', 'application/xml');
    }

    function tags(node, name) {
        return Array.prototype.slice.call(node.getElementsByTagNameNS('*', name));
    }

    function textOf(node) {
        return tags(node, 't').map(function (t) { return t.textContent; }).join('');
    }

    function colIndex(ref) {
        var letters = /^[A-Z]+/.exec(ref || '');
        var n = 0;
        (letters ? letters[0] : 'A').split('').forEach(function (ch) { n = n * 26 + ch.charCodeAt(0) - 64; });
        return n - 1;
    }

    function parseXlsx(buf) {
        var read = unzip(buf);
        return Promise.all([read('xl/workbook.xml'), read('xl/_rels/workbook.xml.rels'), read('xl/sharedStrings.xml')]).then(function (r) {
            var sheet = tags(xml(r[0]), 'sheet')[0];
            var rid = sheet ? sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') : null;
            var rel = tags(xml(r[1]), 'Relationship').filter(function (x) { return x.getAttribute('Id') === rid; })[0];
            var target = rel ? rel.getAttribute('Target') : 'worksheets/sheet1.xml';
            var path = target.charAt(0) === '/' ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
            var shared = tags(xml(r[2]), 'si').map(textOf);
            return read(path).then(function (sx) {
                if (!sx) {
                    throw new Error('sheet');
                }
                var lines = [];
                tags(xml(sx), 'row').forEach(function (rowNode) {
                    var out = [];
                    tags(rowNode, 'c').forEach(function (c) {
                        var t = c.getAttribute('t');
                        var v = tags(c, 'v')[0];
                        var val = t === 's' ? shared[+(v ? v.textContent : -1)] : t === 'inlineStr' ? textOf(c) : v ? v.textContent : '';
                        out[colIndex(c.getAttribute('r'))] = val == null ? '' : val;
                    });
                    for (var i = 0; i < out.length; i++) {
                        if (out[i] === undefined) {
                            out[i] = '';
                        }
                    }
                    var at = Number(rowNode.getAttribute('r')) || lines.length + 1;
                    while (lines.length < at - 1) {
                        lines.push([]);
                    }
                    lines.push(out);
                });
                return lines;
            });
        });
    }

    // ---------- ปรับหัวคอลัมน์และตัวเลขจาก Excel ----------
    var NUMERIC = ['student_code', 'program_versions_id', 'admission_year', 'current_year_level'];

    function normalize(rows) {
        if (!rows.length) {
            return rows;
        }
        var head = rows[0].map(function (h) { return String(h || '').replace(/^\uFEFF/, '').trim().toLowerCase(); });
        rows[0] = head;
        var numAt = NUMERIC.map(function (k) { return head.indexOf(k); }).filter(function (i) { return i !== -1; });
        var dateAt = head.indexOf('started_at');
        for (var i = 1; i < rows.length; i++) {
            var r = rows[i];
            numAt.forEach(function (k) {
                if (r[k] !== undefined) {
                    r[k] = String(r[k]).trim().replace(/\.0+$/, '');
                }
            });
            if (dateAt !== -1 && /^\d{5}(\.\d+)?$/.test(String(r[dateAt] || '').trim())) {
                r[dateAt] = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(r[dateAt])) * 86400000).toISOString().slice(0, 10);
            }
        }
        return rows;
    }

    function toCsvBlob(rows) {
        var esc = function (v) {
            v = String(v === undefined || v === null ? '' : v);
            return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
        };
        return new Blob(['﻿' + rows.map(function (r) { return r.map(esc).join(','); }).join('\r\n')], { type: 'text/csv' });
    }

    // ---------- เลือกไฟล์ ----------
    var drop = $('isDrop');
    $('isFile').addEventListener('change', function () {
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

    function defaultsOk() {
        var y = $('isYear').value.trim();
        if (y && (!/^\d{4}$/.test(y) || +y < 2500)) {
            setAlert('ปีที่เข้าศึกษาต้องเป็นปี พ.ศ. 4 หลัก ตั้งแต่ 2500');
            $('isYear').focus();
            return false;
        }
        return true;
    }

    function pick(f) {
        if (checking) {
            return;
        }
        setAlert('');
        if (!/\.(xlsx|csv)$/i.test(f.name)) {
            setAlert('รองรับเฉพาะไฟล์ .xlsx หรือ .csv');
            return;
        }
        if (f.size > MAX_BYTES) {
            setAlert('ไฟล์ต้องมีขนาดไม่เกิน ' + MAX_MB + ' MB');
            return;
        }
        checking = true;
        $('isProgress').textContent = 'กำลังอ่าน ' + f.name + '…';
        readTable(f).then(function (t) {
            return { table: t };
        }, function (err) {
            return { failed: true, lost: err && err.name === 'NotReadableError' };
        }).then(function (r) {
            checking = false;
            $('isProgress').textContent = '';
            if (r.lost) {
                setAlert('เปิดไฟล์นี้ไม่ได้ กรุณาปิดไฟล์ใน Excel แล้วเลือกอีกครั้ง');
                return;
            }
            var problem = r.table ? tableProblem(r.table) : '';
            if (problem) {
                setAlert(problem);
                return;
            }
            file = f;
            table = r.table || null;
            showAll = false;
            renderFile();
            $('isNext').focus({ preventScroll: true });
        });
    }

    // ---------- ข้อมูลในไฟล์ ----------
    var checking = false;
    var table = null;
    var sent = [];
    var showAll = false;
    var PREVIEW = 10;
    var ALIAS = { display_name: ['display_name', 'name'], current_year_level: ['current_year_level', 'year_level'], courses: ['courses', 'course_code'] };

    function columnOf(head, key) {
        return (ALIAS[key] || [key]).map(function (k) { return head.indexOf(k); }).filter(function (i) { return i !== -1; })[0];
    }

    function readTable(f) {
        var xlsx = /\.xlsx$/i.test(f.name);
        return f.arrayBuffer().then(function (buf) {
            return xlsx ? parseXlsx(buf) : parseCsv(decodeText(buf));
        }).then(function (raw) {
            var lines = normalize(raw);
            var head = lines[0] || [];
            var list = [];
            lines.slice(1).forEach(function (cells, i) {
                if (head.some(function (h, k) { return h && String(cells[k] || '').trim() !== ''; })) {
                    list.push({ no: i + 2, cells: cells });
                }
            });
            return { head: head, rows: list, removed: [], touched: false };
        });
    }

    function tableProblem(t) {
        var missing = ['student_code', 'email', 'display_name'].filter(function (k) { return columnOf(t.head, k) === undefined; });
        if (missing.length) {
            return 'ไฟล์นี้ไม่มีคอลัมน์ ' + missing.map(function (k) { return columnNames[k] + ' (' + k + ')'; }).join(', ') + ' · แถวแรกต้องเป็นชื่อคอลัมน์ตามแบบฟอร์ม';
        }
        return t.rows.length ? '' : 'ไม่พบรายชื่อในไฟล์ · ข้อมูลต้องเริ่มตั้งแต่แถวที่ 2';
    }

    function getCell(row, key) {
        var i = columnOf(table.head, key);
        return i === undefined ? '' : String(row.cells[i] === undefined || row.cells[i] === null ? '' : row.cells[i]).trim();
    }

    function setCell(row, key, value) {
        var i = columnOf(table.head, key);
        if (i === undefined) {
            if (value === '') {
                return;
            }
            i = table.head.push(key) - 1;
        }
        while (row.cells.length <= i) {
            row.cells.push('');
        }
        row.cells[i] = value;
    }

    // ---------- ไฟล์ที่เลือก ----------
    function sizeText(n) {
        return n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)).toLocaleString('th-TH') + ' KB' : (n / 1024 / 1024).toFixed(1) + ' MB';
    }

    function renderFile() {
        drop.hidden = !!file;
        $('isPicked').hidden = !file;
        if (file) {
            $('isPickedName').textContent = file.name;
            $('isPickedSize').textContent = (table ? 'พบ ' + num(table.rows.length) + ' คน · ' : '') + sizeText(file.size);
        }
        $('isNext').disabled = !file || (!!table && !table.rows.length);
        $('isSaveHint').textContent = file ? 'ขั้นถัดไประบบจะตรวจรายชื่อให้ก่อน ยังไม่บันทึก' : 'เลือกไฟล์รายชื่อก่อน จึงจะไปขั้นถัดไปได้';
        renderPreview();
    }

    function renderPreview() {
        $('isPreview').hidden = !file;
        if (!file) {
            return;
        }
        var body = $('isPreviewRows');
        body.textContent = '';
        $('isPreviewTable').hidden = !table;
        $('isPreviewNote').textContent = table ? '' : 'เบราว์เซอร์นี้แสดงรายชื่อในไฟล์ไม่ได้ กด "ถัดไป" เพื่อให้ระบบตรวจไฟล์';
        $('isPreviewMore').hidden = !table || table.rows.length <= PREVIEW;
        if (!table) {
            return;
        }
        table.rows.slice(0, showAll ? undefined : PREVIEW).forEach(function (row) {
            var tr = el('tr');
            tr.appendChild(el('td', 'center', String(row.no)));
            tr.appendChild(el('td', 'nowrap', getCell(row, 'student_code') || '—'));
            tr.appendChild(el('td', '', getCell(row, 'display_name') || '—'));
            tr.appendChild(el('td', '', getCell(row, 'email') || '—'));
            var pv = getCell(row, 'program_versions_id');
            tr.appendChild(el('td', pv ? 'nowrap' : 'nowrap muted', pv ? (versions[pv] ? versions[pv].label : 'รหัส ' + pv) : 'ค่าเริ่มต้น'));
            body.appendChild(tr);
        });
        $('isPreviewMore').textContent = showAll ? 'แสดงเฉพาะ ' + PREVIEW + ' คนแรก' : 'ดูทั้งหมด ' + num(table.rows.length) + ' คน';
    }

    $('isPreviewMore').addEventListener('click', function () {
        showAll = !showAll;
        renderPreview();
    });

    $('isChange').addEventListener('click', function () {
        (table && table.touched ? UI.confirm({
            title: 'เปลี่ยนไฟล์?',
            text: 'การแก้ไขที่ทำไว้ในหน้านี้จะหายไป',
            ok: 'เปลี่ยนไฟล์'
        }) : Promise.resolve(true)).then(function (ok) {
            if (ok) {
                $('isFile').click();
            }
        });
    });

    $('isNext').addEventListener('click', function () {
        setAlert('');
        if (!file || checking || !defaultsOk()) {
            return;
        }
        setChecking(true);
        check().then(function (res) {
            setChecking(false);
            if (!res.ok) {
                setAlert(res.error.message || 'ตรวจไฟล์ไม่สำเร็จ');
                return;
            }
            showReview();
        });
    });

    function setChecking(on) {
        checking = on;
        $('isNext').disabled = on;
        $('isChange').disabled = on;
        $('isNext').textContent = on ? 'กำลังตรวจ…' : 'ถัดไป: ตรวจข้อมูล';
    }

    // ---------- ส่งไฟล์ให้ระบบ ----------
    function check() {
        if (table && !table.rows.length) {
            rows = [];
            return Promise.resolve({ ok: true });
        }
        return send(true).then(function (res) {
            if (res.ok) {
                rows = merge(res.data, 'ready');
            }
            return res;
        });
    }

    function send(dryRun) {
        var fd = new FormData();
        if (table) {
            sent = table.rows.slice();
            fd.append('file', toCsvBlob([table.head].concat(sent.map(function (r) { return r.cells; }))), file.name.replace(/\.(xlsx|csv)$/i, '') + '.csv');
        } else {
            fd.append('file', file, file.name);
        }
        if ($('isPv').value) {
            fd.append('program_versions_id', $('isPv').value);
        }
        if ($('isYear').value.trim()) {
            fd.append('admission_year', $('isYear').value.trim());
        }
        if (dryRun) {
            fd.append('dry_run', '1');
        }
        return Api.upload('/api/import/students', fd, { quiet: true });
    }

    var columnNames = { student_code: 'รหัสนิสิต', email: 'อีเมล', display_name: 'ชื่อ-นามสกุล', password: 'รหัสผ่าน', program_versions_id: 'รหัสฉบับหลักสูตร', admission_year: 'ปีที่เข้าศึกษา', current_year_level: 'ชั้นปี', started_at: 'วันที่เริ่มเรียน' };

    function thaiReason(text) {
        return String(text).replace(/\b[a-z]+(?:_[a-z]+)*\b/g, function (w) { return columnNames.hasOwnProperty(w) ? columnNames[w] : w; });
    }

    function merge(data, okState) {
        var list = [];
        (okState === 'ready' ? data.preview_valid : data.inserted || []).forEach(function (r) {
            var courses = (r.courses || []).map(function (c) { return c.course_code + (c.section_no ? ' กลุ่ม ' + c.section_no : ''); }).join(', ');
            var msgs = [];
            if (courses && (!r.program_versions_id || !r.academic_terms_id)) {
                msgs.push('จะไม่ลงทะเบียนรายวิชา เพราะไม่ได้ระบุ' + (r.program_versions_id ? 'รหัสภาคการศึกษา' : 'หลักสูตร'));
            }
            if (r.course_sync && (r.course_sync.unmatched || []).length) {
                msgs.push('ไม่ได้ลงทะเบียน ' + r.course_sync.unmatched.map(function (c) { return c.course_code; }).join(', ') + ' เพราะไม่พบรายวิชาหรือกลุ่มเรียนในภาคนั้น');
            }
            list.push({ row: r.row_no, code: r.student_code, email: r.email, name: r.display_name, pv: r.program_versions_id, year: r.admission_year, level: r.current_year_level, started: r.started_at, temp: r.temp_password, courses: courses, state: okState, msgs: msgs });
        });
        (data.skipped || []).forEach(function (r) {
            list.push({ row: r.row_no, code: r.student_code, email: r.email, state: 'skip', msgs: [r.reason] });
        });
        (data.errors || []).forEach(function (r) {
            list.push({ row: r.row_no, code: r.student_code, email: r.email, state: 'bad', msgs: (r.reasons || []).map(thaiReason) });
        });
        list.forEach(function (r) {
            r.src = table ? sent[r.row - 2] : null;
            if (r.src) {
                r.row = r.src.no;
                r.name = r.name || getCell(r.src, 'display_name');
                r.edited = r.src.edited;
            }
        });
        var rank = okState === 'ready' ? { bad: 0, skip: 1, ready: 2 } : { done: 0, bad: 1, skip: 2 };
        list.sort(function (a, b) { return rank[a.state] - rank[b.state] || a.row - b.row; });
        return list;
    }

    // ---------- ขั้นตอน ----------
    var stepItems = Array.prototype.slice.call($('isSteps').querySelectorAll('.eb-steps__item'));
    var stateText = { current: 'กำลังทำ', done: 'เสร็จแล้ว', todo: 'ยังไม่ถึง' };

    function goStep(n, finished) {
        stepItems.forEach(function (item, i) {
            var no = i + 1;
            var state = no < n || (no === n && finished) ? 'done' : no === n ? 'current' : 'todo';
            item.dataset.state = state;
            item.querySelector('.eb-steps__num').textContent = state === 'done' ? '✓' : String(no);
            item.querySelector('.eb-steps__state').textContent = stateText[state];
            if (no === n) {
                item.setAttribute('aria-current', 'step');
            } else {
                item.removeAttribute('aria-current');
            }
        });
        $('isStepPill').textContent = 'ขั้นที่ ' + n + ' จาก ' + stepItems.length;
        $('isStepTitle').textContent = stepItems[n - 1].dataset.title;
        $('isStepDesc').textContent = stepItems[n - 1].dataset.desc;
        $('isPick').hidden = n !== 1;
        $('isReview').hidden = n === 1;
        $('isBack').hidden = n === 1;
        $('isNext').hidden = n !== 1;
        $('isPending').hidden = n !== 2;
        $('isDone').hidden = n !== 3;
        $('isActHead').hidden = n !== 2;
        $('isSave').hidden = n !== 2;
        $('isToList').hidden = n !== 3;
        $('isBack').textContent = n === 3 ? 'นำเข้าไฟล์อื่น' : 'ย้อนกลับ';
        if (n !== 3) {
            $('isPassBox').hidden = true;
        }
    }

    function focusStep() {
        $('isSteps').scrollIntoView({ block: 'start' });
        $('isStepNow').focus({ preventScroll: true });
    }

    // ---------- ตรวจข้อมูล ----------
    var badges = {
        ready: ['badge badge--active', 'พร้อมนำเข้า'],
        done: ['badge badge--active', 'นำเข้าแล้ว'],
        skip: ['badge badge--upcoming', 'ข้าม'],
        bad: ['badge badge--closed', 'ต้องแก้']
    };
    var filter = '';

    function countOf(state) {
        return rows.filter(function (r) { return r.state === state; }).length;
    }

    function iconOf(name, className) {
        var span = el('span', className);
        span.setAttribute('aria-hidden', 'true');
        span.appendChild($('isIcons').content.querySelector('[data-icon="' + name + '"]').firstElementChild.cloneNode(true));
        return span;
    }

    function renderVerdict(good, bad, skip) {
        var x = !rows.length ? ['skip', 'ไม่มีรายชื่อเหลืออยู่', 'กดคืนแถวที่นำออก หรือย้อนกลับไปเลือกไฟล์ใหม่']
            : bad && !good ? ['bad', 'ต้องแก้ ' + num(bad) + ' แถวก่อนนำเข้า', 'กดรูปดินสอท้ายแถวเพื่อแก้ไข แล้วระบบจะตรวจให้ใหม่ทันที']
            : bad ? ['bad', 'พร้อมนำเข้า ' + num(good) + ' คน · ต้องแก้ ' + num(bad) + ' แถว', 'แก้แถวที่ผิดก่อน หรือนำเข้าเฉพาะแถวที่พร้อมก็ได้']
            : !good ? ['skip', 'ไม่มีนิสิตใหม่ให้นำเข้า', 'ทั้ง ' + num(skip) + ' แถวซ้ำกับในระบบหรือซ้ำกันในไฟล์ · ถ้าเลือกผิดไฟล์ ให้ย้อนกลับไปเปลี่ยนไฟล์']
            : ['ready', 'พร้อมนำเข้า ' + num(good) + ' คน', skip ? 'อีก ' + num(skip) + ' แถวซ้ำกับในระบบหรือซ้ำกันในไฟล์ ระบบจะข้ามให้' : 'ข้อมูลครบทุกแถว กดนำเข้าได้เลย'];
        $('isPending').dataset.tone = x[0];
        $('isVerdictIcon').textContent = '';
        $('isVerdictIcon').appendChild(iconOf(x[0], ''));
        $('isVerdict').textContent = x[1];
        $('isVerdictHint').textContent = x[2];
    }

    function renderStats(okState) {
        var box = $('isStats');
        box.textContent = '';
        [['', 'ทั้งหมด', rows.length], [okState, badges[okState][1], countOf(okState)], ['bad', 'ต้องแก้', countOf('bad')], ['skip', okState === 'done' ? 'ซ้ำ ข้ามแล้ว' : 'ซ้ำ จะข้าม', countOf('skip')]].forEach(function (s) {
            var b = el('button', 'si-stat si-stat--' + (s[0] || 'all'));
            b.type = 'button';
            b.dataset.filter = s[0];
            b.setAttribute('aria-pressed', String(filter === s[0]));
            b.disabled = s[0] !== '' && s[2] === 0;
            b.appendChild(iconOf(s[0] || 'all', 'si-stat__icon'));
            var text = el('span', 'si-stat__text');
            text.appendChild(el('b', '', num(s[2])));
            text.appendChild(el('span', '', s[1]));
            b.appendChild(text);
            b.classList.toggle('is-zero', s[2] === 0);
            box.appendChild(b);
        });
    }

    $('isStats').addEventListener('click', function (e) {
        var b = e.target.closest('[data-filter]');
        if (!b) {
            return;
        }
        filter = b.dataset.filter;
        this.querySelectorAll('[data-filter]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderRows();
    });

    function showReview() {
        filter = '';
        goStep(2);
        $('isBack').disabled = false;
        refreshReview();
        focusStep();
    }

    function refreshReview() {
        var good = countOf('ready');
        var bad = countOf('bad');
        if (filter && !countOf(filter)) {
            filter = '';
        }
        $('isFileName').textContent = file.name;
        $('isRestore').hidden = !table || !table.removed.length;
        $('isRestore').textContent = 'คืนแถวที่นำออก (' + (table ? num(table.removed.length) : 0) + ')';
        $('isSave').textContent = 'นำเข้า ' + num(good) + ' คน';
        $('isSave').disabled = good === 0;
        $('isSaveHint').textContent = !good ? 'ยังไม่มีแถวที่พร้อมนำเข้า'
            : bad ? 'ถ้านำเข้าตอนนี้ แถวที่ต้องแก้ ' + num(bad) + ' แถวจะถูกข้าม' : 'บันทึกเฉพาะแถวที่พร้อมนำเข้า';
        renderVerdict(good, bad, countOf('skip'));
        renderStats('ready');
        renderRows();
    }

    function rowActions(r) {
        var td = el('td', 'qb-actions');
        if (!r.src) {
            return td;
        }
        [['edit', 'แก้ไข', 'isPencil'], ['remove', 'นำออก', 'isTrash']].forEach(function (a) {
            var b = el('button', 'qb-act');
            b.type = 'button';
            b.title = a[1];
            b.dataset[a[0]] = r.row;
            b.setAttribute('aria-label', a[1] + 'แถวที่ ' + r.row + ' ' + (r.name || r.code || ''));
            b.appendChild($(a[2]).content.cloneNode(true));
            td.appendChild(b);
        });
        return td;
    }

    function renderRows() {
        var body = $('isRows');
        body.textContent = '';
        if (!rows.length) {
            var tr0 = el('tr');
            var td0 = el('td', 'muted center', 'ไม่มีรายชื่อเหลืออยู่');
            td0.colSpan = 7;
            tr0.appendChild(td0);
            body.appendChild(tr0);
            return;
        }
        rows.filter(function (r) { return !filter || r.state === filter; }).forEach(function (r) {
            var tr = el('tr', r.state === 'bad' ? 'is-bad' : '');
            tr.appendChild(el('td', 'center', String(r.row)));
            var who = el('td');
            who.appendChild(el('b', 'block', r.name || '—'));
            who.appendChild(el('small', 'muted', r.email || 'ไม่มีอีเมล'));
            tr.appendChild(who);
            var code = el('td', 'nowrap');
            code.appendChild(r.code ? el('span', 'cat-code', r.code) : document.createTextNode('—'));
            tr.appendChild(code);
            var v = versions[r.pv];
            tr.appendChild(el('td', 'nowrap', r.pv ? (v ? v.label : 'รหัส ' + r.pv) : (r.state === 'ready' || r.state === 'done' ? 'ไม่ลงหลักสูตร' : '—')));
            var study = el('td', 'nowrap', r.pv && r.year ? r.year + ' · ปี ' + (r.level || 1) : '—');
            if (r.pv && r.started) {
                study.appendChild(el('small', 'block muted', 'เริ่ม ' + thaiDay(r.started)));
            }
            tr.appendChild(study);
            var st = el('td');
            st.appendChild(el('span', badges[r.state][0], badges[r.state][1]));
            if (r.temp) {
                var pw = el('small', 'block is-temp', 'รหัสผ่านชั่วคราว ');
                pw.appendChild(el('b', 'code', r.temp));
                st.appendChild(pw);
            }
            if (r.courses) {
                st.appendChild(el('small', 'block muted', 'รายวิชา ' + r.courses));
            }
            r.msgs.forEach(function (m) { st.appendChild(el('small', r.state === 'skip' ? 'block muted' : 'block is-msg', m)); });
            if (r.edited) {
                st.appendChild(el('small', 'block muted', 'แก้ไขในหน้านี้แล้ว'));
            }
            tr.appendChild(st);
            if (!$('isActHead').hidden) {
                tr.appendChild(rowActions(r));
            }
            body.appendChild(tr);
        });
    }

    // ---------- แก้ไขแถว ----------
    var editDialog = UI.modal($('isEditModal'));
    var editing = null;
    var fields = { ieCode: 'student_code', ieName: 'display_name', ieEmail: 'email', iePassword: 'password', iePv: 'program_versions_id', ieYear: 'admission_year', ieLevel: 'current_year_level', ieStarted: 'started_at', ieTerm: 'academic_terms_id', ieCourses: 'courses' };

    function showReasons(r) {
        var box = $('isEditError');
        var ul = $('isEditReasons');
        ul.textContent = '';
        (r ? r.msgs : []).forEach(function (m) { ul.appendChild(el('li', '', m)); });
        box.hidden = !ul.children.length;
    }

    function openEdit(r, trigger) {
        editing = r.src;
        $('isEditTitle').textContent = 'แก้ไขแถวที่ ' + r.row;
        var pv = $('iePv');
        pv.textContent = '';
        var def = versions[$('isPv').value];
        [['', 'ใช้ค่าเริ่มต้น (' + (def ? def.label : 'ไม่ลงทะเบียนหลักสูตร') + ')']].concat(Object.keys(versions).map(function (id) { return [id, versions[id].label + ' · ' + versions[id].name]; })).forEach(function (x) {
            var o = el('option', '', x[1]);
            o.value = x[0];
            pv.appendChild(o);
        });
        var raw = getCell(editing, 'program_versions_id');
        if (raw && !versions[raw]) {
            var bad = el('option', '', 'รหัส ' + raw + ' (ไม่พบในระบบ)');
            bad.value = raw;
            pv.appendChild(bad);
        }
        Object.keys(fields).forEach(function (id) { $(id).value = getCell(editing, fields[id]); });
        showReasons(r);
        editDialog.open(trigger, $('ieCode'));
    }

    function editBusy(on) {
        var btn = $('isEditSave');
        btn.disabled = on;
        btn.textContent = on ? 'กำลังตรวจ…' : 'บันทึกและตรวจอีกครั้ง';
        if (on) {
            btn.setAttribute('aria-busy', 'true');
        } else {
            btn.removeAttribute('aria-busy');
        }
    }

    $('isEditForm').addEventListener('submit', function (e) {
        e.preventDefault();
        if (rechecking) {
            return;
        }
        var row = editing;
        var before = { cells: row.cells.slice(), head: table.head.slice(), edited: row.edited, touched: table.touched };
        Object.keys(fields).forEach(function (id) { setCell(row, fields[id], $(id).value.trim()); });
        row.edited = true;
        table.touched = true;
        editBusy(true);
        recheck().then(function (res) {
            editBusy(false);
            if (!res.ok) {
                row.cells = before.cells;
                row.edited = before.edited;
                table.head = before.head;
                table.touched = before.touched;
                showReasons({ msgs: ['ยังไม่ได้แก้ไข · ' + (res.error.message || 'ตรวจข้อมูลไม่สำเร็จ')] });
                return;
            }
            var now = rows.filter(function (r) { return r.src === row; })[0];
            if (now && now.state !== 'ready') {
                showReasons(now);
                $('isEditError').scrollIntoView({ block: 'nearest' });
                return;
            }
            editDialog.close();
            var again = $('isRows').querySelector('[data-edit="' + row.no + '"]');
            (again || $('isStepNow')).focus({ preventScroll: true });
            UI.toast('แก้ไขแถวที่ ' + row.no + ' แล้ว พร้อมนำเข้า');
        });
    });

    // ---------- นำแถวออก ----------
    $('isRows').addEventListener('click', function (e) {
        var b = e.target.closest('[data-edit], [data-remove]');
        if (!b || rechecking) {
            return;
        }
        var r = rows.filter(function (x) { return String(x.row) === (b.dataset.edit || b.dataset.remove); })[0];
        if (b.dataset.edit) {
            openEdit(r, b);
            return;
        }
        changeRows(function () {
            table.rows = table.rows.filter(function (x) { return x !== r.src; });
            table.removed = table.removed.concat([r.src]);
        }, 'นำแถวที่ ' + r.row + ' ออกแล้ว');
    });

    $('isRestore').addEventListener('click', function () {
        if (rechecking) {
            return;
        }
        changeRows(function () {
            table.rows = table.rows.concat(table.removed).sort(function (a, b) { return a.no - b.no; });
            table.removed = [];
        }, 'คืนแถวที่นำออกแล้ว');
    });

    function changeRows(change, done) {
        var before = { rows: table.rows, removed: table.removed, touched: table.touched };
        change();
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
            $('isStepNow').focus({ preventScroll: true });
            UI.toast(done);
        });
    }

    var rechecking = false;

    function recheck() {
        rechecking = true;
        $('isSave').disabled = true;
        $('isBack').disabled = true;
        $('isRows').setAttribute('aria-busy', 'true');
        return check().then(function (res) {
            rechecking = false;
            $('isBack').disabled = false;
            $('isRows').removeAttribute('aria-busy');
            refreshReview();
            return res;
        });
    }

    // ---------- รหัสผ่านชั่วคราว ----------
    function tempRows() {
        return rows.filter(function (r) { return r.temp; });
    }

    $('isPasswords').addEventListener('click', function () {
        var esc = function (v) {
            v = String(v || '');
            return '"' + (/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""') + '"';
        };
        var csv = '\uFEFF' + [['รหัสนิสิต', 'ชื่อ-นามสกุล', 'อีเมล', 'รหัสผ่านชั่วคราว'].map(esc).join(',')].concat(tempRows().map(function (r) {
            return [esc(r.code), esc(r.name), esc(r.email), '"=""' + r.temp + '"""'].join(',');
        })).join('\r\n');
        var a = el('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        a.download = 'student-temp-passwords-' + Api.localDay() + '.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        unsaved = false;
        $('isPassBox').classList.add('is-saved');
        $('isPasswordsText').textContent = 'ดาวน์โหลดอีกครั้ง';
        UI.toast('ดาวน์โหลดรหัสผ่านชั่วคราวแล้ว');
    });

    window.addEventListener('beforeunload', function (e) {
        if (unsaved || (table && table.touched)) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    $('isBack').addEventListener('click', function () {
        if (!$('isSave').hidden) {
            setAlert('');
            goStep(1);
            renderFile();
            focusStep();
            return;
        }
        (unsaved ? UI.confirm({
            title: 'ยังไม่ได้ดาวน์โหลดรหัสผ่านชั่วคราว',
            text: 'รหัสผ่านแสดงครั้งเดียว ถ้าออกจากหน้านี้จะเปิดดูอีกไม่ได้',
            ok: 'ออกโดยไม่ดาวน์โหลด'
        }) : Promise.resolve(true)).then(function (ok) {
            if (ok) {
                reset();
            }
        });
    });

    function reset() {
        unsaved = false;
        rows = [];
        file = null;
        table = null;
        setAlert('');
        goStep(1);
        renderFile();
        focusStep();
    }

    // ---------- นำเข้า ----------
    $('isSave').addEventListener('click', function () {
        if (!file || rechecking) {
            return;
        }
        var btn = this;
        $('isRows').querySelectorAll('button').forEach(function (b) { b.disabled = true; });
        $('isRestore').disabled = true;
        setAlert('');
        btn.disabled = true;
        $('isBack').disabled = true;
        $('isSaveHint').textContent = 'กำลังนำเข้า…';
        send(false).then(function (res) {
            $('isBack').disabled = false;
            $('isRestore').disabled = false;
            if (!res.ok) {
                btn.disabled = false;
                $('isRows').querySelectorAll('button').forEach(function (b) { b.disabled = false; });
                setAlert((res.error && res.error.message) || 'นำเข้าไม่สำเร็จ · ยังไม่มีบัญชีใดถูกสร้าง');
                $('isSaveHint').textContent = 'ลองใหม่ได้ทันที';
                return;
            }
            var before = {};
            rows.forEach(function (r) { before[r.row] = r; });
            rows = merge(res.data, 'done').map(function (r) {
                var prev = before[r.row];
                if (prev && r.state === 'done') {
                    r.pv = prev.pv;
                    r.year = prev.year;
                    r.level = prev.level;
                    r.started = prev.started;
                    r.courses = prev.courses;
                    r.msgs = prev.msgs.map(function (m) { return m.replace(/^จะไม่/, 'ไม่ได้'); }).concat(r.msgs);
                }
                return r;
            });
            if (table) {
                table.touched = false;
            }
            showDone();
        });
    });

    // ---------- เสร็จสิ้น ----------
    function showDone() {
        var done = countOf('done');
        var left = rows.length - done;
        var temps = tempRows().length;
        filter = '';
        goStep(3, true);
        $('isDone').classList.toggle('is-empty', !done);
        $('isDoneIcon').textContent = done ? '✓' : '!';
        $('isDoneTitle').textContent = done ? 'นำเข้าเรียบร้อย ' + num(done) + ' คน' : 'ไม่มีรายชื่อที่นำเข้าได้';
        $('isDoneText').textContent = left ? 'ไม่ได้นำเข้า ' + num(left) + ' แถว · ดูเหตุผลได้ในตาราง' : table && table.removed.length ? 'บันทึกครบทุกแถวที่เหลือ · นำออกไว้ ' + num(table.removed.length) + ' แถว' : 'ทุกแถวในไฟล์ถูกบันทึกเข้าระบบแล้ว';
        unsaved = temps > 0;
        $('isPassBox').hidden = !temps;
        $('isPassBox').classList.remove('is-saved');
        $('isPassTitle').textContent = 'รหัสผ่านชั่วคราว ' + num(temps) + ' คน · ดาวน์โหลดเก็บไว้แจ้งนิสิต';
        $('isPasswordsText').textContent = 'ดาวน์โหลดรหัสผ่าน';
        $('isSaveHint').textContent = '';
        renderStats('done');
        renderRows();
        focusStep();
    }
})();
