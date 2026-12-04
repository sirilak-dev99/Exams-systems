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

    function table(head, rows) {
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
        rows.forEach(function (r) {
            var row = el('tr');
            r.forEach(function (c, i) {
                var td = el('td', head[i][1] || '');
                if (c instanceof Node) {
                    td.appendChild(c);
                } else {
                    td.textContent = c === null || c === undefined || c === '' ? '—' : c;
                }
                row.appendChild(td);
            });
            body.appendChild(row);
        });
        t.appendChild(body);
        wrap.appendChild(t);
        return wrap;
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
        var det = el('details', 'sr-group');
        det.open = true;
        var s = el('summary');
        s.appendChild(el('b', '', title));
        s.appendChild(el('span', 'sr-group__count', num(count) + ' รายการ'));
        det.appendChild(s);
        det.appendChild(inner);
        return det;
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
            var holder = el('div');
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
            var holder = el('div');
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

    // ---------- รายงานที่รอข้อมูล / ฝั่งอาจารย์ ----------
    function reportPending(box, what) {
        $('srSub').textContent = 'ผู้ดูแลระบบดูได้เฉพาะตัวเลขภาพรวม ไม่เห็นเนื้อหาข้อสอบ';
        box.appendChild(note('รอข้อมูลจากระบบ', 'รายงานนี้ต้องใช้ API นับจำนวน' + what + ' (ส่งเฉพาะตัวเลข ไม่ส่งเนื้อหาข้อสอบ) ซึ่งฝั่งระบบกำลังจัดทำ', 'wait'));
    }

    function reportDuplicates(box) {
        $('srSub').textContent = 'รายงานนี้ต้องแสดงเนื้อหาข้อสอบ จึงอยู่ในฝั่งอาจารย์';
        box.appendChild(note('ดูได้ในคลังข้อสอบของอาจารย์', 'อาจารย์ผู้สอนตรวจข้อสอบที่ซ้ำหรือคล้ายกันได้จากเมนู "คลังข้อสอบ" → "ตรวจข้อสอบซ้ำ" เฉพาะวิชาที่ตนสอน', 'wait'));
    }

    // ---------- สลับรายงาน ----------
    var handlers = {
        users: reportUsers,
        courses: reportCourses,
        duplicates: reportDuplicates,
        'q-course': function (b) { reportPending(b, 'ข้อสอบแยกตามวิชา'); },
        'q-concept': function (b) { reportPending(b, 'ข้อสอบแยกตามแนวคิดหลัก'); },
        'q-author': function (b) { reportPending(b, 'ข้อสอบในคลังแยกตามอาจารย์ผู้ออก'); },
        'e-author': function (b) { reportPending(b, 'ชุดสอบแยกตามอาจารย์ผู้ออก'); },
        concepts: reportConcepts,
        usage: reportUsage
    };

    function show(key) {
        if (!handlers[key]) {
            key = 'users';
        }
        current = key;
        csvRows = null;
        searchFn = null;
        $('srCsv').hidden = true;
        $('srSearchWrap').hidden = true;
        $('srSearch').value = '';
        $('srSub').textContent = '';
        root.querySelectorAll('[data-report]').forEach(function (a) {
            if (a.dataset.report === key) {
                a.setAttribute('aria-current', 'true');
                $('srTitle').textContent = a.querySelector('.sr-menu__text').firstChild.textContent.trim();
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
                $('srTitle').scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }
    });
    show(window.location.hash.replace('#', ''));
})();
