(function () {
    'use strict';

    if (!window.Api) {
        return;
    }

    // ---------- ตัวช่วย ----------
    function q(selector) {
        return document.querySelector(selector);
    }

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text !== undefined) {
            node.textContent = text;
        }
        return node;
    }

    function setTile(key, value, sub) {
        var v = q('[data-tile-value="' + key + '"]');
        var s = q('[data-tile-sub="' + key + '"]');
        if (v && value !== null) {
            v.textContent = Number(value).toLocaleString('th-TH');
        }
        if (s && sub) {
            s.textContent = sub;
        }
    }

    function timeLabel(value) {
        var d = new Date(String(value).replace(' ', 'T'));
        if (isNaN(d)) {
            return '';
        }
        var today = new Date();
        if (d.toDateString() === today.toDateString()) {
            return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
        }
        var y = new Date(today);
        y.setDate(today.getDate() - 1);
        if (d.toDateString() === y.toDateString()) {
            return 'เมื่อวาน';
        }
        return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
    }

    // ---------- ภาคการศึกษาปัจจุบัน ----------
    var termSlot = q('[data-current-term]');
    var termChip = q('[data-term-chip]');
    var activeTerm = null;

    var termReady = (termSlot || termChip) ? Api.get('/academic-terms').then(function (res) {
        var terms = res.ok ? (res.data.academic_terms || []) : [];
        activeTerm = terms.filter(function (t) { return t.status === 'active'; })[0] || null;
        if (!activeTerm) {
            return;
        }
        var label = activeTerm.term_no + '/' + activeTerm.academic_year;
        if (termSlot && termSlot.textContent.trim() === '') {
            termSlot.textContent = ' · ภาคการศึกษา ' + label;
        }
        if (termChip) {
            q('[data-term-chip-text]').textContent = 'ภาคการศึกษา ' + label + ' (ปัจจุบัน)';
            termChip.hidden = false;
        }
    }) : Promise.resolve();

    initHome();

    if (!q('[data-tile-value]')) {
        return;
    }

    // ---------- ตัวเลขสรุป ----------
    Api.get('/programs').then(function (res) {
        if (!res.ok) {
            return;
        }
        var list = res.data.programs || [];
        var active = list.filter(function (p) { return p.status === 'active'; }).length;
        setTile('programs', list.length, 'ใช้งานอยู่ ' + active + ' หลักสูตร');
    });

    Promise.all([Api.get('/courses'), termReady]).then(function (r) {
        if (!r[0].ok) {
            return;
        }
        var total = (r[0].data.courses || []).length;
        setTile('courses', total, null);
        if (!activeTerm) {
            return;
        }
        Api.get('/course-offerings?academic_terms_id=' + encodeURIComponent(activeTerm.id_academic_terms)).then(function (res) {
            if (!res.ok) {
                return;
            }
            var ids = {};
            (res.data.course_offerings || []).forEach(function (o) { ids[o.courses_id] = true; });
            setTile('courses', total, 'เปิดสอนภาคนี้ ' + Object.keys(ids).length + ' วิชา');
        });
    });

    (Api.can('exam.manage') ? Api.get('/exams') : Promise.resolve({ ok: false })).then(function (res) {
        if (!res.ok) {
            return;
        }
        var list = res.data.exams || res.data.items || [];
        if (!Array.isArray(list)) {
            return;
        }
        var drafts = list.filter(function (e) { return e.status === 'draft'; }).length;
        setTile('exams', list.length, 'ฉบับร่าง ' + drafts + ' ชุด');
    });

    // ---------- กิจกรรมล่าสุด ----------
    var card = q('#activityCard');
    if (card && Api.can('exam.manage') && !card.querySelector('.dash-list')) {
        Api.get('/audit-logs?limit=5').then(function (res) {
            var logs = res.ok ? (res.data.logs || []) : [];
            if (!logs.length) {
                return;
            }
            var empty = card.querySelector('.empty');
            if (empty) {
                empty.remove();
            }
            var list = el('ul', 'dash-list dash-list--log');
            logs.slice(0, 5).forEach(function (l) {
                var li = el('li');
                li.appendChild(el('span', 'dash-list__time', timeLabel(l.created_at)));
                var text = el('span');
                text.appendChild(el('b', '', l.actor_name || 'ระบบ'));
                text.appendChild(document.createTextNode(' ' + (l.reason || l.action)));
                li.appendChild(text);
                list.appendChild(li);
            });
            card.appendChild(list);
        });
    }

    // ---------- รายวิชาที่สอนและเนื้อหาล่าสุด ----------
    var homeCourses = null;
    var homeContents = null;
    function bookSvg() {
        return '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2z"/><path d="M22 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8z"/></svg>';
    }
    function fileSvg() {
        return '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>';
    }
    function playSvg() {
        return '<svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
    }

    function initHome() {
        homeCourses = document.getElementById('homeCourses');
        homeContents = document.getElementById('homeContents');
        if (homeCourses && !homeCourses.dataset.filled && Api.can('course.view')) {
            loadTeaching();
        }
    }

    function homeEmpty(box, title, hint) {
        var old = box.querySelector('.empty, ul');
        if (old) {
            old.remove();
        }
        var e = el('div', 'empty empty--sm');
        e.appendChild(el('b', '', title));
        if (hint) {
            e.appendChild(el('span', '', hint));
        }
        box.appendChild(e);
    }

    function clearEmpty(box) {
        var old = box.querySelector('.empty');
        if (old) {
            old.remove();
        }
    }

    function loadTeaching() {
        var me = homeCourses.dataset.user;
        Promise.all([Api.get('/course-offerings'), Api.get('/academic-terms')]).then(function (r) {
            var offerings = (r[0].ok ? r[0].data.course_offerings || [] : []).filter(function (o) { return o.status === 'open'; });
            var terms = r[1].ok ? r[1].data.academic_terms || [] : [];
            var current = terms.filter(function (t) { return t.status === 'active'; })[0];
            return Promise.all(offerings.map(function (o) {
                return Api.get('/course-offerings/' + encodeURIComponent(o.id_course_offerings) + '/sections').then(function (sr) {
                    var secs = sr.ok ? sr.data.sections || [] : [];
                    return Promise.all(secs.map(function (sec) {
                        return Api.get('/sections/' + encodeURIComponent(sec.id_sections) + '/staff').then(function (st) {
                            var staff = st.ok ? st.data.staff || [] : [];
                            return staff.some(function (p) { return String(p.user_id) === me; }) ? sec.section_no : null;
                        });
                    })).then(function (nos) {
                        nos = nos.filter(Boolean);
                        return nos.length ? { o: o, sections: nos, current: !!current && String(current.id_academic_terms) === String(o.academic_terms_id) } : null;
                    });
                });
            }));
        }).then(function (rows) {
            rows = (rows || []).filter(Boolean).sort(function (a, b) {
                return (b.current ? 1 : 0) - (a.current ? 1 : 0) || String(a.o.course_code).localeCompare(String(b.o.course_code));
            });
            if (!rows.length) {
                homeEmpty(homeCourses, 'ยังไม่มีข้อมูลรายวิชาที่สอน', 'จะแสดงเมื่อมีการกำหนดผู้สอนในกลุ่มเรียน');
                if (homeContents && !homeContents.dataset.filled) {
                    homeEmpty(homeContents, 'ยังไม่มีเนื้อหาการเรียน', 'จะแสดงเมื่อเพิ่มเนื้อหาในรายวิชาที่สอน');
                }
                return;
            }
            clearEmpty(homeCourses);
            var ul = el('ul', 'course-cards');
            rows.slice(0, 3).forEach(function (row) {
                var li = el('li', 'course-card');
                var img = el('div', 'course-card__img');
                img.innerHTML = bookSvg();
                li.appendChild(img);
                var body = el('div', 'course-card__body');
                var b = el('b');
                b.appendChild(document.createTextNode(row.o.course_code));
                b.appendChild(el('br'));
                b.appendChild(document.createTextNode(row.o.course_name));
                body.appendChild(b);
                var tags = el('div', 'course-card__tags');
                tags.appendChild(el('span', 'tag', 'กลุ่ม ' + row.sections.join(', ')));
                if (row.current) {
                    tags.appendChild(el('span', 'tag tag--warm', 'ภาคเรียนปัจจุบัน'));
                }
                body.appendChild(tags);
                var a = el('a', 'home-more home-more--center', 'เข้าสู่รายวิชา');
                a.href = Api.url('/courses?offering=' + encodeURIComponent(row.o.id_course_offerings));
                body.appendChild(a);
                li.appendChild(body);
                ul.appendChild(li);
            });
            homeCourses.appendChild(ul);
            if (homeContents && !homeContents.dataset.filled) {
                loadContents(rows);
            }
        });
    }

    function loadContents(rows) {
        var types = { text: 'ข้อความ', file: 'ไฟล์', video: 'วิดีโอ', link: 'ลิงก์', mixed: 'หลายรูปแบบ' };
        var seen = {};
        var courses = rows.filter(function (row) {
            if (seen[row.o.courses_id]) {
                return false;
            }
            seen[row.o.courses_id] = true;
            return true;
        });
        Promise.all(courses.map(function (row) {
            return Api.get('/courses/' + encodeURIComponent(row.o.courses_id) + '/learning-contents').then(function (res) {
                return (res.ok ? res.data.learning_contents || [] : []).map(function (c) { c.homeRow = row; return c; });
            });
        })).then(function (lists) {
            var all = [].concat.apply([], lists).sort(function (a, b) {
                return String(b.updated_at || b.created_at || '').localeCompare(String(a.updated_at || a.created_at || ''));
            });
            if (!all.length) {
                homeEmpty(homeContents, 'ยังไม่มีเนื้อหาการเรียน', 'เพิ่มเนื้อหาได้ที่แท็บเนื้อหาในหน้ารายวิชา');
                return;
            }
            clearEmpty(homeContents);
            var ul = el('ul', 'content-cards');
            all.slice(0, 2).forEach(function (c) {
                var li = el('li', 'content-card');
                var img = el('div', 'content-card__img');
                img.innerHTML = c.content_type === 'video' ? playSvg() : fileSvg();
                li.appendChild(img);
                var body = el('div', 'content-card__body');
                body.appendChild(el('span', 'tag', types[c.content_type] || 'เนื้อหา'));
                body.appendChild(el('b', '', c.title));
                body.appendChild(el('span', 'muted', c.homeRow.o.course_code + ' ' + c.homeRow.o.course_name + (c.created_at ? ' · ' + timeLabel(c.created_at) : '')));
                var a = el('a', 'home-more home-more--end', 'ดูเนื้อหา');
                a.href = Api.url('/courses?offering=' + encodeURIComponent(c.homeRow.o.id_course_offerings) + '#contents');
                body.appendChild(a);
                li.appendChild(body);
                ul.appendChild(li);
            });
            homeContents.appendChild(ul);
        });
    }
})();
