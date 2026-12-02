(function () {
    'use strict';

    var root = document.getElementById('courseEdit');
    if (!window.Api || !window.VueKit || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var offeringId = root.dataset.offering;
    var roleLabels = { coordinator: 'ผู้ประสานงานรายวิชา', teacher: 'อาจารย์ผู้สอน', assistant: 'ผู้ช่วยสอน' };

    // ---------- ตัวช่วย ----------
    function nextCode(prefix, list, key) {
        var max = 0;
        list.forEach(function (x) {
            var m = new RegExp('^' + prefix.replace('.', '\\.') + '(\\d+)$').exec(String(x[key]));
            if (m) {
                max = Math.max(max, Number(m[1]));
            }
        });
        return prefix + (max + 1);
    }

    function rowInputs(target, selector) {
        return target.closest(selector).querySelectorAll('input');
    }

    function byChapter(a, b) {
        return a.chapters_no - b.chapters_no;
    }

    // ---------- โหลดข้อมูล ----------
    function loadConcepts(cid) {
        return Api.get('/courses/' + cid + '/main-concepts').then(function (res) {
            var mains = res.ok ? res.data.main_concepts || [] : [];
            return Promise.all(mains.map(function (m) {
                return Api.get('/main-concepts/' + encodeURIComponent(m.id_main_concepts) + '/sub-concepts').then(function (r) {
                    return Object.assign({}, m, { subs: r.ok ? r.data.sub_concepts || [] : [] });
                });
            }));
        });
    }

    function loadSections(oid) {
        return Api.get('/course-offerings/' + encodeURIComponent(oid) + '/sections').then(function (res) {
            var list = res.ok ? res.data.sections || [] : [];
            return Promise.all(list.map(function (s) {
                return Promise.all([
                    Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/staff'),
                    Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/members')
                ]).then(function (r) {
                    return Object.assign({}, s, {
                        staff: r[0].ok ? r[0].data.staff || [] : [],
                        students: (r[1].ok ? r[1].data.members || [] : []).filter(function (m) { return m.enrollment_status === 'enrolled' && !m.dropped_at; }).length
                    });
                });
            }));
        });
    }

    function loadCandidates(offerings) {
        var people = {};
        return Promise.all(offerings.map(function (o) {
            return Api.get('/course-offerings/' + encodeURIComponent(o.id_course_offerings) + '/sections').then(function (res) {
                return Promise.all((res.ok ? res.data.sections || [] : []).map(function (s) {
                    return Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/staff').then(function (r) {
                        (r.ok ? r.data.staff || [] : []).forEach(function (p) { people[p.user_id] = { id: p.user_id, name: p.display_name, email: p.email }; });
                    });
                }));
            });
        })).then(function () {
            return Object.keys(people).map(function (k) { return people[k]; }).sort(function (a, b) { return a.name.localeCompare(b.name); });
        });
    }

    var savedTimer = null;

    // ---------- แก้ไขรายวิชา (Vue) ----------
    VueKit.mount(root, {
        name: 'course-edit',
        data: function () {
            return {
                offeringId: offeringId,
                canEdit: root.dataset.canEdit !== '0',
                roleLabels: roleLabels,
                error: '',
                saved: { state: 'idle', text: '✓ บันทึกอัตโนมัติ' },
                offering: null,
                course: null,
                chapters: [],
                concepts: [],
                outcomes: [],
                sections: [],
                candidates: [],
                qCount: null,
                collapsed: {},
                passError: ''
            };
        },
        computed: {
            title: function () {
                return this.offering ? this.offering.course_code + ' ' + this.offering.course_name : '';
            },
            meta: function () {
                var o = this.offering;
                return [this.course ? this.course.course_group_name : null, 'ภาคการศึกษา ' + o.term_no + '/' + o.academic_year].filter(Boolean).join(' · ');
            },
            sortedOutcomes: function () {
                return this.outcomes.slice().sort(function (a, b) { return String(a.code).localeCompare(String(b.code), 'th', { numeric: true }); });
            },
            passValue: function () {
                var p = this.offering.pass_percent;
                return p !== null && p !== undefined ? Number(p) : '';
            }
        },
        methods: {
            showError: function (text) {
                var self = this;
                this.error = text || '';
                if (text) {
                    this.$nextTick(function () {
                        if (self.$refs.error) {
                            self.$refs.error.scrollIntoView({ block: 'nearest' });
                        }
                    });
                }
            },
            setSaved: function (state, text) {
                var self = this;
                this.saved = {
                    state: state,
                    text: state === 'busy' ? 'กำลังบันทึก…' : state === 'error' ? '✕ บันทึกไม่สำเร็จ' : '✓ ' + (text || 'บันทึกแล้ว')
                };
                clearTimeout(savedTimer);
                if (state === 'ok') {
                    savedTimer = setTimeout(function () { self.saved = { state: 'idle', text: '✓ บันทึกอัตโนมัติ' }; }, 2500);
                }
            },
            save: function (path, body) {
                var self = this;
                this.setSaved('busy');
                this.showError('');
                var loud = /\/(delete|deactivate)$|\/(chapters|main-concepts|sub-concepts|learning-outcomes|staff)$/.test(path);
                return Api.post(path, body, loud ? {} : { quiet: 'success' }).then(function (res) {
                    if (!res.ok) {
                        self.setSaved('error');
                        self.showError(res.error.message);
                        return Promise.reject(res.error);
                    }
                    self.setSaved('ok');
                    return res;
                });
            },
            courseId: function () {
                return encodeURIComponent(this.offering.courses_id);
            },

            // ---------- โหลดข้อมูล ----------
            load: function () {
                var self = this;
                return Api.get('/course-offerings').then(function (r) {
                    if (!r.ok) {
                        self.showError(r.error.message);
                        return null;
                    }
                    var all = r.data.course_offerings || [];
                    var o = all.filter(function (x) { return String(x.id_course_offerings) === offeringId; })[0];
                    if (!o) {
                        self.showError('ไม่พบรายวิชาที่เปิดสอนนี้');
                        return null;
                    }
                    var cid = encodeURIComponent(o.courses_id);
                    return Promise.all([
                        Api.get('/courses'),
                        Api.get('/courses/' + cid + '/chapters'),
                        loadConcepts(cid),
                        loadSections(o.id_course_offerings),
                        loadCandidates(all),
                        Api.can('question.manage') ? Api.get('/questions') : Promise.resolve({ ok: false }),
                        Api.get('/courses/' + cid + '/learning-outcomes')
                    ]).then(function (x) {
                        self.outcomes = x[6].ok ? x[6].data.learning_outcomes || [] : [];
                        self.course = (x[0].ok ? x[0].data.courses || [] : []).filter(function (c) { return String(c.id_courses) === String(o.courses_id); })[0] || null;
                        self.chapters = (x[1].ok ? x[1].data.chapters || [] : []).sort(byChapter);
                        self.concepts = x[2];
                        self.sections = x[3];
                        self.candidates = x[4];
                        if (x[5].ok) {
                            var count = {};
                            (x[5].data.questions || []).forEach(function (q) {
                                if (String(q.courses_id) === String(o.courses_id)) {
                                    count[q.chapters_id] = (count[q.chapters_id] || 0) + 1;
                                }
                            });
                            self.qCount = count;
                        }
                        self.offering = o;
                        document.title = 'แก้ไข ' + o.course_code + ' ' + o.course_name + ' · ' + document.title.split('·').slice(1).join('·').trim();
                        if (window.location.hash === '#ceGroups') {
                            self.$nextTick(function () {
                                if (self.$refs.groups) {
                                    self.$refs.groups.scrollIntoView({ block: 'start' });
                                }
                            });
                        }
                    });
                });
            },

            // ---------- บท ----------
            isOff: function (c) {
                return !!(c.status && c.status !== 'active');
            },
            chapterCount: function (c) {
                return this.qCount ? this.qCount[c.id_chapters] || 0 : null;
            },
            renameChapter: function (c, input) {
                var name = input.value.trim();
                if (!name) {
                    input.value = c.name;
                    return;
                }
                this.save('/chapters/' + encodeURIComponent(c.id_chapters), { name: name }).then(function () {
                    c.name = name;
                }, function () { input.value = c.name; });
            },
            activateChapter: function (c) {
                this.save('/chapters/' + encodeURIComponent(c.id_chapters), { status: 'active' }).then(function () {
                    c.status = 'active';
                });
            },
            deactivateChapter: function (c) {
                var self = this;
                UI.confirm({ title: 'ปิดใช้งานบทที่ ' + c.chapters_no + '?', text: c.name, ok: 'ปิดใช้งาน', danger: true }).then(function (yes) {
                    if (yes) {
                        self.save('/chapters/' + encodeURIComponent(c.id_chapters) + '/deactivate', {}).then(function () {
                            c.status = 'inactive';
                        });
                    }
                });
            },
            addChapter: function () {
                var self = this;
                var next = this.chapters.reduce(function (n, c) { return Math.max(n, Number(c.chapters_no)); }, 0) + 1;
                UI.prompt({ title: 'เพิ่มบทที่ ' + next, label: 'ชื่อบท', maxLength: 150, required: true, ok: 'เพิ่มบท' }).then(function (name) {
                    if (!name) {
                        return;
                    }
                    self.save('/courses/' + self.courseId() + '/chapters', { chapters_no: next, name: name, status: 'active' }).then(function (res) {
                        UI.toast('เพิ่มบทที่ ' + next + ' แล้ว');
                        self.chapters.push(res.data.chapter || { id_chapters: res.data.id_chapters, chapters_no: next, name: name, status: 'active' });
                        Api.get('/courses/' + self.courseId() + '/chapters').then(function (r) {
                            if (r.ok) {
                                self.chapters = (r.data.chapters || []).sort(byChapter);
                            }
                        });
                    });
                });
            },

            // ---------- แนวคิด ----------
            isCollapsed: function (m) {
                return !!this.collapsed[String(m.id_main_concepts)];
            },
            toggleFold: function (m) {
                this.collapsed[String(m.id_main_concepts)] = !this.isCollapsed(m);
            },
            foldAll: function (close) {
                var map = {};
                this.concepts.forEach(function (m) { map[String(m.id_main_concepts)] = close; });
                this.collapsed = map;
            },
            saveConcept: function (item, kind, target) {
                var inputs = rowInputs(target, '.ce-concept');
                var code = inputs[0].value.trim();
                var name = inputs[1].value.trim();
                var revert = function () {
                    inputs[0].value = item.code;
                    inputs[1].value = item.name;
                };
                if (!code || !name) {
                    revert();
                    return;
                }
                var path = kind === 'main' ? '/main-concepts/' + encodeURIComponent(item.id_main_concepts) : '/sub-concepts/' + encodeURIComponent(item.id_sub_concepts);
                this.save(path, { code: code, name: name }).then(function () {
                    item.code = code;
                    item.name = name;
                }, revert);
            },
            removeMain: function (m) {
                var self = this;
                UI.confirm({ title: 'ลบแนวคิดหลัก ' + m.code + '?', text: m.name, ok: 'ลบ', danger: true }).then(function (yes) {
                    if (yes) {
                        self.save('/main-concepts/' + encodeURIComponent(m.id_main_concepts) + '/delete', {}).then(function () {
                            self.concepts = self.concepts.filter(function (x) { return x !== m; });
                        });
                    }
                });
            },
            removeSub: function (m, s) {
                var self = this;
                UI.confirm({ title: 'ลบแนวคิดย่อย ' + s.code + '?', text: s.name, ok: 'ลบ', danger: true }).then(function (yes) {
                    if (yes) {
                        self.save('/sub-concepts/' + encodeURIComponent(s.id_sub_concepts) + '/delete', {}).then(function () {
                            m.subs = m.subs.filter(function (x) { return x !== s; });
                        });
                    }
                });
            },
            addSub: function (m) {
                var self = this;
                var code = nextCode(m.code + '.', m.subs, 'code');
                UI.prompt({ title: 'เพิ่มแนวคิดย่อย ' + code, label: 'ชื่อแนวคิดย่อย', maxLength: 150, required: true, ok: 'เพิ่ม' }).then(function (name) {
                    if (!name) {
                        return;
                    }
                    self.save('/main-concepts/' + encodeURIComponent(m.id_main_concepts) + '/sub-concepts', { code: code, name: name }).then(function (res) {
                        UI.toast('เพิ่มแนวคิดย่อย ' + code + ' แล้ว');
                        m.subs.push(res.data.sub_concept || { id_sub_concepts: res.data.id_sub_concepts, code: code, name: name });
                        self.collapsed[String(m.id_main_concepts)] = false;
                    });
                });
            },
            addMain: function () {
                var self = this;
                var code = nextCode('MC', this.concepts, 'code');
                UI.prompt({ title: 'เพิ่มแนวคิดหลัก ' + code, label: 'ชื่อแนวคิดหลัก', maxLength: 150, required: true, ok: 'เพิ่ม' }).then(function (name) {
                    if (!name) {
                        return;
                    }
                    self.save('/courses/' + self.courseId() + '/main-concepts', { code: code, name: name }).then(function (res) {
                        UI.toast('เพิ่มแนวคิดหลัก ' + code + ' แล้ว');
                        var m = res.data.main_concept || { id_main_concepts: res.data.id_main_concepts, code: code, name: name };
                        self.concepts.push(Object.assign({}, m, { subs: [] }));
                    });
                });
            },

            // ---------- ผลการเรียนรู้ ----------
            loCount: function (lo) {
                return Number(lo.mapped_question_versions_count || 0);
            },
            saveOutcome: function (lo, target) {
                var inputs = rowInputs(target, '.ce-row');
                var code = inputs[0].value.trim().toUpperCase();
                var desc = inputs[1].value.trim();
                var revert = function () {
                    inputs[0].value = lo.code;
                    inputs[1].value = lo.description;
                };
                if (!code || !desc) {
                    revert();
                    return;
                }
                this.save('/learning-outcomes/' + encodeURIComponent(lo.id_learning_outcomes), { code: code, description: desc }).then(function () {
                    lo.code = code;
                    lo.description = desc;
                    inputs[0].value = code;
                }, revert);
            },
            removeOutcome: function (lo) {
                var self = this;
                UI.confirm({ title: 'ลบผลการเรียนรู้ ' + lo.code + '?', text: lo.description, ok: 'ลบ', danger: true }).then(function (yes) {
                    if (yes) {
                        self.save('/learning-outcomes/' + encodeURIComponent(lo.id_learning_outcomes) + '/delete', {}).then(function () {
                            self.outcomes = self.outcomes.filter(function (o) { return o !== lo; });
                        });
                    }
                });
            },
            addOutcome: function () {
                var self = this;
                var code = nextCode('CLO', this.outcomes, 'code');
                UI.prompt({ title: 'เพิ่มผลการเรียนรู้ ' + code, label: 'คำอธิบาย', maxLength: 500, required: true, ok: 'เพิ่ม' }).then(function (desc) {
                    if (!desc) {
                        return;
                    }
                    self.save('/courses/' + self.courseId() + '/learning-outcomes', { code: code, description: desc }).then(function (res) {
                        UI.toast('เพิ่มผลการเรียนรู้ ' + code + ' แล้ว');
                        var lo = res.data.learning_outcome || { id_learning_outcomes: res.data.id_learning_outcomes, code: code, description: desc };
                        self.outcomes.push(Object.assign({ mapped_question_versions_count: 0 }, lo));
                    });
                });
            },

            // ---------- การเปิดสอน ----------
            savePass: function (input) {
                var self = this;
                var v = input.value.trim();
                this.passError = '';
                if (v !== '' && !(Number(v) >= 0 && Number(v) <= 100)) {
                    this.passError = 'ต้องเป็นตัวเลข 0–100';
                    input.value = this.passValue;
                    return;
                }
                this.save('/course-offerings/' + encodeURIComponent(this.offering.id_course_offerings), { pass_percent: v === '' ? null : Number(v) }).then(function () {
                    self.offering.pass_percent = v === '' ? null : Number(v);
                }, function () { input.value = self.passValue; });
            },
            candidatesFor: function (s) {
                var have = s.staff.map(function (p) { return String(p.user_id); });
                return this.candidates.filter(function (c) { return have.indexOf(String(c.id)) === -1; });
            },
            saveRole: function (p, select) {
                var value = select.value;
                this.save('/section-staff/' + encodeURIComponent(p.id_section_staff), { staff_role: value }).then(function () {
                    p.staff_role = value;
                }, function () { select.value = p.staff_role; });
            },
            removeStaff: function (s, p) {
                var self = this;
                UI.confirm({ title: 'นำ ' + p.display_name + ' ออกจากกลุ่ม ' + s.section_no + '?', text: 'ข้อสอบและชุดสอบที่เคยสร้างยังอยู่', ok: 'นำออก', danger: true }).then(function (yes) {
                    if (yes) {
                        self.save('/section-staff/' + encodeURIComponent(p.id_section_staff) + '/delete', {}).then(function () {
                            s.staff = s.staff.filter(function (q) { return q !== p; });
                        });
                    }
                });
            },
            addStaff: function (s, select) {
                var id = select.value;
                if (!id) {
                    return;
                }
                this.save('/sections/' + encodeURIComponent(s.id_sections) + '/staff', { user_id: Number(id), staff_role: 'teacher' }).then(function () {
                    select.value = '';
                    return Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/staff').then(function (r) {
                        if (r.ok) {
                            s.staff = r.data.staff || [];
                        }
                    });
                }, function () { select.value = ''; });
            }
        },
        mounted: function () {
            if (this.canEdit) {
                this.load();
            }
        }
    });
})();
