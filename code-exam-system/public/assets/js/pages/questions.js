(function () {
    'use strict';

    var root = document.getElementById('qbApp');
    if (!window.Api || !window.VueKit || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var typeLabels   = { multiple_choice: 'ปรนัย', true_false: 'ถูก/ผิด', short_answer: 'ตอบสั้น', essay: 'อัตนัย', matching: 'จับคู่' };
    var bloomLabels  = { remember: 'จำ', understand: 'เข้าใจ', apply: 'นำไปใช้', analyze: 'วิเคราะห์', evaluate: 'ประเมินค่า', create: 'สร้างสรรค์' };
    var statusLabels = { draft: 'ฉบับร่าง', published: 'เผยแพร่', archived: 'เก็บถาวร' };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var PAGE_SIZE = 10;
    var FILTER_KEY = 'qbFilters';
    var filterDefs = [
        { key: 'course', id: 'qbCourse', icon: 'school', label: 'รายวิชา' },
        { key: 'chapter', id: 'qbChapter', icon: 'book', label: 'บท' },
        { key: 'type', id: 'qbType', icon: 'list', label: 'ประเภท' },
        { key: 'bloom', id: 'qbBloom', icon: 'chart', label: 'ระดับ Bloom' },
        { key: 'status', id: 'qbStatus', icon: 'tag', label: 'สถานะ' }
    ];
    var statDefs = [
        { key: 'all', filter: '', icon: 'bank', label: 'ข้อสอบทั้งหมด', mod: '' },
        { key: 'draft', filter: 'draft', icon: 'pencil', label: 'ฉบับร่าง', mod: '' },
        { key: 'published', filter: 'published', icon: 'check', label: 'เผยแพร่', mod: 'qb-stat--ok' },
        { key: 'archived', filter: 'archived', icon: 'archive', label: 'เก็บถาวร', mod: '' }
    ];

    // ---------- ตัวช่วย ----------
    function code(id) {
        return 'Q-' + String(id).padStart(4, '0');
    }

    function bloomKey(value) {
        return String(value || '').toLowerCase();
    }

    function pairs(map) {
        return Object.keys(map).map(function (k) { return [k, map[k]]; });
    }

    function emptyFilters() {
        return { course: '', chapter: '', type: '', bloom: '', status: '', q: '' };
    }

    function thaiDateTime(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(value || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) + ' ' + m[4] + ':' + m[5] + ' น.' : '—';
    }

    function storedFilters() {
        try {
            return JSON.parse(sessionStorage.getItem(FILTER_KEY) || 'null');
        } catch (e) {
            return null;
        }
    }

    function copyPayload(res) {
        var x = res.data.question;
        return {
            courses_id: x.courses_id,
            chapters_id: x.chapters_id,
            bloom_levels_code: x.bloom_levels_code,
            type: x.type,
            text: x.text,
            explanation: x.explanation || '',
            options: (res.data.options || []).map(function (o) {
                return { label: o.label, text: o.text, is_correct: Number(o.is_correct), sort_order: o.sort_order };
            }),
            manual_max_score: x.manual_max_score,
            scoring_logic: x.scoring_logic,
            shuffle_options: Number(x.shuffle_options),
            student_visible: Number(x.student_visible),
            status: 'draft'
        };
    }

    // ---------- คลังข้อสอบ (Vue) ----------
    VueKit.mount(root, {
        name: 'questions',
        data: function () {
            return {
                typeLabels: typeLabels,
                bloomLabels: bloomLabels,
                statusLabels: statusLabels,
                filterDefs: filterDefs,
                statDefs: statDefs,
                ready: false,
                loadError: '',
                alert: '',
                questions: [],
                courses: {},
                chapters: {},
                scenarios: {},
                selected: {},
                bulkBusy: false,
                page: 1,
                f: emptyFilters(),
                flashId: '',
                menuQ: null,
                ver: { q: null, state: 'idle', list: [], error: '' }
            };
        },
        computed: {
            courseOptions: function () {
                var self = this;
                var used = {};
                this.questions.forEach(function (q) { if (q.courses_id) { used[q.courses_id] = true; } });
                return Object.keys(used).map(function (id) { return self.courses[id]; }).filter(Boolean)
                    .sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); })
                    .map(function (c) { return [String(c.id_courses), c.code + ' ' + c.name]; });
            },
            chapterOptions: function () {
                var courseId = this.f.course;
                var chapters = this.chapters;
                if (!courseId) {
                    return [];
                }
                return Object.keys(chapters).map(function (id) { return chapters[id]; })
                    .filter(function (c) { return String(c.courses_id) === courseId; })
                    .sort(function (a, b) { return a.chapters_no - b.chapters_no; })
                    .map(function (c) { return [String(c.id_chapters), 'บทที่ ' + c.chapters_no + ' ' + c.name]; });
            },
            options: function () {
                return { course: this.courseOptions, chapter: this.chapterOptions, type: pairs(typeLabels), bloom: pairs(bloomLabels), status: pairs(statusLabels) };
            },
            counts: function () {
                var count = { all: this.questions.length, draft: 0, published: 0, archived: 0 };
                this.questions.forEach(function (q) { count[q.status] = (count[q.status] || 0) + 1; });
                return count;
            },
            scenarioCount: function () {
                var count = {};
                this.questions.forEach(function (q) {
                    if (q.scenario_id) {
                        count[q.scenario_id] = (count[q.scenario_id] || 0) + 1;
                    }
                });
                return count;
            },
            filtersActive: function () {
                var f = this.f;
                return f.q.trim() !== '' || ['course', 'chapter', 'type', 'bloom', 'status'].some(function (k) { return f[k] !== ''; });
            },
            filtered: function () {
                var f = this.f;
                var term = f.q.trim().toLowerCase();
                return this.questions.filter(function (q) {
                    return (!f.course || String(q.courses_id) === f.course)
                        && (!f.chapter || String(q.chapters_id) === f.chapter)
                        && (!f.type || q.type === f.type)
                        && (!f.bloom || bloomKey(q.bloom_levels_code) === f.bloom)
                        && (!f.status || q.status === f.status)
                        && (term === '' || String(q.text || '').toLowerCase().indexOf(term) !== -1 || code(q.id_questions).toLowerCase().indexOf(term) !== -1);
                });
            },
            pages: function () {
                return Math.max(1, Math.ceil(this.filtered.length / PAGE_SIZE));
            },
            shown: function () {
                var page = Math.min(this.page, this.pages);
                return this.filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
            },
            selectedIds: function () {
                return Object.keys(this.selected);
            },
            footText: function () {
                if (!this.ready) {
                    return '';
                }
                var total = this.questions.length.toLocaleString('th-TH');
                if (!this.filtered.length) {
                    return this.questions.length ? 'กรองจากทั้งหมด ' + total + ' ข้อ' : '';
                }
                var first = (Math.min(this.page, this.pages) - 1) * PAGE_SIZE + 1;
                return 'แสดง ' + first + ' – ' + (first + this.shown.length - 1) + ' จาก ' + this.filtered.length.toLocaleString('th-TH') + ' ข้อ'
                    + (this.filtered.length !== this.questions.length ? ' · กรองจากทั้งหมด ' + total + ' ข้อ' : '');
            }
        },
        watch: {
            pages: function (n) {
                if (this.page > n) {
                    this.page = n;
                }
            }
        },
        methods: {
            code: code,
            bloomKey: bloomKey,
            thaiDateTime: thaiDateTime,
            score: function (q) {
                var m = q.manual_max_score;
                return m !== null && m !== undefined && m !== '' ? String(Number(m)) : '1';
            },
            scenarioCode: function (q) {
                var sc = this.scenarios[q.scenario_id];
                return sc ? String(sc.title).split(' ')[0] : 'S-' + q.scenario_id;
            },
            whereText: function (q) {
                var course = this.courses[q.courses_id];
                var chapter = this.chapters[q.chapters_id];
                return chapter ? 'บทที่ ' + chapter.chapters_no + ' ' + chapter.name : (course ? 'ไม่ระบุบท' : 'คลังกลาง · ใช้ได้ทุกวิชา');
            },
            versionText: function (v) {
                var bk = bloomKey(v.bloom_levels_code);
                var opts = v.options || [];
                var type = this.ver.q ? this.ver.q.type : '';
                var right = opts.filter(function (o) { return Number(o.is_correct) === 1; }).map(function (o) { return o.label; });
                return [
                    'ระดับ ' + (bloomLabels[bk] || v.bloom_levels_code),
                    opts.length ? opts.length + ' ตัวเลือก' : null,
                    right.length && type !== 'matching' && type !== 'short_answer' ? 'ข้อที่ถูก ' + right.join(', ') : null
                ].filter(Boolean).join(' · ');
            },
            notice: function (text, kind) {
                this.alert = kind === 'error' ? text : '';
                if (kind !== 'error') {
                    UI.toast(text);
                }
            },

            // ---------- ตัวกรอง ----------
            hasOption: function (key, value) {
                return this.options[key].some(function (o) { return o[0] === String(value); });
            },
            saveFilters: function () {
                try {
                    sessionStorage.setItem(FILTER_KEY, JSON.stringify({ search: this.f.q, course: this.f.course, chapter: this.f.chapter, type: this.f.type, bloom: this.f.bloom, status: this.f.status }));
                } catch (e) {
                    return;
                }
            },
            filterChanged: function (key) {
                if (key === 'course' && !this.hasOption('chapter', this.f.chapter)) {
                    this.f.chapter = '';
                }
                this.page = 1;
                this.saveFilters();
            },
            resetFilters: function () {
                this.f = emptyFilters();
                this.page = 1;
                this.saveFilters();
                this.$refs.search.focus();
            },
            restoreFilters: function () {
                var self = this;
                var courseParam = new URLSearchParams(window.location.search).get('course');
                var state = courseParam ? { course: courseParam } : storedFilters();
                if (!state) {
                    return;
                }
                this.f = emptyFilters();
                this.f.course = this.hasOption('course', state.course) ? String(state.course) : '';
                ['chapter', 'type', 'bloom', 'status'].forEach(function (k) {
                    if (state[k] && self.hasOption(k, state[k])) {
                        self.f[k] = String(state[k]);
                    }
                });
                this.f.q = state.search || '';
            },

            // ---------- โหลดข้อมูล ----------
            loadQuestions: function () {
                var self = this;
                return Api.get('/questions').then(function (res) {
                    if (!res.ok) {
                        self.loadError = res.error.message;
                        return false;
                    }
                    self.questions = res.data.questions || [];
                    var keep = {};
                    self.selectedIds.forEach(function (id) {
                        if (self.findQuestion(id)) {
                            keep[id] = true;
                        }
                    });
                    self.selected = keep;
                    return true;
                });
            },
            findQuestion: function (id) {
                return this.questions.filter(function (q) { return String(q.id_questions) === String(id); })[0];
            },
            init: function () {
                var self = this;
                Promise.all([this.loadQuestions(), Api.get('/courses'), Api.get('/question-scenarios')]).then(function (r) {
                    if (!r[0]) {
                        return null;
                    }
                    var courses = {};
                    var scenarios = {};
                    (r[1].ok ? r[1].data.courses || [] : []).forEach(function (c) { courses[c.id_courses] = c; });
                    (r[2].ok ? r[2].data.scenarios || [] : []).forEach(function (s) { scenarios[s.id_question_scenarios] = s; });
                    var courseIds = {};
                    self.questions.forEach(function (q) { if (q.courses_id) { courseIds[q.courses_id] = true; } });
                    return Promise.all(Object.keys(courseIds).map(function (id) {
                        return Api.get('/courses/' + encodeURIComponent(id) + '/chapters');
                    })).then(function (list) {
                        var chapters = {};
                        list.forEach(function (res) {
                            (res.ok ? res.data.chapters || [] : []).forEach(function (c) { chapters[c.id_chapters] = c; });
                        });
                        self.courses = courses;
                        self.scenarios = scenarios;
                        self.chapters = chapters;
                        self.restoreFilters();
                        self.ready = true;
                        self.showNewQuestion();
                    });
                });
            },

            // ---------- ข้อที่เพิ่งเพิ่ม ----------
            showToPage: function (id) {
                var index = this.filtered.map(function (q) { return String(q.id_questions); }).indexOf(String(id));
                if (index !== -1) {
                    this.page = Math.floor(index / PAGE_SIZE) + 1;
                }
                return index !== -1;
            },
            highlight: function (id, text) {
                var self = this;
                var visible = this.showToPage(id);
                this.notice(visible ? text : text + ' แต่ถูกซ่อนตามตัวกรองที่เลือกอยู่');
                if (visible) {
                    this.flashId = String(id);
                    this.$nextTick(function () {
                        var row = root.querySelector('tr[data-id="' + String(id).replace(/\D/g, '') + '"]');
                        if (row) {
                            row.scrollIntoView({ block: 'center' });
                        }
                    });
                }
            },
            showNewQuestion: function () {
                var params = new URLSearchParams(window.location.search);
                var id = params.get('new') || params.get('updated');
                if (!id) {
                    return;
                }
                var verb = params.get('updated') ? 'บันทึกฉบับใหม่ของข้อ ' : 'บันทึกข้อ ';
                params.delete('new');
                params.delete('updated');
                var rest = params.toString();
                window.history.replaceState(null, '', window.location.pathname + (rest ? '?' + rest : ''));
                this.highlight(id, verb + code(id) + ' แล้ว');
            },
            reload: function () {
                var self = this;
                return this.loadQuestions().then(function (ok) {
                    if (ok && !self.hasOption('course', self.f.course)) {
                        self.f.course = '';
                        self.f.chapter = '';
                    }
                });
            },

            // ---------- เลือกหลายข้อ ----------
            isSelected: function (q) {
                return !!this.selected[q.id_questions];
            },
            toggleSelect: function (q, on) {
                var next = Object.assign({}, this.selected);
                if (on) {
                    next[q.id_questions] = true;
                } else {
                    delete next[q.id_questions];
                }
                this.selected = next;
            },
            selectPage: function (on) {
                var next = Object.assign({}, this.selected);
                this.shown.forEach(function (q) {
                    if (on) {
                        next[q.id_questions] = true;
                    } else {
                        delete next[q.id_questions];
                    }
                });
                this.selected = next;
            },
            setStatus: function (ids, status) {
                var self = this;
                var failed = [];
                return ids.reduce(function (p, id) {
                    return p.then(function () {
                        var q = self.findQuestion(id);
                        if (!q || q.status === status) {
                            return null;
                        }
                        return Api.post('/questions/' + encodeURIComponent(id), { status: status }).then(function (res) {
                            if (!res.ok) {
                                failed.push(code(id) + ': ' + res.error.message);
                            }
                        });
                    });
                }, Promise.resolve()).then(function () { return failed; });
            },
            bulk: function (status) {
                var self = this;
                var ids = this.selectedIds;
                this.bulkBusy = true;
                this.setStatus(ids, status).then(function (failed) {
                    self.bulkBusy = false;
                    self.selected = {};
                    return self.reload().then(function () {
                        if (failed.length) {
                            self.notice('ทำรายการไม่สำเร็จ ' + failed.length + ' ข้อ · ' + failed.join(' · '), 'error');
                        } else {
                            self.notice(statusLabels[status] + ' ' + ids.length + ' ข้อแล้ว');
                        }
                    });
                });
            },

            // ---------- เมนูเพิ่มเติม ----------
            openMenu: function (trigger, q) {
                this.menuQ = q;
                this.menuTrigger = trigger;
                this.$refs.menu.toggle(trigger);
            },
            showVersions: function (q) {
                var self = this;
                this.ver = { q: q, state: 'loading', list: [], error: '' };
                this.$nextTick(function () { self.versionDialog.open(self.menuTrigger, self.$refs.versionClose); });
                Api.get('/questions/' + encodeURIComponent(q.id_questions) + '/versions').then(function (res) {
                    if (self.ver.q !== q) {
                        return;
                    }
                    if (!res.ok) {
                        self.ver.error = res.error.message;
                        self.ver.state = 'error';
                        return;
                    }
                    self.ver.list = (res.data.versions || []).slice().sort(function (a, b) { return b.version_no - a.version_no; });
                    self.ver.state = 'ready';
                });
            },
            copy: function (q) {
                var self = this;
                Api.get('/questions/' + encodeURIComponent(q.id_questions)).then(function (res) {
                    if (!res.ok) {
                        return Promise.reject(res.error);
                    }
                    return Api.post('/questions', copyPayload(res));
                }).then(function (res) {
                    if (!res.ok) {
                        return Promise.reject(res.error);
                    }
                    var newId = res.data.question.id_questions;
                    return self.reload().then(function () {
                        self.highlight(newId, 'คัดลอก ' + code(q.id_questions) + ' เป็นฉบับร่างใหม่ ' + code(newId) + ' แล้ว');
                    });
                }).catch(function (err) {
                    self.notice((err && err.message) || 'คัดลอกไม่สำเร็จ', 'error');
                });
            },
            toggleStatus: function (q) {
                var self = this;
                var status = q.status === 'published' ? 'archived' : 'published';
                this.setStatus([q.id_questions], status).then(function (failed) {
                    return self.reload().then(function () {
                        if (failed.length) {
                            self.notice(failed[0], 'error');
                        } else {
                            self.highlight(q.id_questions, statusLabels[status] + ' ' + code(q.id_questions) + ' แล้ว');
                        }
                    });
                });
            },
            remove: function (q) {
                var self = this;
                UI.ask('ลบข้อสอบ ' + code(q.id_questions) + '?\nข้อสอบที่ใช้ในชุดสอบแล้วจะลบไม่ได้').then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    Api.remove('/questions/' + encodeURIComponent(q.id_questions)).then(function (res) {
                        if (!res.ok) {
                            self.notice(res.error.message, 'error');
                            return;
                        }
                        self.toggleSelect(q, false);
                        self.questions = self.questions.filter(function (x) { return x.id_questions !== q.id_questions; });
                        self.notice('ลบ ' + code(q.id_questions) + ' แล้ว');
                    });
                });
            }
        },
        mounted: function () {
            this.versionDialog = UI.modal(this.$refs.versionModal);
            this.init();
        }
    });
})();
