(function () {
    'use strict';

    if (!window.Api || !window.VueKit) {
        return;
    }

    // ---------- ข้อความ ----------
    var targetLabels = { all: 'ทุกคน', student: 'นิสิต', teacher: 'อาจารย์', admin: 'ผู้ดูแลระบบ' };
    var tabs = [['', 'ทั้งหมด'], ['all', 'ทุกคน'], ['student', 'นิสิต'], ['teacher', 'อาจารย์'], ['admin', 'ผู้ดูแลระบบ']];
    var days = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

    // ---------- ตัวช่วย ----------
    function parseSql(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
    }

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function validUrl(url) {
        if (url.charAt(0) === '/') {
            return url.charAt(1) !== '/' && url.indexOf('..') === -1;
        }
        return /^https?:\/\/[^\s]+$/i.test(url);
    }

    var timer = null;
    var fileKey = 0;

    // ---------- ข่าวประชาสัมพันธ์ (Vue) ----------
    VueKit.mount('#adminNews', {
        name: 'admin-news',
        data: function () {
            return {
                canManage: Api.can('system.settings'),
                tabs: tabs,
                targetLabels: targetLabels,
                months: months,
                target: '',
                q: '',
                items: [],
                loading: false,
                loaded: false,
                error: '',
                editing: null,
                form: { title: '', content: '', target: 'all', files: [], titleError: '', contentError: '', alert: '', busy: false }
            };
        },
        methods: {
            fileHref: function (url) {
                return /^https?:\/\//i.test(url) ? url : Api.url(url);
            },

            // ---------- โหลดข้อมูล ----------
            load: function () {
                var self = this;
                var p = new URLSearchParams();
                if (this.target) {
                    p.set('target_role', this.target);
                }
                if (this.q.trim()) {
                    p.set('q', this.q.trim());
                }
                p.set('limit', '100');
                this.loading = true;
                Api.get('/api/admin/announcements?' + p.toString()).then(function (res) {
                    self.loading = false;
                    if (!res.ok) {
                        self.error = res.error.message;
                        return;
                    }
                    self.error = '';
                    self.loaded = true;
                    self.items = (res.data.announcements || []).map(function (a) {
                        var d = parseSql(a.created_at);
                        return Object.assign({}, a, {
                            _d: d,
                            _by: [a.author_name, d ? days[d.getDay()] + ' ' + d.getDate() + ' ' + months[d.getMonth()] + ' ' + (d.getFullYear() + 543) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' น.' : ''].filter(Boolean).join(' · '),
                            _files: (a.attachments || []).filter(function (f) { return f.file_url; })
                        });
                    }).sort(function (a, b) { return (b._d || 0) - (a._d || 0); });
                });
            },
            searchLater: function () {
                clearTimeout(timer);
                timer = setTimeout(this.load, 300);
            },

            // ---------- ฟอร์ม ----------
            addFile: function (f, focus) {
                var self = this;
                var item = { key: ++fileKey, file_name: f ? f.file_name : '', file_url: f ? f.file_url : '', badName: false, badUrl: false };
                this.form.files.push(item);
                if (focus) {
                    this.$nextTick(function () { self.$refs['fname' + item.key][0].focus(); });
                }
            },
            removeFile: function (i) {
                this.form.files.splice(i, 1);
                this.$refs.addFile.focus();
            },
            openForm: function (a, trigger) {
                var self = this;
                this.editing = a || null;
                this.form = { title: a ? a.title : '', content: a ? a.content : '', target: (a && a.target_role) || 'all', files: [], titleError: '', contentError: '', alert: '', busy: false };
                ((a && a.attachments) || []).forEach(function (f) { self.addFile(f, false); });
                this.$nextTick(function () { self.dialog.open(trigger, self.$refs.title); });
            },
            readFiles: function () {
                var out = [];
                var bad = null;
                this.form.files.forEach(function (f) {
                    var n = f.file_name.trim();
                    var u = f.file_url.trim();
                    f.badName = false;
                    f.badUrl = false;
                    if (!n && !u) {
                        return;
                    }
                    if (!n) {
                        f.badName = true;
                        bad = bad || ['fname' + f.key, 'ใส่ชื่อไฟล์แนบให้ครบ'];
                    }
                    if (!validUrl(u)) {
                        f.badUrl = true;
                        bad = bad || ['furl' + f.key, 'ลิงก์ไฟล์แนบต้องขึ้นต้นด้วย https:// หรือ / (path ในระบบ)'];
                    }
                    out.push({ file_name: n, file_url: u });
                });
                return bad ? { error: bad } : { files: out };
            },
            save: function () {
                var self = this;
                var f = this.form;
                f.alert = '';
                var title = f.title.trim();
                var content = f.content.trim();
                f.titleError = title ? '' : 'กรุณากรอกหัวข้อ';
                f.contentError = content ? '' : 'กรุณากรอกเนื้อหา';
                var files = this.readFiles();
                if (!title || !content) {
                    (title ? this.$refs.content : this.$refs.title).focus();
                    return;
                }
                if (files.error) {
                    f.alert = files.error[1];
                    this.$refs[files.error[0]][0].focus();
                    return;
                }
                var editing = this.editing;
                f.busy = true;
                var path = editing ? '/api/admin/announcements/' + encodeURIComponent(editing.id_announcements) : '/api/admin/announcements';
                Api.post(path, { title: title, content: content, target_role: f.target, attachments: files.files }).then(function (res) {
                    f.busy = false;
                    if (!res.ok) {
                        f.alert = res.error.code === 'INVALID_FILE_URL'
                            ? 'ลิงก์ไฟล์แนบไม่ถูกต้อง ต้องขึ้นต้นด้วย https:// หรือ / และยาวไม่เกิน 255 ตัวอักษร'
                            : res.error.message;
                        return;
                    }
                    self.$nextTick(function () { self.dialog.close(); });
                    UI.toast(editing ? 'บันทึกการแก้ไขข่าวแล้ว' : 'เผยแพร่ข่าวแล้ว');
                    self.load();
                });
            },
            remove: function () {
                var self = this;
                var a = this.editing;
                var f = this.form;
                if (!a) {
                    return;
                }
                UI.confirm({
                    title: 'ลบข่าวนี้?',
                    text: '"' + a.title + '" จะหายจากหน้าข่าวของทุกคนทันที และกู้คืนไม่ได้',
                    ok: 'ลบข่าว',
                    danger: true
                }).then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    f.busy = true;
                    Api.post('/api/admin/announcements/' + encodeURIComponent(a.id_announcements) + '/delete', {}).then(function (res) {
                        f.busy = false;
                        if (!res.ok) {
                            f.alert = res.error.message;
                            return;
                        }
                        self.$nextTick(function () { self.dialog.close(); });
                        UI.toast('ลบข่าวแล้ว');
                        self.load();
                    });
                });
            }
        },
        mounted: function () {
            if (this.canManage) {
                this.dialog = UI.modal(this.$refs.modal);
                this.load();
            }
        }
    });
})();
