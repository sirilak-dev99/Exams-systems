(function () {
    'use strict';

    var root = document.getElementById('adminUsers');
    if (!window.Api || !window.VueKit || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var me = root.dataset.user;
    var roleLabels = { student: 'นิสิต', teacher: 'อาจารย์ผู้สอน', instructor: 'อาจารย์ผู้สอน (เดิม)', academic_staff: 'เจ้าหน้าที่วิชาการ', admin: 'ผู้ดูแลระบบ' };
    var roleHints = {
        student: 'เข้าสอบและดูผลสอบของตัวเอง',
        teacher: 'ออกข้อสอบ จัดชุดสอบ ตรวจ และดูรายงาน',
        instructor: 'บทบาทเดิม สิทธิ์เหมือนอาจารย์ผู้สอน',
        academic_staff: 'จัดการหลักสูตร รายวิชา และการเปิดสอน',
        admin: 'จัดการผู้ใช้ สิทธิ์ และตั้งค่าระบบ'
    };
    var roleIcons = { student: 'school', teacher: 'book', instructor: 'book', academic_staff: 'folder', admin: 'shield' };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var PAGE = 200;

    // ---------- ตัวช่วย ----------
    function dateText(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) : '—';
    }

    function initials(name) {
        var parts = String(name || '').replace(/^(นาย|นางสาว|นาง|อ\.|ดร\.|ผศ\.|รศ\.|ศ\.)+/, '').trim().split(/\s+/);
        return (parts[0] || '?').charAt(0) + (parts[1] ? parts[1].charAt(0) : '');
    }

    function emptyForm() {
        return { user: null, name: '', email: '', code: '', pass: '', roleIds: [], active: true, error: '', busy: false };
    }

    // ---------- ผู้ใช้และสิทธิ์ (Vue) ----------
    VueKit.mount(root, {
        name: 'admin-users',
        data: function () {
            return {
                roleLabels: roleLabels,
                roleHints: roleHints,
                roleIcons: roleIcons,
                error: '',
                roles: [],
                statsReady: false,
                offCount: null,
                users: [],
                loaded: false,
                loading: false,
                hasMore: false,
                q: '',
                role: '',
                active: '',
                toggling: null,
                form: emptyForm(),
                errs: {}
            };
        },
        computed: {
            shown: function () {
                var q = this.q.trim().toLowerCase();
                return this.users.filter(function (u) {
                    return !q || [u.display_name, u.email, u.student_code].join(' ').toLowerCase().indexOf(q) !== -1;
                });
            },
            formIsMe: function () {
                return !!(this.form.user && this.isMe(this.form.user));
            }
        },
        methods: {
            dateText: dateText,
            initials: initials,
            isMe: function (u) {
                return String(u.id_users) === String(me);
            },

            // ---------- โหลดข้อมูล ----------
            loadRoles: function () {
                var self = this;
                return Api.get('/api/admin/roles').then(function (res) {
                    if (!res.ok) {
                        self.error = res.error.message;
                        return;
                    }
                    self.roles = res.data.roles || [];
                });
            },
            loadStats: function () {
                var self = this;
                Api.get('/api/admin/users?active=0&limit=200').then(function (res) {
                    self.offCount = res.ok ? (res.data.users || []).length : null;
                    self.statsReady = true;
                });
            },
            loadUsers: function (more) {
                var self = this;
                var p = new URLSearchParams();
                if (this.role) {
                    p.set('role', this.role);
                }
                if (this.active) {
                    p.set('active', this.active);
                }
                p.set('limit', String(PAGE));
                p.set('offset', String(more ? this.users.length : 0));
                this.loading = true;
                Api.get('/api/admin/users?' + p.toString()).then(function (res) {
                    self.loading = false;
                    if (!res.ok) {
                        self.error = res.error.message;
                        return;
                    }
                    self.error = '';
                    var list = res.data.users || [];
                    self.users = more ? self.users.concat(list) : list;
                    self.hasMore = list.length >= PAGE;
                    self.loaded = true;
                });
            },
            refresh: function () {
                var self = this;
                this.loadUsers(false);
                this.loadRoles().then(function () { self.loadStats(); });
            },

            // ---------- เปิด / ปิดใช้งาน ----------
            toggle: function (u) {
                var self = this;
                var off = !!u.active;
                UI.confirm({
                    title: off ? 'ปิดใช้งานบัญชีนี้?' : 'เปิดใช้งานบัญชีนี้?',
                    text: off ? u.display_name + ' จะเข้าสู่ระบบไม่ได้จนกว่าจะเปิดใช้งานอีกครั้ง ข้อมูลเดิมยังอยู่ครบ' : u.display_name + ' จะเข้าสู่ระบบได้ตามปกติ',
                    ok: off ? 'ปิดใช้งาน' : 'เปิดใช้งาน',
                    danger: off
                }).then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    self.toggling = u.id_users;
                    Api.post('/api/admin/users/' + encodeURIComponent(u.id_users) + '/toggle-active', {}).then(function (res) {
                        self.toggling = null;
                        if (!res.ok) {
                            self.error = res.error.message;
                            return;
                        }
                        UI.toast((off ? 'ปิดใช้งานบัญชี ' : 'เปิดใช้งานบัญชี ') + u.display_name + ' แล้ว');
                        self.loadUsers(false);
                        self.loadStats();
                    });
                });
            },

            // ---------- ฟอร์ม ----------
            openForm: function (u, trigger) {
                var self = this;
                this.errs = {};
                this.form = Object.assign(emptyForm(), u ? {
                    user: u,
                    name: u.display_name || '',
                    email: u.email || '',
                    code: u.student_code || '',
                    roleIds: (u.roles || []).map(function (r) { return Number(r.id_roles); }),
                    active: !!u.active
                } : {});
                this.$nextTick(function () { self.dialog.open(trigger, self.$refs.fName); });
            },
            validate: function () {
                var f = this.form;
                var errs = {};
                if (!f.name.trim()) {
                    errs.fName = 'กรุณากรอกชื่อ–นามสกุล';
                }
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) {
                    errs.fEmail = 'รูปแบบอีเมลไม่ถูกต้อง';
                }
                if (f.code.trim() && !/^\d{8}$/.test(f.code.trim())) {
                    errs.fCode = 'รหัสนิสิตต้องเป็นตัวเลข 8 หลัก';
                }
                if ((!f.user && f.pass.length < 6) || (f.user && f.pass && f.pass.length < 6)) {
                    errs.fPass = 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร';
                }
                if (!f.roleIds.length) {
                    errs.fRoles = 'เลือกบทบาทอย่างน้อย 1 บทบาท';
                }
                this.errs = errs;
                var first = ['fName', 'fEmail', 'fCode', 'fPass', 'fRoles'].filter(function (k) { return errs[k]; })[0];
                if (first) {
                    var el = this.$refs[first];
                    (first === 'fRoles' ? el.querySelector('input') : el).focus();
                }
                return !first;
            },
            showServerError: function (err) {
                var msg = err.message || '';
                if (err.code === 'DUPLICATE_USER') {
                    this.errs = { fEmail: 'อีเมลหรือรหัสนิสิตนี้มีในระบบแล้ว' };
                    this.$refs.fEmail.focus();
                    return;
                }
                var map = [[/อีเมล|email/, 'fEmail'], [/รหัสนิสิต|student_code/, 'fCode'], [/รหัสผ่าน|password/, 'fPass'], [/ชื่อ|display_name/, 'fName'], [/role_ids/, 'fRoles']];
                var hit = map.filter(function (m) { return m[0].test(msg); })[0];
                if (hit) {
                    var e = {};
                    e[hit[1]] = msg;
                    this.errs = e;
                } else {
                    this.form.error = msg;
                }
            },
            save: function () {
                var self = this;
                var f = this.form;
                f.error = '';
                if (!this.validate()) {
                    return;
                }
                var body = {
                    display_name: f.name.trim(),
                    email: f.email.trim(),
                    student_code: f.code.trim() || null,
                    active: f.active ? 1 : 0
                };
                if (f.pass) {
                    body.password = f.pass;
                }
                var roleIds = f.roleIds.slice();
                var editing = f.user;
                var job;
                f.busy = true;
                if (!editing) {
                    body.role_ids = roleIds;
                    job = Api.post('/api/admin/users', body);
                } else {
                    var id = encodeURIComponent(editing.id_users);
                    var before = (editing.roles || []).map(function (r) { return Number(r.id_roles); }).sort().join(',');
                    if (this.isMe(editing)) {
                        delete body.active;
                    }
                    job = Api.post('/api/admin/users/' + id, body).then(function (res) {
                        if (!res.ok || roleIds.slice().sort().join(',') === before) {
                            return res;
                        }
                        return Api.post('/api/admin/users/' + id + '/roles', { role_ids: roleIds });
                    });
                }
                job.then(function (res) {
                    f.busy = false;
                    if (!res.ok) {
                        self.showServerError(res.error);
                        return;
                    }
                    self.$nextTick(function () { self.dialog.close(); });
                    UI.toast(editing ? 'บันทึกข้อมูล ' + body.display_name + ' แล้ว' : 'เพิ่มผู้ใช้ ' + body.display_name + ' แล้ว');
                    self.refresh();
                });
            },
            remove: function () {
                var self = this;
                var f = this.form;
                var u = f.user;
                UI.confirm({
                    title: 'ลบผู้ใช้ ' + u.display_name + '?',
                    text: 'บัญชีจะถูกลบออกจากรายการและเข้าสู่ระบบไม่ได้อีก ถ้าแค่ต้องการระงับชั่วคราว ให้ใช้ "ปิดใช้งาน" แทน',
                    ok: 'ลบผู้ใช้',
                    danger: true
                }).then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    f.busy = true;
                    Api.post('/api/admin/users/' + encodeURIComponent(u.id_users) + '/delete', {}).then(function (res) {
                        f.busy = false;
                        if (!res.ok) {
                            f.error = res.error.message;
                            return;
                        }
                        self.$nextTick(function () { self.dialog.close(); });
                        UI.toast('ลบผู้ใช้ ' + u.display_name + ' แล้ว');
                        self.refresh();
                    });
                });
            }
        },
        mounted: function () {
            var self = this;
            this.dialog = UI.modal(this.$refs.modal);
            this.loadRoles().then(function () {
                var want = new URLSearchParams(window.location.search).get('role');
                if (want && self.roles.some(function (r) { return r.name === want; })) {
                    self.role = want;
                }
                self.loadStats();
                self.loadUsers(false);
            });
        }
    });
})();
