(function () {
    'use strict';

    // ---------- แท็บหัวข้อหลักและหัวข้อรอง (Vue 3) ----------
    var root = document.getElementById('cvTopicsApp');
    if (!root || !window.VueKit) {
        return;
    }

    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var hooks = { reload: null, changed: null };

    var vm = VueKit.mount(root, {
        name: 'course-topics',
        data: function () {
            return {
                scope: root.dataset.scope || 'none',
                courseId: null,
                concepts: [],
                staffOk: false,
                closed: {},
                form: { open: false, parent: null, code: '', name: '', desc: '', errors: {}, alert: '', saving: false }
            };
        },

        computed: {
            canAdd: function () {
                return this.scope === 'all' || (this.scope === 'staff' && this.staffOk);
            },
            withSubs: function () {
                return this.concepts.filter(function (m) { return m.subs.length; });
            },
            anyOpen: function () {
                var self = this;
                return this.withSubs.some(function (m) { return self.isOpen(m); });
            },
            anyClosed: function () {
                var self = this;
                return this.withSubs.some(function (m) { return !self.isOpen(m); });
            }
        },

        methods: {
            isOpen: function (m) {
                return !this.closed[m.id_main_concepts];
            },
            toggle: function (m) {
                this.closed[m.id_main_concepts] = this.isOpen(m);
            },
            setAll: function (open) {
                var self = this;
                this.withSubs.forEach(function (m) { self.closed[m.id_main_concepts] = !open; });
            },

            openForm: function (parent) {
                this.form = {
                    open: true,
                    parent: parent,
                    code: parent ? parent.code + '.' + (parent.subs.length + 1) : 'M' + (this.concepts.length + 1),
                    name: '',
                    desc: '',
                    errors: {},
                    alert: '',
                    saving: false
                };
                var self = this;
                this.$nextTick(function () {
                    self.$refs.form.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
                    self.$refs.name.focus({ preventScroll: true });
                });
            },
            closeForm: function () {
                this.form.open = false;
                var self = this;
                this.$nextTick(function () {
                    if (self.$refs.newBtn) {
                        self.$refs.newBtn.focus();
                    }
                });
            },

            submit: function () {
                var f = this.form;
                f.errors = {
                    code: f.code ? '' : 'กรุณาใส่รหัสหัวข้อ',
                    name: f.name ? '' : 'กรุณาใส่ชื่อหัวข้อ'
                };
                f.alert = '';
                if (f.errors.code || f.errors.name) {
                    (f.errors.code ? this.$refs.code : this.$refs.name).focus();
                    return;
                }
                var url = f.parent
                    ? '/main-concepts/' + encodeURIComponent(f.parent.id_main_concepts) + '/sub-concepts'
                    : '/courses/' + encodeURIComponent(this.courseId) + '/main-concepts';
                var parentId = f.parent ? f.parent.id_main_concepts : null;
                var self = this;
                f.saving = true;
                Api.post(url, { code: f.code, name: f.name, description: f.desc }).then(function (res) {
                    f.saving = false;
                    if (!res.ok) {
                        self.showError(res);
                        return;
                    }
                    if (parentId !== null) {
                        self.closed[parentId] = false;
                    }
                    self.closeForm();
                    return hooks.reload().then(function (list) {
                        self.concepts = list;
                        if (hooks.changed) {
                            hooks.changed(list);
                        }
                        if (window.UI && UI.toast) {
                            UI.toast(parentId !== null ? 'เพิ่มหัวข้อรองแล้ว' : 'เพิ่มหัวข้อหลักแล้ว');
                        }
                    });
                });
            },
            showError: function (res) {
                var f = this.form;
                var code = (res.error && res.error.code) || '';
                if (res.status === 403) {
                    f.alert = 'ระบบยังไม่เปิดสิทธิ์ให้อาจารย์บันทึกหัวข้อ กรุณาแจ้งผู้ดูแลระบบ';
                } else if (/CODE$/.test(code)) {
                    f.errors.code = 'รหัสนี้ถูกใช้แล้วในรายวิชานี้';
                    this.$refs.code.focus();
                } else if (/NAME$/.test(code)) {
                    f.errors.name = 'ชื่อนี้ซ้ำกับหัวข้อที่มีอยู่แล้ว';
                    this.$refs.name.focus();
                } else {
                    f.alert = (res.error && res.error.message) || 'บันทึกหัวข้อไม่สำเร็จ';
                }
            }
        }
    });

    // ---------- ใช้จาก course-view.js ----------
    window.CourseTopics = {
        set: function (opts) {
            hooks.reload = opts.reload;
            hooks.changed = opts.changed;
            vm.courseId = opts.courseId;
            vm.concepts = opts.concepts;
            vm.staffOk = !!opts.isStaff;
        }
    };
})();
