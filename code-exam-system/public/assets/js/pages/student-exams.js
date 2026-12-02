(function () {
    'use strict';

    if (!window.Stu || !window.VueKit || !document.getElementById('seApp')) {
        return;
    }
    var S = window.Stu;

    // ---------- ข้อความ ----------
    var tabs = [
        ['now', 'สอบได้ตอนนี้', ['in_progress', 'open']],
        ['upcoming', 'กำลังจะเปิด', ['upcoming']],
        ['past', 'สอบแล้ว', ['done', 'missed']],
        ['all', 'ทั้งหมด', null]
    ];
    var order = { in_progress: 0, open: 1, upcoming: 2, done: 3, missed: 4 };
    var grantLabels = { make_up: 'สอบซ่อม', late: 'สอบช้า', legacy: 'สอบย้อนหลัง' };
    var reqStatusLabels = { pending: ['รอพิจารณา', 'upcoming'], approved: ['อนุมัติ', 'open'], rejected: ['ไม่อนุมัติ', 'missed'], cancelled: ['ยกเลิกแล้ว', ''] };

    // ---------- ตัวช่วย ----------
    function courseKey(x) {
        return x.courses_id ? String(x.courses_id) : 'code:' + (x.course_code || '');
    }

    function inTab(x, key) {
        var t = tabs.filter(function (z) { return z[0] === key; })[0];
        return !t || !t[2] || t[2].indexOf(x._state) !== -1;
    }

    function emptyReq() {
        return { exam: null, reason: '', file: '', reasonError: '', fileError: '', error: '', busy: false };
    }

    // ---------- การสอบของฉัน (Vue) ----------
    VueKit.mount('#seApp', {
        name: 'student-exams',
        data: function () {
            return {
                tabs: tabs,
                grantLabels: grantLabels,
                state: 'loading',
                error: null,
                exams: [],
                enrolled: [],
                requests: [],
                course: new URLSearchParams(window.location.search).get('course') || '',
                q: '',
                tab: null,
                skew: 0,
                clock: Date.now(),
                req: emptyReq()
            };
        },
        computed: {
            courseOptions: function () {
                var options = {};
                var keys = [];
                var add = function (key, code, name, current) {
                    if (!options[key]) {
                        options[key] = { key: key, code: code, name: name, current: current, n: 0 };
                        keys.push(key);
                    }
                };
                this.enrolled.filter(function (c) { return c.enrollment_status !== 'dropped'; }).forEach(function (c) {
                    add(String(c.courses_id), c.course_code, c.course_name, c.term_status === 'active');
                });
                this.exams.forEach(function (x) {
                    var k = courseKey(x);
                    add(k, x.course_code, x.course_name, false);
                    options[k].n++;
                });
                keys.sort(function (a, b) {
                    return (options[b].current ? 1 : 0) - (options[a].current ? 1 : 0) || String(options[a].code).localeCompare(String(options[b].code));
                });
                return keys.map(function (k) {
                    var o = options[k];
                    return { key: k, text: [o.code, o.name].filter(Boolean).join(' ') + ' (' + o.n + ')' };
                });
            },
            filtered: function () {
                var course = this.course;
                var term = this.q.trim().toLowerCase();
                return this.exams.filter(function (x) {
                    return (!course || courseKey(x) === course)
                        && (!term || [x.title, x.course_code, x.course_name].join(' ').toLowerCase().indexOf(term) !== -1);
                });
            },
            counts: function () {
                var shown = this.filtered;
                var c = {};
                tabs.forEach(function (t) {
                    c[t[0]] = shown.filter(function (x) { return inTab(x, t[0]); }).length;
                });
                return c;
            },
            shown: function () {
                var tab = this.tab;
                return this.filtered.filter(function (x) { return inTab(x, tab); }).sort(function (a, b) {
                    var d = order[a._state] - order[b._state];
                    if (d) {
                        return d;
                    }
                    var ta = S.parseSql(a.open_at) || 0;
                    var tb = S.parseSql(b.open_at) || 0;
                    return a._state === 'done' || a._state === 'missed' ? tb - ta : ta - tb;
                });
            },
            filteredOut: function () {
                return !!(this.course || this.q.trim());
            },
            emptyTitle: function () {
                if (this.filteredOut) {
                    return 'ไม่พบการสอบที่ตรงกับที่เลือก';
                }
                return this.tab === 'now' ? 'ตอนนี้ยังไม่มีชุดสอบที่เปิดให้ทำ'
                    : this.tab === 'upcoming' ? 'ยังไม่มีกำหนดสอบที่จะมาถึง' : 'ยังไม่มีการสอบที่ทำไปแล้ว';
            }
        },
        watch: {
            course: function (value) {
                var p = new URLSearchParams(window.location.search);
                if (value) {
                    p.set('course', value);
                } else {
                    p.delete('course');
                }
                var qs = p.toString();
                window.history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : ''));
            }
        },
        methods: {
            courseText: function (x) {
                return [x.course_code, x.course_name].filter(Boolean).join(' ');
            },
            facts: function (x) {
                var f = [];
                if (x.duration_min) {
                    f.push(x.duration_min + ' นาที');
                }
                if (x.total_questions) {
                    f.push(x.total_questions + ' ข้อ');
                }
                f.push('สอบไปแล้ว ' + (Number(x.attempts_used) || 0) + '/' + (Number(x.max_attempts) || 1) + ' ครั้ง');
                return f.join(' · ');
            },
            clearFilters: function () {
                var self = this;
                this.course = '';
                this.q = '';
                this.$nextTick(function () {
                    if (self.$refs.course) {
                        self.$refs.course.focus();
                    }
                });
            },
            restate: function () {
                var now = new Date(Date.now() + this.skew);
                this.exams = this.exams.map(function (x) {
                    return Object.assign({}, x, { _state: S.examState(x, now) });
                });
            },

            // ---------- โหลดข้อมูล ----------
            load: function () {
                var self = this;
                this.state = 'loading';
                Promise.all([S.load('/me/exams'), S.load('/me/courses')]).then(function (r) {
                    if (r[0].state === 'error') {
                        self.state = 'error';
                        self.error = r[0].error;
                        return;
                    }
                    var now = S.serverNow(r[0].data);
                    self.skew = now - new Date();
                    self.clock = Date.now() + self.skew;
                    self.enrolled = r[1].state === 'ok' ? r[1].data.courses || [] : [];
                    self.exams = (r[0].data.exams || []).map(function (x) {
                        return Object.assign({}, x, { _state: S.examState(x, now) });
                    });
                    if (self.course && !self.courseOptions.some(function (o) { return o.key === self.course; })) {
                        self.course = '';
                    }
                    var c = self.counts;
                    self.tab = self.tab || (c.now ? 'now' : c.upcoming ? 'upcoming' : 'all');
                    self.state = 'ready';
                });
            },

            // ---------- คำร้องขอสอบซ่อม ----------
            loadRequests: function () {
                var self = this;
                return Api.get('/me/make-up-requests').then(function (res) {
                    self.requests = res.ok ? (res.data.make_up_requests || []).slice().sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); }) : [];
                });
            },
            reqFor: function (x) {
                return this.requests.filter(function (r) { return String(r.exams_id) === String(x.id_exams) && r.status !== 'cancelled'; })[0] || null;
            },
            reqStatus: function (r) {
                return reqStatusLabels[r.status] || [r.status, ''];
            },
            openReq: function (trigger, x) {
                var self = this;
                this.req = Object.assign(emptyReq(), { exam: x });
                this.$nextTick(function () { self.reqDialog.open(trigger, self.$refs.reason); });
            },
            saveReq: function () {
                var self = this;
                var req = this.req;
                var reason = req.reason.trim();
                var file = req.file.trim();
                req.reasonError = '';
                req.fileError = '';
                req.error = '';
                if (!reason) {
                    req.reasonError = 'กรุณาระบุเหตุผลที่ขาดสอบ';
                    this.$refs.reason.focus();
                    return;
                }
                if (file && !/^https?:\/\/\S+$/i.test(file)) {
                    req.fileError = 'ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://';
                    this.$refs.file.focus();
                    return;
                }
                var body = { exams_id: req.exam.id_exams, requested_format: 'same', request_reason: reason };
                if (file) {
                    body.evidence_file = file;
                }
                req.busy = true;
                Api.post('/me/make-up-requests', body).then(function (res) {
                    req.busy = false;
                    if (!res.ok) {
                        req.error = res.error.message;
                        return;
                    }
                    self.$nextTick(function () { self.reqDialog.close(); });
                    UI.toast('ส่งคำร้องขอสอบซ่อมแล้ว รออาจารย์พิจารณา', 'success');
                    self.loadRequests();
                });
            },
            cancelReq: function (r) {
                var self = this;
                UI.confirm({ title: 'ยกเลิกคำร้องขอสอบซ่อม?', text: r.exam_title, ok: 'ยกเลิกคำร้อง', danger: true }).then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    Api.post('/me/make-up-requests/' + encodeURIComponent(r.id_exam_make_up_requests) + '/cancel', {}).then(function (res) {
                        if (!res.ok) {
                            UI.toast(res.error.message, 'error');
                            return;
                        }
                        UI.toast('ยกเลิกคำร้องแล้ว', 'success');
                        self.loadRequests();
                    });
                });
            }
        },
        mounted: function () {
            var self = this;
            this.reqDialog = UI.modal(this.$refs.reqModal);
            this.loadRequests().then(function () { self.load(); });
            setInterval(function () {
                self.clock = Date.now() + self.skew;
            }, 1000);
            setInterval(function () {
                if (self.exams.length) {
                    self.restate();
                }
            }, 30000);
        }
    });
})();
