(function () {
    'use strict';

    var list = document.getElementById('seList');
    if (!window.Stu || !list) {
        return;
    }
    var S = window.Stu;
    var el = S.el;
    function $(id) {
        return document.getElementById(id);
    }

    // ---------- ข้อความ ----------
    var tabs = [
        ['all', 'ทั้งหมด', null],
        ['now', 'สอบได้ตอนนี้', ['in_progress', 'open']],
        ['upcoming', 'กำลังจะเปิด', ['upcoming']],
        ['past', 'ปิดแล้ว', ['done', 'missed']]
    ];
    var order = { in_progress: 0, open: 1, upcoming: 2, done: 3, missed: 4 };
    var grantLabels = { make_up: 'สอบซ่อม', late: 'สอบช้า', legacy: 'สอบย้อนหลัง' };

    // ---------- สถานะ ----------
    var exams = [];
    var now = new Date();
    var skew = 0;
    var tab = null;
    var params = new URLSearchParams(window.location.search);
    var course = params.get('course') || '';

    function courseKey(x) {
        return x.courses_id ? String(x.courses_id) : 'code:' + (x.course_code || '');
    }

    // ---------- โหลดข้อมูล ----------
    function load() {
        S.loading(list, 3);
        Promise.all([S.load('/me/exams'), S.load('/me/courses')]).then(function (r) {
            S.done(list);
            if (r[0].state === 'error') {
                S.failed(list, r[0].error, load);
                return;
            }
            now = S.serverNow(r[0].data);
            skew = now - new Date();
            exams = (r[0].data.exams || []).map(function (x) {
                x._state = S.examState(x, now);
                return x;
            });
            if (!exams.length) {
                renderKpis();
                $('seFilter').hidden = true;
                S.empty(list, {
                    icon: 'clip',
                    title: 'ยังไม่มีชุดสอบของคุณ',
                    text: 'เมื่ออาจารย์เปิดสอบในรายวิชาที่คุณลงทะเบียน ชุดสอบจะแสดงที่นี่',
                    link: { href: '/student/courses', text: 'ดูรายวิชาของฉัน' }
                });
                return;
            }
            fillCourses(r[1].state === 'ok' ? r[1].data.courses || [] : []);
            $('seFilter').hidden = false;
            var count = countBy();
            tab = tab || 'all';
            renderTabs(count);
            render();
        });
    }

    // ---------- รายวิชา ----------
    function fillCourses(enrolled) {
        var sel = $('seCourse');
        var options = {};
        var keys = [];
        var add = function (key, code, name, current) {
            if (!options[key]) {
                options[key] = { code: code, name: name, current: current, n: 0 };
                keys.push(key);
            }
        };
        enrolled.filter(function (c) { return c.enrollment_status !== 'dropped'; }).forEach(function (c) {
            add(String(c.courses_id), c.course_code, c.course_name, c.term_status === 'active');
        });
        exams.forEach(function (x) {
            var k = courseKey(x);
            add(k, x.course_code, x.course_name, false);
            options[k].n++;
        });
        keys.sort(function (a, b) {
            return (options[b].current ? 1 : 0) - (options[a].current ? 1 : 0) || String(options[a].code).localeCompare(String(options[b].code));
        });
        sel.length = 1;
        keys.forEach(function (k) {
            var o = options[k];
            var op = el('option', '', [o.code, o.name].filter(Boolean).join(' ') + ' (' + o.n + ')');
            op.value = k;
            sel.appendChild(op);
        });
        if (course && !options[course]) {
            course = '';
        }
        sel.value = course;
    }

    function filtered() {
        var term = $('seSearch').value.trim().toLowerCase();
        return exams.filter(function (x) {
            return (!course || courseKey(x) === course)
                && (!term || [x.title, x.course_code, x.course_name].join(' ').toLowerCase().indexOf(term) !== -1);
        });
    }

    function syncUrl() {
        var p = new URLSearchParams(window.location.search);
        if (course) {
            p.set('course', course);
        } else {
            p.delete('course');
        }
        var q = p.toString();
        window.history.replaceState(null, '', window.location.pathname + (q ? '?' + q : ''));
    }

    $('seCourse').addEventListener('change', function () {
        course = this.value;
        syncUrl();
        renderTabs(countBy());
        render();
    });

    $('seSearch').addEventListener('input', function () {
        renderTabs(countBy());
        render();
    });

    function clearFilters() {
        course = '';
        $('seCourse').value = '';
        $('seSearch').value = '';
        syncUrl();
        renderTabs(countBy());
        render();
        $('seCourse').focus();
    }

    // ---------- แท็บ ----------
    function countBy() {
        var shown = filtered();
        var c = {};
        tabs.forEach(function (t) {
            c[t[0]] = shown.filter(function (x) { return !t[2] || t[2].indexOf(x._state) !== -1; }).length;
        });
        return c;
    }

    function renderKpis() {
        tabs.forEach(function (t) {
            var n = exams.filter(function (x) { return !t[2] || t[2].indexOf(x._state) !== -1; }).length;
            var b = document.querySelector('[data-kpi-n="' + t[0] + '"]');
            if (b) {
                b.textContent = n + ' ชุด';
            }
        });
    }

    Array.prototype.forEach.call(document.querySelectorAll('[data-kpi]'), function (a) {
        a.addEventListener('click', function (e) {
            if (!exams.length) {
                return;
            }
            e.preventDefault();
            tab = a.dataset.kpi;
            renderTabs(countBy());
            render();
            $('seMain').scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    });

    function renderTabs(count) {
        renderKpis();
        var box = $('seTabs');
        box.textContent = '';
        box.hidden = false;
        tabs.forEach(function (t) {
            var b = el('button', 'stu-tab' + (t[0] === tab ? ' is-on' : ''));
            b.type = 'button';
            b.dataset.tab = t[0];
            b.setAttribute('aria-pressed', String(t[0] === tab));
            b.appendChild(el('span', '', t[1]));
            b.appendChild(el('span', 'stu-tab__n', String(count[t[0]])));
            box.appendChild(b);
        });
    }

    $('seTabs').addEventListener('click', function (e) {
        var b = e.target.closest('[data-tab]');
        if (b) {
            tab = b.dataset.tab;
            renderTabs(countBy());
            render();
        }
    });

    // ---------- รายการ ----------
    function badge(text, mod) {
        return el('span', 'stu-pill' + (mod ? ' stu-pill--' + mod : ''), text);
    }

    function action(x) {
        var st = x._state;
        if (st === 'in_progress' || st === 'open') {
            var a = el('a', 'btn btn--primary', st === 'in_progress' ? 'ทำข้อสอบต่อ' : 'เข้าสอบ');
            a.href = Api.url('/student/exams?exam=' + encodeURIComponent(x.id_exams));
            a.setAttribute('aria-label', a.textContent + ' ' + x.title);
            return a;
        }
        if (st === 'upcoming') {
            var w = el('div', 'stu-exam__wait');
            w.appendChild(el('span', 'stu-exam__wait-label', 'เปิดให้สอบในอีก'));
            var cd = el('div', 'cd cd--soon');
            cd.dataset.until = x.open_at;
            UI.countdown(cd, S.parseSql(x.open_at) - now);
            w.appendChild(cd);
            return w;
        }
        if (st === 'done') {
            var r = el('a', 'btn btn--secondary', 'ดูผลสอบ');
            r.href = Api.url('/student/results');
            r.setAttribute('aria-label', 'ดูผลสอบ ' + x.title);
            return r;
        }
        var req = reqFor(x.id_exams);
        var box = el('div', 'mu-side');
        box.appendChild(el('span', 'stu-exam__note', 'หมดเวลาสอบแล้ว'));
        if (req && req.status === 'pending') {
            box.appendChild(badge('ส่งคำร้องขอสอบซ่อมแล้ว · รอพิจารณา', 'grant'));
        } else if (req && req.status === 'approved') {
            box.appendChild(badge('อนุมัติสอบซ่อมแล้ว', 'grant'));
        } else if (Number(x.attempts_used) === 0) {
            var b = el('button', 'btn btn--secondary', req ? 'ขอสอบซ่อมอีกครั้ง' : 'ขอสอบซ่อม');
            b.type = 'button';
            b.setAttribute('aria-label', 'ขอสอบซ่อม ' + x.title);
            b.addEventListener('click', function () { openReq(b, x); });
            box.appendChild(b);
        }
        return box;
    }

    // ---------- คำร้องขอสอบซ่อม ----------
    var requests = [];
    var reqStatus = { pending: ['รอพิจารณา', 'upcoming'], approved: ['อนุมัติ', 'open'], rejected: ['ไม่อนุมัติ', 'missed'], cancelled: ['ยกเลิกแล้ว', ''] };
    var reqModal = UI.modal($('seReqModal'));
    var reqExam = null;

    function reqFor(examId) {
        return requests.filter(function (r) { return String(r.exams_id) === String(examId) && r.status !== 'cancelled'; })[0] || null;
    }

    function loadRequests() {
        return Api.get('/me/make-up-requests').then(function (res) {
            requests = res.ok ? (res.data.make_up_requests || []).slice().sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); }) : [];
            renderRequests();
        });
    }

    function reqError(id, text) {
        var e = $(id + 'Error');
        e.textContent = text || '';
        e.hidden = !text;
        $(id).setAttribute('aria-invalid', text ? 'true' : 'false');
    }

    function openReq(trigger, x) {
        reqExam = x;
        $('seReqForm').reset();
        $('seReqError').hidden = true;
        reqError('seReqReason', '');
        reqError('seReqFile', '');
        $('seReqExam').textContent = x.title + ' · ' + [x.course_code, x.course_name].filter(Boolean).join(' ');
        reqModal.open(trigger, $('seReqReason'));
    }

    $('seReqForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var reason = $('seReqReason').value.trim();
        var file = $('seReqFile').value.trim();
        reqError('seReqReason', '');
        reqError('seReqFile', '');
        if (!reason) {
            reqError('seReqReason', 'กรุณาระบุเหตุผลที่ขาดสอบ');
            $('seReqReason').focus();
            return;
        }
        if (file && !/^https?:\/\/\S+$/i.test(file)) {
            reqError('seReqFile', 'ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://');
            $('seReqFile').focus();
            return;
        }
        var btn = $('seReqSave');
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        var body = { exams_id: reqExam.id_exams, requested_format: 'same', request_reason: reason };
        if (file) {
            body.evidence_file = file;
        }
        Api.post('/me/make-up-requests', body).then(function (res) {
            btn.disabled = false;
            btn.setAttribute('aria-busy', 'false');
            if (!res.ok) {
                $('seReqError').querySelector('b').textContent = res.error.message;
                $('seReqError').hidden = false;
                return;
            }
            reqModal.close();
            UI.toast('ส่งคำร้องขอสอบซ่อมแล้ว รออาจารย์พิจารณา', 'success');
            loadRequests().then(render);
        });
    });

    function renderRequests() {
        var list = $('seReqList');
        list.textContent = '';
        $('seReqCard').hidden = !requests.length;
        requests.forEach(function (r) {
            var li = el('li', 'mu-item');
            var head = el('div', 'mu-item__head');
            var st = reqStatus[r.status] || [r.status, ''];
            head.appendChild(badge(st[0], st[1]));
            head.appendChild(el('b', '', r.exam_title));
            li.appendChild(head);
            li.appendChild(el('span', 'muted', [r.course_code, r.course_name].filter(Boolean).join(' ') + ' · ยื่นเมื่อ ' + S.dateText(r.created_at)));
            li.appendChild(el('p', 'mu-item__reason', r.request_reason));
            if (r.review_note) {
                li.appendChild(el('p', 'mu-item__note', 'อาจารย์: ' + r.review_note));
            }
            if (r.status === 'approved') {
                li.appendChild(el('p', 'mu-item__note', 'ชุดสอบซ่อมจะแสดงในแท็บ "สอบได้ตอนนี้" หรือ "กำลังจะเปิด" ตามเวลาที่อาจารย์กำหนด'));
            }
            if (r.status === 'pending') {
                var c = el('button', 'link-btn link-btn--danger', 'ยกเลิกคำร้อง');
                c.type = 'button';
                c.setAttribute('aria-label', 'ยกเลิกคำร้อง ' + r.exam_title);
                c.addEventListener('click', function () {
                    UI.confirm({ title: 'ยกเลิกคำร้องขอสอบซ่อม?', text: r.exam_title, ok: 'ยกเลิกคำร้อง', danger: true }).then(function (yes) {
                        if (!yes) {
                            return;
                        }
                        Api.post('/me/make-up-requests/' + encodeURIComponent(r.id_exam_make_up_requests) + '/cancel', {}).then(function (res) {
                            if (!res.ok) {
                                UI.toast(res.error.message, 'error');
                                return;
                            }
                            UI.toast('ยกเลิกคำร้องแล้ว', 'success');
                            loadRequests().then(render);
                        });
                    });
                });
                li.appendChild(c);
            }
            list.appendChild(li);
        });
    }

    function render() {
        var t = tabs.filter(function (z) { return z[0] === tab; })[0];
        var shown = filtered().filter(function (x) { return !t[2] || t[2].indexOf(x._state) !== -1; }).sort(function (a, b) {
            var d = order[a._state] - order[b._state];
            if (d) {
                return d;
            }
            var ta = S.parseSql(a.open_at) || 0;
            var tb = S.parseSql(b.open_at) || 0;
            return a._state === 'done' || a._state === 'missed' ? tb - ta : ta - tb;
        });
        list.textContent = '';
        if (!shown.length) {
            var filteredOut = course || $('seSearch').value.trim();
            S.empty(list, {
                small: true,
                icon: 'clip',
                title: filteredOut ? 'ไม่พบการสอบที่ตรงกับที่เลือก'
                    : tab === 'now' ? 'ตอนนี้ยังไม่มีชุดสอบที่เปิดให้ทำ'
                    : tab === 'upcoming' ? 'ยังไม่มีกำหนดสอบที่จะมาถึง' : 'ยังไม่มีการสอบที่ทำไปแล้ว',
                text: filteredOut ? 'ลองเลือกแท็บอื่น หรือล้างตัวกรอง' : ''
            });
            if (filteredOut) {
                var clear = el('button', 'btn btn--secondary btn--sm stu-empty__btn', 'ล้างตัวกรอง');
                clear.type = 'button';
                clear.addEventListener('click', clearFilters);
                list.querySelector('.empty').appendChild(clear);
            }
            return;
        }
        shown.forEach(function (x) {
            var card = el('li', 'home-card se-card se-card--' + x._state);
            var open = S.parseSql(x.open_at);
            var date = el('span', 'se-card__date');
            date.setAttribute('aria-hidden', 'true');
            date.appendChild(el('b', '', open ? String(open.getDate()) : '—'));
            date.appendChild(el('span', '', open ? S.dateText(x.open_at, { year: false }).replace(/^\d+\s*/, '') : ''));
            card.appendChild(date);
            var body = el('div', 'home-card__text');
            var top = el('div', 'se-card__chips');
            var chipMod = { in_progress: 'live', open: 'live', upcoming: 'soon', done: 'done', missed: 'warn' }[x._state] || 'soon';
            top.appendChild(el('span', 'home-chip home-chip--' + chipMod, S.examLabels[x._state]));
            if (x.kind) {
                top.appendChild(el('span', 'home-chip se-card__kind', S.kindLabels[x.kind] || x.kind));
            }
            if (x.grant && grantLabels[x.grant.grant_type]) {
                top.appendChild(el('span', 'home-chip home-chip--info', grantLabels[x.grant.grant_type]));
            }
            body.appendChild(top);
            body.appendChild(el('h3', 'home-card__title', x.title));
            body.appendChild(el('span', 'home-card__sub', [x.course_code, x.course_name].filter(Boolean).join(' ') + (x.section_no ? ' · กลุ่ม ' + x.section_no : '')));
            var facts = [S.rangeText(x.open_at, x.close_at)];
            if (x.duration_min) {
                facts.push(x.duration_min + ' นาที');
            }
            if (x.total_questions) {
                facts.push(x.total_questions + ' ข้อ');
            }
            var usedNow = Number(x.attempts_used) || 0;
            var sent = Number(x.submitted_count) || 0;
            var quota = usedNow + '/' + (Number(x.max_attempts) || 1) + ' ครั้ง';
            if (x._state === 'done' && sent > usedNow) {
                facts.push('สอบแล้ว ' + sent + ' ครั้ง');
            } else {
                facts.push((sent > usedNow ? 'ใช้สิทธิ์รอบนี้ ' : 'สอบแล้ว ') + quota);
            }
            body.appendChild(el('span', 'home-card__sub se-card__facts', facts.join(' · ')));
            var flags = el('div', 'se-card__flags');
            if (Number(x.require_exam_code) === 1) {
                var f1 = el('span', 'se-flag', 'ใช้รหัสเข้าสอบจากผู้คุมสอบ');
                f1.insertBefore(S.icon('lock', 14), f1.firstChild);
                flags.appendChild(f1);
            }
            if (Number(x.require_location_consent) === 1) {
                var f2 = el('span', 'se-flag', 'ขอใช้ตำแหน่ง GPS ระหว่างสอบ');
                f2.insertBefore(S.icon('shield', 14), f2.firstChild);
                flags.appendChild(f2);
            }
            if (flags.children.length) {
                body.appendChild(flags);
            }
            card.appendChild(body);
            var side = el('div', 'se-card__side');
            side.appendChild(action(x));
            card.appendChild(side);
            list.appendChild(card);
        });
    }

    loadRequests().then(load);
    setInterval(function () {
        var t = Date.now() + skew;
        Array.prototype.forEach.call(document.querySelectorAll('.cd[data-until]'), function (cd) {
            UI.countdown(cd, S.parseSql(cd.dataset.until) - t);
        });
    }, 1000);
    setInterval(function () {
        if (!exams.length) {
            return;
        }
        now = new Date(Date.now() + skew);
        exams.forEach(function (x) { x._state = S.examState(x, now); });
        renderTabs(countBy());
        render();
    }, 30000);
})();
