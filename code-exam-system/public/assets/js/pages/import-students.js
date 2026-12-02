(function () {
    'use strict';

    var root = document.getElementById('importStudents');
    if (!window.Api || !window.VueKit || !root || !document.getElementById('isApp')) {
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
    var stateBadge = {
        ready: ['badge badge--draft', 'พร้อมนำเข้า'],
        bad: ['badge badge--closed', 'ข้อมูลไม่ถูกต้อง'],
        busy: ['badge badge--upcoming', 'กำลังนำเข้า…'],
        done: ['badge badge--active', 'นำเข้าแล้ว'],
        skip: ['badge badge--draft', 'มีบัญชีอยู่แล้ว · ข้าม'],
        fail: ['badge badge--closed', 'ไม่สำเร็จ'],
        partial: ['badge badge--upcoming', 'สร้างบัญชีแล้ว · ยังไม่ลงหลักสูตร']
    };

    // ---------- ตัวช่วย ----------
    function norm(s) {
        return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    }

    function key(s) {
        return norm(s).toLowerCase().replace(/\s/g, '');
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

    // ---------- ตรวจข้อมูล ----------
    function buildItems(rows, versions) {
        rows = rows.filter(function (r) { return r.some(function (c) { return norm(c) !== ''; }); });
        if (rows.length < 2) {
            return { error: 'ไม่พบข้อมูลในไฟล์ แถวแรกต้องเป็นหัวคอลัมน์ และมีรายชื่อตั้งแต่แถวที่ 2' };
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
            return { error: 'ไม่พบคอลัมน์: ' + missing.join(', ') + ' · ดูรูปแบบคอลัมน์ด้านขวา หรือดาวน์โหลดไฟล์ตัวอย่าง' };
        }
        var body = rows.slice(1);
        if (body.length > MAX_ROWS) {
            return { error: 'ไฟล์มี ' + body.length.toLocaleString('th-TH') + ' แถว นำเข้าได้ครั้งละไม่เกิน ' + MAX_ROWS.toLocaleString('th-TH') + ' แถว กรุณาแบ่งไฟล์' };
        }
        var seenCode = {};
        var seenMail = {};
        return {
            items: body.map(function (r, i) {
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
            })
        };
    }

    // ---------- หลักสูตรและบทบาท ----------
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
            var codes = list.filter(function (p) { return Number(p.versions_count) > 0; }).map(function (p) { return p.code; });
            return res.ok ? (codes.length ? 'รหัสหลักสูตรที่ใช้ได้: ' + codes.join(', ') : 'ยังไม่มีหลักสูตรที่มีฉบับหลักสูตร') : 'โหลดรายการหลักสูตรไม่สำเร็จ';
        });
    });

    var studentRoleId = Api.get('/api/admin/roles').then(function (res) {
        var r = (res.ok ? res.data.roles || [] : []).filter(function (x) { return x.name === 'student'; })[0];
        return r ? r.id_roles : null;
    });

    function importOne(it, roleId, fixed) {
        it.state = 'busy';
        return Api.post('/api/admin/users', {
            email: it.email,
            display_name: it.name,
            password: fixed || it.code,
            student_code: it.code,
            role_ids: [roleId],
            active: true
        }, { quiet: true }).then(function (res) {
            if (!res.ok) {
                var dup = res.error && res.error.code === 'DUPLICATE_USER';
                it.state = dup ? 'skip' : 'fail';
                if (!dup) {
                    it.errors = [res.error ? res.error.message : 'สร้างบัญชีไม่สำเร็จ'];
                }
                return null;
            }
            var user = res.data.user || {};
            return Api.post('/api/admin/students/' + encodeURIComponent(user.id_users) + '/enrollments', {
                program_versions_id: it.pv.id,
                admission_year: +it.year,
                current_year_level: +it.level,
                status: 'studying'
            }, { quiet: true }).then(function (en) {
                it.state = en.ok ? 'done' : 'partial';
                if (!en.ok) {
                    it.errors = [(en.error ? en.error.message : 'ลงทะเบียนหลักสูตรไม่สำเร็จ') + ' · ลงทะเบียนต่อได้ที่หน้าจัดการนิสิต'];
                }
            });
        });
    }

    // ---------- นำเข้านิสิต (Vue) ----------
    VueKit.mount('#isApp', {
        name: 'import-students',
        data: function () {
            return {
                columns: columns,
                stateBadge: stateBadge,
                step: 1,
                error: '',
                passMode: 'code',
                pass: '',
                passError: '',
                reading: false,
                progress: '',
                programsHint: 'กำลังโหลดรหัสหลักสูตร…',
                fileName: '',
                items: [],
                saving: false,
                saveHint: '',
                reviewSub: '',
                done: null
            };
        },
        computed: {
            goodCount: function () {
                return this.items.filter(function (it) { return it.state === 'ready'; }).length;
            }
        },
        methods: {
            showError: function (text) {
                var self = this;
                this.error = text;
                if (text) {
                    this.$nextTick(function () {
                        if (self.$refs.error) {
                            self.$refs.error.scrollIntoView({ block: 'nearest' });
                        }
                    });
                }
            },
            focusPass: function () {
                var self = this;
                this.$nextTick(function () {
                    if (self.$refs.pass) {
                        self.$refs.pass.focus();
                    }
                });
            },
            checkPass: function () {
                var ok = this.passMode !== 'fixed' || this.pass.length >= 6;
                this.passError = ok ? '' : 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร';
                if (!ok) {
                    this.focusPass();
                }
                return ok;
            },

            // ---------- เลือกไฟล์ ----------
            readFile: function (file) {
                var self = this;
                this.showError('');
                if (!this.checkPass()) {
                    return;
                }
                var isXlsx = /\.xlsx$/i.test(file.name);
                if (!isXlsx && !/\.csv$/i.test(file.name)) {
                    this.showError('รองรับเฉพาะไฟล์ .xlsx หรือ .csv (ถ้าเป็น .xls ให้บันทึกเป็น .xlsx ก่อน)');
                    return;
                }
                if (file.size > 5 * 1024 * 1024) {
                    this.showError('ไฟล์ต้องมีขนาดไม่เกิน 5 MB');
                    return;
                }
                this.progress = 'กำลังอ่าน ' + file.name + '…';
                this.reading = true;
                file.arrayBuffer().then(function (buf) {
                    return isXlsx ? parseXlsx(buf) : parseCsv(decodeText(buf));
                }).then(function (rows) {
                    return programsReady.then(function () { return rows; });
                }).then(function (rows) {
                    self.reading = false;
                    self.progress = '';
                    var built = buildItems(rows, versions);
                    if (built.error) {
                        self.showError(built.error);
                        return;
                    }
                    self.items = built.items;
                    self.fileName = file.name;
                    var good = self.goodCount;
                    var bad = built.items.length - good;
                    self.reviewSub = file.name + ' · ' + built.items.length.toLocaleString('th-TH') + ' คน · พร้อมนำเข้า ' + good.toLocaleString('th-TH') + (bad ? ' · มีปัญหา ' + bad.toLocaleString('th-TH') + ' (จะไม่นำเข้า)' : '');
                    self.done = null;
                    self.step = 2;
                    self.saveHint = self.goodCount ? 'รหัสผ่านเริ่มต้น: ' + (self.passMode === 'fixed' ? 'รหัสที่กำหนด' : 'รหัสนิสิตของแต่ละคน') + ' · แนะนำให้นิสิตเปลี่ยนหลังเข้าสู่ระบบครั้งแรก' : 'แก้ไขไฟล์แล้วเลือกไฟล์ใหม่';
                    self.$nextTick(function () {
                        if (self.$refs.review) {
                            self.$refs.review.scrollIntoView({ block: 'start' });
                        }
                    });
                }).catch(function () {
                    self.reading = false;
                    self.progress = '';
                    self.showError('อ่านไฟล์ไม่ได้ กรุณาตรวจว่าเป็นไฟล์ Excel (.xlsx) หรือ .csv ที่ถูกต้อง');
                });
            },
            back: function () {
                var self = this;
                this.step = 1;
                this.items = [];
                this.done = null;
                this.$nextTick(function () {
                    if (self.$refs.drop) {
                        self.$refs.drop.focus();
                    }
                });
            },

            // ---------- นำเข้า ----------
            save: function () {
                var self = this;
                var queue = this.items.filter(function (it) { return it.state === 'ready'; });
                if (!queue.length || !this.checkPass()) {
                    return;
                }
                this.showError('');
                this.saving = true;
                var fixed = this.passMode === 'fixed' ? this.pass : null;
                studentRoleId.then(function (roleId) {
                    if (!roleId) {
                        self.showError('ไม่พบบทบาท "นิสิต" ในระบบ กรุณาตรวจหน้าสิทธิ์และบทบาท');
                        self.saving = false;
                        return;
                    }
                    var i = 0;
                    (function next() {
                        if (i >= queue.length) {
                            self.finish();
                            return;
                        }
                        var it = queue[i++];
                        self.saveHint = 'กำลังนำเข้า ' + i.toLocaleString('th-TH') + ' / ' + queue.length.toLocaleString('th-TH') + '…';
                        importOne(it, roleId, fixed).then(next);
                    })();
                });
            },
            finish: function () {
                var self = this;
                var n = function (s) { return self.items.filter(function (it) { return it.state === s; }).length; };
                var parts = [];
                if (n('skip')) {
                    parts.push('ข้าม ' + n('skip') + ' คน (มีบัญชีอยู่แล้ว)');
                }
                if (n('partial')) {
                    parts.push('ยังไม่ลงหลักสูตร ' + n('partial') + ' คน');
                }
                if (n('fail')) {
                    parts.push('ไม่สำเร็จ ' + n('fail') + ' คน');
                }
                if (n('bad')) {
                    parts.push('ข้อมูลไม่ถูกต้อง ' + n('bad') + ' คน');
                }
                var count = n('done');
                this.done = { count: count, parts: parts };
                this.saving = false;
                this.saveHint = parts.length ? 'แถวที่มีปัญหาแสดงเหตุผลในคอลัมน์ "ผล"' : '';
                this.$nextTick(function () {
                    if (self.$refs.done) {
                        self.$refs.done.focus();
                    }
                });
                if (count && window.UI && UI.toast) {
                    UI.toast('นำเข้านิสิต ' + count + ' คนเรียบร้อย', 'success');
                }
            },

            // ---------- ไฟล์ตัวอย่าง ----------
            downloadTemplate: function () {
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
            }
        },
        mounted: function () {
            var self = this;
            programsReady.then(function (hint) { self.programsHint = hint; });
        }
    });
})();
