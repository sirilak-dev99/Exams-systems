(function () {
    'use strict';

    var root = document.getElementById('examProctor');
    if (!window.Api || !window.VueKit || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var examId = root.dataset.exam;
    var stLabels = { in_progress: 'กำลังทำ', submitted: 'ส่งแล้ว', not_taken: 'ยังไม่เข้าสอบ' };
    var stClass = { in_progress: 'live', submitted: 'published', not_taken: 'archived' };
    var examLabels = { live: 'กำลังสอบ', before: 'รอเริ่มสอบ', ended: 'หมดเวลาสอบ', closed: 'ปิดการสอบแล้ว', archived: 'เก็บถาวร', draft: 'ฉบับร่าง' };
    var examClass = { live: 'live', before: 'draft', ended: 'archived', closed: 'closed', archived: 'archived', draft: 'draft' };
    var ctrlLabels = { extend_time: 'ต่อเวลา', pause: 'พักการสอบ', resume: 'ให้สอบต่อ', force_exit: 'บังคับออก', close_early: 'ส่งข้อสอบทันที' };
    var ctrlActs = [
        ['extend_time', 'เพิ่มเวลาสอบให้นิสิต'],
        ['pause', 'ล็อกหน้าข้อสอบชั่วคราวตามจำนวนนาที'],
        ['resume', 'ปลดล็อกที่พักไว้ทันที'],
        ['force_exit', 'นิสิตต้องกรอกรหัสเข้าสอบใหม่เพื่อกลับเข้า คำตอบเดิมยังอยู่'],
        ['close_early', 'ส่งคำตอบที่ทำไว้แทนนิสิต ทำต่อไม่ได้']
    ];
    var ctrlNeedMin = { extend_time: true, pause: true };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var REFRESH_MS = 10000;

    // ---------- ตัวช่วย ----------
    function parseSql(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):?(\d{2})?/.exec(v || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null;
    }

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function hm(d) {
        return pad(d.getHours()) + ':' + pad(d.getMinutes());
    }

    function dayTime(v) {
        var d = parseSql(v);
        return d ? d.getDate() + ' ' + months[d.getMonth()] + ' ' + hm(d) : '—';
    }

    function span(ms) {
        var s = Math.max(0, Math.floor(ms / 1000));
        if (s >= 86400) {
            return Math.floor(s / 86400) + ' วัน ' + Math.floor(s / 3600) % 24 + ' ชม.';
        }
        var h = Math.floor(s / 3600);
        return (h ? h + ':' + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + pad(s % 60);
    }

    function num(v) {
        return String(Math.round(Number(v) * 100) / 100);
    }

    function clock(d) {
        return [d.getHours(), d.getMinutes(), d.getSeconds()].map(pad).join(':');
    }

    function emptyFix() {
        return { q: '', ver: '', newer: [], state: 'idle', reason: '', reasonError: '', error: '', busy: false };
    }

    function emptyCtrl() {
        return { act: 'extend_time', scope: '', min: 10, reason: '', minError: '', reasonError: '', error: '', busy: false };
    }

    var versionCache = {};
    var lastSig = null;

    // ---------- ห้องคุมสอบ (Vue) ----------
    VueKit.mount(root, {
        name: 'exam-proctor',
        data: function () {
            return {
                stLabels: stLabels,
                stClass: stClass,
                examLabels: examLabels,
                examClass: examClass,
                ctrlLabels: ctrlLabels,
                ctrlActs: ctrlActs,
                ctrlNeedMin: ctrlNeedMin,
                error: '',
                detail: null,
                offering: null,
                students: [],
                codes: [],
                codesLoaded: false,
                filter: '',
                sec: '',
                term: '',
                updated: '',
                busy: '',
                now: Date.now(),
                releases: [],
                events: { ok: true, list: [] },
                fix: emptyFix(),
                ctrl: emptyCtrl()
            };
        },
        computed: {
            needCode: function () {
                return Number(this.detail.exam.require_exam_code) === 1;
            },
            published: function () {
                return this.detail.exam.status === 'published';
            },
            canEditCodes: function () {
                var st = this.detail.exam.status;
                return this.needCode && (st === 'published' || st === 'draft');
            },
            status: function () {
                if (!this.detail) {
                    return '';
                }
                var x = this.detail.exam;
                var now = new Date(this.now);
                var open = parseSql(x.open_at);
                var close = parseSql(x.close_at);
                if (x.status !== 'published') {
                    return x.status;
                }
                if (open && now < open) {
                    return 'before';
                }
                return close && now > close ? 'ended' : 'live';
            },
            clockLabel: function () {
                return { live: 'ปิดรับคำตอบในอีก', before: 'เริ่มสอบในอีก', ended: 'หมดเวลาสอบแล้ว' }[this.status] || 'สถานะการสอบ';
            },
            clockMs: function () {
                if (!this.detail) {
                    return 0;
                }
                var x = this.detail.exam;
                return parseSql(this.status === 'live' ? x.close_at : x.open_at) - new Date(this.now);
            },
            meta: function () {
                var d = this.detail;
                return [
                    this.offering ? ['book', this.offering.course_code + ' ' + this.offering.course_name] : null,
                    (d.sections || []).length ? ['users', 'กลุ่ม ' + d.sections.map(function (s) { return s.section_no; }).join(', ')] : null,
                    ['list', d.total_questions + ' ข้อ · ' + num(d.total_score) + ' คะแนน'],
                    ['clock', d.exam.duration_min + ' นาทีต่อคน']
                ].filter(Boolean);
            },
            windowText: function () {
                var x = this.detail.exam;
                var open = parseSql(x.open_at);
                var close = parseSql(x.close_at);
                return open && close
                    ? 'ช่วงสอบ ' + dayTime(x.open_at) + ' – ' + (open.toDateString() === close.toDateString() ? hm(close) : dayTime(x.close_at)) + ' น.'
                    : '';
            },
            activeCodes: function () {
                var now = new Date(this.now);
                return this.codes.filter(function (c) { return c.status === 'active' && parseSql(c.valid_until) > now; });
            },
            pastCodes: function () {
                var live = this.activeCodes;
                return this.codes.filter(function (c) { return live.indexOf(c) === -1; }).slice(0, 3);
            },
            count: function () {
                var count = { in_progress: 0, submitted: 0, not_taken: 0 };
                this.students.forEach(function (s) { count[s.participation_status]++; });
                return count;
            },
            progressText: function () {
                var c = this.count;
                var n = this.students.length;
                return 'ส่งแล้ว ' + c.submitted + ' จาก ' + n + ' คน'
                    + (n ? ' (' + Math.round(c.submitted / n * 100) + '%)' : '')
                    + (c.in_progress ? ' · กำลังทำอยู่ ' + c.in_progress + ' คน' : '');
            },
            chips: function () {
                var c = this.count;
                return [['', 'ทั้งหมด', this.students.length], ['in_progress', 'กำลังทำ', c.in_progress], ['not_taken', 'ยังไม่เข้าสอบ', c.not_taken], ['submitted', 'ส่งแล้ว', c.submitted]];
            },
            rows: function () {
                var sec = this.sec;
                var filter = this.filter;
                var term = this.term.trim().toLowerCase();
                var order = { in_progress: 0, not_taken: 1, submitted: 2 };
                return this.students.filter(function (s) {
                    return (!sec || String(s.sections_id) === sec)
                        && (!filter || s.participation_status === filter)
                        && (!term || (String(s.student_code || '') + ' ' + s.display_name).toLowerCase().indexOf(term) !== -1);
                }).sort(function (a, b) {
                    return order[a.participation_status] - order[b.participation_status] || String(a.student_code || '').localeCompare(String(b.student_code || ''));
                });
            },
            live: function () {
                return this.students.filter(function (s) { return s.participation_status === 'in_progress'; });
            },

            // ---------- แก้ข้อสอบ ----------
            fixQuestion: function () {
                var id = this.fix.q;
                return ((this.detail && this.detail.questions) || []).filter(function (q) { return String(q.id_exam_questions) === id; })[0] || null;
            },
            fixHint: function () {
                var q = this.fixQuestion;
                if (!q) {
                    return '';
                }
                if (this.fix.state === 'loading') {
                    return 'กำลังโหลดฉบับของข้อนี้…';
                }
                return this.fix.newer.length
                    ? 'ตอนนี้ชุดสอบใช้ฉบับที่ ' + q.version_no + ' · นิสิตที่ยังทำอยู่จะเห็นฉบับใหม่'
                    : 'ยังไม่มีฉบับใหม่กว่าฉบับที่ ' + q.version_no + ' · แก้ไขข้อสอบในคลังก่อน แล้วกลับมาเลือกที่นี่';
            },
            fixEditUrl: function () {
                var q = this.fixQuestion;
                if (!q) {
                    return '#';
                }
                var back = '/exams?proctor=' + encodeURIComponent(examId) + '&fix=' + encodeURIComponent(q.id_exam_questions);
                return this.$url('/questions/create?edit=' + encodeURIComponent(q.questions_id) + '&return=' + encodeURIComponent(back));
            },

            // ---------- สั่งการ ----------
            ctrlTargets: function () {
                var scope = this.ctrl.scope;
                return this.live.filter(function (s) {
                    if (scope.indexOf('a:') === 0) {
                        return String(s.id_attempts) === scope.slice(2);
                    }
                    if (scope.indexOf('s:') === 0) {
                        return String(s.sections_id) === scope.slice(2);
                    }
                    return true;
                });
            },
            ctrlDanger: function () {
                return this.ctrl.act === 'close_early' || this.ctrl.act === 'force_exit';
            },
            ctrlSummary: function () {
                var act = this.ctrl.act;
                var n = this.ctrlTargets.length;
                var min = parseInt(this.ctrl.min, 10) || 0;
                var what = ctrlLabels[act] + (ctrlNeedMin[act] && min ? ' ' + min + ' นาที' : '');
                return n ? what + ' · มีผลกับนิสิตที่กำลังทำอยู่ ' + n + ' คน' : 'ตอนนี้ไม่มีนิสิตที่กำลังทำข้อสอบในขอบเขตนี้';
            }
        },
        watch: {
            clockMs: function () {
                this.drawClock();
            }
        },
        methods: {
            dayTime: dayTime,
            span: span,
            hmSql: function (v) {
                var d = parseSql(v);
                return d ? hm(d) : '';
            },
            shortText: function (t) {
                t = String(t || '');
                return t.length > 60 ? t.slice(0, 58) + '…' : t;
            },
            sectionName: function (id) {
                var sec = (this.detail.sections || []).filter(function (s) { return String(s.sections_id) === String(id); })[0];
                return sec ? 'กลุ่ม ' + sec.section_no : 'ทุกกลุ่มเรียน';
            },
            codeLeft: function (c) {
                return parseSql(c.valid_until) - new Date(this.now);
            },
            codeBar: function (c) {
                var total = parseSql(c.valid_until) - parseSql(c.valid_from);
                return total > 0 ? Math.max(0, Math.min(100, this.codeLeft(c) / total * 100)) : 0;
            },
            liveIn: function (sec) {
                return this.live.filter(function (s) { return String(s.sections_id) === String(sec.sections_id); }).length;
            },
            releaseTitle: function (r) {
                var q = (this.detail.questions || []).filter(function (z) { return String(z.id_exam_questions) === String(r.exam_question_id); })[0];
                return q ? 'ข้อ ' + q.sort_order : 'ข้อสอบ #' + r.questions_id;
            },
            drawClock: function () {
                var self = this;
                this.$nextTick(function () {
                    if (self.$refs.clock) {
                        UI.countdown(self.$refs.clock, self.clockMs);
                    }
                });
            },

            // ---------- โหลดข้อมูล ----------
            loadAll: function () {
                var self = this;
                if (!/^\d+$/.test(examId) || examId === '0') {
                    this.error = 'ไม่พบชุดสอบที่ต้องการ';
                    return;
                }
                Promise.all([
                    Api.get('/exams/' + encodeURIComponent(examId)),
                    Api.get('/course-offerings')
                ]).then(function (r) {
                    if (!r[0].ok) {
                        self.error = r[0].error.message;
                        return;
                    }
                    var x = r[0].data.exam;
                    self.offering = (r[1].ok ? r[1].data.course_offerings || [] : []).filter(function (o) { return String(o.id_course_offerings) === String(x.course_offerings_id); })[0] || null;
                    self.detail = r[0].data;
                    document.title = 'คุมสอบ ' + x.title + ' · ' + document.title.split('·').slice(1).join('·').trim();
                    self.drawClock();
                    self.refresh();
                    self.loadCodes();
                    self.loadReleases();
                    self.loadEvents();
                    self.timers = [setInterval(self.refresh, REFRESH_MS), setInterval(self.tick, 1000)];
                    self.reopenFix();
                });
            },
            tick: function () {
                this.now = Date.now();
                var now = new Date(this.now);
                var expired = this.codes.some(function (c) { return c.status === 'active' && c.wasActive && parseSql(c.valid_until) <= now; });
                if (expired) {
                    this.loadCodes();
                }
            },
            refresh: function () {
                var self = this;
                Api.get('/reports/exams/' + encodeURIComponent(examId) + '/scores').then(function (res) {
                    if (!res.ok) {
                        self.error = res.error.message;
                        return;
                    }
                    var next = res.data.students || [];
                    var sig = JSON.stringify(next);
                    if (sig === lastSig) {
                        return;
                    }
                    lastSig = sig;
                    self.students = next;
                    self.updated = 'ข้อมูลเปลี่ยนล่าสุด ' + clock(new Date()) + ' น. · ตรวจอัตโนมัติทุก ' + (REFRESH_MS / 1000) + ' วินาที';
                });
            },
            loadCodes: function () {
                var self = this;
                if (!this.needCode) {
                    return;
                }
                Api.get('/exams/' + encodeURIComponent(examId) + '/access-codes').then(function (res) {
                    var now = new Date();
                    self.codes = (res.ok ? res.data.access_codes || [] : []).map(function (c) {
                        return Object.assign({}, c, { wasActive: c.status === 'active' && parseSql(c.valid_until) > now });
                    });
                    self.codesLoaded = true;
                });
            },
            loadReleases: function () {
                var self = this;
                Api.get('/exams/' + encodeURIComponent(examId) + '/version-releases').then(function (res) {
                    self.releases = res.ok ? res.data.releases || [] : [];
                });
            },
            loadEvents: function () {
                var self = this;
                Api.get('/exams/' + encodeURIComponent(examId) + '/control-events').then(function (res) {
                    self.events = { ok: res.ok, list: res.ok ? res.data.control_events || [] : [] };
                });
            },

            // ---------- ลิงก์และรหัสเข้าสอบ ----------
            copyLink: function () {
                UI.copy(Api.url('/student/exams?exam=' + encodeURIComponent(examId)), 'คัดลอกลิงก์เข้าสอบแล้ว ส่งให้นิสิตได้เลย');
            },
            newCode: function () {
                var self = this;
                var current = this.activeCodes;
                (current.length ? UI.ask('สร้างรหัสใหม่?\nรหัส ' + current.map(function (c) { return c.access_code; }).join(', ') + ' จะใช้ไม่ได้ทันที') : Promise.resolve(true)).then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    self.busy = 'code';
                    Api.post('/exams/' + encodeURIComponent(examId) + '/access-codes', {}).then(function (res) {
                        self.busy = '';
                        if (!res.ok) {
                            self.error = res.error.message;
                            return;
                        }
                        self.error = '';
                        UI.toast(current.length ? 'สร้างรหัสใหม่แล้ว · รหัสเดิมใช้ไม่ได้แล้ว' : 'สร้างรหัสเข้าสอบแล้ว');
                        self.loadCodes();
                    });
                });
            },
            revoke: function (c) {
                var self = this;
                UI.ask('ปิดรหัส ' + c.access_code + ' ตอนนี้เลย?\nนิสิตจะใช้รหัสนี้เริ่มสอบหรือกลับเข้าสอบไม่ได้ทันที\nนิสิตที่กำลังทำข้อสอบอยู่ทำต่อได้ตามปกติ').then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    self.busy = 'revoke' + c.id_exam_access_codes;
                    Api.post('/access-codes/' + encodeURIComponent(c.id_exam_access_codes) + '/revoke', {}).then(function (res) {
                        self.busy = '';
                        if (!res.ok) {
                            self.error = res.error.message;
                            return;
                        }
                        self.error = '';
                        UI.toast('ปิดรหัส ' + c.access_code + ' แล้ว');
                        self.loadCodes();
                        if (self.$refs.newCode) {
                            self.$refs.newCode.focus();
                        }
                    });
                });
            },

            // ---------- ปิดการสอบ ----------
            closeExam: function () {
                var self = this;
                var live = this.live.length;
                var msg = 'ปิดการสอบ "' + this.detail.exam.title + '"?\nนิสิตจะเริ่มหรือกลับเข้าสอบชุดนี้ไม่ได้อีก' + (live ? '\nขณะนี้ยังมีนิสิตกำลังทำอยู่ ' + live + ' คน' : '');
                UI.ask(msg, 'ปิดการสอบ').then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    self.busy = 'close';
                    Api.post('/exams/' + encodeURIComponent(examId) + '/close', {}).then(function (res) {
                        self.busy = '';
                        if (!res.ok) {
                            self.error = res.error.message;
                            return;
                        }
                        self.detail.exam = Object.assign({}, res.data.exam || self.detail.exam, { status: 'closed' });
                        UI.toast('ปิดการสอบแล้ว');
                    });
                });
            },

            // ---------- แก้ข้อสอบระหว่างสอบ ----------
            reopenFix: function () {
                var params = new URLSearchParams(window.location.search);
                var fix = params.get('fix');
                if (!fix) {
                    return;
                }
                params.delete('fix');
                window.history.replaceState(null, '', window.location.pathname + '?' + params.toString() + window.location.hash);
                var known = (this.detail.questions || []).some(function (q) { return String(q.id_exam_questions) === fix; });
                if (this.published && known) {
                    this.openFix(null, fix);
                }
            },
            openFix: function (trigger, qid) {
                var self = this;
                var list = this.detail.questions || [];
                versionCache = {};
                this.fix = Object.assign(emptyFix(), { q: qid || (list.length ? String(list[0].id_exam_questions) : '') });
                if (this.fix.q) {
                    this.loadVersions();
                }
                this.$nextTick(function () { self.fixDialog.open(trigger || self.$refs.fixOpen, self.$refs.fixQ); });
            },
            loadVersions: function () {
                var self = this;
                var q = this.fixQuestion;
                if (!q) {
                    return;
                }
                var fill = function (list) {
                    self.fix.newer = list.filter(function (v) {
                        return String(v.id_question_versions) !== String(q.question_version_id) && Number(v.version_no) > Number(q.version_no);
                    }).sort(function (a, b) { return b.version_no - a.version_no; });
                    self.fix.ver = self.fix.newer.length ? String(self.fix.newer[0].id_question_versions) : '';
                    self.fix.state = 'ready';
                };
                this.fix.newer = [];
                this.fix.ver = '';
                if (versionCache[q.questions_id]) {
                    fill(versionCache[q.questions_id]);
                    return;
                }
                this.fix.state = 'loading';
                Api.get('/questions/' + encodeURIComponent(q.questions_id) + '/versions').then(function (res) {
                    versionCache[q.questions_id] = res.ok ? res.data.versions || [] : [];
                    if (self.fixQuestion === q) {
                        fill(versionCache[q.questions_id]);
                    }
                });
            },
            saveFix: function () {
                var self = this;
                var f = this.fix;
                var q = this.fixQuestion;
                var reason = f.reason.trim();
                f.error = '';
                if (!reason) {
                    f.reasonError = 'ระบุเหตุผลที่แก้ข้อนี้';
                    this.$refs.fixReason.focus();
                    return;
                }
                f.reasonError = '';
                if (!q || !f.ver) {
                    f.error = 'เลือกฉบับใหม่ของข้อนี้ก่อน';
                    return;
                }
                f.busy = true;
                Api.post('/exams/' + encodeURIComponent(examId) + '/version-releases', {
                    questions_id: Number(q.questions_id),
                    old_question_version_id: Number(q.question_version_id),
                    new_question_version_id: Number(f.ver),
                    release_reason: reason
                }).then(function (res) {
                    f.busy = false;
                    if (!res.ok) {
                        f.error = res.error.message;
                        return;
                    }
                    self.$nextTick(function () { self.fixDialog.close(); });
                    UI.toast('เปลี่ยนข้อ ' + q.sort_order + ' เป็นฉบับใหม่แล้ว');
                    Api.get('/exams/' + encodeURIComponent(examId)).then(function (r) {
                        if (r.ok) {
                            self.detail = r.data;
                        }
                    });
                    self.loadReleases();
                });
            },

            // ---------- สั่งการระหว่างสอบ ----------
            openCtrl: function (trigger, attemptId) {
                var self = this;
                this.ctrl = Object.assign(emptyCtrl(), { scope: attemptId ? 'a:' + attemptId : '' });
                this.$nextTick(function () { self.ctrlDialog.open(trigger, self.$refs.ctrlModal.querySelector('input[name="pcAct"]')); });
            },
            saveCtrl: function () {
                var self = this;
                var c = this.ctrl;
                var act = c.act;
                var reason = c.reason.trim();
                var min = parseInt(c.min, 10);
                c.minError = '';
                c.reasonError = '';
                if (ctrlNeedMin[act] && !(min >= 1 && min <= 600)) {
                    c.minError = 'กรอก 1–600 นาที';
                    this.$refs.ctrlMin.focus();
                    return;
                }
                if (!reason) {
                    c.reasonError = 'กรุณาระบุเหตุผล ใช้บันทึกเป็นหลักฐานการคุมสอบ';
                    this.$refs.ctrlReason.focus();
                    return;
                }
                var targets = this.ctrlTargets;
                (this.ctrlDanger ? UI.ask(ctrlLabels[act] + ' นิสิต ' + targets.length + ' คน?\nย้อนกลับไม่ได้') : Promise.resolve(true)).then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    var scope = c.scope;
                    var body = { event_type: act, reason: reason };
                    if (ctrlNeedMin[act]) {
                        body.minutes = min;
                    }
                    if (scope.indexOf('s:') === 0) {
                        body.sections_id = parseInt(scope.slice(2), 10);
                    }
                    if (scope.indexOf('a:') === 0) {
                        body.attempt_ids = [parseInt(scope.slice(2), 10)];
                    }
                    c.busy = true;
                    Api.post('/exams/' + encodeURIComponent(examId) + '/control-events', body).then(function (res) {
                        c.busy = false;
                        if (!res.ok) {
                            c.error = res.error.message;
                            return;
                        }
                        self.$nextTick(function () { self.ctrlDialog.close(); });
                        UI.toast(ctrlLabels[act] + 'แล้ว · มีผล ' + (res.data.affected_attempt_ids || []).length + ' คน', 'success');
                        self.refresh();
                        self.loadEvents();
                    });
                });
            }
        },
        mounted: function () {
            this.fixDialog = UI.modal(this.$refs.fixModal);
            this.ctrlDialog = UI.modal(this.$refs.ctrlModal);
            this.loadAll();
        }
    });
})();
