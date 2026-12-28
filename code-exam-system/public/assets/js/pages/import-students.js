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
    var upload = null;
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
        for (var i = 1; i < rows.length; i++) {
            var r = rows[i];
            numAt.forEach(function (k) {
                if (r[k] !== undefined) {
                    r[k] = String(r[k]).trim().replace(/\.0+$/, '');
                }
            });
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

    function prepare(f) {
        var xlsx = /\.xlsx$/i.test(f.name);
        return f.arrayBuffer().then(function (buf) {
            return xlsx ? parseXlsx(buf) : parseCsv(decodeText(buf));
        }).then(function (rows) {
            return toCsvBlob(normalize(rows));
        });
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
        setAlert('');
        if (!/\.(xlsx|csv)$/i.test(f.name)) {
            setAlert('รองรับเฉพาะไฟล์ .xlsx หรือ .csv');
            return;
        }
        if (f.size > MAX_BYTES) {
            setAlert('ไฟล์ต้องมีขนาดไม่เกิน ' + MAX_MB + ' MB');
            return;
        }
        if (!defaultsOk()) {
            return;
        }
        file = f;
        $('isProgress').textContent = 'กำลังตรวจ ' + f.name + ' กับข้อมูลในระบบ…';
        drop.classList.add('is-busy');
        prepare(f).catch(function () {
            return f;
        }).then(function (blob) {
            upload = blob;
            return send(true);
        }).then(function (res) {
            drop.classList.remove('is-busy');
            $('isProgress').textContent = '';
            if (!res.ok) {
                setAlert(res.error.message || 'ตรวจไฟล์ไม่สำเร็จ');
                return;
            }
            rows = merge(res.data, 'ready');
            showReview();
        });
    }

    // ---------- ส่งไฟล์ให้ระบบ ----------
    function send(dryRun) {
        var fd = new FormData();
        fd.append('file', upload || file, file.name.replace(/\.xlsx$/i, '') + (upload && upload !== file ? '.csv' : ''));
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
        list.sort(function (a, b) { return a.row - b.row; });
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
        $('isActions').hidden = n === 1;
        $('isPending').hidden = n !== 2;
        $('isDone').hidden = n !== 3;
        $('isSave').hidden = n !== 2;
        $('isToList').hidden = n !== 3;
        $('isBack').textContent = n === 3 ? 'นำเข้าไฟล์อื่น' : 'เลือกไฟล์ใหม่';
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

    function renderStats(okState) {
        var box = $('isStats');
        box.textContent = '';
        [['', 'ทั้งหมด', rows.length], [okState, badges[okState][1], countOf(okState)], ['bad', 'ต้องแก้', countOf('bad')], ['skip', 'ข้าม (ซ้ำ)', countOf('skip')]].forEach(function (s) {
            var b = el('button', 'si-stat si-stat--' + (s[0] || 'all'));
            b.type = 'button';
            b.dataset.filter = s[0];
            b.setAttribute('aria-pressed', String(filter === s[0]));
            b.disabled = s[0] !== '' && s[2] === 0;
            b.appendChild(el('b', '', num(s[2])));
            b.appendChild(el('span', '', s[1]));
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
        var good = countOf('ready');
        var bad = countOf('bad');
        filter = '';
        goStep(2);
        $('isBack').disabled = false;
        $('isFileName').textContent = file.name;
        $('isSave').textContent = 'นำเข้า ' + num(good) + ' คน';
        $('isSave').disabled = good === 0;
        $('isSaveHint').textContent = good
            ? 'บันทึกเฉพาะแถวที่พร้อมนำเข้า' + (bad ? ' · แถวที่ต้องแก้จะไม่ถูกนำเข้า' : '')
            : 'ไม่มีแถวที่พร้อมนำเข้า · แก้ไฟล์แล้วเลือกใหม่';
        renderStats('ready');
        renderRows();
        focusStep();
    }

    function renderRows() {
        var body = $('isRows');
        body.textContent = '';
        if (!rows.length) {
            var tr0 = el('tr');
            var td0 = el('td', 'muted center', 'ไม่พบรายชื่อในไฟล์ · แถวแรกต้องเป็นหัวคอลัมน์ และมีข้อมูลตั้งแต่แถวที่ 2');
            td0.colSpan = 6;
            tr0.appendChild(td0);
            body.appendChild(tr0);
            return;
        }
        rows.filter(function (r) { return !filter || r.state === filter; }).forEach(function (r) {
            var tr = el('tr', r.state === 'bad' ? 'is-bad' : '');
            tr.appendChild(el('td', 'center', String(r.row)));
            var who = el('td');
            who.appendChild(el('b', 'block', r.name || r.email || '—'));
            if (r.name) {
                who.appendChild(el('small', 'muted', r.email || ''));
            }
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
            r.msgs.forEach(function (m) { st.appendChild(el('small', 'block is-msg', m)); });
            tr.appendChild(st);
            body.appendChild(tr);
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
        if (unsaved) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    $('isBack').addEventListener('click', function () {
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
        upload = null;
        setAlert('');
        goStep(1);
        focusStep();
    }

    // ---------- นำเข้า ----------
    $('isSave').addEventListener('click', function () {
        if (!file) {
            return;
        }
        var btn = this;
        setAlert('');
        btn.disabled = true;
        $('isBack').disabled = true;
        $('isSaveHint').textContent = 'กำลังนำเข้า…';
        send(false).then(function (res) {
            $('isBack').disabled = false;
            if (!res.ok) {
                btn.disabled = false;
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
        $('isDoneText').textContent = left ? 'ไม่ได้นำเข้า ' + num(left) + ' แถว · ดูเหตุผลได้ในตาราง' : 'ทุกแถวในไฟล์ถูกบันทึกเข้าระบบแล้ว';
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
