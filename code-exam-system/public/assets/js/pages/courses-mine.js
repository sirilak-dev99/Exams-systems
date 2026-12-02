(function () {
    'use strict';

    var root = document.getElementById('myCourses');
    if (!window.Api || !window.VueKit || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var userId = root.dataset.user;
    var scopeAll = root.dataset.scope === 'all';
    var statusLabels = { open: 'เปิดสอน', completed: 'สิ้นสุดภาค', closed: 'ปิดแล้ว' };
    var statusClass = { open: 'published', completed: 'live', closed: 'archived' };
    var roleLabels = { coordinator: 'ผู้ประสานงานรายวิชา', teacher: 'ผู้สอน', assistant: 'ผู้ช่วยสอน' };
    var PAGE_SIZE = 10;

    // ---------- โหลดข้อมูล ----------
    function loadRows(showProgram) {
        return Promise.all([
            Api.get('/course-offerings'),
            showProgram ? Api.get('/programs') : Promise.resolve({ ok: false })
        ]).then(function (r) {
            if (!r[0].ok) {
                return { error: r[0].error.message };
            }
            var programs = r[1].ok ? r[1].data.programs || [] : [];
            var offerings = r[0].data.course_offerings || [];
            var versionProgram = {};
            return Promise.all(programs.map(function (p) {
                return Api.get('/programs/' + encodeURIComponent(p.id_programs) + '/versions').then(function (v) {
                    (v.ok ? v.data.versions || [] : []).forEach(function (ver) { versionProgram[ver.id_program_versions] = p; });
                });
            })).then(function () {
                return Promise.all(offerings.map(function (o) {
                    return Api.get('/course-offerings/' + encodeURIComponent(o.id_course_offerings) + '/sections').then(function (s) {
                        var sections = s.ok ? s.data.sections || [] : [];
                        return Promise.all(sections.map(function (sec) {
                            return Promise.all([
                                Api.get('/sections/' + encodeURIComponent(sec.id_sections) + '/staff'),
                                Api.get('/sections/' + encodeURIComponent(sec.id_sections) + '/members')
                            ]).then(function (x) {
                                sec.staff = x[0].ok ? x[0].data.staff || [] : [];
                                sec.members = (x[1].ok ? x[1].data.members || [] : []).filter(function (m) { return m.enrollment_status === 'enrolled' && !m.dropped_at; });
                                return sec;
                            });
                        })).then(function (secs) {
                            var mine = scopeAll ? secs : secs.filter(function (sec) {
                                return sec.staff.some(function (st) { return String(st.user_id) === userId; });
                            });
                            if (!mine.length && !scopeAll) {
                                return null;
                            }
                            var own = mine.length ? mine[0].staff.filter(function (st) { return String(st.user_id) === userId; })[0] : null;
                            var program = versionProgram[o.program_versions_id];
                            return {
                                offering: o,
                                sections: mine,
                                program: program ? program.name : '',
                                students: mine.reduce(function (n, sec) { return n + sec.members.length; }, 0),
                                role: own ? own.staff_role : ''
                            };
                        });
                    });
                }));
            }).then(function (list) {
                return {
                    rows: list.filter(Boolean).sort(function (a, b) {
                        var ka = a.offering.academic_year * 10 + a.offering.term_no;
                        var kb = b.offering.academic_year * 10 + b.offering.term_no;
                        return kb - ka || String(a.offering.course_code).localeCompare(String(b.offering.course_code));
                    })
                };
            });
        });
    }

    // ---------- จัดการรายวิชา (Vue) ----------
    VueKit.mount(root, {
        name: 'courses-mine',
        data: function () {
            return {
                scopeAll: scopeAll,
                statusLabels: statusLabels,
                statusClass: statusClass,
                roleLabels: roleLabels,
                showProgram: Api.can('program.manage'),
                canEdit: Api.can('course.manage'),
                filterDefs: [
                    { id: 'cmProgram', key: 'program', icon: 'school', label: 'หลักสูตร' },
                    { id: 'cmYear', key: 'year', icon: 'calendar', label: 'ปีการศึกษา' },
                    { id: 'cmTerm', key: 'term', icon: 'calendar', label: 'ภาคการศึกษา' },
                    { id: 'cmSection', key: 'section', icon: 'users', label: 'กลุ่มเรียน' }
                ],
                loading: true,
                error: '',
                rows: [],
                f: { q: '', program: '', year: '', term: '', section: '' },
                page: 1,
                menuRow: null
            };
        },
        computed: {
            options: function () {
                var programs = {};
                var years = {};
                var terms = {};
                var sections = {};
                this.rows.forEach(function (r) {
                    if (r.program) {
                        programs[r.program] = true;
                    }
                    years[r.offering.academic_year] = true;
                    terms[r.offering.term_no] = true;
                    r.sections.forEach(function (s) { sections[s.section_no] = true; });
                });
                return {
                    program: Object.keys(programs).sort().map(function (p) { return [p, p]; }),
                    year: Object.keys(years).sort().reverse().map(function (y) { return [y, y]; }),
                    term: Object.keys(terms).sort().map(function (t) { return [t, 'ภาค ' + t]; }),
                    section: Object.keys(sections).sort().map(function (s) { return [s, 'กลุ่ม ' + s]; })
                };
            },
            filtered: function () {
                var f = this.f;
                var q = f.q.trim().toLowerCase();
                return this.rows.filter(function (r) {
                    var o = r.offering;
                    return (!f.program || r.program === f.program)
                        && (!f.year || String(o.academic_year) === f.year)
                        && (!f.term || String(o.term_no) === f.term)
                        && (!f.section || r.sections.some(function (s) { return String(s.section_no) === f.section; }))
                        && (q === '' || (o.course_code + ' ' + o.course_name).toLowerCase().indexOf(q) !== -1);
                });
            },
            pages: function () {
                return Math.max(1, Math.ceil(this.filtered.length / PAGE_SIZE));
            },
            current: function () {
                return Math.min(this.page, this.pages);
            },
            start: function () {
                return (this.current - 1) * PAGE_SIZE;
            },
            shown: function () {
                return this.filtered.slice(this.start, this.start + PAGE_SIZE);
            },
            emptyText: function () {
                if (this.error) {
                    return this.error;
                }
                if (this.loading) {
                    return 'กำลังโหลด…';
                }
                return this.rows.length ? 'ไม่พบรายวิชาตามตัวกรอง' : (scopeAll ? 'ยังไม่มีรายวิชาที่เปิดสอน' : 'ยังไม่มีรายวิชาที่ท่านเป็นผู้สอน');
            }
        },
        methods: {
            label: function (r) {
                return r.offering.course_code + ' ' + r.offering.course_name;
            },
            offeringUrl: function (r) {
                return this.$url('/courses?offering=' + encodeURIComponent(r.offering.id_course_offerings));
            },
            reset: function () {
                this.f = { q: '', program: '', year: '', term: '', section: '' };
                this.page = 1;
                this.$refs.search.focus();
            },
            openMenu: function (trigger, r) {
                this.menuRow = r;
                this.$refs.menu.toggle(trigger);
            },

            // ---------- ส่งออกรายชื่อ ----------
            exportStudents: function (r) {
                var o = r.offering;
                var lines = [['รหัสนิสิต', 'ชื่อ-สกุล', 'อีเมล', 'กลุ่มเรียน']];
                r.sections.forEach(function (s) {
                    s.members.forEach(function (m) { lines.push([m.student_code || '', m.display_name, m.email || '', s.section_no]); });
                });
                var csv = lines.map(function (row) {
                    return row.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(',');
                }).join('\r\n');
                var a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
                a.download = 'students_' + o.course_code + '_' + o.term_no + '-' + o.academic_year + '.csv';
                document.body.appendChild(a);
                a.click();
                setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
            }
        },
        mounted: function () {
            var self = this;
            loadRows(this.showProgram).then(function (res) {
                self.loading = false;
                self.error = res.error || '';
                self.rows = res.rows || [];
            });
        }
    });
})();
