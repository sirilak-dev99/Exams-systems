(function () {
    'use strict';

    var root = document.getElementById('qfApp');
    if (!window.Api || !window.VueKit || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var typeDefs = [
        ['multiple_choice', 'ปรนัย', 'ถูก 1 ข้อหรือหลายข้อ'],
        ['true_false', 'ถูก / ผิด', 'มี 2 ตัวเลือก'],
        ['short_answer', 'ตอบสั้น', 'เติมคำ ตรวจอัตโนมัติ'],
        ['essay', 'อัตนัย', 'อาจารย์ตรวจเอง'],
        ['matching', 'จับคู่', 'จับคู่ซ้าย-ขวา']
    ];
    var bloomDefs = [
        ['remember', 'จำ', 'ท่องจำ บอกค่าปกติ'],
        ['understand', 'เข้าใจ', 'อธิบายเหตุผลได้'],
        ['apply', 'นำไปใช้', 'ใช้กับสถานการณ์ผู้ป่วย'],
        ['analyze', 'วิเคราะห์', 'แยกแยะ จัดลำดับความสำคัญ'],
        ['evaluate', 'ประเมินค่า', 'ตัดสินเลือกทางที่ดีที่สุด'],
        ['create', 'สร้างสรรค์', 'วางแผน ออกแบบแนวทางใหม่']
    ];
    var bloomWords = [
        ['create', ['วางแผน', 'ออกแบบ', 'เสนอแนวทาง', 'สร้าง']],
        ['evaluate', ['เหมาะสมที่สุด', 'ดีที่สุด', 'ตัดสิน', 'ประเมินว่า']],
        ['analyze', ['วิเคราะห์', 'เปรียบเทียบ', 'บ่งชี้', 'สาเหตุ', 'แยกแยะ']],
        ['apply', ['ควรทำ', 'ปฏิบัติ', 'คำนวณ', 'ให้การพยาบาล', 'ทำสิ่งใดก่อน']],
        ['understand', ['อธิบาย', 'เพราะเหตุใด', 'หมายถึง', 'ความแตกต่าง']],
        ['remember', ['ค่าปกติ', 'คืออะไร', 'ข้อใดคือ', 'ชื่อ']]
    ];
    var optionHints = {
        multiple_choice: 'กด "ถูก?" ที่คำตอบที่ถูก · ถูกได้มากกว่า 1 ข้อ',
        true_false: 'กด "ถูก?" ที่คำตอบที่ถูก',
        short_answer: 'ใส่คำตอบที่ยอมรับได้หลายแบบ ระบบตรวจให้อัตโนมัติ',
        matching: 'พิมพ์แต่ละคู่เป็น "ซ้าย = ขวา" ระบบสลับฝั่งขวาให้นิสิตจับคู่'
    };
    var previewHints = {
        multiple_choice: 'นิสิตเห็นข้อความ "เลือกได้มากกว่า 1 ข้อ" เมื่อมีคำตอบถูกหลายข้อ',
        true_false: 'นิสิตเลือกถูกหรือผิด',
        short_answer: 'นิสิตพิมพ์คำตอบสั้น ๆ',
        essay: 'นิสิตพิมพ์คำตอบในช่องข้อความ',
        matching: 'นิสิตเลือกคู่จากรายการ'
    };
    var labels = 'กขคงจฉ';
    var COURSE_KEY = 'qfCourse';
    var withMarks = { multiple_choice: true, true_false: true };
    var withRows = { multiple_choice: true, true_false: true, short_answer: true, matching: true };
    var params = new URLSearchParams(window.location.search);
    var editId = params.get('edit');
    editId = editId && /^\d+$/.test(editId) ? editId : null;
    var returnTo = params.get('return') || '';
    if (!/^\/exams\?[\w=&%.-]*$/.test(returnTo)) {
        returnTo = '';
    }
    var nextKey = 1;

    // ---------- ตัวช่วย ----------
    function store(key, value) {
        try {
            if (value === null) {
                localStorage.removeItem(key);
            } else {
                localStorage.setItem(key, value);
            }
        } catch (e) {
            return;
        }
    }

    function recall(key) {
        try {
            return localStorage.getItem(key);
        } catch (e) {
            return null;
        }
    }

    function row(text, correct) {
        return { key: nextKey++, text: text || '', correct: !!correct };
    }

    function starterOptions(type) {
        if (type === 'true_false') {
            return [row('ถูก', true), row('ผิด', false)];
        }
        if (type === 'short_answer') {
            return [row('', true), row('', true)];
        }
        return withRows[type] ? [row(), row(), row(), row()] : [];
    }

    function emptyErrs() {
        return { qCourse: '', qBloom: '', qScTitle: '', qScContent: '', qScPick: '', qText: '', qMaxScore: '' };
    }

    var dirty = false;
    window.addEventListener('beforeunload', function (e) {
        if (!dirty) {
            return;
        }
        e.preventDefault();
        e.returnValue = '';
    });

    // ---------- ฟอร์มข้อสอบ (Vue) ----------
    VueKit.mount(root, {
        name: 'question-create',
        data: function () {
            return {
                typeDefs: typeDefs,
                bloomDefs: bloomDefs,
                optionHints: optionHints,
                labels: labels,
                withMarks: withMarks,
                withRows: withRows,
                editId: editId,
                editLabel: editId ? 'Q-' + String(editId).padStart(4, '0') : '',
                returnTo: returnTo,
                author: root.dataset.author || '—',
                statusText: 'ตามปุ่มที่กดบันทึก',
                versionText: '1',
                ready: !editId,
                busy: false,
                formError: '',
                optionsError: '',
                errs: emptyErrs(),
                type: 'multiple_choice',
                bloom: 'understand',
                scMode: 'none',
                course: '',
                chapter: '',
                main: '',
                sub: '',
                scPick: '',
                scTitle: '',
                scContent: '',
                text: '',
                explain: '',
                maxScore: 5,
                scoring: 'all_or_nothing',
                shuffle: true,
                visible: true,
                options: starterOptions('multiple_choice'),
                paste: '',
                pasteOpen: false,
                courses: [],
                coursesState: 'loading',
                courseState: 'idle',
                chapters: [],
                mains: [],
                subGroups: [],
                scenarios: [],
                scenarioCount: {},
                editScenario: null,
                savedCount: 0
            };
        },
        computed: {
            subParent: function () {
                var map = {};
                this.subGroups.forEach(function (g) {
                    g.subs.forEach(function (s) { map[s.id_sub_concepts] = String(g.main.id_main_concepts); });
                });
                return map;
            },
            hasSubs: function () {
                return this.subGroups.some(function (g) { return g.subs.length; });
            },
            canRemove: function () {
                return this.type !== 'true_false' && this.options.length > (this.type === 'short_answer' ? 1 : 2);
            },
            bloomHint: function () {
                var b = this.bloom;
                var def = bloomDefs.filter(function (x) { return x[0] === b; })[0];
                return def ? def[1] + ' = ' + def[2] : '';
            },
            bloomSuggest: function () {
                var stem = this.text;
                var hit = null;
                bloomWords.some(function (r) {
                    var word = r[1].filter(function (w) { return stem.indexOf(w) !== -1; })[0];
                    if (word) {
                        hit = { code: r[0], word: word };
                    }
                    return !!word;
                });
                return hit && hit.code !== this.bloom ? hit : null;
            },
            pickedScenario: function () {
                var id = this.scPick;
                return this.scenarios.filter(function (s) { return String(s.id_question_scenarios) === id; })[0] || null;
            },
            scenarioNote: function () {
                var id = this.scPick;
                if (this.editScenario && String(this.editScenario.id) === id) {
                    return 'ข้อนี้เป็นข้อที่ ' + this.editScenario.order + ' ในกลุ่มนี้';
                }
                return id ? 'ข้อนี้จะเป็นข้อที่ ' + ((this.scenarioCount[id] || 0) + 1) + ' จาก 5 ข้อที่ใส่ได้ในกลุ่มนี้' : '';
            },
            previewScenario: function () {
                if (this.scMode === 'new') {
                    return this.scContent.trim();
                }
                return this.scMode === 'old' && this.pickedScenario ? this.pickedScenario.content : '';
            },
            multi: function () {
                return this.type === 'multiple_choice' && this.options.filter(function (o) { return o.correct; }).length > 1;
            },
            previewHint: function () {
                return this.type === 'multiple_choice' && !this.multi && this.shuffle ? 'ลำดับตัวเลือกสลับในแต่ละคน' : previewHints[this.type];
            }
        },
        methods: {
            bloomLabel: function (code) {
                var def = bloomDefs.filter(function (x) { return x[0] === code; })[0];
                return def ? def[1] : code;
            },
            placeholder: function (list, some, none) {
                if (!this.course) {
                    return 'เลือกรายวิชาก่อน';
                }
                if (this.courseState === 'loading') {
                    return 'กำลังโหลด…';
                }
                return list.length ? some : none;
            },
            markDirty: function (e) {
                if (e.target.id !== 'qCourse') {
                    dirty = true;
                }
            },
            optionPlaceholder: function (i) {
                var label = labels.charAt(i);
                if (this.type === 'short_answer') {
                    return 'คำตอบที่ยอมรับแบบที่ ' + (i + 1);
                }
                if (this.type === 'matching') {
                    return 'คู่ที่ ' + (i + 1) + ' เช่น SpO₂ ปกติ = 95–100%';
                }
                return this.type === 'true_false' ? '' : 'ตัวเลือก ' + label;
            },
            previewOption: function (o, i) {
                var t = o.text.trim();
                if (this.type === 'matching') {
                    t = t.split('=')[0].trim();
                }
                return (this.multi ? '☐ ' : '○ ') + labels.charAt(i) + '. ' + (t || '[ตัวเลือก ' + labels.charAt(i) + ']');
            },

            // ---------- รายวิชา ----------
            loadCourses: function () {
                var self = this;
                return Api.get('/courses').then(function (res) {
                    if (!res.ok) {
                        self.coursesState = 'error';
                        self.errs.qCourse = res.error.message;
                        return;
                    }
                    self.courses = (res.data.courses || []).slice().sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
                    self.coursesState = 'ready';
                    var last = (params.get('course') || '').replace(/\D/g, '') || (recall(COURSE_KEY) || '').replace(/\D/g, '');
                    if (!editId && last && self.hasCourse(last)) {
                        self.course = last;
                        self.loadCourse();
                    }
                });
            },
            hasCourse: function (id) {
                return this.courses.some(function (c) { return String(c.id_courses) === String(id); });
            },
            loadCourse: function () {
                var self = this;
                var id = this.course;
                this.errs.qCourse = '';
                store(COURSE_KEY, id || null);
                this.chapters = [];
                this.mains = [];
                this.subGroups = [];
                this.scenarios = [];
                this.chapter = '';
                this.main = '';
                this.sub = '';
                this.scPick = '';
                if (!id) {
                    this.courseState = 'idle';
                    return Promise.resolve();
                }
                this.courseState = 'loading';
                var cid = encodeURIComponent(id);
                return Promise.all([
                    Api.get('/courses/' + cid + '/chapters'),
                    Api.get('/courses/' + cid + '/main-concepts').then(function (res) {
                        var mains = res.ok ? res.data.main_concepts || [] : [];
                        return Promise.all(mains.map(function (m) {
                            return Api.get('/main-concepts/' + encodeURIComponent(m.id_main_concepts) + '/sub-concepts').then(function (r) {
                                return { main: m, subs: r.ok ? r.data.sub_concepts || [] : [] };
                            });
                        }));
                    }),
                    Api.get('/question-scenarios?courses_id=' + cid)
                ]).then(function (r) {
                    if (self.course !== id) {
                        return;
                    }
                    self.chapters = (r[0].ok ? r[0].data.chapters || [] : []).filter(function (c) { return !c.status || c.status === 'active'; })
                        .sort(function (a, b) { return a.chapters_no - b.chapters_no; });
                    self.mains = r[1].map(function (g) { return g.main; });
                    self.subGroups = r[1];
                    self.scenarios = r[2].ok ? r[2].data.scenarios || [] : [];
                    self.courseState = 'ready';
                });
            },
            subChanged: function () {
                var parent = this.subParent[this.sub];
                if (parent && this.main !== parent) {
                    this.main = parent;
                    var m = this.mains.filter(function (x) { return String(x.id_main_concepts) === parent; })[0];
                    UI.toast('เลือกแนวคิดหลัก ' + (m ? m.code + ' ' + m.name : '') + ' ให้อัตโนมัติ', 'info');
                }
            },
            mainChanged: function () {
                if (this.sub && this.subParent[this.sub] !== this.main) {
                    this.sub = '';
                }
            },

            // ---------- ระดับการวัด ----------
            useSuggest: function () {
                var hit = this.bloomSuggest;
                if (hit) {
                    this.bloom = hit.code;
                    this.errs.qBloom = '';
                    UI.toast('ตั้งระดับเป็น ' + this.bloomLabel(hit.code) + ' แล้ว', 'info');
                }
            },

            // ---------- ตัวเลือก ----------
            resetOptions: function () {
                this.options = starterOptions(this.type);
                this.optionsError = '';
            },
            setCorrect: function (o, on) {
                if (this.type === 'true_false' && on) {
                    this.options.forEach(function (x) { x.correct = false; });
                }
                o.correct = on;
                this.optionsError = '';
            },
            removeOption: function (i) {
                var self = this;
                this.options.splice(i, 1);
                this.$nextTick(function () {
                    var first = self.$refs.options && self.$refs.options.querySelector('.qf-option__text');
                    if (first) {
                        first.focus();
                    }
                });
            },
            addOptionAndFocus: function () {
                var self = this;
                this.options.push(row('', this.type === 'short_answer'));
                this.$nextTick(function () {
                    var inputs = self.$refs.options.querySelectorAll('.qf-option__text');
                    inputs[inputs.length - 1].focus();
                });
            },

            // ---------- วางจาก Word ----------
            applyPaste: function () {
                var self = this;
                var lines = this.paste.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
                var stem = [];
                var opts = [];
                lines.forEach(function (line) {
                    var m = /^(\*?)\s*([ก-ฮa-zA-Z])\s*[.)]\s*(.+)$/.exec(line);
                    if (m && (opts.length || stem.length)) {
                        opts.push(row(m[3].trim(), m[1] === '*'));
                    } else if (!opts.length) {
                        stem.push(line.replace(/^\d+\s*[.)]\s*/, ''));
                    }
                });
                if (!stem.length || opts.length < 2) {
                    UI.toast('แยกข้อสอบไม่ได้ ต้องมีโจทย์และตัวเลือกอย่างน้อย 2 ตัวเลือก เช่น "ก. ข้อความ"', 'danger');
                    return;
                }
                this.type = 'multiple_choice';
                this.optionsError = '';
                this.options = opts.slice(0, labels.length);
                this.text = stem.join('\n');
                dirty = true;
                this.pasteOpen = false;
                UI.toast('เติมโจทย์และตัวเลือก ' + this.options.length + ' ข้อให้แล้ว ตรวจอีกครั้งก่อนบันทึก', 'info');
                this.$nextTick(function () { self.$refs.text.focus(); });
            },

            // ---------- ตรวจข้อมูล ----------
            collectRows: function () {
                var type = this.type;
                return this.options.map(function (o, i) {
                    return { label: labels.charAt(i), text: o.text.trim(), is_correct: withMarks[type] ? (o.correct ? 1 : 0) : 1, sort_order: i + 1 };
                }).filter(function (r) { return type !== 'short_answer' || r.text !== ''; });
            },
            validate: function (rows) {
                var type = this.type;
                var e = emptyErrs();
                var problem = '';
                if (!this.course) {
                    e.qCourse = 'กรุณาเลือกรายวิชา';
                }
                if (!this.bloom) {
                    e.qBloom = 'กรุณาเลือกระดับการวัด';
                }
                if (this.scMode === 'new') {
                    if (!this.scTitle.trim()) {
                        e.qScTitle = 'กรุณาตั้งชื่อสถานการณ์';
                    }
                    if (!this.scContent.trim()) {
                        e.qScContent = 'กรุณาพิมพ์โจทย์สถานการณ์';
                    }
                } else if (this.scMode === 'old' && !this.scPick) {
                    e.qScPick = 'กรุณาเลือกกลุ่มสถานการณ์';
                }
                if (!this.text.trim()) {
                    e.qText = 'กรุณาพิมพ์โจทย์';
                }
                if (withRows[type]) {
                    if (type === 'short_answer') {
                        problem = rows.length ? '' : 'ใส่คำตอบที่ยอมรับได้อย่างน้อย 1 แบบ';
                    } else {
                        var filled = rows.filter(function (r) { return r.text !== ''; });
                        if (filled.length < 2) {
                            problem = 'ต้องมีตัวเลือกที่กรอกข้อความอย่างน้อย 2 ตัวเลือก';
                        } else if (filled.length !== rows.length) {
                            problem = 'มีตัวเลือกที่ยังว่าง กรอกข้อความหรือลบตัวเลือกนั้นออก';
                        } else if (type === 'matching' && rows.some(function (r) { return r.text.indexOf('=') < 1 || /=\s*$/.test(r.text); })) {
                            problem = 'พิมพ์แต่ละคู่เป็น "ซ้าย = ขวา" ให้ครบทุกบรรทัด';
                        } else if (withMarks[type] && !rows.some(function (r) { return r.is_correct; })) {
                            problem = 'กรุณากด "ถูก?" ที่คำตอบที่ถูกอย่างน้อย 1 ข้อ';
                        }
                    }
                }
                if (type === 'essay' && !(String(this.maxScore).trim() !== '' && Number(this.maxScore) > 0)) {
                    e.qMaxScore = 'คะแนนเต็มต้องมากกว่า 0';
                }
                this.errs = e;
                this.optionsError = problem;
                var first = ['qCourse', 'qBloom', 'qScTitle', 'qScContent', 'qScPick', 'qText'].filter(function (k) { return e[k]; })[0];
                if (first) {
                    return first === 'qBloom' ? root.querySelector('input[name="bloom"]') : document.getElementById(first);
                }
                if (problem) {
                    return (this.$refs.options && this.$refs.options.querySelector('.qf-option__text')) || this.$refs.optionAdd;
                }
                return e.qMaxScore ? document.getElementById('qMaxScore') : null;
            },

            // ---------- บันทึก ----------
            saveScenario: function (status) {
                var self = this;
                if (this.scMode === 'none') {
                    return Promise.resolve(null);
                }
                if (this.scMode === 'old') {
                    if (this.editScenario && String(this.editScenario.id) === this.scPick) {
                        return Promise.resolve({ id: Number(this.editScenario.id), order: this.editScenario.order });
                    }
                    return Promise.resolve({ id: Number(this.scPick), order: (this.scenarioCount[this.scPick] || 0) + 1 });
                }
                return Api.post('/question-scenarios', { courses_id: this.course, title: this.scTitle.trim(), content: this.scContent.trim(), status: status }).then(function (res) {
                    if (!res.ok) {
                        return Promise.reject(res.error);
                    }
                    var s = res.data.scenario;
                    self.scenarios.push(s);
                    return { id: Number(s.id_question_scenarios), order: 1, created: true };
                });
            },
            saveConcepts: function (created) {
                var mainId = this.main;
                var subId = this.sub;
                if (!mainId && !subId) {
                    return Promise.resolve();
                }
                return Api.post('/questions/' + encodeURIComponent(created.question.id_questions) + '/versions/' + encodeURIComponent(created.version.id_question_versions) + '/concepts', {
                    main_concept_ids: [mainId || this.subParent[subId]].filter(Boolean).map(Number),
                    sub_concept_ids: subId ? [Number(subId)] : []
                }, { quiet: true }).then(function (res) {
                    if (!res.ok) {
                        UI.toast('บันทึกข้อสอบแล้ว แต่ผูกแนวคิดไม่สำเร็จ: ' + res.error.message, 'danger');
                    }
                });
            },
            useCreatedScenario: function (sc) {
                if (sc && sc.created) {
                    this.scMode = 'old';
                    this.scPick = String(sc.id);
                    this.scTitle = '';
                    this.scContent = '';
                }
            },
            resetForNext: function (sc) {
                var self = this;
                this.text = '';
                this.explain = '';
                this.paste = '';
                this.resetOptions();
                if (sc) {
                    this.scenarioCount[sc.id] = (this.scenarioCount[sc.id] || 0) + 1;
                    this.useCreatedScenario(sc);
                }
                dirty = false;
                this.$nextTick(function () { self.$refs.text.focus(); });
            },
            submit: function (status, after) {
                var self = this;
                var type = this.type;
                var rows = this.collectRows();
                this.formError = '';
                var invalid = this.validate(rows);
                if (invalid) {
                    invalid.focus();
                    return;
                }
                this.busy = true;
                var scenario = null;
                this.saveScenario(status).then(function (sc) {
                    scenario = sc;
                    return Api.post(editId ? '/questions/' + encodeURIComponent(editId) : '/questions', {
                        courses_id: self.course,
                        chapters_id: self.chapter || null,
                        scenario_id: sc ? sc.id : null,
                        scenario_sort_order: sc ? sc.order : null,
                        bloom_levels_code: self.bloom,
                        type: type,
                        text: self.text.trim(),
                        explanation: self.explain.trim(),
                        options: withRows[type] ? rows : [],
                        manual_max_score: type === 'essay' ? Number(self.maxScore) : null,
                        scoring_logic: type === 'essay' ? 'manual' : (type === 'multiple_choice' ? self.scoring : 'all_or_nothing'),
                        shuffle_options: (type === 'multiple_choice' || type === 'matching') && self.shuffle ? 1 : 0,
                        student_visible: self.visible ? 1 : 0,
                        status: status
                    });
                }).then(function (res) {
                    if (!res.ok) {
                        return Promise.reject(res.error);
                    }
                    return self.saveConcepts(res.data).then(function () { return res.data; });
                }).then(function (created) {
                    dirty = false;
                    self.savedCount++;
                    if (after === 'list') {
                        window.location.href = returnTo
                            ? Api.url(returnTo)
                            : Api.url('/questions?' + (editId ? 'updated=' : 'new=') + encodeURIComponent(created.question.id_questions));
                        return;
                    }
                    self.busy = false;
                    self.resetForNext(scenario);
                    UI.toast('บันทึกข้อที่ ' + self.savedCount + ' แล้ว · ฟอร์มว่างพร้อมพิมพ์ข้อต่อไป (ชนิด บท และระดับเดิมคงไว้)', 'success');
                }, function (err) {
                    self.busy = false;
                    self.useCreatedScenario(scenario);
                    self.formError = (err && err.message) || 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
                    self.$nextTick(function () {
                        if (self.$refs.formError) {
                            self.$refs.formError.scrollIntoView({ block: 'center' });
                        }
                    });
                });
            },

            // ---------- แก้ไขข้อเดิม ----------
            loadForEdit: function (coursesReady) {
                var self = this;
                document.title = 'แก้ไขข้อสอบ ' + this.editLabel + document.title.replace(/^[^·]*/, ' ');
                Promise.all([coursesReady, Api.get('/questions/' + encodeURIComponent(editId))]).then(function (r) {
                    var res = r[1];
                    if (!res.ok) {
                        self.formError = res.error.message;
                        return null;
                    }
                    var q = res.data.question;
                    var v = res.data.version || {};
                    var statusText = { draft: 'ร่าง', published: 'เผยแพร่', archived: 'เก็บถาวร' };
                    self.statusText = (statusText[q.status] || q.status) + ' → ตามปุ่มที่กดบันทึก';
                    self.versionText = (Number(v.version_no || 0) + 1) + ' (ฉบับใหม่)';
                    if (typeDefs.some(function (t) { return t[0] === q.type; })) {
                        self.type = q.type;
                    }
                    var opts = (res.data.options || []).map(function (o) { return row(o.text, Number(o.is_correct) === 1); });
                    self.options = opts.length ? opts : starterOptions(self.type);
                    var bloom = String(q.bloom_levels_code || '').toLowerCase();
                    if (bloomDefs.some(function (b) { return b[0] === bloom; })) {
                        self.bloom = bloom;
                    }
                    self.text = q.text || '';
                    self.explain = q.explanation || '';
                    if (q.manual_max_score !== null && q.manual_max_score !== undefined) {
                        self.maxScore = Number(q.manual_max_score);
                    }
                    if (q.scoring_logic === 'all_or_nothing' || q.scoring_logic === 'partial_credit') {
                        self.scoring = q.scoring_logic;
                    }
                    self.shuffle = Number(q.shuffle_options) === 1;
                    self.visible = Number(q.student_visible) === 1;
                    if (q.scenario_id) {
                        self.editScenario = { id: q.scenario_id, order: q.scenario_sort_order || 1 };
                        self.scMode = 'old';
                    }
                    self.course = self.hasCourse(q.courses_id) ? String(q.courses_id) : '';
                    return self.loadCourse().then(function () {
                        if (self.chapters.some(function (c) { return String(c.id_chapters) === String(q.chapters_id); })) {
                            self.chapter = String(q.chapters_id);
                        }
                        if (self.editScenario && self.scenarios.some(function (s) { return String(s.id_question_scenarios) === String(self.editScenario.id); })) {
                            self.scPick = String(self.editScenario.id);
                        }
                        return v.id_question_versions
                            ? Api.get('/questions/' + encodeURIComponent(editId) + '/versions/' + encodeURIComponent(v.id_question_versions) + '/concepts')
                            : null;
                    }).then(function (c) {
                        if (c && c.ok) {
                            var mainId = String((c.data.main_concept_ids || [])[0] || '');
                            var subId = String((c.data.sub_concept_ids || [])[0] || '');
                            if (self.mains.some(function (m) { return String(m.id_main_concepts) === mainId; })) {
                                self.main = mainId;
                            }
                            if (self.subParent[subId]) {
                                self.sub = subId;
                            }
                        }
                        dirty = false;
                        self.ready = true;
                    });
                });
            }
        },
        mounted: function () {
            var self = this;
            var coursesReady = this.loadCourses();
            Api.get('/questions').then(function (res) {
                var count = {};
                (res.ok ? res.data.questions || [] : []).forEach(function (q) {
                    if (q.scenario_id) {
                        count[q.scenario_id] = (count[q.scenario_id] || 0) + 1;
                    }
                });
                self.scenarioCount = count;
            });
            if (editId) {
                this.loadForEdit(coursesReady);
            }
        }
    });
})();
