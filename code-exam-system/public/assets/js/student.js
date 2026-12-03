(function () {
    'use strict';

    if (!window.Api) {
        return;
    }

    // ---------- ไอคอน ----------
    var icons = {
        inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/>',
        book: '<path d="M2 4h7a3 3 0 0 1 3 3v14a2 2 0 0 0-2-2H2z"/><path d="M22 4h-7a3 3 0 0 0-3 3v14a2 2 0 0 1 2-2h8z"/>',
        clip: '<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 2h6v4H9z"/><path d="m9 14 2 2 4-4"/>',
        chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
        news: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>',
        calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
        users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M22 20a7 7 0 0 0-4-6.3"/>',
        lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
        file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
        arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
        play: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>',
        check: '<path d="m5 12 5 5 9-10"/>',
        eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
        refresh: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
        school: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
        link: '<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
        text: '<path d="M4 6h16M4 12h16M4 18h10"/>',
        download: '<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M4 20h16"/>',
        external: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>'
    };
    var days = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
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

    function icon(name, size) {
        var s = size || 22;
        var span = el('span', 'stu-ic');
        span.setAttribute('aria-hidden', 'true');
        span.innerHTML = '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (icons[name] || '') + '</svg>';
        return span;
    }

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function parseSql(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}):?(\d{2})?)?/.exec(v || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) : null;
    }

    function hm(d) {
        return pad(d.getHours()) + ':' + pad(d.getMinutes());
    }

    function dateText(v, opts) {
        var d = v instanceof Date ? v : parseSql(v);
        if (!d) {
            return '—';
        }
        var o = opts || {};
        var text = (o.day ? days[d.getDay()] + ' ' : '') + d.getDate() + ' ' + months[d.getMonth()] + (o.year === false ? '' : ' ' + (d.getFullYear() + 543));
        return o.time ? text + ' ' + hm(d) + ' น.' : text;
    }

    function rangeText(open, close) {
        var a = parseSql(open);
        var b = parseSql(close);
        if (!a || !b) {
            return 'ตามที่อาจารย์กำหนด';
        }
        return a.toDateString() === b.toDateString()
            ? dateText(a, { day: true }) + ' · ' + hm(a) + '–' + hm(b) + ' น.'
            : dateText(a, { time: true }) + ' – ' + dateText(b, { time: true });
    }

    function untilText(ms) {
        var m = Math.max(0, Math.round(ms / 60000));
        if (m < 60) {
            return m + ' นาที';
        }
        if (m < 1440) {
            return Math.floor(m / 60) + ' ชม.' + (m % 60 ? ' ' + m % 60 + ' นาที' : '');
        }
        return Math.floor(m / 1440) + ' วัน';
    }

    function num(v) {
        var n = Number(v);
        return Number.isInteger(n) ? String(n) : (Math.round(n * 100) / 100).toString();
    }

    // ---------- แปลงข้อมูลจาก backend ----------
    function bool(v) {
        return v === true ? 1 : v === false ? 0 : v;
    }

    var releaseNotes = {
        waiting_exam_close: 'แสดงผลหลังปิดการสอบ',
        waiting_announcement: 'รออาจารย์ประกาศผล',
        hidden_by_policy: 'ชุดสอบนี้ไม่แสดงคะแนนและเฉลย'
    };

    function result(r) {
        var visible = r.score_visible !== false;
        var total = r.total_score !== undefined ? r.total_score : r.score;
        return Object.assign({}, r, {
            kind: r.kind || r.exam_kind,
            courses_id: r.courses_id || r.id_courses,
            score_visible: visible,
            answers_visible: r.answers_visible !== undefined ? r.answers_visible : visible,
            total_score: visible && total !== undefined ? total : null,
            percent: visible ? r.percent : null,
            release_note: r.release_note || (visible ? null : releaseNotes[r.visibility_reason] || null)
        });
    }

    var adapters = {
        '/me/courses': function (d) {
            if (d.courses) {
                return d;
            }
            var list = [];
            (d.terms || []).forEach(function (t) {
                (t.courses || []).forEach(function (c) {
                    list.push(Object.assign({}, c, {
                        course_offerings_id: c.course_offerings_id || c.id_course_offerings,
                        courses_id: c.courses_id || c.id_courses,
                        sections_id: c.sections_id || c.id_sections,
                        academic_year: t.academic_year,
                        term_no: t.term_no,
                        term_status: t.status,
                        exam_count: c.exam_count !== undefined ? c.exam_count : null
                    }));
                });
            });
            return Object.assign({}, d, { courses: list });
        },
        '/me/exams': function (d) {
            return Object.assign({}, d, {
                exams: (d.exams || []).map(function (x) {
                    return Object.assign({}, x, {
                        status: x.status || x.exam_status,
                        sections_id: x.sections_id || x.id_sections,
                        require_exam_code: bool(x.require_exam_code),
                        require_location_consent: bool(x.require_location_consent)
                    });
                })
            });
        },
        '/me/results': function (d) {
            return Object.assign({}, d, { results: (d.results || []).map(result) });
        },
        '/me/results/': function (d) {
            var head = result(d.result || d.attempt || {});
            if (!head.answers_visible) {
                return { result: head, items: null };
            }
            return {
                result: head,
                items: (d.items || []).map(function (i) {
                    return {
                        sort_order: i.sort_order,
                        type: i.type || i.question_type,
                        text: i.text !== undefined ? i.text : i.question_text,
                        score: i.score !== undefined ? i.score : i.question_max_score,
                        earned: i.earned !== undefined ? i.earned : i.earned_score,
                        is_correct: bool(i.is_correct),
                        answer_text: i.answer_text,
                        selected_option_ids: i.selected_option_ids || [],
                        options: (i.options || i.options_with_answer || []).map(function (o) {
                            return Object.assign({}, o, { is_correct: bool(o.is_correct) });
                        }),
                        explanation: i.explanation || null,
                        feedback: i.feedback || null
                    };
                })
            };
        },
        '/announcements': function (d) {
            return Object.assign({}, d, {
                announcements: (d.announcements || []).map(function (a) {
                    return Object.assign({}, a, { created_by_name: a.created_by_name || a.author_name });
                })
            });
        },
        '/me/profile': function (d) {
            if (d.enrollment !== undefined) {
                return d;
            }
            var s = d.academic_summary;
            return Object.assign({}, d, {
                enrollment: s ? {
                    program_code: s.program_code,
                    program_name: s.program_name,
                    program_version_no: s.version_no,
                    admission_year: s.admission_year,
                    current_year_level: s.current_year_level,
                    status: s.enrollment_status
                } : null
            });
        }
    };

    function adapt(path, data) {
        var fn = adapters[path] || (/^\/me\/results\/\d+$/.test(path) ? adapters['/me/results/'] : null);
        return fn ? fn(data) : data;
    }

    // ---------- โหลดข้อมูล ----------
    function load(path) {
        return Api.get(path).then(function (res) {
            if (res.ok) {
                return { state: 'ok', data: adapt(path, res.data || {}) };
            }
            if (res.status === 404 || res.status === 403 || res.status === 405) {
                if (window.console) {
                    window.console.info('[student] ' + path + ' ใช้ไม่ได้ (HTTP ' + res.status + ')');
                }
                return { state: 'unavailable', data: {} };
            }
            return { state: 'error', data: {}, error: res.error };
        });
    }

    function serverNow(data) {
        var d = parseSql(data && data.server_time);
        return d || new Date();
    }

    // ---------- สถานะว่าง / ผิดพลาด ----------
    function empty(box, opts) {
        box.textContent = '';
        var e = el('div', 'empty' + (opts.small ? ' empty--sm' : ''));
        e.appendChild(icon(opts.icon || 'inbox', opts.small ? 32 : 40));
        e.appendChild(el('b', '', opts.title));
        if (opts.text) {
            e.appendChild(el('span', '', opts.text));
        }
        if (opts.link) {
            var a = el('a', 'btn btn--secondary btn--sm stu-empty__btn', opts.link.text);
            a.href = Api.url(opts.link.href);
            e.appendChild(a);
        }
        box.appendChild(e);
    }

    function failed(box, error, retry) {
        box.textContent = '';
        var a = el('div', 'alert alert--danger stu-error');
        a.setAttribute('role', 'alert');
        var t = el('div');
        t.appendChild(el('b', '', 'โหลดข้อมูลไม่สำเร็จ'));
        t.appendChild(el('span', '', (error && error.message) || 'ลองใหม่อีกครั้ง'));
        a.appendChild(t);
        if (retry) {
            var b = el('button', 'btn btn--secondary btn--sm', 'ลองใหม่');
            b.type = 'button';
            b.addEventListener('click', retry);
            a.appendChild(b);
        }
        box.appendChild(a);
    }

    function loading(box, rows) {
        box.textContent = '';
        box.setAttribute('aria-busy', 'true');
        for (var i = 0; i < (rows || 3); i++) {
            box.appendChild(el('div', 'stu-skeleton'));
        }
    }

    function done(box) {
        box.removeAttribute('aria-busy');
    }

    // ---------- สถานะชุดสอบ ----------
    function examState(x, now) {
        var open = parseSql(x.open_at);
        var close = parseSql(x.close_at);
        var used = Number(x.attempts_used) || 0;
        var max = Number(x.max_attempts) || 1;
        if (x.active_attempt_id) {
            return 'in_progress';
        }
        if (open && now < open) {
            return 'upcoming';
        }
        var inWindow = (!open || now >= open) && (!close || now <= close);
        if (x.status === 'published' && inWindow && used < max) {
            return 'open';
        }
        return used > 0 ? 'done' : 'missed';
    }

    var examLabels = {
        in_progress: 'กำลังทำ',
        open: 'สอบได้ตอนนี้',
        upcoming: 'กำลังจะเปิด',
        done: 'สอบแล้ว',
        missed: 'ไม่ได้เข้าสอบ'
    };
    var kindLabels = { quiz: 'Quiz', midterm: 'กลางภาค', final: 'ปลายภาค', pre_post: 'Pre/Post-test' };

    window.Stu = {
        el: el,
        icon: icon,
        pad: pad,
        parseSql: parseSql,
        hm: hm,
        dateText: dateText,
        rangeText: rangeText,
        untilText: untilText,
        num: num,
        load: load,
        serverNow: serverNow,
        empty: empty,
        failed: failed,
        loading: loading,
        done: done,
        examState: examState,
        examLabels: examLabels,
        kindLabels: kindLabels
    };
})();
