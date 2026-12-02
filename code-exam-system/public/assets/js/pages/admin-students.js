(function () {
    'use strict';

    var root = document.getElementById('adminStudents');
    if (!window.Api || !window.VueKit || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var statusLabels = { studying: 'กำลังศึกษา', suspended: 'พักการศึกษา', resigned: 'ลาออก', graduated: 'สำเร็จการศึกษา', dismissed: 'พ้นสภาพ' };
    var statusBadge = { studying: 'active', suspended: 'inactive', resigned: 'archived', graduated: 'published', dismissed: 'closed' };
    var memberStatus = { enrolled: 'กำลังเรียน', dropped: 'นำออกแล้ว', completed: 'เรียนจบแล้ว' };
    var memberBadge = { enrolled: 'active', dropped: 'archived', completed: 'published' };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var PAGE = 200;

    // ---------- ตัวช่วย ----------
    function dateText(v, time) {
        var m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(v || '');
        if (!m) {
            return '—';
        }
        return +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) + (time && m[4] ? ' ' + m[4] + ':' + m[5] + ' น.' : '');
    }

    function shortDate(value) {
        if (!value) {
            return '—';
        }
        var d = new Date(String(value).replace(' ', 'T'));
        return isNaN(d) ? value : d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
    }

    function initials(name) {
        var parts = String(name || '').replace(/^(นาย|นางสาว|นาง)/, '').trim().split(/\s+/);
        return (parts[0] || '?').charAt(0) + (parts[1] ? parts[1].charAt(0) : '');
    }

    function versionLabel(v) {
        return v.code + ' ' + v.name + ' · ฉบับ ' + v.version_no + (v.status === 'archived' ? ' (เลิกใช้)' : '');
    }

    function termLabel(t) {
        return 'ภาค ' + t.term_no + '/' + t.academic_year + (t.status === 'active' ? ' (ปัจจุบัน)' : '');
    }

    var manage = root.dataset.manage === '1';
    var timer = null;
    var rosterToken = 0;

    // ---------- จัดการนิสิต (Vue) ----------
    VueKit.mount(root, {
        name: 'admin-students',
        data: function () {
            return {
                manage: manage,
                tab: manage ? 'reg' : 'roster',
                statusLabels: statusLabels,
                statusBadge: statusBadge,
                memberStatus: memberStatus,
                memberBadge: memberBadge,
                versions: [],
                terms: [],
                reg: { q: '', program: '', year: '', status: '', list: [], more: false, busy: false, loaded: false, error: '' },
                roster: { terms: [], termId: '', termMsg: 'กำลังโหลด…', offerings: [], offeringId: '', offeringMsg: 'เลือกภาคการศึกษาก่อน', sections: [], sectionId: '', members: [], q: '', loading: false, error: '', msg: '' },
                hist: { list: [], loading: false, done: false, error: '' },
                detail: { data: null, loading: false, error: '' },
                en: { editing: null, program: '', year: '1', status: 'studying', admission: '', started: '', graduated: '', term: '', reason: '', error: '', busy: false },
                pr: { program: '', from: '1', to: '2', term: '', note: '', targets: [], picked: {}, loading: false, error: '', busy: false }
            };
        },
        computed: {
            tabs: function () {
                return manage
                    ? [{ id: 'reg', label: 'ทะเบียนนิสิต' }, { id: 'roster', label: 'รายชื่อตามรายวิชา' }, { id: 'hist', label: 'ประวัติการเลื่อนชั้นปี' }]
                    : [{ id: 'roster', label: 'รายชื่อตามรายวิชา' }];
            },
            regStats: function () {
                var count = { total: this.reg.list.length };
                this.reg.list.forEach(function (s) {
                    var st = s.enrollment ? s.enrollment.status : 'none';
                    count[st] = (count[st] || 0) + 1;
                });
                return [['total', 'นิสิตในรายการ'], ['studying', statusLabels.studying], ['suspended', statusLabels.suspended], ['graduated', statusLabels.graduated], ['none', 'ยังไม่ลงทะเบียนหลักสูตร']]
                    .filter(function (c) { return c[0] !== 'none' || count.none; })
                    .map(function (c) { return { key: c[0], label: c[1], count: count[c[0]] || 0 }; });
            },
            sectionNo: function () {
                var map = {};
                this.roster.sections.forEach(function (s) { map[s.id_sections] = s.section_no; });
                return map;
            },
            rosterRows: function () {
                var q = this.roster.q.trim().toLowerCase();
                return this.roster.members.filter(function (m) {
                    return q === '' || (m.display_name || '').toLowerCase().indexOf(q) !== -1 || (m.student_code || '').indexOf(q) !== -1;
                });
            },
            rosterMessage: function () {
                var r = this.roster;
                if (!r.offeringId) {
                    return 'เลือกรายวิชาเพื่อดูรายชื่อนิสิต';
                }
                if (r.msg) {
                    return r.msg;
                }
                if (!this.rosterRows.length) {
                    return r.members.length ? 'ไม่พบนิสิตตามคำค้น' : 'ยังไม่มีนิสิตในรายวิชานี้';
                }
                return '';
            },
            detailSub: function () {
                var s = this.detail.data && this.detail.data.student;
                return s ? [s.student_code, s.email, s.active ? null : 'บัญชีปิดใช้งาน'].filter(Boolean).join(' · ') : '';
            },
            enSub: function () {
                var s = this.detail.data && this.detail.data.student;
                var e = this.en.editing;
                return (s ? s.display_name : '') + (e ? ' · ' + e.program_code + ' ฉบับ ' + e.version_no : '');
            },
            yearChanged: function () {
                return !!this.en.editing && Number(this.en.year) !== Number(this.en.editing.current_year_level);
            },
            toYears: function () {
                var list = [];
                for (var y = Number(this.pr.from) + 1; y <= 8; y++) {
                    list.push(y);
                }
                return list;
            },
            pickedIds: function () {
                var p = this.pr.picked;
                return this.pr.targets.filter(function (s) { return p[s.enrollment.id_enrollments]; })
                    .map(function (s) { return Number(s.enrollment.id_enrollments); });
            },
            allPicked: function () {
                return this.pr.targets.length > 0 && this.pickedIds.length === this.pr.targets.length;
            }
        },
        methods: {
            dateText: dateText,
            shortDate: shortDate,
            initials: initials,
            versionLabel: versionLabel,
            termLabel: termLabel,

            // ---------- แท็บ ----------
            selectTab: function (id) {
                this.tab = id;
                if (id === 'hist') {
                    this.loadHistory();
                }
            },
            moveTab: function (i, step) {
                var list = this.tabs;
                var next = list[(i + step + list.length) % list.length];
                this.selectTab(next.id);
                this.$nextTick(function () { document.getElementById('tab-' + next.id).focus(); });
            },

            // ---------- ข้อมูลอ้างอิง ----------
            loadRefs: function () {
                var self = this;
                return Promise.all([Api.get('/programs'), Api.get('/academic-terms')]).then(function (r) {
                    self.terms = r[1].ok ? r[1].data.academic_terms || [] : [];
                    var programs = r[0].ok ? (r[0].data.programs || []).filter(function (p) { return Number(p.versions_count) > 0; }) : [];
                    return Promise.all(programs.map(function (p) {
                        return Api.get('/programs/' + encodeURIComponent(p.id_programs) + '/versions').then(function (res) {
                            return (res.ok ? res.data.versions || [] : []).map(function (v) {
                                return { id: v.id_program_versions, code: p.code, name: p.name, version_no: v.version_no, status: v.status };
                            });
                        });
                    }));
                }).then(function (lists) {
                    self.versions = [].concat.apply([], lists).sort(function (a, b) {
                        return (a.status === 'archived') - (b.status === 'archived') || a.code.localeCompare(b.code) || b.version_no - a.version_no;
                    });
                });
            },
            activeTermId: function () {
                var active = this.terms.filter(function (t) { return t.status === 'active'; })[0] || this.terms[0];
                return active ? String(active.id_academic_terms) : '';
            },

            // ---------- ทะเบียนนิสิต ----------
            loadStudents: function (more) {
                var self = this;
                var r = this.reg;
                var p = new URLSearchParams();
                if (r.q.trim()) {
                    p.set('q', r.q.trim());
                }
                if (r.program) {
                    p.set('program_versions_id', r.program);
                }
                if (r.year) {
                    p.set('year_level', r.year);
                }
                if (r.status) {
                    p.set('status', r.status);
                }
                p.set('limit', String(PAGE));
                p.set('offset', String(more ? r.list.length : 0));
                r.busy = true;
                Api.get('/api/admin/students?' + p.toString()).then(function (res) {
                    r.busy = false;
                    if (!res.ok) {
                        r.error = res.error.message;
                        return;
                    }
                    r.error = '';
                    var list = res.data.students || [];
                    r.list = more ? r.list.concat(list) : list;
                    r.more = list.length >= PAGE;
                    r.loaded = true;
                    if (self.tab === 'hist') {
                        self.loadHistory();
                    }
                });
            },
            searchLater: function () {
                var self = this;
                clearTimeout(timer);
                timer = setTimeout(function () { self.loadStudents(false); }, 300);
            },

            // ---------- รายชื่อตามรายวิชา ----------
            loadTerms: function () {
                var r = this.roster;
                Api.get('/academic-terms').then(function (res) {
                    if (!res.ok) {
                        r.termMsg = 'โหลดภาคการศึกษาไม่สำเร็จ';
                        r.error = res.error.message;
                        return;
                    }
                    r.terms = (res.data.academic_terms || []).slice().sort(function (a, b) {
                        return (b.academic_year - a.academic_year) || (b.term_no - a.term_no);
                    });
                    if (!r.terms.length) {
                        r.termMsg = 'ยังไม่มีภาคการศึกษา';
                        return;
                    }
                    var active = r.terms.filter(function (t) { return t.status === 'active'; })[0] || r.terms[0];
                    r.termId = String(active.id_academic_terms);
                    this.loadOfferings();
                }.bind(this));
            },
            loadOfferings: function () {
                var r = this.roster;
                var mine = ++rosterToken;
                r.offerings = [];
                r.offeringId = '';
                r.sections = [];
                r.sectionId = '';
                r.members = [];
                r.error = '';
                r.msg = '';
                r.offeringMsg = r.termId ? 'กำลังโหลด…' : 'เลือกภาคการศึกษาก่อน';
                if (!r.termId) {
                    return;
                }
                Api.get('/course-offerings?academic_terms_id=' + encodeURIComponent(r.termId)).then(function (res) {
                    if (mine !== rosterToken) {
                        return;
                    }
                    if (!res.ok) {
                        r.offeringMsg = 'โหลดรายวิชาไม่สำเร็จ';
                        r.error = res.error.message;
                        return;
                    }
                    r.offerings = res.data.course_offerings || [];
                    r.offeringMsg = r.offerings.length ? 'เลือกรายวิชา' : 'ภาคนี้ยังไม่มีรายวิชาที่เปิดสอน';
                });
            },
            loadSections: function () {
                var self = this;
                var r = this.roster;
                var mine = ++rosterToken;
                r.sections = [];
                r.sectionId = '';
                r.members = [];
                r.error = '';
                if (!r.offeringId) {
                    r.msg = '';
                    return;
                }
                r.msg = 'กำลังโหลด…';
                Api.get('/course-offerings/' + encodeURIComponent(r.offeringId) + '/sections').then(function (res) {
                    if (mine !== rosterToken) {
                        return;
                    }
                    if (!res.ok) {
                        r.error = res.error.message;
                        return;
                    }
                    r.sections = res.data.sections || [];
                    self.loadMembers();
                });
            },
            loadMembers: function () {
                var r = this.roster;
                var mine = ++rosterToken;
                var ids = r.sectionId ? [r.sectionId] : r.sections.map(function (s) { return String(s.id_sections); });
                r.members = [];
                r.error = '';
                if (!ids.length) {
                    r.msg = 'รายวิชานี้ยังไม่มีกลุ่มเรียน';
                    return;
                }
                r.msg = 'กำลังโหลด…';
                Promise.all(ids.map(function (id) { return Api.get('/sections/' + encodeURIComponent(id) + '/members'); })).then(function (list) {
                    if (mine !== rosterToken) {
                        return;
                    }
                    var failed = list.filter(function (x) { return !x.ok; })[0];
                    if (failed) {
                        r.error = failed.error.message;
                        return;
                    }
                    var members = [];
                    list.forEach(function (x) { members = members.concat(x.data.members || []); });
                    r.members = members.sort(function (a, b) { return String(a.student_code || '').localeCompare(String(b.student_code || '')); });
                    r.msg = '';
                });
            },

            // ---------- รายละเอียดนิสิต ----------
            openStudent: function (id, trigger) {
                var d = this.detail;
                d.loading = true;
                d.error = '';
                if (trigger) {
                    d.data = null;
                    this.dialogs.st.open(trigger);
                }
                Api.get('/api/admin/students/' + encodeURIComponent(id)).then(function (res) {
                    d.loading = false;
                    if (!res.ok) {
                        d.error = res.error.message;
                        return;
                    }
                    d.data = res.data;
                });
            },

            // ---------- ฟอร์มลงทะเบียน ----------
            openEnroll: function (e, trigger) {
                var self = this;
                var en = this.en;
                en.editing = e || null;
                en.error = '';
                en.program = this.versions.length ? String(this.versions[0].id) : '';
                en.year = String(e ? e.current_year_level || 1 : 1);
                en.status = e ? e.status : 'studying';
                en.admission = String(e ? e.admission_year : new Date().getFullYear() + 543);
                en.started = e && e.started_at ? e.started_at.slice(0, 10) : '';
                en.graduated = e && e.graduated_at ? e.graduated_at.slice(0, 10) : '';
                en.term = this.activeTermId();
                en.reason = '';
                this.$nextTick(function () {
                    self.dialogs.en.open(trigger, e ? self.$refs.enYear : self.$refs.enProgram);
                });
            },
            saveEnroll: function () {
                var self = this;
                var en = this.en;
                en.error = '';
                var adm = Number(en.admission);
                if (!adm || adm < 2500) {
                    en.error = 'ปีที่เข้าศึกษาต้องเป็นปี พ.ศ. เช่น ' + (new Date().getFullYear() + 543);
                    this.$refs.enAdmission.focus();
                    return;
                }
                if (en.status === 'graduated' && en.graduated && en.started && en.graduated < en.started) {
                    en.error = 'วันที่สำเร็จการศึกษาต้องไม่ก่อนวันที่เริ่มศึกษา';
                    this.$refs.enGraduated.focus();
                    return;
                }
                var body = {
                    admission_year: adm,
                    current_year_level: Number(en.year),
                    status: en.status,
                    graduated_at: en.status === 'graduated' && en.graduated ? en.graduated : null
                };
                if (en.started) {
                    body.started_at = en.started;
                }
                var student = this.detail.data.student;
                var path;
                if (en.editing) {
                    path = '/api/admin/enrollments/' + encodeURIComponent(en.editing.id_enrollments);
                    if (this.yearChanged) {
                        body.academic_terms_id = Number(en.term);
                        body.reason = en.reason.trim() || null;
                    }
                } else {
                    path = '/api/admin/students/' + encodeURIComponent(student.id_users) + '/enrollments';
                    body.program_versions_id = Number(en.program);
                }
                en.busy = true;
                Api.post(path, body).then(function (res) {
                    en.busy = false;
                    if (!res.ok) {
                        en.error = res.error.code === 'DUPLICATE_ACTIVE_ENROLLMENT' ? 'นิสิตคนนี้กำลังศึกษาในหลักสูตรรุ่นนี้อยู่แล้ว' : res.error.message;
                        return;
                    }
                    self.$nextTick(function () { self.dialogs.en.close(); });
                    UI.toast(en.editing ? 'บันทึกการลงทะเบียนแล้ว' : 'เพิ่มการลงทะเบียนหลักสูตรแล้ว');
                    self.openStudent(student.id_users);
                    self.loadStudents(false);
                });
            },

            // ---------- เลื่อนชั้นปี ----------
            openPromote: function (trigger) {
                var self = this;
                var pr = this.pr;
                pr.error = '';
                var active = this.versions.filter(function (v) { return v.status !== 'archived'; })[0];
                pr.program = active ? String(active.id) : '';
                pr.from = '1';
                pr.to = '2';
                pr.term = this.activeTermId();
                pr.note = '';
                this.loadTargets();
                this.$nextTick(function () { self.dialogs.pr.open(trigger, self.$refs.prProgram); });
            },
            fromChanged: function () {
                if (Number(this.pr.to) <= Number(this.pr.from)) {
                    this.pr.to = String(Number(this.pr.from) + 1);
                }
                this.loadTargets();
            },
            loadTargets: function () {
                var pr = this.pr;
                pr.loading = true;
                pr.targets = [];
                pr.picked = {};
                var p = new URLSearchParams({ program_versions_id: pr.program, year_level: pr.from, status: 'studying', limit: '200' });
                Api.get('/api/admin/students?' + p.toString()).then(function (res) {
                    pr.loading = false;
                    pr.targets = res.ok ? (res.data.students || []).filter(function (s) { return s.enrollment; }) : [];
                    var picked = {};
                    pr.targets.forEach(function (s) { picked[s.enrollment.id_enrollments] = true; });
                    pr.picked = picked;
                });
            },
            pickAll: function (on) {
                var picked = {};
                this.pr.targets.forEach(function (s) { picked[s.enrollment.id_enrollments] = on; });
                this.pr.picked = picked;
            },
            savePromote: function () {
                var self = this;
                var pr = this.pr;
                pr.error = '';
                var ids = this.pickedIds;
                if (!ids.length) {
                    return;
                }
                var v = this.versions.filter(function (x) { return String(x.id) === pr.program; })[0];
                var t = this.terms.filter(function (x) { return String(x.id_academic_terms) === pr.term; })[0];
                var from = Number(pr.from);
                var to = Number(pr.to);
                UI.confirm({
                    title: 'เลื่อนชั้นปีนิสิต ' + ids.length + ' คน?',
                    text: (v ? v.code + ' ฉบับ ' + v.version_no + ' · ' : '') + 'จากปี ' + from + ' เป็นปี ' + to + ' มีผลตั้งแต่ ' + (t ? termLabel(t) : '') + ' ระบบบันทึกเป็นประวัติการเลื่อนชั้น',
                    ok: 'เลื่อนชั้นปี'
                }).then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    pr.busy = true;
                    Api.post('/api/admin/students/promote', {
                        program_versions_id: Number(pr.program),
                        academic_terms_id: Number(pr.term),
                        from_year_level: from,
                        to_year_level: to,
                        note: pr.note.trim() || null,
                        enrollment_ids: ids.length === pr.targets.length ? null : ids
                    }).then(function (res) {
                        pr.busy = false;
                        if (!res.ok) {
                            pr.error = res.error.message;
                            return;
                        }
                        self.$nextTick(function () { self.dialogs.pr.close(); });
                        var n = (res.data.promoted_enrollment_ids || []).length || ids.length;
                        UI.toast('เลื่อนชั้นนิสิต ' + n + ' คนเป็นปี ' + to + ' แล้ว');
                        self.hist.done = false;
                        self.loadStudents(false);
                    });
                });
            },

            // ---------- ประวัติการเลื่อนชั้นปี ----------
            loadHistory: function () {
                var h = this.hist;
                if (h.done || h.loading) {
                    return;
                }
                h.loading = true;
                Api.get('/api/admin/students/promotion-batches?limit=100').then(function (res) {
                    h.loading = false;
                    h.done = true;
                    h.error = res.ok ? '' : res.error.message;
                    h.list = res.ok ? res.data.promotion_batches || [] : [];
                });
            }
        },
        mounted: function () {
            var self = this;
            this.dialogs = {};
            if (manage) {
                this.dialogs.st = UI.modal(this.$refs.stModal);
                this.dialogs.en = UI.modal(this.$refs.enModal);
                this.dialogs.pr = UI.modal(this.$refs.prModal);
                this.loadRefs().then(function () { self.loadStudents(false); });
            }
            this.loadTerms();
        }
    });
})();
