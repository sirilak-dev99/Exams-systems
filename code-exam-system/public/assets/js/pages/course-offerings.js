(function () {
    'use strict';

    var root = document.getElementById('groupsApp');
    if (!root || !window.Api || !window.VueKit) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var offeringId = root.dataset.offering;
    var roleLabels = { coordinator: 'ผู้ประสานงาน', teacher: 'ผู้สอน', assistant: 'ผู้ช่วยสอน' };
    var memberStatus = { enrolled: 'กำลังเรียน', dropped: 'นำออกแล้ว', completed: 'เรียนจบแล้ว' };
    var formerRole = {};

    function byName(a, b) {
        return a[1].localeCompare(b[1], 'th');
    }

    // ---------- รายชื่อผู้สอนในระบบ ----------
    function loadPeople() {
        var people = {};
        return Api.get('/course-offerings').then(function (res) {
            var offerings = res.ok ? (res.data.course_offerings || []) : [];
            return Promise.all(offerings.map(function (o) {
                return Api.get('/course-offerings/' + encodeURIComponent(o.id_course_offerings) + '/sections');
            }));
        }).then(function (results) {
            var ids = [];
            results.forEach(function (r) {
                (r.ok ? (r.data.sections || []) : []).forEach(function (s) { ids.push(s.id_sections); });
            });
            return Promise.all(ids.map(function (id) {
                return Api.get('/sections/' + encodeURIComponent(id) + '/staff');
            }));
        }).then(function (results) {
            results.forEach(function (r) {
                (r.ok ? (r.data.staff || []) : []).forEach(function (s) { people[s.user_id] = s.display_name; });
            });
            return people;
        });
    }

    // ---------- กลุ่มเรียนและผู้สอน (Vue) ----------
    VueKit.mount(root, {
        name: 'course-offerings',
        data: function () {
            return {
                canManage: root.dataset.canManage === '1',
                roleLabels: roleLabels,
                memberStatus: memberStatus,
                loaded: false,
                error: '',
                busy: '',
                sections: [],
                staff: {},
                members: { section: null, error: '' },
                memberLists: {},
                people: {},
                coord: { current: '', busy: false, error: '' },
                form: { section: null, no: '', error: '', fieldError: '', busy: false },
                en: { noPerm: false, state: 'idle', list: [], section: '', year: '', q: '', codes: '', pickMsg: '', progress: '', error: '', busy: false, picked: {} }
            };
        },
        computed: {
            allStaff: function () {
                var self = this;
                return this.sections.reduce(function (list, s) { return list.concat(self.staffOf(s)); }, []);
            },
            staffNames: function () {
                var names = {};
                this.allStaff.forEach(function (p) { names[p.user_id] = p.display_name; });
                return Object.keys(names).map(function (id) { return [id, names[id]]; });
            },
            offeringMembers: function () {
                var self = this;
                var byUser = {};
                this.sections.forEach(function (s) {
                    self.membersOf(s).forEach(function (m) {
                        var cur = byUser[m.user_id];
                        if (!cur || cur.enrollment_status === 'dropped') {
                            byUser[m.user_id] = Object.assign({ section_no: s.section_no }, m);
                        }
                    });
                });
                return byUser;
            },
            enYears: function () {
                var years = {};
                this.en.list.forEach(function (c) { years[c.enrollment.current_year_level] = true; });
                return Object.keys(years).sort();
            },
            enShown: function () {
                var year = this.en.year;
                var q = this.en.q.trim().toLowerCase();
                return this.en.list.filter(function (c) {
                    if (year && String(c.enrollment.current_year_level) !== year) {
                        return false;
                    }
                    return !q || String(c.student_code || '').indexOf(q) !== -1 || String(c.display_name || '').toLowerCase().indexOf(q) !== -1;
                });
            },
            enOpen: function () {
                var self = this;
                return this.enShown.filter(function (c) { return !self.isInside(c); });
            },
            pickedCount: function () {
                return Object.keys(this.en.picked).length;
            }
        },
        methods: {
            staffOf: function (s) {
                return this.staff[s.id_sections] || [];
            },
            membersOf: function (s) {
                return this.memberLists[s.id_sections] || [];
            },
            activeCount: function (s) {
                return this.membersOf(s).filter(function (m) { return m.enrollment_status !== 'dropped'; }).length;
            },
            otherSections: function (s) {
                return this.sections.filter(function (x) { return x.id_sections !== s.id_sections; });
            },
            addable: function (s) {
                var current = {};
                this.staffOf(s).forEach(function (p) { current[p.user_id] = true; });
                var people = this.people;
                return Object.keys(people).filter(function (id) { return !current[id]; })
                    .map(function (id) { return [id, people[id]]; }).sort(byName);
            },

            // ---------- โหลดกลุ่มเรียน ----------
            load: function () {
                var self = this;
                return Api.get('/course-offerings/' + encodeURIComponent(offeringId) + '/sections').then(function (res) {
                    if (!res.ok) {
                        self.error = res.error.message;
                        return;
                    }
                    var sections = (res.data.sections || []).slice().sort(function (a, b) {
                        return String(a.section_no).localeCompare(String(b.section_no), 'th', { numeric: true });
                    });
                    var staff = {};
                    var lists = {};
                    return Promise.all(sections.map(function (s) {
                        return Promise.all([
                            Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/staff'),
                            Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/members')
                        ]).then(function (r) {
                            staff[s.id_sections] = r[0].ok ? (r[0].data.staff || []) : [];
                            lists[s.id_sections] = r[1].ok ? (r[1].data.members || []) : [];
                            staff[s.id_sections].forEach(function (p) { self.people[p.user_id] = p.display_name; });
                        });
                    })).then(function () {
                        self.sections = sections;
                        self.staff = staff;
                        self.memberLists = lists;
                        self.error = '';
                        self.busy = '';
                        var lead = self.allStaff.filter(function (p) { return p.staff_role === 'coordinator'; })[0];
                        self.coord.current = lead ? String(lead.user_id) : '';
                        self.coord.busy = false;
                        self.loaded = true;
                    });
                });
            },

            // ---------- ผู้ประสานงาน ----------
            setCoordinator: function (chosen) {
                var self = this;
                var calls = [];
                var staff = this.allStaff;
                var chosenRows = staff.filter(function (p) { return String(p.user_id) === chosen; });
                var keepRow = chosenRows.filter(function (p) { return p.staff_role === 'coordinator'; })[0] || chosenRows[0] || null;
                staff.forEach(function (p) {
                    if (p === keepRow) {
                        if (p.staff_role !== 'coordinator') {
                            formerRole[p.id_section_staff] = p.staff_role;
                            calls.push(Api.post('/section-staff/' + encodeURIComponent(p.id_section_staff), { staff_role: 'coordinator' }));
                        }
                    } else if (p.staff_role === 'coordinator' && String(p.user_id) !== chosen) {
                        calls.push(Api.post('/section-staff/' + encodeURIComponent(p.id_section_staff), { staff_role: formerRole[p.id_section_staff] || 'teacher' }));
                        delete formerRole[p.id_section_staff];
                    }
                });
                this.coord.error = '';
                this.coord.current = chosen;
                this.coord.busy = true;
                Promise.all(calls).then(function (results) {
                    var failed = results.filter(function (r) { return !r.ok; })[0];
                    if (failed) {
                        self.coord.error = failed.error.message;
                    }
                    self.load();
                });
            },

            // ---------- ผู้สอนในกลุ่ม ----------
            removeStaff: function (p) {
                var self = this;
                UI.ask('นำ ' + p.display_name + ' ออกจากกลุ่มเรียนนี้?').then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    self.busy = 'staff' + p.id_section_staff;
                    Api.remove('/section-staff/' + encodeURIComponent(p.id_section_staff)).then(function (res) {
                        if (!res.ok) {
                            self.busy = '';
                            self.error = res.error.message;
                            return;
                        }
                        self.load();
                    });
                });
            },
            addStaff: function (s, select) {
                var self = this;
                var id = select.value;
                if (!id) {
                    return;
                }
                this.busy = 'add' + s.id_sections;
                Api.post('/sections/' + encodeURIComponent(s.id_sections) + '/staff', { user_id: parseInt(id, 10), staff_role: 'teacher' }).then(function (res) {
                    select.value = '';
                    if (!res.ok) {
                        self.error = res.error.message;
                    }
                    self.load();
                });
            },

            // ---------- เพิ่ม/แก้ไข/ลบกลุ่ม ----------
            openSection: function (trigger, s) {
                var self = this;
                var max = this.sections.reduce(function (m, x) { return Math.max(m, parseInt(x.section_no, 10) || 0); }, 0);
                this.form = { section: s, no: s ? String(s.section_no) : String(max + 1).padStart(2, '0'), error: '', fieldError: '', busy: false };
                this.$nextTick(function () { self.sectionDialog.open(trigger, self.$refs.sectionNo); });
            },
            saveSection: function () {
                var self = this;
                var f = this.form;
                var no = f.no.trim();
                f.error = '';
                f.fieldError = '';
                if (no === '') {
                    f.fieldError = 'กรุณากรอกเลขกลุ่ม';
                    this.$refs.sectionNo.focus();
                    return;
                }
                f.busy = true;
                var path = f.section ? '/sections/' + encodeURIComponent(f.section.id_sections) : '/course-offerings/' + encodeURIComponent(offeringId) + '/sections';
                Api.post(path, { section_no: no }).then(function (res) {
                    f.busy = false;
                    if (res.ok) {
                        self.$nextTick(function () { self.sectionDialog.close(); });
                        self.load();
                        return;
                    }
                    if (res.status === 409 || res.status === 422) {
                        f.fieldError = res.error.message;
                        self.$nextTick(function () { self.$refs.sectionNo.focus(); });
                    } else {
                        f.error = res.error.message;
                    }
                });
            },
            removeSection: function (s) {
                var self = this;
                UI.ask('ลบกลุ่ม ' + s.section_no + '?').then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    self.busy = 'sec' + s.id_sections;
                    Api.remove('/sections/' + encodeURIComponent(s.id_sections)).then(function (res) {
                        if (!res.ok) {
                            self.busy = '';
                            self.error = res.error.message;
                            return;
                        }
                        self.load();
                    });
                });
            },

            // ---------- รายชื่อนิสิต ----------
            openMembers: function (trigger, s) {
                var self = this;
                this.members = { section: s, error: '' };
                this.$nextTick(function () { self.membersDialog.open(trigger, self.$refs.membersClose); });
            },
            reloadMembers: function () {
                var self = this;
                var id = this.members.section.id_sections;
                return this.load().then(function () {
                    var s = self.sections.filter(function (x) { return x.id_sections === id; })[0];
                    if (s) {
                        self.members.section = s;
                    }
                });
            },
            moveMember: function (m, select) {
                var self = this;
                if (!select.value) {
                    return;
                }
                this.busy = 'mv' + m.id_course_members;
                Api.post('/course-members/' + encodeURIComponent(m.id_course_members), { section_id: parseInt(select.value, 10) }).then(function (res) {
                    if (!res.ok) {
                        self.busy = '';
                        select.value = '';
                        self.members.error = res.error.message;
                        return;
                    }
                    self.reloadMembers();
                });
            },
            dropMember: function (m) {
                var self = this;
                UI.ask('นำ ' + m.display_name + ' ออกจากกลุ่ม ' + this.members.section.section_no + '?\nประวัติและผลสอบเดิมยังอยู่').then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    self.busy = 'drop' + m.id_course_members;
                    Api.post('/course-members/' + encodeURIComponent(m.id_course_members) + '/drop', {}).then(function (res) {
                        if (!res.ok) {
                            self.busy = '';
                            self.members.error = res.error.message;
                            return;
                        }
                        self.reloadMembers();
                    });
                });
            },

            // ---------- ลงทะเบียนนิสิต ----------
            isInside: function (c) {
                var m = this.offeringMembers[c.id_users];
                return !!(m && m.enrollment_status !== 'dropped');
            },
            isPicked: function (c) {
                return !!this.en.picked[c.id_users];
            },
            togglePick: function (c, on) {
                var picked = Object.assign({}, this.en.picked);
                if (on) {
                    picked[c.id_users] = c;
                } else {
                    delete picked[c.id_users];
                }
                this.en.picked = picked;
            },
            pickAll: function (on) {
                var picked = Object.assign({}, this.en.picked);
                this.enOpen.forEach(function (c) {
                    if (on) {
                        picked[c.id_users] = c;
                    } else {
                        delete picked[c.id_users];
                    }
                });
                this.en.picked = picked;
            },
            pickCodes: function () {
                var self = this;
                var codes = this.en.codes.split(/[\s,;]+/).filter(Boolean);
                var picked = Object.assign({}, this.en.picked);
                var found = 0;
                var inside = 0;
                var missing = [];
                codes.forEach(function (code) {
                    var c = self.en.list.filter(function (x) { return String(x.student_code) === code; })[0];
                    if (!c) {
                        missing.push(code);
                    } else if (self.isInside(c)) {
                        inside++;
                    } else {
                        picked[c.id_users] = c;
                        found++;
                    }
                });
                this.en.picked = picked;
                this.en.year = '';
                this.en.q = '';
                this.en.pickMsg = 'เลือกแล้ว ' + found + ' คน' + (inside ? ' · อยู่ในวิชาแล้ว ' + inside + ' คน' : '') + (missing.length ? ' · ไม่พบ ' + missing.length + ' คน (' + missing.slice(0, 5).join(', ') + (missing.length > 5 ? '…' : '') + ')' : '');
            },
            loadCandidates: function () {
                var self = this;
                var pv = root.dataset.pv;
                this.en.state = 'loading';
                return Promise.all([
                    Api.get('/api/admin/students?status=studying&limit=200&program_versions_id=' + encodeURIComponent(pv)),
                    Api.get('/program-versions/' + encodeURIComponent(pv) + '/courses')
                ]).then(function (r) {
                    if (!r[0].ok) {
                        self.en.error = r[0].error.message;
                        self.en.list = [];
                        self.en.state = 'ready';
                        return;
                    }
                    self.en.list = (r[0].data.students || []).filter(function (c) {
                        return c.active !== false && c.enrollment && String(c.enrollment.program_versions_id) === String(pv) && c.enrollment.status === 'studying';
                    }).sort(function (a, b) { return String(a.student_code).localeCompare(String(b.student_code)); });
                    var pvc = r[1].ok ? (r[1].data.courses || r[1].data.program_version_courses || []) : [];
                    var mine = pvc.filter(function (x) { return String(x.courses_id || x.course_id) === root.dataset.course; })[0];
                    if (mine && self.enYears.indexOf(String(mine.year_level)) !== -1) {
                        self.en.year = String(mine.year_level);
                    }
                    self.en.state = 'ready';
                });
            },
            openEnroll: function (trigger) {
                var self = this;
                var noPerm = !Api.can('user.manage');
                this.en = {
                    noPerm: noPerm, state: 'idle', list: [], section: this.sections.length ? String(this.sections[0].id_sections) : '', year: '', q: '', codes: '', pickMsg: '', progress: '',
                    error: !noPerm && !this.sections.length ? 'ยังไม่มีกลุ่มเรียน กรุณาเพิ่มกลุ่มเรียนก่อน' : '', busy: false, picked: {}
                };
                this.$nextTick(function () { self.enrollDialog.open(trigger, noPerm || !self.sections.length ? self.$refs.enrollClose : self.$refs.enSection); });
                if (!noPerm && this.sections.length) {
                    this.loadCandidates();
                }
            },
            enrollSave: function () {
                var self = this;
                var en = this.en;
                var list = Object.keys(en.picked).map(function (k) { return en.picked[k]; });
                var sectionId = en.section;
                var section = this.sections.filter(function (s) { return String(s.id_sections) === sectionId; })[0];
                var members = this.offeringMembers;
                var ok = 0;
                var fails = [];
                var i = 0;
                en.error = '';
                en.busy = true;
                (function next() {
                    if (i >= list.length) {
                        en.busy = false;
                        en.picked = {};
                        en.progress = '';
                        self.load();
                        if (fails.length) {
                            en.error = 'ลงทะเบียนสำเร็จ ' + ok + ' คน · ไม่สำเร็จ ' + fails.length + ' คน: ' + fails.slice(0, 3).join(' / ') + (fails.length > 3 ? ' …' : '');
                        }
                        if (ok) {
                            UI.toast('ลงทะเบียนนิสิต ' + ok + ' คนเข้ากลุ่ม ' + (section ? section.section_no : ''), 'success');
                        }
                        return;
                    }
                    var c = list[i++];
                    en.progress = 'กำลังลงทะเบียน ' + i + ' / ' + list.length + '…';
                    var old = members[c.id_users];
                    var call = old && old.enrollment_status === 'dropped'
                        ? Api.post('/course-members/' + encodeURIComponent(old.id_course_members), { enrollment_status: 'enrolled', section_id: parseInt(sectionId, 10) })
                        : Api.post('/sections/' + encodeURIComponent(sectionId) + '/members', { user_id: c.id_users, enrollments_id: c.enrollment.id_enrollments });
                    call.then(function (res) {
                        if (res.ok) {
                            ok++;
                        } else {
                            fails.push(c.student_code + ' ' + res.error.message);
                        }
                        next();
                    });
                })();
            }
        },
        mounted: function () {
            var self = this;
            this.sectionDialog = UI.modal(this.$refs.sectionModal);
            this.membersDialog = UI.modal(this.$refs.membersModal);
            if (this.canManage) {
                this.enrollDialog = UI.modal(this.$refs.enrollModal);
            }
            this.load().then(function () {
                if (self.canManage) {
                    loadPeople().then(function (people) {
                        self.people = Object.assign({}, people, self.people);
                    });
                }
            });
        }
    });
})();
