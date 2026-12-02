(function () {
    'use strict';

    var root = document.getElementById('questionView');
    if (!window.Api || !window.VueKit || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var qid = root.dataset.question;
    var typeLabels = { multiple_choice: 'ปรนัย', true_false: 'ถูก / ผิด', short_answer: 'ตอบสั้น', essay: 'อัตนัย', matching: 'จับคู่' };
    var bloom = { remember: 'จำ', understand: 'เข้าใจ', apply: 'นำไปใช้', analyze: 'วิเคราะห์', evaluate: 'ประเมินค่า', create: 'สร้างสรรค์' };
    var statusLabels = { draft: 'ฉบับร่าง', published: 'เผยแพร่แล้ว', archived: 'เก็บถาวร' };
    var scoringLabels = { all_or_nothing: 'ตอบถูกครบได้คะแนนเต็ม', partial_credit: 'ได้คะแนนตามสัดส่วนที่ถูก', manual: 'อาจารย์ตรวจเอง', auto: 'ตรวจอัตโนมัติ' };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

    // ---------- ตัวช่วย ----------
    function code(id) {
        return 'Q-' + String(id).padStart(4, '0');
    }

    function thaiDate(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) : '—';
    }

    function num(v, digits) {
        return v === null || v === undefined || v === '' ? '—' : Number(v).toFixed(digits);
    }

    function list(r, key) {
        return r.ok ? r.data[key] || [] : [];
    }

    function versionPath(version) {
        return '/questions/' + encodeURIComponent(qid) + '/versions/' + encodeURIComponent(version.id_question_versions);
    }

    // ---------- โหลดข้อมูลประกอบ ----------
    function loadSubs(mains) {
        return Promise.all(mains.map(function (m) {
            return Api.get('/main-concepts/' + encodeURIComponent(m.id_main_concepts) + '/sub-concepts').then(function (r) {
                m.subs = list(r, 'sub_concepts');
            });
        }));
    }

    function loadUsage(exams) {
        return Promise.all(exams.map(function (e) {
            return Api.get('/exams/' + encodeURIComponent(e.id_exams)).then(function (r) {
                var hit = r.ok ? (r.data.questions || []).filter(function (q) { return String(q.questions_id) === qid; })[0] : null;
                if (!hit) {
                    return null;
                }
                var item = { exam: e, eq: hit, stat: null, takers: null };
                if (e.status === 'draft') {
                    return item;
                }
                return Promise.all([
                    Api.get('/exams/' + encodeURIComponent(e.id_exams) + '/statistics'),
                    Api.get('/reports/exams/' + encodeURIComponent(e.id_exams) + '/scores')
                ]).then(function (s) {
                    item.stat = list(s[0], 'item_statistics').filter(function (it) { return String(it.exam_question_id) === String(hit.id_exam_questions); })[0] || null;
                    item.takers = s[1].ok && s[1].data.summary ? s[1].data.summary.submitted_count : null;
                    return item;
                });
            });
        })).then(function (items) {
            return items.filter(Boolean);
        });
    }

    // ---------- ดูข้อสอบ (Vue) ----------
    VueKit.mount(root, {
        name: 'question-view',
        data: function () {
            return {
                manage: root.dataset.manage === '1',
                typeLabels: typeLabels,
                bloom: bloom,
                statusLabels: statusLabels,
                scoringLabels: scoringLabels,
                error: '',
                q: null,
                version: null,
                options: [],
                ctx: { course: null, chapter: null, versions: [], mains: [], concepts: null, scenario: null, usage: [] },
                outcomes: { all: [], mine: [] },
                lo: { picked: [], error: '', busy: false },
                toggling: false
            };
        },
        computed: {
            bloomKey: function () {
                return String(this.q.bloom_levels_code || '').toLowerCase();
            },
            courseText: function () {
                var c = this.ctx.course;
                return c ? c.code + ' ' + c.name : 'คลังกลาง';
            },
            meta: function () {
                var c = this.ctx.chapter;
                return [this.courseText, c ? 'บทที่ ' + c.chapters_no + ' ' + c.name : null, typeLabels[this.q.type] || this.q.type,
                    this.version && this.version.version_no ? 'ฉบับที่ ' + this.version.version_no : null].filter(Boolean).join(' · ');
            },
            rightCount: function () {
                return this.options.filter(function (o) { return Number(o.is_correct) === 1; }).length;
            },
            answerLabel: function () {
                var t = this.q.type;
                return t === 'essay' ? 'แนวคำตอบ: ' : t === 'short_answer' ? 'คำตอบที่ยอมรับ: ' : t === 'matching' ? 'คู่ที่ถูก: ' : 'คำตอบที่ถูก: ';
            },
            answerText: function () {
                if (this.q.type === 'essay') {
                    return 'ดูคำอธิบายด้านล่าง';
                }
                return this.options.filter(function (o) { return Number(o.is_correct) === 1; })
                    .map(function (o) { return o.label + '. ' + o.text; }).join(' · ') || '—';
            },
            conceptTags: function () {
                var c = this.ctx.concepts;
                var mainIds = c ? (c.main_concept_ids || []).map(String) : [];
                var subIds = c ? (c.sub_concept_ids || []).map(String) : [];
                var out = [];
                this.ctx.mains.forEach(function (m) {
                    if (mainIds.indexOf(String(m.id_main_concepts)) !== -1) {
                        out.push(m.code + ' ' + m.name);
                    }
                    (m.subs || []).forEach(function (s) {
                        if (subIds.indexOf(String(s.id_sub_concepts)) !== -1) {
                            out.push(s.code + ' ' + s.name);
                        }
                    });
                });
                return out;
            },
            versions: function () {
                return this.ctx.versions.slice().sort(function (a, b) { return b.version_no - a.version_no; });
            },
            quality: function () {
                var p = 0;
                var r = 0;
                var n = 0;
                this.ctx.usage.forEach(function (u) {
                    if (u.stat && u.stat.p_value !== null) {
                        p += Number(u.stat.p_value);
                        r += Number(u.stat.r_value || 0);
                        n++;
                    }
                });
                if (!n) {
                    return { n: 0, cls: 'muted', text: 'ยังไม่มีสถิติ · ระบบคำนวณหลังอาจารย์สั่งคำนวณสถิติของชุดสอบ' };
                }
                p /= n;
                r /= n;
                var good = p >= 0.2 && p <= 0.8 && r >= 0.2;
                return {
                    n: n,
                    p: p,
                    r: r,
                    cls: good ? 'is-good' : 'is-warn',
                    text: good ? 'ข้อสอบดี · ความยากพอเหมาะ แยกคนเก่งกับคนอ่อนได้'
                        : (p < 0.2 ? 'ข้อสอบยากเกินไป' : p > 0.8 ? 'ข้อสอบง่ายเกินไป' : 'อำนาจจำแนกต่ำ') + ' · ควรทบทวนข้อนี้'
                };
            }
        },
        methods: {
            code: code,
            thaiDate: thaiDate,
            num: num,
            showRight: function (o) {
                return Number(o.is_correct) === 1 && this.q.type !== 'matching' && this.q.type !== 'short_answer';
            },

            // ---------- โหลดข้อมูล ----------
            load: function () {
                var self = this;
                if (!/^\d+$/.test(qid) || qid === '0') {
                    this.error = 'ไม่พบข้อสอบที่ต้องการ';
                    return Promise.resolve();
                }
                return Promise.all([
                    Api.get('/questions/' + encodeURIComponent(qid)),
                    Api.get('/questions/' + encodeURIComponent(qid) + '/versions'),
                    Api.get('/courses'),
                    Api.can('exam.manage') ? Api.get('/exams') : Promise.resolve({ ok: false })
                ]).then(function (r) {
                    if (!r[0].ok) {
                        self.error = r[0].error.message;
                        return null;
                    }
                    var detail = r[0].data;
                    var q = detail.question;
                    var cid = q.courses_id ? encodeURIComponent(q.courses_id) : null;
                    var none = Promise.resolve({ ok: false });
                    return Promise.all([
                        cid ? Api.get('/courses/' + cid + '/chapters') : none,
                        cid ? Api.get('/courses/' + cid + '/main-concepts') : none,
                        detail.version ? Api.get(versionPath(detail.version) + '/concepts') : none,
                        q.scenario_id ? Api.get('/question-scenarios/' + encodeURIComponent(q.scenario_id)) : none,
                        loadUsage(list(r[3], 'exams')),
                        cid ? Api.get('/courses/' + cid + '/learning-outcomes') : none,
                        detail.version ? Api.get(versionPath(detail.version) + '/learning-outcomes') : none
                    ]).then(function (x) {
                        var mains = list(x[1], 'main_concepts');
                        return loadSubs(mains).then(function () {
                            self.outcomes = { all: list(x[5], 'learning_outcomes'), mine: list(x[6], 'learning_outcomes') };
                            self.ctx = {
                                course: list(r[2], 'courses').filter(function (c) { return String(c.id_courses) === String(q.courses_id); })[0] || null,
                                chapter: list(x[0], 'chapters').filter(function (c) { return String(c.id_chapters) === String(q.chapters_id); })[0] || null,
                                versions: list(r[1], 'versions'),
                                mains: mains,
                                concepts: x[2].ok ? x[2].data : null,
                                scenario: x[3].ok ? (x[3].data.scenario || x[3].data) : null,
                                usage: x[4]
                            };
                            self.version = detail.version || null;
                            self.options = detail.options || [];
                            self.q = q;
                            document.title = code(q.id_questions) + ' · ' + document.title.split('·').slice(1).join('·').trim();
                        });
                    });
                });
            },

            // ---------- ผลการเรียนรู้ ----------
            openLo: function (trigger) {
                var self = this;
                this.lo.picked = this.outcomes.mine.map(function (o) { return Number(o.id_learning_outcomes); });
                this.lo.error = '';
                this.$nextTick(function () { self.loDialog.open(trigger); });
            },
            saveLo: function () {
                var self = this;
                var lo = this.lo;
                lo.busy = true;
                Api.post(versionPath(this.version) + '/learning-outcomes', { learning_outcome_ids: lo.picked.slice() }).then(function (res) {
                    lo.busy = false;
                    if (!res.ok) {
                        lo.error = res.error.message;
                        return;
                    }
                    self.outcomes.mine = res.data.learning_outcomes || [];
                    self.$nextTick(function () { self.loDialog.close(); });
                    UI.toast('บันทึกผลการเรียนรู้แล้ว');
                });
            },

            // ---------- เผยแพร่ / เก็บถาวร ----------
            toggleStatus: function () {
                var self = this;
                var status = this.q.status === 'published' ? 'archived' : 'published';
                (status === 'archived' ? UI.ask('เก็บถาวรข้อสอบ ' + code(qid) + '?\nข้อนี้จะไม่ถูกสุ่มลงชุดสอบใหม่') : Promise.resolve(true)).then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    self.toggling = true;
                    Api.post('/questions/' + encodeURIComponent(qid), { status: status }).then(function (res) {
                        self.toggling = false;
                        if (!res.ok) {
                            self.error = res.error.message;
                            return;
                        }
                        self.error = '';
                        self.load().then(function () { UI.toast((status === 'archived' ? 'เก็บถาวร ' : 'เผยแพร่ ') + code(qid) + ' แล้ว'); });
                    });
                });
            }
        },
        mounted: function () {
            if (this.manage) {
                this.loDialog = UI.modal(this.$refs.loModal);
            }
            this.load();
        }
    });
})();
