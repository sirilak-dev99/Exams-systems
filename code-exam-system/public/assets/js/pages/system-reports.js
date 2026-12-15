(function () {
    'use strict';

    var root = document.getElementById('systemReports');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var canUsers = root.dataset.users === '1';
    var canSettings = root.dataset.settings === '1';
    var roleLabels = { admin: 'ผู้ดูแลระบบ', academic_staff: 'เจ้าหน้าที่วิชาการ', teacher: 'อาจารย์', instructor: 'อาจารย์ (instructor)', student: 'นิสิต' };
    var roleOrder = ['admin', 'academic_staff', 'teacher', 'instructor', 'student'];
    var cache = {};
    var current = null;
    var csvRows = null;
    var csvName = '';
    var searchFn = null;
    var PAGE_SIZE = 10;
    var groupSeq = 0;
    var closedGroups = {};

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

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

    function num(n) {
        return (Number(n) || 0).toLocaleString('th-TH');
    }

    function once(key, fn) {
        if (!cache[key]) {
            cache[key] = fn();
        }
        return cache[key];
    }

    function pageNums(page, pages) {
        return [1, page - 1, page, page + 1, pages].filter(function (n, i, a) { return n >= 1 && n <= pages && a.indexOf(n) === i; }).sort(function (a, b) { return a - b; });
    }

    function table(head, rows) {
        var box = el('div', 'sr-paged');
        var wrap = el('div', 'table-wrap');
        var t = el('table', 'table qb-table sr-table');
        var thead = el('thead');
        var tr = el('tr');
        head.forEach(function (h) {
            var th = el('th', h[1] || '', h[0]);
            th.scope = 'col';
            tr.appendChild(th);
        });
        thead.appendChild(tr);
        t.appendChild(thead);
        var body = el('tbody');
        t.appendChild(body);
        wrap.appendChild(t);
        box.appendChild(wrap);
        var pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
        var foot = null;
        var count = null;
        var nav = null;
        if (pages > 1) {
            foot = el('div', 'ex-foot sr-foot');
            count = el('span', '');
            count.setAttribute('aria-live', 'polite');
            nav = el('nav', 'pager');
            nav.setAttribute('aria-label', 'เลือกหน้า');
            foot.appendChild(count);
            foot.appendChild(nav);
            box.appendChild(foot);
        }
        function cell(c, i) {
            var td = el('td', head[i][1] || '');
            if (c instanceof Node) {
                td.appendChild(c);
            } else {
                td.textContent = c === null || c === undefined || c === '' ? '—' : c;
            }
            return td;
        }
        function go(page) {
            var start = (page - 1) * PAGE_SIZE;
            var slice = rows.slice(start, start + PAGE_SIZE);
            body.textContent = '';
            slice.forEach(function (r) {
                var row = el('tr');
                r.forEach(function (c, i) { row.appendChild(cell(c, i)); });
                body.appendChild(row);
            });
            if (!foot) {
                return;
            }
            count.textContent = 'แสดง ' + num(start + 1) + '–' + num(start + slice.length) + ' จาก ' + num(rows.length) + ' รายการ';
            nav.textContent = '';
            var prev = el('button', 'pager__btn', '‹');
            prev.type = 'button';
            prev.disabled = page === 1;
            prev.dataset.page = page - 1;
            prev.setAttribute('aria-label', 'หน้าก่อนหน้า');
            nav.appendChild(prev);
            var nums = pageNums(page, pages);
            nums.forEach(function (n, i) {
                if (i && n - nums[i - 1] > 1) {
                    nav.appendChild(el('span', 'pager__gap', '…'));
                }
                var b = el('button', 'pager__btn' + (n === page ? ' is-current' : ''), String(n));
                b.type = 'button';
                b.dataset.page = n;
                b.setAttribute('aria-label', 'หน้า ' + n);
                if (n === page) {
                    b.setAttribute('aria-current', 'page');
                }
                nav.appendChild(b);
            });
            var next = el('button', 'pager__btn', '›');
            next.type = 'button';
            next.disabled = page === pages;
            next.dataset.page = page + 1;
            next.setAttribute('aria-label', 'หน้าถัดไป');
            nav.appendChild(next);
        }
        if (nav) {
            nav.addEventListener('click', function (e) {
                var b = e.target.closest('[data-page]');
                if (b && !b.disabled) {
                    go(Number(b.dataset.page));
                    var focus = nav.querySelector('[aria-current]');
                    if (focus) {
                        focus.focus();
                    }
                }
            });
        }
        go(1);
        return box;
    }

    function note(title, text, tone) {
        var box = el('div', 'empty sr-note' + (tone ? ' sr-note--' + tone : ''));
        box.appendChild(el('b', '', title));
        if (text) {
            box.appendChild(el('span', 'muted', text));
        }
        return box;
    }

    function summary(items) {
        var dl = el('dl', 'sr-sum');
        items.forEach(function (it) {
            var d = el('div');
            d.appendChild(el('dt', '', it[0]));
            d.appendChild(el('dd', '', it[1]));
            dl.appendChild(d);
        });
        return dl;
    }

    function group(title, count, inner) {
        var box = el('section', 'sr-group');
        var head = el('div', 'sr-group__head');
        var name = el('h3', 'sr-group__title', title);
        name.id = 'srGroup' + (++groupSeq);
        head.appendChild(name);
        head.appendChild(el('span', 'sr-group__count', num(count) + ' รายการ'));
        var btn = el('button', 'sr-group__toggle');
        btn.type = 'button';
        btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
        var label = el('span', '');
        btn.appendChild(label);
        head.appendChild(btn);
        box.setAttribute('aria-labelledby', name.id);
        inner.id = name.id + 'Body';
        btn.setAttribute('aria-controls', inner.id);
        box.appendChild(head);
        box.appendChild(inner);
        function set(open) {
            inner.hidden = !open;
            box.classList.toggle('is-closed', !open);
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
            label.textContent = open ? 'ย่อ' : 'ขยาย';
            btn.setAttribute('aria-label', (open ? 'ย่อ' : 'ขยาย') + 'กลุ่ม ' + title);
            if (open) {
                delete closedGroups[title];
            } else {
                closedGroups[title] = true;
            }
        }
        btn.addEventListener('click', function () { set(inner.hidden); });
        set(!closedGroups[title]);
        return box;
    }

    // ---------- ส่งออก CSV ----------
    $('srCsv').addEventListener('click', function () {
        if (!csvRows) {
            return;
        }
        var esc = function (v) {
            var t = v === null || v === undefined ? '' : String(v);
            return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
        };
        var csv = '﻿' + csvRows.map(function (r) { return r.map(esc).join(','); }).join('\r\n');
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        a.download = csvName + '-' + new Date().toISOString().slice(0, 10) + '.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
    });

    $('srSearch').addEventListener('input', function () {
        if (searchFn) {
            searchFn(this.value.trim().toLowerCase());
        }
    });

    // ---------- 1. ผู้ใช้แยกตามกลุ่ม ----------
    function fetchUsers(offset, acc) {
        return Api.get('/api/admin/users?limit=200&offset=' + offset).then(function (res) {
            if (!res.ok) {
                return { error: res.error };
            }
            var list = res.data.users || [];
            acc = acc.concat(list);
            return list.length === 200 ? fetchUsers(offset + 200, acc) : { users: acc };
        });
    }

    function reportUsers(box) {
        if (!canUsers) {
            box.appendChild(note('บัญชีนี้ไม่มีสิทธิ์ดูรายชื่อผู้ใช้', 'ต้องมีสิทธิ์จัดการผู้ใช้'));
            return;
        }
        once('users', function () { return fetchUsers(0, []); }).then(function (r) {
            if (r.error) {
                box.appendChild(note('โหลดรายชื่อผู้ใช้ไม่สำเร็จ', r.error.message, 'danger'));
                return;
            }
            var byRole = {};
            r.users.forEach(function (u) {
                var roles = (u.roles || []).map(function (x) { return x.name; });
                (roles.length ? roles : ['none']).forEach(function (name) {
                    (byRole[name] = byRole[name] || []).push(u);
                });
            });
            var keys = roleOrder.filter(function (k) { return byRole[k]; }).concat(Object.keys(byRole).filter(function (k) { return roleOrder.indexOf(k) === -1; }));
            var active = r.users.filter(function (u) { return u.active; }).length;
            $('srSub').textContent = 'ผู้ใช้ทั้งหมด ' + num(r.users.length) + ' คน · ใช้งานอยู่ ' + num(active) + ' · ระงับ ' + num(r.users.length - active);
            box.appendChild(summary(keys.map(function (k) { return [roleLabels[k] || (k === 'none' ? 'ไม่มีบทบาท' : k), num(byRole[k].length) + ' คน']; })));
            var holder = el('div', 'sr-stack');
            box.appendChild(holder);
            function draw(q) {
                holder.textContent = '';
                var shown = 0;
                keys.forEach(function (k) {
                    var list = byRole[k].filter(function (u) {
                        return !q || [u.display_name, u.email, u.student_code].join(' ').toLowerCase().indexOf(q) !== -1;
                    });
                    if (!list.length) {
                        return;
                    }
                    shown += list.length;
                    holder.appendChild(group(roleLabels[k] || k, list.length, table(
                        [['ชื่อ'], ['อีเมล'], ['รหัสนิสิต'], ['สถานะ']],
                        list.map(function (u) {
                            return [u.display_name, u.email, u.student_code, el('span', 'badge ex-status--' + (u.active ? 'published' : 'archived'), u.active ? 'ใช้งาน' : 'ระงับ')];
                        })
                    )));
                });
                if (!shown) {
                    holder.appendChild(note('ไม่พบผู้ใช้ตามคำค้น'));
                }
            }
            draw('');
            searchFn = draw;
            $('srSearchWrap').hidden = false;
            csvName = 'users-by-role';
            csvRows = [['กลุ่มผู้ใช้', 'ชื่อ', 'อีเมล', 'รหัสนิสิต', 'สถานะ']];
            keys.forEach(function (k) {
                byRole[k].forEach(function (u) { csvRows.push([roleLabels[k] || k, u.display_name, u.email, u.student_code || '', u.active ? 'ใช้งาน' : 'ระงับ']); });
            });
            $('srCsv').hidden = false;
        });
    }

    // ---------- 2. วิชาแยกตามกลุ่มวิชา ----------
    function loadCourses() {
        return once('courses', function () {
            return Promise.all([Api.get('/courses'), Api.get('/course-groups')]).then(function (r) {
                if (!r[0].ok) {
                    return { error: r[0].error };
                }
                return { courses: r[0].data.courses || [], groups: r[1].ok ? r[1].data.course_groups || [] : [] };
            });
        });
    }

    function reportCourses(box) {
        loadCourses().then(function (r) {
            if (r.error) {
                box.appendChild(note('โหลดรายวิชาไม่สำเร็จ', r.error.message, 'danger'));
                return;
            }
            var byGroup = {};
            r.courses.forEach(function (c) {
                var g = c.course_group_name || 'ไม่ระบุกลุ่มวิชา';
                (byGroup[g] = byGroup[g] || []).push(c);
            });
            var names = r.groups.map(function (g) { return g.name; }).filter(function (n) { return byGroup[n]; });
            Object.keys(byGroup).forEach(function (n) {
                if (names.indexOf(n) === -1) {
                    names.push(n);
                }
            });
            var emptyGroups = r.groups.filter(function (g) { return !byGroup[g.name]; }).length;
            $('srSub').textContent = 'รายวิชาทั้งหมด ' + num(r.courses.length) + ' วิชา · ' + num(r.groups.length) + ' กลุ่มวิชา' + (emptyGroups ? ' (ยังไม่มีวิชา ' + emptyGroups + ' กลุ่ม)' : '');
            var holder = el('div', 'sr-stack');
            box.appendChild(holder);
            function draw(q) {
                holder.textContent = '';
                var shown = 0;
                names.forEach(function (n) {
                    var list = byGroup[n].filter(function (c) { return !q || (c.code + ' ' + c.name).toLowerCase().indexOf(q) !== -1; })
                        .sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
                    if (!list.length) {
                        return;
                    }
                    shown += list.length;
                    holder.appendChild(group(n, list.length, table(
                        [['รหัสวิชา'], ['ชื่อวิชา'], ['ผู้สร้าง']],
                        list.map(function (c) { return [el('span', 'cat-code', c.code), c.name, c.created_by_name]; })
                    )));
                });
                if (!shown) {
                    holder.appendChild(note(r.courses.length ? 'ไม่พบรายวิชาตามคำค้น' : 'ยังไม่มีรายวิชา'));
                }
            }
            draw('');
            searchFn = draw;
            $('srSearchWrap').hidden = false;
            csvName = 'courses-by-group';
            csvRows = [['กลุ่มวิชา', 'รหัสวิชา', 'ชื่อวิชา', 'ผู้สร้าง']];
            names.forEach(function (n) {
                byGroup[n].forEach(function (c) { csvRows.push([n, c.code, c.name, c.created_by_name || '']); });
            });
            $('srCsv').hidden = false;
        });
    }

    // ---------- 8. แนวคิดหลักต่อวิชา ----------
    function reportConcepts(box) {
        loadCourses().then(function (r) {
            if (r.error) {
                box.appendChild(note('โหลดรายวิชาไม่สำเร็จ', r.error.message, 'danger'));
                return null;
            }
            return once('concepts', function () {
                return Promise.all(r.courses.map(function (c) {
                    return Api.get('/courses/' + encodeURIComponent(c.id_courses) + '/main-concepts').then(function (res) {
                        return { course: c, ok: res.ok, list: res.ok ? res.data.main_concepts || [] : [] };
                    });
                }));
            });
        }).then(function (rows) {
            if (!rows) {
                return;
            }
            var mains = 0;
            var subs = 0;
            rows.forEach(function (x) {
                mains += x.list.length;
                x.list.forEach(function (m) { subs += Number(m.sub_concepts_count) || 0; });
            });
            var none = rows.filter(function (x) { return x.ok && !x.list.length; }).length;
            $('srSub').textContent = 'แนวคิดหลัก ' + num(mains) + ' · แนวคิดย่อย ' + num(subs) + ' · จาก ' + num(rows.length) + ' วิชา';
            box.appendChild(summary([['แนวคิดหลัก', num(mains)], ['แนวคิดย่อย', num(subs)], ['วิชาที่ยังไม่มีแนวคิด', num(none) + ' วิชา']]));
            var sorted = rows.slice().sort(function (a, b) { return b.list.length - a.list.length || String(a.course.code).localeCompare(String(b.course.code)); });
            box.appendChild(table(
                [['รหัสวิชา'], ['ชื่อวิชา'], ['แนวคิดหลัก', 'center'], ['แนวคิดย่อย', 'center'], ['รายชื่อแนวคิดหลัก']],
                sorted.map(function (x) {
                    var sub = x.list.reduce(function (s, m) { return s + (Number(m.sub_concepts_count) || 0); }, 0);
                    return [el('span', 'cat-code', x.course.code), x.course.name, x.ok ? num(x.list.length) : 'โหลดไม่ได้', num(sub),
                        x.list.map(function (m) { return (m.code ? m.code + ' ' : '') + m.name; }).join(', ')];
                })
            ));
            csvName = 'main-concepts-by-course';
            csvRows = [['รหัสวิชา', 'ชื่อวิชา', 'รหัสแนวคิดหลัก', 'แนวคิดหลัก', 'จำนวนแนวคิดย่อย']];
            sorted.forEach(function (x) {
                if (!x.list.length) {
                    csvRows.push([x.course.code, x.course.name, '', '', '']);
                }
                x.list.forEach(function (m) { csvRows.push([x.course.code, x.course.name, m.code || '', m.name, m.sub_concepts_count || 0]); });
            });
            $('srCsv').hidden = false;
        });
    }

    // ---------- 9. ประวัติการใช้งาน ----------
    function reportUsage(box) {
        if (!canSettings) {
            box.appendChild(note('ประวัติการใช้งานดูได้เฉพาะผู้ดูแลระบบ', 'ต้องมีสิทธิ์ตั้งค่าระบบ'));
            return;
        }
        $('srSub').textContent = 'บันทึกการเปลี่ยนแปลงข้อมูลและการเข้าสู่ระบบ';
        var links = el('div', 'sr-links');
        [['บันทึกการใช้งาน', 'ใคร แก้อะไร เมื่อไร · ค้นหาและส่งออกได้', '/admin/settings?view=audit', 'log'],
            ['ประวัติการเข้าสู่ระบบ', 'สำเร็จ / ไม่สำเร็จ · IP · ช่องทาง', '/admin/settings?view=logins', 'lock']].forEach(function (l) {
            var a = el('a', 'sr-link');
            a.href = Api.url(l[2]);
            a.appendChild(el('b', '', l[0]));
            a.appendChild(el('span', 'muted', l[1]));
            links.appendChild(a);
        });
        Api.get('/api/admin/login-logs/summary?window_min=1440').then(function (res) {
            if (res.ok) {
                var s = res.data.overview || {};
                var total = s.total_attempts;
                var fail = s.failed_count;
                if (total !== undefined) {
                    box.insertBefore(summary([['เข้าสู่ระบบ 24 ชม.', num(total) + ' ครั้ง'], ['ไม่สำเร็จ', num(fail) + ' ครั้ง']]), links);
                }
            }
        });
        box.appendChild(links);
    }

    // ---------- สรุปคลังข้อสอบ ----------
    function loadBank() {
        return once('bank', function () {
            return Api.get('/api/admin/dashboard/question-bank-summary').then(function (res) {
                return res.ok ? res.data || {} : { error: res.error };
            });
        });
    }

    function withBank(box, fn) {
        var key = current;
        loadBank().then(function (d) {
            if (current !== key) {
                return;
            }
            if (d.error) {
                box.appendChild(note('โหลดสรุปคลังข้อสอบไม่สำเร็จ', d.error.message, 'danger'));
                return;
            }
            fn(d);
        });
    }

    // ---------- 3. ข้อสอบที่ซ้ำกัน ----------
    function reportDuplicates(box) {
        withBank(box, function (d) {
            var dup = d.duplicate_questions || {};
            var groups = Number(dup.duplicate_groups_count) || 0;
            var extra = Number(dup.duplicate_extra_count) || 0;
            $('srSub').textContent = 'นับข้อสอบที่ข้อความโจทย์ตรงกันในวิชาเดียวกัน · แสดงเฉพาะตัวเลข';
            box.appendChild(summary([['กลุ่มข้อสอบที่ซ้ำ', num(groups) + ' กลุ่ม'], ['ข้อที่เกินมา', num(extra) + ' ข้อ']]));
            box.appendChild(groups
                ? note('พบข้อสอบที่โจทย์ซ้ำกัน', 'อาจารย์ผู้รับผิดชอบรายวิชาตรวจและลบข้อที่ซ้ำได้ที่คลังข้อสอบ')
                : note('ไม่พบข้อสอบที่ซ้ำกัน'));
            csvName = 'duplicate-questions';
            csvRows = [['กลุ่มข้อสอบที่ซ้ำ', 'ข้อที่เกินมา'], [groups, extra]];
            $('srCsv').hidden = false;
        });
    }

    // ---------- 4. ข้อสอบแยกตามวิชา ----------
    function reportQuestionsByCourse(box) {
        withBank(box, function (d) {
            var courses = (d.by_course || []).slice().sort(function (a, b) { return b.question_count - a.question_count || String(a.course_code).localeCompare(String(b.course_code)); });
            var chapters = d.by_chapter || [];
            var total = courses.reduce(function (s, c) { return s + (Number(c.question_count) || 0); }, 0);
            var none = courses.filter(function (c) { return !Number(c.question_count); }).length;
            $('srSub').textContent = 'ข้อสอบในคลัง ' + num(total) + ' ข้อ · จาก ' + num(courses.length) + ' วิชา';
            box.appendChild(summary([['ข้อสอบทั้งหมด', num(total) + ' ข้อ'], ['วิชาที่มีข้อสอบ', num(courses.length - none) + ' วิชา'], ['วิชาที่ยังไม่มีข้อสอบ', num(none) + ' วิชา']]));
            if (!courses.length) {
                box.appendChild(note('ยังไม่มีรายวิชา'));
                return;
            }
            var byCourse = {};
            chapters.forEach(function (ch) { (byCourse[ch.courses_id] = byCourse[ch.courses_id] || []).push(ch); });
            var holder = el('div', 'sr-stack');
            box.appendChild(holder);
            function draw(q) {
                holder.textContent = '';
                var list = courses.filter(function (c) { return !q || (c.course_code + ' ' + c.course_name).toLowerCase().indexOf(q) !== -1; });
                if (!list.length) {
                    holder.appendChild(note('ไม่พบรายวิชาตามคำค้น'));
                    return;
                }
                holder.appendChild(table(
                    [['รหัสวิชา'], ['ชื่อวิชา'], ['จำนวนข้อสอบ', 'center'], ['แยกตามบท']],
                    list.map(function (c) {
                        var chs = (byCourse[c.courses_id] || []).filter(function (ch) { return Number(ch.question_count); });
                        return [el('span', 'cat-code', c.course_code), c.course_name, num(c.question_count),
                            chs.map(function (ch) { return ch.chapter_title + ' (' + num(ch.question_count) + ')'; }).join(', ')];
                    })
                ));
            }
            draw('');
            searchFn = draw;
            $('srSearchWrap').hidden = false;
            csvName = 'questions-by-course';
            csvRows = [['รหัสวิชา', 'ชื่อวิชา', 'บท', 'จำนวนข้อสอบ']];
            courses.forEach(function (c) {
                csvRows.push([c.course_code, c.course_name, 'รวมทั้งวิชา', c.question_count]);
                (byCourse[c.courses_id] || []).forEach(function (ch) { csvRows.push([c.course_code, c.course_name, ch.chapter_title, ch.question_count]); });
            });
            $('srCsv').hidden = false;
        });
    }

    // ---------- 5. ข้อสอบแยกตามแนวคิดหลัก ----------
    function reportQuestionsByConcept(box) {
        withBank(box, function (d) {
            var names = {};
            (d.by_course || []).forEach(function (c) { names[c.courses_id] = c.course_name; });
            var rows = (d.by_main_concept || []).slice().sort(function (a, b) {
                return String(a.course_code).localeCompare(String(b.course_code)) || b.question_count - a.question_count || String(a.main_concept_name).localeCompare(String(b.main_concept_name), 'th');
            });
            var none = rows.filter(function (r) { return !Number(r.question_count); }).length;
            $('srSub').textContent = 'แนวคิดหลัก ' + num(rows.length) + ' หัวข้อ · ข้อสอบ 1 ข้ออาจผูกได้หลายแนวคิด จึงรวมแล้วอาจมากกว่าจำนวนข้อจริง';
            box.appendChild(summary([['แนวคิดหลักทั้งหมด', num(rows.length) + ' หัวข้อ'], ['มีข้อสอบผูกแล้ว', num(rows.length - none) + ' หัวข้อ'], ['ยังไม่มีข้อสอบ', num(none) + ' หัวข้อ']]));
            if (!rows.length) {
                box.appendChild(note('ยังไม่มีแนวคิดหลัก'));
                return;
            }
            var holder = el('div', 'sr-stack');
            box.appendChild(holder);
            function draw(q) {
                holder.textContent = '';
                var list = rows.filter(function (r) { return !q || (r.course_code + ' ' + (names[r.courses_id] || '') + ' ' + r.main_concept_name).toLowerCase().indexOf(q) !== -1; });
                if (!list.length) {
                    holder.appendChild(note('ไม่พบแนวคิดหลักตามคำค้น'));
                    return;
                }
                holder.appendChild(table(
                    [['รหัสวิชา'], ['ชื่อวิชา'], ['แนวคิดหลัก'], ['จำนวนข้อสอบ', 'center']],
                    list.map(function (r) { return [el('span', 'cat-code', r.course_code), names[r.courses_id] || '—', r.main_concept_name, num(r.question_count)]; })
                ));
            }
            draw('');
            searchFn = draw;
            $('srSearchWrap').hidden = false;
            csvName = 'questions-by-main-concept';
            csvRows = [['รหัสวิชา', 'ชื่อวิชา', 'แนวคิดหลัก', 'จำนวนข้อสอบ']];
            rows.forEach(function (r) { csvRows.push([r.course_code, names[r.courses_id] || '', r.main_concept_name, r.question_count]); });
            $('srCsv').hidden = false;
        });
    }

    // ---------- 6-7. ข้อสอบและชุดสอบแยกตามอาจารย์ผู้ออก ----------
    function reportByAuthor(box, key, unit, file) {
        withBank(box, function (d) {
            var rows = (d.by_creator || []).filter(function (u) { return Number(u[key]); })
                .sort(function (a, b) { return b[key] - a[key] || String(a.display_name).localeCompare(String(b.display_name), 'th'); });
            var total = rows.reduce(function (s, u) { return s + (Number(u[key]) || 0); }, 0);
            $('srSub').textContent = 'รวม ' + num(total) + ' ' + unit + ' · ผู้ออก ' + num(rows.length) + ' คน';
            if (!rows.length) {
                box.appendChild(note('ยังไม่มีข้อมูล'));
                return;
            }
            var holder = el('div', 'sr-stack');
            box.appendChild(holder);
            function draw(q) {
                holder.textContent = '';
                var list = rows.filter(function (u) { return !q || (u.display_name + ' ' + u.email).toLowerCase().indexOf(q) !== -1; });
                if (!list.length) {
                    holder.appendChild(note('ไม่พบผู้ใช้ตามคำค้น'));
                    return;
                }
                holder.appendChild(table(
                    [['ชื่อ'], ['อีเมล'], ['จำนวน (' + unit + ')', 'center']],
                    list.map(function (u) { return [u.display_name, u.email, num(u[key])]; })
                ));
            }
            draw('');
            searchFn = draw;
            $('srSearchWrap').hidden = false;
            csvName = file;
            csvRows = [['ชื่อ', 'อีเมล', 'จำนวน (' + unit + ')']];
            rows.forEach(function (u) { csvRows.push([u.display_name, u.email, u[key]]); });
            $('srCsv').hidden = false;
        });
    }

    // ---------- สลับรายงาน ----------
    var handlers = {
        users: reportUsers,
        courses: reportCourses,
        duplicates: reportDuplicates,
        'q-course': reportQuestionsByCourse,
        'q-concept': reportQuestionsByConcept,
        'q-author': function (b) { reportByAuthor(b, 'question_count', 'ข้อ', 'questions-by-author'); },
        'e-author': function (b) { reportByAuthor(b, 'exam_count', 'ชุด', 'exams-by-author'); },
        concepts: reportConcepts,
        usage: reportUsage
    };

    function show(key) {
        if (!handlers[key] || !root.querySelector('[data-report="' + key + '"]')) {
            key = root.querySelector('[data-report]').dataset.report;
        }
        current = key;
        csvRows = null;
        closedGroups = {};
        searchFn = null;
        $('srCsv').hidden = true;
        $('srSearchWrap').hidden = true;
        $('srSearch').value = '';
        $('srSub').textContent = '';
        root.querySelectorAll('[data-report]').forEach(function (a) {
            if (a.dataset.report === key) {
                a.setAttribute('aria-current', 'true');
                $('srTitle').textContent = a.dataset.title;
                var ico = a.querySelector('.sr-menu__ico svg').cloneNode(true);
                ico.setAttribute('width', '24');
                ico.setAttribute('height', '24');
                var head = $('srHeading');
                head.replaceChild(ico, head.firstElementChild);
            } else {
                a.removeAttribute('aria-current');
            }
        });
        var box = $('srContent');
        box.textContent = '';
        var inner = el('div', 'sr-content');
        box.appendChild(inner);
        handlers[key](inner);
    }

    window.addEventListener('hashchange', function () {
        var k = window.location.hash.replace('#', '');
        if (k !== current) {
            show(k);
            if (window.innerWidth < 900) {
                $('srHeading').scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }
    });
    show(window.location.hash.replace('#', ''));
})();
