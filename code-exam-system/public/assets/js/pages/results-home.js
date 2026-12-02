(function () {
    'use strict';

    if (!window.Api || !window.VueKit) {
        return;
    }

    // ---------- ข้อความ ----------
    var statusLabels = { published: 'เปิดสอบ', live: 'กำลังสอบ', closed: 'ปิดการสอบ', archived: 'เก็บถาวร' };
    var PAGE_SIZE = 10;

    // ---------- ตัวช่วย ----------
    function parseSql(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(value || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
    }

    function statusOf(e) {
        if (e.status === 'published') {
            var now = new Date();
            var o = parseSql(e.open_at);
            var c = parseSql(e.close_at);
            if (o && c && now >= o && now <= c) {
                return 'live';
            }
        }
        return e.status;
    }

    function fmt(n, d) {
        return n === null || n === undefined || isNaN(n) ? '—' : Number(n).toFixed(d === undefined ? 0 : d);
    }

    function avgPercent(e) {
        var s = e.report && e.report.summary;
        return s && s.mean_score !== null && Number(e.total_score) > 0 ? 100 * Number(s.mean_score) / Number(e.total_score) : null;
    }

    function passOf(e) {
        return e && e.offering && e.offering.pass_percent !== null && e.offering.pass_percent !== undefined ? Number(e.offering.pass_percent) : null;
    }

    function pct(s) {
        return Number(s.total_max_score) > 0 ? 100 * Number(s.total_earned_score) / Number(s.total_max_score) : null;
    }

    var qualitySeq = 0;
    var courseSeq = 0;

    // ---------- ผลสอบและรายงาน (Vue) ----------
    VueKit.mount('#resultsHome', {
        name: 'results-home',
        data: function () {
            return {
                statusLabels: statusLabels,
                filterDefs: [
                    { id: 'rhCourse', key: 'course', icon: 'school', label: 'รายวิชา', all: 'ทุกรายวิชา' },
                    { id: 'rhTerm', key: 'term', icon: 'calendar', label: 'ภาคการศึกษา', all: 'ทั้งหมด' },
                    { id: 'rhStatus', key: 'status', icon: 'file', label: 'สถานะผล', all: 'ทั้งหมด' },
                    { id: 'rhSection', key: 'section', icon: 'users', label: 'กลุ่มเรียน', all: 'ทั้งหมด' }
                ],
                loading: true,
                loadError: '',
                exams: [],
                f: { course: '', term: '', status: '', section: '', q: '' },
                page: 1,
                selectedId: '',
                quality: { p: null, r: null, kr: null, note: '' },
                course: { report: null, message: '' }
            };
        },
        computed: {
            options: function () {
                var courses = {};
                var terms = {};
                var sections = {};
                this.exams.forEach(function (e) {
                    var o = e.offering;
                    if (o) {
                        courses[o.courses_id] = o.course_code + ' ' + o.course_name;
                        terms[o.academic_terms_id] = { label: o.term_no + '/' + o.academic_year, sort: o.academic_year * 10 + o.term_no };
                    }
                    e.sections.forEach(function (s) { sections[s.section_no] = true; });
                });
                return {
                    course: Object.keys(courses).sort(function (a, b) { return courses[a].localeCompare(courses[b]); }).map(function (id) { return [id, courses[id]]; }),
                    term: Object.keys(terms).sort(function (a, b) { return terms[b].sort - terms[a].sort; }).map(function (id) { return [id, terms[id].label]; }),
                    status: ['live', 'published', 'closed', 'archived'].map(function (k) { return [k, statusLabels[k]]; }),
                    section: Object.keys(sections).sort().map(function (s) { return [s, 'กลุ่ม ' + s]; })
                };
            },
            filtered: function () {
                var f = this.f;
                var q = f.q.trim().toLowerCase();
                return this.exams.filter(function (e) {
                    var o = e.offering || {};
                    return (!f.course || String(o.courses_id) === f.course)
                        && (!f.term || String(o.academic_terms_id) === f.term)
                        && (!f.status || statusOf(e) === f.status)
                        && (!f.section || e.sections.some(function (s) { return String(s.section_no) === f.section; }))
                        && (q === '' || String(e.title).toLowerCase().indexOf(q) !== -1);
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
            selected: function () {
                var id = this.selectedId;
                return this.filtered.filter(function (e) { return String(e.id_exams) === id; })[0] || null;
            },
            sum: function () {
                return this.selected && this.selected.report ? this.selected.report.summary : null;
            },
            selectedPass: function () {
                return passOf(this.selected);
            },
            percents: function () {
                var e = this.selected;
                return e && e.report ? (e.report.students || []).filter(function (x) { return x.participation_status === 'submitted' && x.percent !== null; }).map(function (x) { return Number(x.percent); }) : [];
            },
            passedCount: function () {
                var pass = this.selectedPass;
                return pass === null ? this.percents.length : this.percents.filter(function (p) { return p >= pass; }).length;
            },
            topBin: function () {
                var bins = window.ReportCharts ? ReportCharts.binScores(this.percents) : [];
                var top = bins.slice().sort(function (a, b) { return b.count - a.count; })[0];
                return top ? top.label : '';
            },
            linePoints: function () {
                var e = this.selected;
                if (!e || !e.offering) {
                    return [];
                }
                var o = e.offering;
                var points = this.exams.filter(function (x) { return x.offering && x.offering.courses_id === o.courses_id && x.offering.academic_terms_id === o.academic_terms_id; })
                    .sort(function (a, b) { return String(a.open_at || '').localeCompare(String(b.open_at || '')); })
                    .map(function (x) { return { label: x.title, value: avgPercent(x) }; });
                return points.some(function (p) { return p.value !== null; }) ? points : [];
            },
            qualityRows: function () {
                var q = this.quality;
                return [
                    { label: 'ความยาก (p)', value: fmt(q.p, 2), tag: q.p === null ? '' : q.p < 0.2 ? 'ยากเกินไป' : q.p > 0.8 ? 'ง่ายเกินไป' : 'เหมาะสม', warn: q.p !== null && (q.p < 0.2 || q.p > 0.8) },
                    { label: 'อำนาจจำแนก (r)', value: fmt(q.r, 2), tag: q.r === null ? '' : q.r >= 0.3 ? 'ดี' : q.r >= 0.2 ? 'พอใช้' : 'ต่ำ', warn: q.r !== null && q.r < 0.2 },
                    { label: 'KR-20', value: fmt(q.kr, 2), tag: q.kr === null ? '' : q.kr >= 0.7 ? 'เชื่อถือได้' : 'ควรปรับปรุง', warn: q.kr !== null && q.kr < 0.7 }
                ];
            },
            courseSub: function () {
                var d = this.course.report;
                if (!d) {
                    return '';
                }
                var done = (d.exams || []).filter(function (e) { return Number(e.submitted_attempts) > 0; }).length;
                return (d.course ? d.course.code + ' ' + d.course.name + ' · ' : '') + 'รวม ' + (d.exams || []).length + ' ชุดสอบ (มีผลแล้ว ' + done + ' ชุด) · ทุกภาคการศึกษา';
            },
            courseStudents: function () {
                return this.course.report ? (this.course.report.students || []).slice().sort(function (a, b) { return String(a.student_code).localeCompare(String(b.student_code)); }) : [];
            }
        },
        watch: {
            filtered: function () {
                this.pickSelected();
            },
            selectedId: function () {
                this.loadQuality();
            }
        },
        methods: {
            fmt: fmt,
            pct: pct,
            statusOf: statusOf,
            avgPercent: avgPercent,
            examSub: function (e) {
                return (e.offering ? e.offering.course_code + ' ' + e.offering.course_name : '') + (e.sections.length ? ' · กลุ่ม ' + e.sections.map(function (x) { return x.section_no; }).join(', ') : '');
            },
            print: function () {
                window.print();
            },
            filterChanged: function (key) {
                this.page = 1;
                if (key === 'course') {
                    this.loadCourse();
                }
            },
            pickSelected: function () {
                var list = this.filtered;
                var keep = this.selectedId;
                if (keep && list.some(function (e) { return String(e.id_exams) === keep; })) {
                    return;
                }
                var withResults = list.filter(function (e) { return e.report && e.report.summary && e.report.summary.submitted_count > 0; })[0] || list[0];
                this.selectedId = withResults ? String(withResults.id_exams) : '';
            },

            // ---------- คุณภาพข้อสอบ ----------
            loadQuality: function () {
                var self = this;
                var e = this.selected;
                var seq = ++qualitySeq;
                this.quality = { p: null, r: null, kr: null, note: '' };
                if (!e) {
                    return;
                }
                Api.get('/exams/' + encodeURIComponent(e.id_exams) + '/statistics').then(function (res) {
                    if (seq !== qualitySeq) {
                        return;
                    }
                    var st = res.ok ? res.data.statistics : null;
                    var items = res.ok ? res.data.item_statistics || [] : [];
                    if (!st) {
                        self.quality.note = 'ยังไม่ได้คำนวณสถิติของชุดสอบนี้ · กด "วิเคราะห์ข้อสอบ" เพื่อคำนวณ';
                        return;
                    }
                    var bad = items.filter(function (x) { return Number(x.r_value) < 0; });
                    self.quality = {
                        p: items.length ? items.reduce(function (a, x) { return a + Number(x.p_value || 0); }, 0) / items.length : null,
                        r: items.length ? items.reduce(function (a, x) { return a + Number(x.r_value || 0); }, 0) / items.length : null,
                        kr: st.reliability_kr20 !== null ? Number(st.reliability_kr20) : null,
                        note: 'ค่าเฉลี่ยของ ' + items.length + ' ข้อ' + (bad.length ? ' · ต้องตรวจ ' + bad.length + ' ข้อ (r ติดลบ)' : '')
                    };
                });
            },

            // ---------- คะแนนรวมรายวิชา ----------
            loadCourse: function () {
                var self = this;
                var cid = this.f.course;
                var seq = ++courseSeq;
                this.course = { report: null, message: cid ? 'กำลังโหลด…' : '' };
                if (!cid) {
                    return;
                }
                Api.get('/reports/courses/' + encodeURIComponent(cid) + '/scores').then(function (res) {
                    if (seq !== courseSeq) {
                        return;
                    }
                    if (!res.ok) {
                        self.course = { report: null, message: res.error.message };
                        return;
                    }
                    self.course = { report: res.data, message: (res.data.students || []).length ? '' : 'ยังไม่มีนิสิตที่มีผลสอบในรายวิชานี้' };
                });
            },
            courseCsv: function () {
                var d = this.course.report;
                if (!d) {
                    return;
                }
                var rows = [['รหัสนิสิต', 'ชื่อ-นามสกุล', 'อีเมล', 'สอบแล้ว (ชุด)', 'คะแนนรวม', 'คะแนนเต็ม', 'ร้อยละ']];
                (d.students || []).forEach(function (s) {
                    rows.push([s.student_code || '', s.display_name || '', s.email || '', s.completed_exams || 0, s.total_earned_score, s.total_max_score, pct(s) === null ? '' : pct(s).toFixed(1)]);
                });
                var csv = rows.map(function (r) {
                    return r.map(function (c) {
                        c = String(c === null || c === undefined ? '' : c);
                        return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
                    }).join(',');
                }).join('\r\n');
                var a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
                a.download = 'คะแนนรวม-' + (d.course ? d.course.code : 'รายวิชา') + '.csv';
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
            }
        },
        mounted: function () {
            var self = this;
            Promise.all([Api.get('/exams'), Api.get('/course-offerings')]).then(function (r) {
                if (!r[0].ok) {
                    self.loading = false;
                    self.loadError = r[0].error.message;
                    return null;
                }
                var offerings = {};
                (r[1].ok ? r[1].data.course_offerings || [] : []).forEach(function (o) { offerings[o.id_course_offerings] = o; });
                var list = (r[0].data.exams || []).filter(function (e) { return e.status !== 'draft'; });
                return Promise.all(list.map(function (e) {
                    return Promise.all([
                        Api.get('/reports/exams/' + encodeURIComponent(e.id_exams) + '/scores'),
                        Api.get('/exams/' + encodeURIComponent(e.id_exams))
                    ]).then(function (x) {
                        return Object.assign({}, e, {
                            report: x[0].ok ? x[0].data : null,
                            sections: x[1].ok ? x[1].data.sections || [] : [],
                            offering: offerings[e.course_offerings_id] || null
                        });
                    });
                })).then(function (all) {
                    self.loading = false;
                    self.exams = all.sort(function (a, b) { return String(b.open_at || '').localeCompare(String(a.open_at || '')); });
                });
            });
        }
    });
})();
