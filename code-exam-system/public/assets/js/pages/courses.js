(function () {
    'use strict';

    var root = document.getElementById('coursePage');
    if (!window.Api || !window.VueKit || !root) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var params = new URLSearchParams(window.location.search);
    var initial = [];
    try {
        initial = JSON.parse((document.getElementById('courseData') || {}).textContent || '[]');
    } catch (e) {
        initial = [];
    }

    // ---------- ตัวช่วย ----------
    function thaiDateTime(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(value || '');
        if (!m) {
            return '—';
        }
        return +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) + ' ' + m[4] + ':' + m[5] + ' น.';
    }

    function emptyForm() {
        return { course: null, group: '', code: '', name: '', errs: {}, error: '', busy: false };
    }

    function emptyBind() {
        return { course: null, program: '', version: '', year: '', semester: '', errs: {}, error: '', busy: false };
    }

    // ---------- รายวิชา (Vue) ----------
    VueKit.mount(root, {
        name: 'courses',
        data: function () {
            return {
                canManage: root.dataset.canManage === '1',
                canBind: root.dataset.canBind === '1',
                courses: initial,
                q: (params.get('q') || '').trim(),
                group: (params.get('course_groups_id') || '').trim(),
                removing: null,
                view: { course: null, state: 'loading', bindings: [], error: '' },
                groups: { state: 'idle', list: [] },
                programs: { state: 'idle', list: [] },
                form: emptyForm(),
                bind: emptyBind()
            };
        },
        computed: {
            groupOptions: function () {
                var seen = {};
                this.courses.forEach(function (c) { seen[c.group_id] = c.group_name; });
                return Object.keys(seen).map(function (id) { return [String(id), seen[id]]; })
                    .sort(function (a, b) { return String(a[1]).localeCompare(String(b[1])); });
            },
            shown: function () {
                var term = this.q.trim().toLowerCase();
                var group = this.group;
                return this.courses.filter(function (c) {
                    return (!group || String(c.group_id) === group)
                        && (term === '' || (c.code + ' ' + c.name).toLowerCase().indexOf(term) !== -1);
                });
            },
            bindProgram: function () {
                var id = this.bind.program;
                return this.programs.list.filter(function (p) { return String(p.id_programs) === id; })[0] || null;
            }
        },
        methods: {
            thaiDateTime: thaiDateTime,
            label: function (c) {
                return c.code + ' ' + c.name;
            },
            bindingText: function (f) {
                var where = ['รุ่น ' + f.version.version_no];
                if (f.binding.year_level) {
                    where.push('ปี ' + f.binding.year_level);
                }
                if (f.binding.semester_no) {
                    where.push('ภาค ' + f.binding.semester_no);
                }
                return where.join(' · ');
            },

            // ---------- หลักสูตรที่ผูกไว้ ----------
            loadPrograms: function () {
                var self = this;
                if (this.programs.state === 'ready') {
                    return Promise.resolve(this.programs.list);
                }
                this.programs.state = 'loading';
                return Api.get('/programs').then(function (res) {
                    if (!res.ok) {
                        self.programs.state = 'error';
                        return Promise.reject(res.error);
                    }
                    var list = res.data.programs || [];
                    return Promise.all(list.map(function (p) {
                        return Api.get('/programs/' + encodeURIComponent(p.id_programs) + '/versions').then(function (r) {
                            return Object.assign({}, p, { versions: r.ok ? (r.data.versions || []) : [] });
                        });
                    })).then(function (all) {
                        self.programs = { state: 'ready', list: all };
                        return all;
                    });
                });
            },
            loadBindings: function (courseId) {
                return this.loadPrograms().then(function (list) {
                    var jobs = [];
                    list.forEach(function (p) {
                        p.versions.forEach(function (v) {
                            jobs.push(Api.get('/program-versions/' + encodeURIComponent(v.id_program_versions) + '/courses').then(function (r) {
                                var hit = r.ok ? (r.data.courses || []).filter(function (b) { return String(b.courses_id) === String(courseId); })[0] : null;
                                return hit ? { program: p, version: v, binding: hit } : null;
                            }));
                        });
                    });
                    return Promise.all(jobs).then(function (found) {
                        return found.filter(Boolean);
                    });
                });
            },

            // ---------- รายละเอียด ----------
            showCourse: function (course, trigger) {
                var self = this;
                this.view = { course: course, state: 'loading', bindings: [], error: '' };
                this.lastTrigger = trigger || this.lastTrigger;
                if (this.canBind) {
                    this.loadBindings(course.id).then(function (found) {
                        if (self.view.course === course) {
                            self.view.bindings = found;
                            self.view.state = 'ready';
                        }
                    }, function (err) {
                        if (self.view.course === course) {
                            self.view.error = (err && err.message) || 'โหลดข้อมูลหลักสูตรไม่สำเร็จ';
                            self.view.state = 'error';
                        }
                    });
                }
                this.$nextTick(function () { self.viewDialog.open(self.lastTrigger); });
            },
            editFromView: function () {
                var course = this.view.course;
                this.viewDialog.close();
                if (course) {
                    this.openForm(this.lastTrigger, course);
                }
            },

            // ---------- ฟอร์มรายวิชา ----------
            loadGroups: function () {
                var self = this;
                if (this.groups.state === 'ready') {
                    return Promise.resolve();
                }
                this.groups.state = 'loading';
                return Api.get('/course-groups').then(function (res) {
                    if (!res.ok) {
                        self.groups.state = 'error';
                        self.form.errs = { cGroup: res.error.message };
                        return;
                    }
                    self.groups = { state: 'ready', list: res.data.course_groups || [] };
                });
            },
            openForm: function (trigger, course) {
                var self = this;
                this.lastTrigger = trigger || this.lastTrigger;
                this.form = Object.assign(emptyForm(), course ? { course: course, code: course.code, name: course.name } : {});
                this.loadGroups().then(function () {
                    if (course && self.form.course === course) {
                        self.form.group = String(course.group_id);
                    }
                });
                this.$nextTick(function () { self.formDialog.open(self.lastTrigger, course ? self.$refs.cName : self.$refs.cGroup); });
            },
            saveCourse: function () {
                var self = this;
                var f = this.form;
                var values = { course_groups_id: f.group, code: f.code.trim().toUpperCase(), name: f.name.trim() };
                var errs = {};
                f.error = '';
                if (!values.course_groups_id) {
                    errs.cGroup = 'กรุณาเลือกกลุ่มวิชา';
                }
                if (values.code === '') {
                    errs.cCode = 'กรุณากรอกรหัสวิชา';
                } else if (!/^[A-Z0-9-]+$/.test(values.code)) {
                    errs.cCode = 'ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และ -';
                }
                if (values.name === '') {
                    errs.cName = 'กรุณากรอกชื่อวิชา';
                }
                f.errs = errs;
                var first = ['cGroup', 'cCode', 'cName'].filter(function (k) { return errs[k]; })[0];
                if (first) {
                    this.$refs[first].focus();
                    return;
                }
                f.busy = true;
                var path = f.course ? '/courses/' + encodeURIComponent(f.course.id) : '/courses';
                Api.post(path, values).then(function (res) {
                    if (res.ok) {
                        window.location.reload();
                        return;
                    }
                    f.busy = false;
                    if (res.error.code === 'DUPLICATE_COURSE_CODE') {
                        f.errs = { cCode: res.error.message };
                        self.$nextTick(function () { self.$refs.cCode.focus(); });
                    } else if (res.error.code === 'GROUP_NOT_FOUND') {
                        f.errs = { cGroup: res.error.message };
                        self.$nextTick(function () { self.$refs.cGroup.focus(); });
                    } else {
                        f.error = res.error.message;
                    }
                });
            },

            // ---------- ลบรายวิชา ----------
            removeCourse: function (course) {
                var self = this;
                UI.confirm({ title: 'ลบรายวิชา "' + course.code + ' ' + course.name + '"?', text: 'รายวิชาจะถูกซ่อนจากระบบ แต่ข้อมูลเดิมยังเก็บไว้', ok: 'ลบรายวิชา', danger: true }).then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    self.removing = course.id;
                    Api.remove('/courses/' + encodeURIComponent(course.id)).then(function (res) {
                        if (!res.ok) {
                            self.removing = null;
                            UI.toast(res.error.message, 'error');
                            return;
                        }
                        UI.flash('ลบรายวิชา ' + course.code + ' แล้ว');
                        window.location.reload();
                    });
                });
            },

            // ---------- ผูกกับรุ่นหลักสูตร ----------
            openBind: function (trigger, course) {
                var self = this;
                this.lastTrigger = trigger || this.lastTrigger;
                this.bind = Object.assign(emptyBind(), { course: course });
                this.loadPrograms().catch(function (err) {
                    self.bind.errs = { bProgram: (err && err.message) || '' };
                });
                this.$nextTick(function () { self.bindDialog.open(self.lastTrigger, self.$refs.bProgram); });
            },
            pickProgram: function () {
                var p = this.bindProgram;
                this.bind.errs = {};
                this.bind.version = p && p.versions.length === 1 ? String(p.versions[0].id_program_versions) : '';
            },
            saveBind: function () {
                var self = this;
                var b = this.bind;
                b.errs = {};
                b.error = '';
                if (!b.program) {
                    b.errs = { bProgram: 'กรุณาเลือกหลักสูตร' };
                    this.$refs.bProgram.focus();
                    return;
                }
                if (!b.version) {
                    b.errs = { bVersion: 'กรุณาเลือกรุ่นหลักสูตร' };
                    this.$refs.bVersion.focus();
                    return;
                }
                b.busy = true;
                Api.post('/program-versions/' + encodeURIComponent(b.version) + '/courses', {
                    courses_id: b.course.id,
                    year_level: b.year || null,
                    semester_no: b.semester || null
                }).then(function (res) {
                    b.busy = false;
                    if (!res.ok) {
                        if (res.error.code === 'DUPLICATE_BINDING') {
                            b.errs = { bVersion: res.error.message };
                            self.$nextTick(function () { self.$refs.bVersion.focus(); });
                        } else {
                            b.error = res.error.message;
                        }
                        return;
                    }
                    self.$nextTick(function () {
                        self.bindDialog.close();
                        self.showCourse(b.course, self.lastTrigger);
                    });
                });
            }
        },
        mounted: function () {
            this.viewDialog = UI.modal(this.$refs.viewModal);
            if (this.canManage) {
                this.formDialog = UI.modal(this.$refs.formModal);
            }
            if (this.canBind) {
                this.bindDialog = UI.modal(this.$refs.bindModal);
            }
        }
    });
})();
