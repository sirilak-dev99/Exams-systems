(function () {
    'use strict';

    if (!window.Stu || !window.VueKit) {
        return;
    }
    var S = window.Stu;

    function termKey(c) {
        return c.academic_year + '/' + c.term_no;
    }

    // ---------- รายวิชาของฉัน (Vue) ----------
    VueKit.mount('#scApp', {
        name: 'student-courses',
        data: function () {
            return {
                state: 'loading',
                error: null,
                courses: [],
                terms: [],
                current: null,
                statusLabels: { enrolled: 'กำลังเรียน', completed: 'เรียนจบแล้ว', dropped: 'ถอนรายวิชา' }
            };
        },
        computed: {
            currentTerm: function () {
                var self = this;
                return this.terms.filter(function (t) { return t.key === self.current; })[0] || null;
            },
            shown: function () {
                var self = this;
                return this.courses.filter(function (c) { return termKey(c) === self.current; })
                    .sort(function (a, b) { return String(a.course_code).localeCompare(String(b.course_code)); });
            },
            activeCount: function () {
                return this.shown.filter(function (c) { return c.enrollment_status !== 'dropped'; }).length;
            }
        },
        methods: {
            load: function () {
                var self = this;
                this.state = 'loading';
                S.load('/me/courses').then(function (r) {
                    if (r.state === 'error') {
                        self.error = r.error;
                        self.state = 'error';
                        return;
                    }
                    self.courses = r.data.courses || [];
                    var seen = {};
                    var terms = [];
                    self.courses.forEach(function (c) {
                        var k = termKey(c);
                        if (!seen[k]) {
                            seen[k] = { key: k, year: Number(c.academic_year), no: Number(c.term_no), active: c.term_status === 'active' };
                            terms.push(seen[k]);
                        }
                    });
                    terms.sort(function (a, b) { return b.year - a.year || b.no - a.no; });
                    self.terms = terms;
                    self.current = terms.length ? (terms.filter(function (t) { return t.active; })[0] || terms[0]).key : null;
                    self.state = 'ready';
                });
            },
            teachers: function (c) {
                var names = (c.instructors || []).map(function (i) { return i.display_name; }).filter(Boolean);
                return names.length ? names.join(', ') : 'ยังไม่ระบุอาจารย์ผู้สอน';
            }
        },
        mounted: function () {
            this.load();
        }
    });
})();
