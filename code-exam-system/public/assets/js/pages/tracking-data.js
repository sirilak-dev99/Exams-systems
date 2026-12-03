(function () {
    'use strict';

    if (!window.Api) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var DEFAULT_PASS = 60;
    var POOL = 6;
    var PAGE = 200;
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

    // ---------- ตัวช่วย ----------
    function el(tag, className, text) {
        var n = document.createElement(tag);
        if (className) {
            n.className = className;
        }
        if (text !== undefined && text !== null) {
            n.textContent = text;
        }
        return n;
    }

    function option(value, label) {
        var o = el('option', '', label);
        o.value = value;
        return o;
    }

    function parseSql(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(value || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : null;
    }

    function dateText(value, withTime) {
        var d = value instanceof Date ? value : parseSql(value);
        if (!d) {
            return '—';
        }
        var s = d.getDate() + ' ' + months[d.getMonth()] + ' ' + (d.getFullYear() + 543);
        return withTime ? s + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ' น.' : s;
    }

    function pct(n) {
        return n === null || n === undefined || isNaN(n) ? '—' : (Math.round(n * 10) / 10) + '%';
    }

    function initials(name) {
        var parts = String(name || '').replace(/^(นาย|นางสาว|นาง)/, '').trim().split(/\s+/);
        return (parts[0] || '?').charAt(0) + (parts[1] ? parts[1].charAt(0) : '');
    }

    function termLabel(t) {
        return t.term_no + '/' + t.academic_year;
    }

    function pool(items, fn) {
        var i = 0;
        var out = new Array(items.length);
        function next() {
            if (i >= items.length) {
                return Promise.resolve();
            }
            var k = i++;
            return fn(items[k], k).then(function (r) {
                out[k] = r;
                return next();
            });
        }
        var workers = [];
        for (var w = 0; w < Math.min(POOL, items.length); w++) {
            workers.push(next());
        }
        return Promise.all(workers).then(function () { return out; });
    }

    function urlParam(name) {
        return new URLSearchParams(window.location.search).get(name);
    }

    // ---------- ภาคการศึกษา ----------
    function terms() {
        return Api.get('/academic-terms').then(function (res) {
            if (!res.ok) {
                return { ok: false, error: res.error, list: [], current: null };
            }
            var list = (res.data.academic_terms || []).slice().sort(function (a, b) {
                return (b.academic_year * 10 + b.term_no) - (a.academic_year * 10 + a.term_no);
            });
            var current = list.filter(function (t) { return t.status === 'active'; })[0] || list[0] || null;
            return { ok: true, list: list, current: current };
        });
    }

    function fillTerms(select, info, wanted) {
        select.textContent = '';
        info.list.forEach(function (t) {
            select.appendChild(option(t.id_academic_terms, termLabel(t) + (info.current && t.id_academic_terms === info.current.id_academic_terms ? ' (ปัจจุบัน)' : '')));
        });
        var keep = info.list.filter(function (t) { return String(t.id_academic_terms) === String(wanted); })[0];
        if (keep) {
            select.value = String(keep.id_academic_terms);
        } else if (info.current) {
            select.value = String(info.current.id_academic_terms);
        }
        select.disabled = !info.list.length;
    }

    // ---------- ทะเบียนนิสิต ----------
    function students() {
        var all = [];
        function page(offset) {
            return Api.get('/api/admin/students?status=studying&limit=' + PAGE + '&offset=' + offset).then(function (res) {
                if (!res.ok) {
                    return { ok: false, error: res.error, list: all };
                }
                var rows = res.data.students || [];
                all = all.concat(rows);
                return rows.length < PAGE ? { ok: true, list: all } : page(offset + PAGE);
            });
        }
        return page(0);
    }

    // ---------- ผลสอบของภาค ----------
    function summarize(offerings, exams) {
        var people = {};
        var asOf = null;
        exams.forEach(function (ex) {
            (ex.rows || []).forEach(function (r) {
                var id = String(r.users_id);
                var p = people[id];
                if (!p) {
                    p = people[id] = { users_id: r.users_id, code: r.student_code, name: r.display_name, sections: {}, courses: {} };
                }
                p.sections[r.section_no] = true;
                var oid = String(ex.course_offerings_id);
                var c = p.courses[oid];
                if (!c) {
                    var o = offerings[oid];
                    var pass = o && o.pass_percent !== null && o.pass_percent !== undefined ? Number(o.pass_percent) : DEFAULT_PASS;
                    c = p.courses[oid] = { offering: o, pass: pass, passSet: !!(o && o.pass_percent !== null && o.pass_percent !== undefined), earned: 0, max: 0, taken: 0, exams: [] };
                }
                var done = r.participation_status === 'submitted';
                if (done) {
                    c.earned += Number(r.score) || 0;
                    c.max += Number(r.max_score) || 0;
                    c.taken++;
                    var d = parseSql(r.submitted_at);
                    if (d && (!asOf || d > asOf)) {
                        asOf = d;
                    }
                }
                c.exams.push({ exam: ex, row: r });
            });
        });
        Object.keys(people).forEach(function (id) {
            var p = people[id];
            var list = Object.keys(p.courses).map(function (k) {
                var c = p.courses[k];
                c.pct = c.max > 0 ? 100 * c.earned / c.max : null;
                c.low = c.pct !== null && c.pct < c.pass;
                return c;
            }).sort(function (a, b) { return String(a.offering ? a.offering.course_code : '').localeCompare(String(b.offering ? b.offering.course_code : '')); });
            var scored = list.filter(function (c) { return c.pct !== null; });
            p.courseList = list;
            p.low = list.filter(function (c) { return c.low; });
            p.avg = scored.length ? scored.reduce(function (s, c) { return s + c.pct; }, 0) / scored.length : null;
            p.taken = list.reduce(function (s, c) { return s + c.taken; }, 0);
            p.sectionList = Object.keys(p.sections).sort();
        });
        return { people: people, asOf: asOf };
    }

    function loadTerm(termId, opts) {
        opts = opts || {};
        var progress = opts.onProgress || function () {};
        return Api.get('/course-offerings?academic_terms_id=' + encodeURIComponent(termId)).then(function (res) {
            if (!res.ok) {
                return { ok: false, error: res.error };
            }
            var offerings = {};
            var courseIds = [];
            (res.data.course_offerings || []).forEach(function (o) {
                offerings[String(o.id_course_offerings)] = o;
                if (courseIds.indexOf(String(o.courses_id)) === -1) {
                    courseIds.push(String(o.courses_id));
                }
            });
            var doneCourses = 0;
            progress('รายวิชา', 0, courseIds.length);
            return pool(courseIds, function (cid) {
                return Api.get('/reports/courses/' + encodeURIComponent(cid) + '/scores').then(function (r) {
                    progress('รายวิชา', ++doneCourses, courseIds.length);
                    return r;
                });
            }).then(function (reports) {
                var failed = reports.filter(function (r) { return !r.ok; });
                if (reports.length && failed.length === reports.length) {
                    return { ok: false, error: failed[0].error };
                }
                var exams = [];
                reports.forEach(function (r) {
                    if (!r.ok) {
                        return;
                    }
                    if (opts.onlyUser && !(r.data.students || []).some(function (s) { return String(s.users_id) === String(opts.onlyUser); })) {
                        return;
                    }
                    (r.data.exams || []).forEach(function (ex) {
                        if (offerings[String(ex.course_offerings_id)] && ex.status !== 'draft') {
                            exams.push(ex);
                        }
                    });
                });
                var doneExams = 0;
                progress('ชุดสอบ', 0, exams.length);
                return pool(exams, function (ex) {
                    return Api.get('/reports/exams/' + encodeURIComponent(ex.id_exams) + '/scores').then(function (r) {
                        progress('ชุดสอบ', ++doneExams, exams.length);
                        ex.rows = r.ok ? r.data.students || [] : [];
                        if (opts.onlyUser) {
                            ex.rows = ex.rows.filter(function (row) { return String(row.users_id) === String(opts.onlyUser); });
                        }
                        ex.failed = !r.ok;
                        return ex;
                    });
                }).then(function () {
                    var sum = summarize(offerings, exams);
                    return {
                        ok: true,
                        offerings: offerings,
                        exams: exams,
                        people: sum.people,
                        asOf: sum.asOf,
                        partial: failed.length + exams.filter(function (x) { return x.failed; }).length
                    };
                });
            });
        });
    }

    // ---------- สถานะ ----------
    function standing(p) {
        var n = p && p.low ? p.low.length : 0;
        if (n >= 2) {
            return { key: 'urgent', label: 'ติดตามเร่งด่วน', badge: 'badge--exam-closed' };
        }
        if (n === 1) {
            return { key: 'low', label: 'ต่ำกว่าเกณฑ์', badge: 'badge--closed' };
        }
        if (!p || !p.taken) {
            return { key: 'none', label: 'ยังไม่มีผลสอบ', badge: 'badge--archived' };
        }
        return { key: 'ok', label: 'ปกติ', badge: 'badge--active' };
    }

    function courseName(c) {
        return c.offering ? c.offering.course_code + ' ' + c.offering.course_name : 'รายวิชา';
    }

    function csv(rows, filename) {
        var text = rows.map(function (r) {
            return r.map(function (c) {
                c = String(c === null || c === undefined ? '' : c);
                return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
            }).join(',');
        }).join('\r\n');
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    }

    window.TrackingData = {
        DEFAULT_PASS: DEFAULT_PASS,
        el: el,
        option: option,
        dateText: dateText,
        pct: pct,
        initials: initials,
        termLabel: termLabel,
        urlParam: urlParam,
        terms: terms,
        fillTerms: fillTerms,
        students: students,
        loadTerm: loadTerm,
        standing: standing,
        courseName: courseName,
        csv: csv
    };
})();
