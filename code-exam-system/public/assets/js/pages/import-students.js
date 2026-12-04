(function () {
    'use strict';

    var root = document.getElementById('importStudents');
    if (!window.Api || !root || !document.getElementById('isFile')) {
        return;
    }

    // ---------- ค่าคงที่ ----------
    var MAX_ROWS = 1000;
    var columns = JSON.parse(root.dataset.columns || '[]');
    var aliases = {
        student_code: ['student_code', 'รหัสนิสิต', 'รหัสนักศึกษา'],
        display_name: ['display_name', 'ชื่อ-นามสกุล', 'ชื่อ - นามสกุล', 'ชื่อนามสกุล', 'ชื่อ'],
        email: ['email', 'อีเมล', 'อีเมล์'],
        program_code: ['program_code', 'รหัสหลักสูตร', 'หลักสูตร'],
        version_no: ['version_no', 'ฉบับหลักสูตร', 'ฉบับที่'],
        admission_year: ['admission_year', 'ปีที่เข้าศึกษา', 'ปีเข้า'],
        year_level: ['year_level', 'ชั้นปี', 'ชั้นปีปัจจุบัน']
    };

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

    function setAlert(text) {
        var box = $('isError');
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
        if (text) {
            box.scrollIntoView({ block: 'nearest' });
        }
    }

    function norm(s) {
        return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    }

    function key(s) {
        return norm(s).toLowerCase().replace(/\s/g, '');
    }

    // ---------- หลักสูตรในระบบ ----------
    var versions = {};
    var programsReady = Api.get('/programs').then(function (res) {
        var list = res.ok ? res.data.programs || [] : [];
        return Promise.all(list.map(function (p) {
            return Api.get('/programs/' + encodeURIComponent(p.id_programs) + '/versions').then(function (v) {
                (v.ok ? v.data.versions || [] : []).forEach(function (ver) {
                    versions[key(p.code) + '#' + ver.version_no] = { id: ver.id_program_versions, label: p.code + ' ฉบับที่ ' + ver.version_no, status: ver.status, name: p.name };
                });
            });
        })).then(function () {
            var hint = $('isPrograms');
            var codes = list.filter(function (p) { return Number(p.versions_count) > 0; }).map(function (p) { return p.code; });
            hint.textContent = res.ok ? (codes.length ? 'รหัสหลักสูตรที่ใช้ได้: ' + codes.join(', ') : 'ยังไม่มีหลักสูตรที่มีฉบับหลักสูตร') : 'โหลดรายการหลักสูตรไม่สำเร็จ';
        });
    });

    // ---------- รหัสผ่านเริ่มต้น ----------
    function passMode() {
        return document.querySelector('input[name="isPassMode"]:checked').value;
    }

    Array.prototype.forEach.call(document.querySelectorAll('input[name="isPassMode"]'), function (r) {
        r.addEventListener('change', function () {
            $('isPassField').hidden = passMode() !== 'fixed';
            if (passMode() === 'fixed') {
                $('isPass').focus();
            }
        });
    });

    function checkPass() {
        var err = $('isPassError');
        var ok = passMode() !== 'fixed' || $('isPass').value.length >= 6;
        err.textContent = ok ? '' : 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร';
        err.hidden = ok;
        $('isPass').setAttribute('aria-invalid', ok ? 'false' : 'true');
        if (!ok) {
            $('isPass').focus();
        }
        return ok;
    }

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
                return tags(xml(sx), 'row').map(function (rowNode) {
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
                    return out;
                });
            });
        });
    }

    // ---------- เลือกไฟล์ ----------
    var drop = $('isDrop');
    $('isFile').addEventListener('change', function () {
        if (this.files.length) {
            readFile(this.files[0]);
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
        if (e.dataTransfer.files.length) {
            readFile(e.dataTransfer.files[0]);
        }
    });

    function readFile(file) {
        setAlert('');
        if (!checkPass()) {
            return;
        }
        var isXlsx = /\.xlsx$/i.test(file.name);
        if (!isXlsx && !/\.csv$/i.test(file.name)) {
            setAlert('รองรับเฉพาะไฟล์ .xlsx หรือ .csv (ถ้าเป็น .xls ให้บันทึกเป็น .xlsx ก่อน)');
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setAlert('ไฟล์ต้องมีขนาดไม่เกิน 5 MB');
            return;
        }
        $('isProgress').textContent = 'กำลังอ่าน ' + file.name + '…';
        drop.classList.add('is-busy');
        file.arrayBuffer().then(function (buf) {
            return isXlsx ? parseXlsx(buf) : parseCsv(decodeText(buf));
        }).then(function (rows) {
            return programsReady.then(function () { return rows; });
        }).then(function (rows) {
            drop.classList.remove('is-busy');
            $('isProgress').textContent = '';
            build(rows, file.name);
        }).catch(function () {
            drop.classList.remove('is-busy');
            $('isProgress').textContent = '';
            setAlert('อ่านไฟล์ไม่ได้ กรุณาตรวจว่าเป็นไฟล์ Excel (.xlsx) หรือ .csv ที่ถูกต้อง');
        });
    }

    // ---------- ตรวจข้อมูล ----------
    var items = [];

    function build(rows, fileName) {
        rows = rows.filter(function (r) { return r.some(function (c) { return norm(c) !== ''; }); });
        if (rows.length < 2) {
            setAlert('ไม่พบข้อมูลในไฟล์ แถวแรกต้องเป็นหัวคอลัมน์ และมีรายชื่อตั้งแต่แถวที่ 2');
            return;
        }
        var head = rows[0].map(key);
        var idx = {};
        var missing = [];
        columns.forEach(function (c) {
            var at = -1;
            aliases[c[0]].some(function (a) {
                at = head.indexOf(key(a));
                return at !== -1;
            });
            idx[c[0]] = at;
            if (at === -1 && c[2]) {
                missing.push(c[1]);
            }
        });
        if (missing.length) {
            setAlert('ไม่พบคอลัมน์: ' + missing.join(', ') + ' · ดูรูปแบบคอลัมน์ด้านขวา หรือดาวน์โหลดไฟล์ตัวอย่าง');
            return;
        }
        var body = rows.slice(1);
        if (body.length > MAX_ROWS) {
            setAlert('ไฟล์มี ' + body.length.toLocaleString('th-TH') + ' แถว นำเข้าได้ครั้งละไม่เกิน ' + MAX_ROWS.toLocaleString('th-TH') + ' แถว กรุณาแบ่งไฟล์');
            return;
        }
        var seenCode = {};
        var seenMail = {};
        items = body.map(function (r, i) {
            var get = function (k) { return idx[k] === -1 ? '' : norm(r[idx[k]]); };
            var it = {
                line: i + 2,
                code: get('student_code').replace(/\.0+$/, ''),
                name: get('display_name'),
                email: get('email').toLowerCase(),
                program: get('program_code'),
                version: get('version_no').replace(/\.0+$/, ''),
                year: get('admission_year').replace(/\.0+$/, ''),
                level: get('year_level').replace(/\.0+$/, '') || '1',
                errors: [],
                state: 'ready'
            };
            if (!/^\d{8}$/.test(it.code)) {
                it.errors.push('รหัสนิสิตต้องเป็นตัวเลข 8 หลัก');
            } else if (seenCode[it.code]) {
                it.errors.push('รหัสนิสิตซ้ำกับแถว ' + seenCode[it.code]);
            }
            if (!it.name || it.name.length > 100) {
                it.errors.push('ชื่อต้องมี 1–100 ตัวอักษร');
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(it.email)) {
                it.errors.push('อีเมลไม่ถูกต้อง');
            } else if (seenMail[it.email]) {
                it.errors.push('อีเมลซ้ำกับแถว ' + seenMail[it.email]);
            }
            it.pv = versions[key(it.program) + '#' + it.version] || null;
            if (!it.pv) {
                it.errors.push('ไม่พบหลักสูตร ' + (it.program || '—') + ' ฉบับที่ ' + (it.version || '—'));
            }
            if (!/^\d{4}$/.test(it.year) || +it.year < 2500) {
                it.errors.push('ปีที่เข้าศึกษาต้องเป็นปี พ.ศ. 4 หลัก');
            }
            if (!/^[1-8]$/.test(it.level)) {
                it.errors.push('ชั้นปีต้องเป็น 1–8');
            }
            seenCode[it.code] = seenCode[it.code] || it.line;
            seenMail[it.email] = seenMail[it.email] || it.line;
            if (it.errors.length) {
                it.state = 'bad';
            }
            return it;
        });
        serverCheck(fileName);
    }

    // ---------- ตรวจกับระบบ (dry run) ----------
    function toCsv(queue, fixed) {
        var esc = function (v) {
            v = String(v === null || v === undefined ? '' : v);
            return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
        };
        var lines = ['student_code,email,display_name,password,program_versions_id,admission_year,current_year_level'];
        queue.forEach(function (it) {
            lines.push([it.code, it.email, it.name, fixed || '', it.pv.id, it.year, it.level].map(esc).join(','));
        });
        return new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv' });
    }

    function bulk(queue, dryRun, fixed) {
        var fd = new FormData();
        fd.append('file', toCsv(queue, fixed), 'students.csv');
        if (dryRun) {
            fd.append('dry_run', '1');
        }
        return Api.upload('/api/import/students', fd, { quiet: true });
    }

    function applyServer(data) {
        var byCode = {};
        items.forEach(function (it) {
            if (it.state === 'ready') {
                byCode[it.code] = it;
            }
        });
        (data.skipped || []).forEach(function (x) {
            var it = byCode[x.student_code];
            if (it) {
                it.state = 'skip';
                it.errors = [x.reason];
            }
        });
        (data.errors || []).forEach(function (x) {
            var it = byCode[x.student_code];
            if (it) {
                it.state = 'bad';
                it.errors = x.reasons || [];
            }
        });
    }

    function serverCheck(fileName) {
        var queue = items.filter(function (it) { return it.state === 'ready'; });
        if (!queue.length) {
            showReview(fileName);
            return;
        }
        $('isProgress').textContent = 'กำลังตรวจกับข้อมูลในระบบ…';
        bulk(queue, true, null).then(function (res) {
            $('isProgress').textContent = '';
            if (!res.ok) {
                setAlert(res.error.message || 'ตรวจข้อมูลกับระบบไม่สำเร็จ');
                return;
            }
            applyServer(res.data);
            showReview(fileName);
        });
    }

    // ---------- ขั้นที่ 2 ----------
    function showReview(fileName) {
        $('isPick').hidden = true;
        $('isReview').hidden = false;
        $('isDone').hidden = true;
        $('isToList').hidden = true;
        $('isSave').hidden = false;
        $('isSave').disabled = false;
        $('isBack').disabled = false;
        $('isStep1').className = 'is-done';
        $('isStep2').className = 'is-current';
        var good = items.filter(function (it) { return it.state === 'ready'; }).length;
        var skip = items.filter(function (it) { return it.state === 'skip'; }).length;
        var bad = items.length - good - skip;
        $('isReviewSub').textContent = fileName + ' · ' + items.length.toLocaleString('th-TH') + ' คน · พร้อมนำเข้า ' + good.toLocaleString('th-TH') + (skip ? ' · มีบัญชีอยู่แล้ว ' + skip.toLocaleString('th-TH') + ' (ข้าม)' : '') + (bad ? ' · มีปัญหา ' + bad.toLocaleString('th-TH') + ' (จะไม่นำเข้า)' : '');
        $('isSave').textContent = 'นำเข้า ' + good.toLocaleString('th-TH') + ' คน';
        $('isSave').disabled = good === 0;
        $('isSaveHint').textContent = good ? 'รหัสผ่านเริ่มต้น: ' + (passMode() === 'fixed' ? 'รหัสที่กำหนด' : 'รหัสนิสิตของแต่ละคน') + ' · แนะนำให้นิสิตเปลี่ยนหลังเข้าสู่ระบบครั้งแรก' : 'แก้ไขไฟล์แล้วเลือกไฟล์ใหม่';
        renderRows();
        $('isReview').scrollIntoView({ block: 'start' });
    }

    var stateBadge = {
        ready: ['badge badge--draft', 'พร้อมนำเข้า'],
        bad: ['badge badge--closed', 'ข้อมูลไม่ถูกต้อง'],
        busy: ['badge badge--upcoming', 'กำลังนำเข้า…'],
        done: ['badge badge--active', 'นำเข้าแล้ว'],
        skip: ['badge badge--draft', 'มีบัญชีอยู่แล้ว · ข้าม'],
        fail: ['badge badge--closed', 'ไม่สำเร็จ']
    };

    function renderRows() {
        var body = $('isRows');
        body.textContent = '';
        items.forEach(function (it) {
            var tr = el('tr', it.state === 'bad' || it.state === 'fail' ? 'is-bad' : '');
            tr.appendChild(el('td', '', String(it.line)));
            tr.appendChild(el('td', 'code nowrap', it.code || '—'));
            var who = el('td');
            who.appendChild(el('b', 'block', it.name || '—'));
            who.appendChild(el('small', 'muted', it.email || ''));
            tr.appendChild(who);
            tr.appendChild(el('td', 'nowrap', it.pv ? it.pv.label : (it.program || '—') + ' / ' + (it.version || '—')));
            tr.appendChild(el('td', 'nowrap', (it.year || '—') + ' · ปี ' + (it.level || '—')));
            var st = el('td');
            st.id = 'isState' + it.line;
            tr.appendChild(st);
            body.appendChild(tr);
            paintState(it);
        });
    }

    function paintState(it) {
        var td = $('isState' + it.line);
        if (!td) {
            return;
        }
        td.textContent = '';
        var b = stateBadge[it.state];
        td.appendChild(el('span', b[0], b[1]));
        it.errors.forEach(function (m) { td.appendChild(el('small', 'block is-msg', m)); });
    }

    $('isBack').addEventListener('click', function () {
        $('isReview').hidden = true;
        $('isPick').hidden = false;
        $('isStep1').className = 'is-current';
        $('isStep2').className = '';
        items = [];
        $('isFile').focus();
    });

    // ---------- นำเข้า (ครั้งเดียวทั้งไฟล์) ----------
    $('isSave').addEventListener('click', function () {
        var queue = items.filter(function (it) { return it.state === 'ready'; });
        if (!queue.length || !checkPass()) {
            return;
        }
        setAlert('');
        var btn = this;
        btn.disabled = true;
        $('isBack').disabled = true;
        queue.forEach(function (it) {
            it.state = 'busy';
            paintState(it);
        });
        $('isSaveHint').textContent = 'กำลังนำเข้า ' + queue.length.toLocaleString('th-TH') + ' คน…';
        bulk(queue, false, passMode() === 'fixed' ? $('isPass').value : null).then(function (res) {
            if (!res.ok) {
                queue.forEach(function (it) {
                    it.state = 'ready';
                    paintState(it);
                });
                setAlert((res.error && res.error.message) || 'นำเข้าไม่สำเร็จ · ยังไม่มีบัญชีใดถูกสร้าง');
                btn.disabled = false;
                $('isBack').disabled = false;
                $('isSaveHint').textContent = 'ระบบนำเข้าแบบทั้งหมดหรือไม่มีเลย จึงลองใหม่ได้ทันที';
                return;
            }
            var done = {};
            (res.data.inserted || []).forEach(function (x) { done[x.student_code] = true; });
            queue.forEach(function (it) {
                it.state = done[it.code] ? 'done' : 'ready';
            });
            applyServer(res.data);
            queue.forEach(function (it) {
                if (it.state === 'ready') {
                    it.state = 'fail';
                    it.errors = ['ไม่ได้นำเข้า'];
                }
                paintState(it);
            });
            finish();
        });
    });

    function finish() {
        var n = function (s) { return items.filter(function (it) { return it.state === s; }).length; };
        var done = n('done');
        var parts = [];
        if (n('skip')) {
            parts.push('ข้าม ' + n('skip') + ' คน (มีบัญชีอยู่แล้ว)');
        }
        if (n('fail')) {
            parts.push('ไม่สำเร็จ ' + n('fail') + ' คน');
        }
        if (n('bad')) {
            parts.push('ข้อมูลไม่ถูกต้อง ' + n('bad') + ' คน');
        }
        var box = $('isDone');
        box.className = 'alert ' + (done ? 'alert--success' : 'alert--danger');
        box.querySelector('b').textContent = done ? 'นำเข้าเรียบร้อย ' + done.toLocaleString('th-TH') + ' คน' : 'ไม่มีรายชื่อที่นำเข้าได้';
        box.querySelector('span').textContent = parts.length ? ' · ' + parts.join(' · ') : '';
        box.hidden = false;
        box.focus();
        $('isSave').hidden = true;
        $('isBack').disabled = false;
        $('isToList').hidden = false;
        $('isSaveHint').textContent = parts.length ? 'แถวที่มีปัญหาแสดงเหตุผลในคอลัมน์ "ผล"' : '';
        if (done && window.UI && UI.toast) {
            UI.toast('นำเข้านิสิต ' + done + ' คนเรียบร้อย', 'success');
        }
    }

    // ---------- ไฟล์ตัวอย่าง ----------
    $('isTemplate').addEventListener('click', function () {
        var rows = [columns.map(function (c) { return c[1]; }), columns.map(function (c) { return c[3]; })];
        var csv = rows.map(function (r) {
            return r.map(function (c) { return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',');
        }).join('\r\n');
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
        a.download = 'แบบฟอร์มนำเข้านิสิต.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
})();
