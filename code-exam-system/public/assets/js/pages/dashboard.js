(function () {
    'use strict';

    if (!window.Api || !window.VueKit) {
        return;
    }

    // ---------- ข้อความ ----------
    var targetLabels = { all: 'ทุกคน', student: 'นิสิต', teacher: 'อาจารย์', admin: 'ผู้ดูแลระบบ' };
    var methodLabels = { password: 'รหัสผ่าน', google: 'Google', sso: 'SSO' };
    var contentTypes = { text: 'ข้อความ', file: 'ไฟล์', video: 'วิดีโอ', link: 'ลิงก์', mixed: 'หลายรูปแบบ', pdf: 'ไฟล์ PDF' };
    var thMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

    // ---------- ตัวช่วย ----------
    function timeLabel(value) {
        var d = new Date(String(value).replace(' ', 'T'));
        if (isNaN(d)) {
            return '';
        }
        var today = new Date();
        if (d.toDateString() === today.toDateString()) {
            return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
        }
        var y = new Date(today);
        y.setDate(today.getDate() - 1);
        if (d.toDateString() === y.toDateString()) {
            return 'เมื่อวาน';
        }
        return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
    }

    function thDate(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || '');
        return m ? +m[3] + ' ' + thMonths[+m[2] - 1] + ' ' + (+m[1] + 543) : '';
    }

    function todayIso() {
        var d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    function count(n, max) {
        return n >= max ? max.toLocaleString('th-TH') + '+' : n.toLocaleString('th-TH');
    }

    function th(n) {
        return n.toLocaleString('th-TH');
    }

    function loadTerm() {
        return Api.get('/academic-terms').then(function (res) {
            var terms = res.ok ? (res.data.academic_terms || []) : [];
            return terms.filter(function (t) { return t.status === 'active'; })[0] || null;
        });
    }

    function newest(list, key) {
        return list.slice().sort(function (a, b) { return String(b[key] || '').localeCompare(String(a[key] || '')); });
    }

    // ---------- หน้าหลักผู้ดูแล (Vue) ----------
    var adminRoot = document.getElementById('dashAdmin');
    if (adminRoot) {
        var tileDefs = [];
        try {
            tileDefs = JSON.parse(adminRoot.dataset.tiles || '[]');
        } catch (e) {
            tileDefs = [];
        }

        VueKit.mount(adminRoot, {
            name: 'dashboard-admin',
            data: function () {
                return {
                    methodLabels: methodLabels,
                    canSettings: Api.can('system.settings'),
                    term: null,
                    tiles: tileDefs.map(function (t) { return { key: t[0], label: t[1], href: t[2], value: '—', sub: 'กำลังโหลด…' }; }),
                    news: { state: 'loading', items: [] },
                    logs: { state: 'loading', items: [] },
                    logins: { state: 'loading', items: [], total: null }
                };
            },
            computed: {
                termLabel: function () {
                    return this.term ? this.term.term_no + '/' + this.term.academic_year : '';
                }
            },
            methods: {
                timeLabel: timeLabel,
                has: function (key) {
                    return this.tiles.some(function (t) { return t.key === key; });
                },
                tile: function (key, value, sub) {
                    this.tiles.forEach(function (t) {
                        if (t.key === key) {
                            t.value = value;
                            t.sub = sub;
                        }
                    });
                },
                fail: function (key) {
                    this.tile(key, '—', 'โหลดข้อมูลไม่สำเร็จ');
                },
                newsMeta: function (a) {
                    var files = (a.attachments || []).length;
                    return ['ถึง' + (targetLabels[a.target_role] || 'ทุกคน'), thDate(a.created_at), files ? 'ไฟล์แนบ ' + files : null].filter(Boolean).join(' · ');
                },
                logText: function (l) {
                    return String(l.reason || l.action || '').replace(/\s*\(FR-\d+\)\s*$/, '');
                },

                // ---------- ตัวเลขสรุป ----------
                loadTiles: function (termReady) {
                    var self = this;
                    if (this.has('users')) {
                        Promise.all([Api.get('/api/admin/users?limit=200'), Api.get('/api/admin/users?active=0&limit=200')]).then(function (r) {
                            if (!r[0].ok) {
                                self.fail('users');
                                return;
                            }
                            var all = (r[0].data.users || []).length;
                            var off = r[1].ok ? (r[1].data.users || []).length : 0;
                            self.tile('users', count(all, 200), 'ใช้งานอยู่ ' + th(Math.max(0, all - off)) + ' · ระงับ ' + th(off));
                        });
                    }
                    if (this.has('instructors') || this.has('students')) {
                        Api.get('/api/admin/roles').then(function (res) {
                            if (!res.ok) {
                                self.fail('instructors');
                                self.fail('students');
                                return;
                            }
                            var roles = res.data.roles || [];
                            var n = function (name) {
                                var r = roles.filter(function (x) { return x.name === name; })[0];
                                return r ? Number(r.user_count) || 0 : 0;
                            };
                            self.tile('instructors', th(n('teacher') + n('instructor')), 'เจ้าหน้าที่วิชาการ ' + n('academic_staff') + ' คน');
                            self.tile('students', th(n('student')), 'กำลังโหลด…');
                            Api.get('/api/admin/students?status=studying&limit=200').then(function (s) {
                                self.tile('students', th(n('student')), s.ok ? 'กำลังศึกษา ' + count((s.data.students || []).length, 200) + ' คน' : '');
                            });
                        });
                    }
                    if (this.has('programs')) {
                        Api.get('/programs').then(function (res) {
                            if (!res.ok) {
                                self.fail('programs');
                                return;
                            }
                            var list = res.data.programs || [];
                            var active = list.filter(function (p) { return p.status === 'active'; }).length;
                            self.tile('programs', th(list.length), 'ใช้งานอยู่ ' + active + ' หลักสูตร');
                        });
                    }
                    if (this.has('courses') || this.has('offerings')) {
                        Promise.all([Api.get('/courses'), termReady]).then(function (r) {
                            var total = r[0].ok ? (r[0].data.courses || []).length : null;
                            var term = r[1];
                            if (total === null) {
                                self.fail('courses');
                            }
                            if (!term) {
                                self.tile('courses', total === null ? '—' : th(total), 'ยังไม่ได้ตั้งภาคการศึกษาปัจจุบัน');
                                self.tile('offerings', '—', 'ยังไม่ได้ตั้งภาคการศึกษาปัจจุบัน');
                                return;
                            }
                            Api.get('/course-offerings?academic_terms_id=' + encodeURIComponent(term.id_academic_terms)).then(function (res) {
                                var offers = res.ok ? res.data.course_offerings || [] : [];
                                var ids = {};
                                offers.forEach(function (o) { ids[o.courses_id] = true; });
                                if (total !== null) {
                                    self.tile('courses', th(total), 'เปิดสอนภาคนี้ ' + Object.keys(ids).length + ' วิชา');
                                }
                                self.tile('offerings', th(offers.length), 'ภาคการศึกษา ' + term.term_no + '/' + term.academic_year);
                            });
                        });
                    }
                    if (this.has('logins')) {
                        var day = todayIso();
                        Promise.all([Api.get('/api/admin/login-logs?date_from=' + day + '&limit=1'), Api.get('/api/admin/login-logs?date_from=' + day + '&is_success=0&limit=1')]).then(function (r) {
                            if (!r[0].ok) {
                                self.fail('logins');
                                return;
                            }
                            var fail = r[1].ok ? Number(r[1].data.total) || 0 : 0;
                            self.tile('logins', th(Number(r[0].data.total) || 0), fail ? 'ไม่สำเร็จ ' + fail + ' ครั้ง' : 'ไม่มีการเข้าสู่ระบบที่ล้มเหลว');
                        });
                    }
                },

                // ---------- รายการ ----------
                loadLists: function () {
                    var self = this;
                    Api.get(this.canSettings ? '/api/admin/announcements?limit=3' : '/announcements').then(function (res) {
                        self.news = { state: res.ok ? 'ready' : 'error', items: res.ok ? newest(res.data.announcements || [], 'created_at').slice(0, 3) : [] };
                    });
                    if (!this.canSettings) {
                        return;
                    }
                    Api.get('/audit-logs?limit=5').then(function (res) {
                        self.logs = { state: res.ok ? 'ready' : 'error', items: res.ok ? (res.data.logs || []).slice(0, 5) : [] };
                    });
                    Api.get('/api/admin/login-logs?limit=6').then(function (res) {
                        var items = res.ok ? res.data.logs || [] : [];
                        self.logins = { state: res.ok ? 'ready' : 'error', items: items, total: items.length ? (Number(res.data.total) || items.length) : null };
                    });
                }
            },
            mounted: function () {
                var self = this;
                var termReady = loadTerm().then(function (t) {
                    self.term = t;
                    return t;
                });
                this.loadTiles(termReady);
                this.loadLists();
            }
        });
        return;
    }

    // ---------- หน้าหลักอาจารย์ (Vue) ----------
    var teacherRoot = document.getElementById('teacherHome');
    if (!teacherRoot) {
        return;
    }
    var me = teacherRoot.dataset.user;

    function loadTeaching() {
        return Promise.all([Api.get('/course-offerings'), Api.get('/academic-terms')]).then(function (r) {
            var offerings = (r[0].ok ? r[0].data.course_offerings || [] : []).filter(function (o) { return o.status === 'open'; });
            var terms = r[1].ok ? r[1].data.academic_terms || [] : [];
            var current = terms.filter(function (t) { return t.status === 'active'; })[0];
            return Promise.all(offerings.map(function (o) {
                return Api.get('/course-offerings/' + encodeURIComponent(o.id_course_offerings) + '/sections').then(function (sr) {
                    var secs = sr.ok ? sr.data.sections || [] : [];
                    return Promise.all(secs.map(function (sec) {
                        return Api.get('/sections/' + encodeURIComponent(sec.id_sections) + '/staff').then(function (st) {
                            var staff = st.ok ? st.data.staff || [] : [];
                            return staff.some(function (p) { return String(p.user_id) === me; }) ? sec.section_no : null;
                        });
                    })).then(function (nos) {
                        nos = nos.filter(Boolean);
                        return nos.length ? { o: o, sections: nos, current: !!current && String(current.id_academic_terms) === String(o.academic_terms_id) } : null;
                    });
                });
            })).then(function (rows) {
                return {
                    term: current || null,
                    rows: rows.filter(Boolean).sort(function (a, b) {
                        return (b.current ? 1 : 0) - (a.current ? 1 : 0) || String(a.o.course_code).localeCompare(String(b.o.course_code));
                    })
                };
            });
        });
    }

    function loadContents(rows) {
        var seen = {};
        var courses = rows.filter(function (row) {
            if (seen[row.o.courses_id]) {
                return false;
            }
            seen[row.o.courses_id] = true;
            return true;
        });
        return Promise.all(courses.map(function (row) {
            return Api.get('/courses/' + encodeURIComponent(row.o.courses_id) + '/learning-contents').then(function (res) {
                return (res.ok ? res.data.learning_contents || [] : []).map(function (c) { return Object.assign({}, c, { row: row }); });
            });
        })).then(function (lists) {
            return [].concat.apply([], lists).sort(function (a, b) {
                return String(b.updated_at || b.created_at || '').localeCompare(String(a.updated_at || a.created_at || ''));
            });
        });
    }

    VueKit.mount(teacherRoot, {
        name: 'dashboard-teacher',
        data: function () {
            return {
                name: teacherRoot.dataset.name || '',
                contentTypes: contentTypes,
                term: null,
                announce: null,
                teaching: { state: 'loading', rows: [] },
                contents: { state: 'loading', items: [] }
            };
        },
        computed: {
            termLabel: function () {
                return this.term ? this.term.term_no + '/' + this.term.academic_year : '';
            }
        },
        methods: {
            timeLabel: timeLabel,
            thDate: thDate
        },
        mounted: function () {
            var self = this;
            Api.get('/announcements').then(function (res) {
                self.announce = res.ok ? newest(res.data.announcements || [], 'created_at')[0] || null : null;
            });
            if (!Api.can('course.view')) {
                loadTerm().then(function (t) { self.term = t; });
                this.teaching.state = 'ready';
                this.contents.state = 'ready';
                return;
            }
            loadTeaching().then(function (res) {
                self.term = res.term;
                self.teaching = { state: 'ready', rows: res.rows };
                if (!res.rows.length) {
                    self.contents = { state: 'ready', items: [] };
                    return null;
                }
                return loadContents(res.rows).then(function (items) {
                    self.contents = { state: 'ready', items: items };
                });
            });
        }
    });
})();
