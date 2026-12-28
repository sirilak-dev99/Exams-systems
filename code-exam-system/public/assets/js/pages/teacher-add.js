(function () {
    'use strict';

    var root = document.getElementById('teacherAdd');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ค่าคงที่ ----------
    var MAX = 30;
    var EMAIL = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]+)+$/;
    var stateText = { done: 'เสร็จแล้ว', current: 'กำลังทำ', todo: 'ยังไม่ถึง' };
    var badges = {
        ready: ['badge badge--active', 'พร้อมสร้าง'],
        bad: ['badge badge--closed', 'ต้องแก้'],
        done: ['badge badge--active', 'สร้างแล้ว'],
        left: ['badge badge--archived', 'ยังไม่ได้สร้าง']
    };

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
        return Number(n).toLocaleString('th-TH');
    }

    function iconOf(name) {
        var s = el('span');
        s.innerHTML = $('taIcons').content.querySelector('[data-icon="' + name + '"]').innerHTML;
        return s;
    }

    function setIcon(id, name) {
        $(id).textContent = '';
        $(id).appendChild(iconOf(name));
    }

    function setAlert(text) {
        $('taError').querySelector('b').textContent = text || '';
        $('taError').hidden = !text;
    }

    function fullName(p) {
        return p.title && p.name.indexOf(p.title) !== 0 ? p.title + ' ' + p.name : p.name;
    }

    // ---------- สถานะ ----------
    var people = [];
    var created = [];
    var nextId = 1;
    var step = 1;
    var teacherRole = null;
    var checking = false;
    var saving = false;
    var unsaved = false;
    var changed = false;
    var stepItems = Array.prototype.slice.call($('taSteps').querySelectorAll('.eb-steps__item'));

    function newPerson() {
        return { id: nextId++, name: '', email: '', title: '', staff: '', dept: '', pass: '', state: '', msgs: [], warn: '', sent: null };
    }

    function isEmpty(p) {
        return !p.name && !p.email && !p.title && !p.staff && !p.dept && !p.pass;
    }

    function byState(state) {
        return people.filter(function (p) { return p.state === state; });
    }

    function ownPass() {
        return document.querySelector('input[name="taPass"]:checked').value === 'set';
    }

    // ---------- ข้อมูลประกอบ ----------
    function loadRole() {
        if (teacherRole) {
            return Promise.resolve(true);
        }
        return Api.get('/api/admin/roles').then(function (res) {
            var found = res.ok ? (res.data.roles || []).filter(function (r) { return r.name === 'teacher'; })[0] : null;
            teacherRole = found ? Number(found.id_roles) : null;
            return !!teacherRole;
        });
    }

    function loadDepts() {
        Api.get('/api/admin/users?role=teacher&per_page=200').then(function (res) {
            var seen = {};
            (res.ok ? res.data.users || [] : []).forEach(function (u) {
                if (u.department && !seen[u.department]) {
                    seen[u.department] = true;
                    var o = el('option');
                    o.value = u.department;
                    $('taDepts').appendChild(o);
                }
            });
        });
    }

    // ---------- การ์ดกรอกข้อมูล ----------
    function cardOf(id) {
        return $('taList').querySelector('[data-person="' + id + '"]');
    }

    function fieldError(p, key, text) {
        var card = cardOf(p.id);
        var box = card.querySelector('[data-error="' + key + '"]');
        var input = card.querySelector('[data-field="' + key + '"]');
        box.textContent = text || '';
        box.hidden = !text;
        if (text) {
            input.setAttribute('aria-invalid', 'true');
        } else {
            input.removeAttribute('aria-invalid');
        }
    }

    function addCard(p) {
        var card = $('taCard').content.firstElementChild.cloneNode(true);
        card.dataset.person = p.id;
        card.querySelectorAll('[data-field]').forEach(function (input) {
            var key = input.dataset.field;
            input.id = 'ta' + p.id + key;
            input.value = p[key];
            card.querySelector('[data-for="' + key + '"]').htmlFor = input.id;
            var box = card.querySelector('[data-error="' + key + '"]');
            if (box) {
                box.id = input.id + 'Error';
                input.setAttribute('aria-describedby', box.id);
            }
        });
        $('taList').appendChild(card);
    }

    function syncCards() {
        people.forEach(function (p, i) {
            var card = cardOf(p.id);
            card.querySelector('legend').textContent = 'อาจารย์คนที่ ' + (i + 1);
            card.querySelector('.ta-card__no').textContent = i + 1;
            card.querySelector('.ta-card__name').textContent = p.name.trim() || 'อาจารย์คนที่ ' + (i + 1);
            var del = card.querySelector('[data-remove]');
            del.hidden = people.length < 2;
            del.title = 'นำออก';
            del.setAttribute('aria-label', 'นำคนที่ ' + (i + 1) + ' ออก');
            card.querySelector('[data-pass]').hidden = !ownPass();
        });
        $('taMore').disabled = people.length >= MAX;
        $('taPassNote').textContent = ownPass() ? 'กรอกรหัสผ่านในข้อมูลของแต่ละคนด้านบน' : 'ระบบจะแสดงรหัสผ่านชั่วคราวให้ดาวน์โหลดหลังสร้างบัญชี';
        if (step === 1) {
            $('taHint').textContent = people.length >= MAX ? 'เพิ่มได้ครั้งละไม่เกิน ' + MAX + ' คน' : num(people.length) + ' คนในรายการ';
        }
    }

    function drawCards() {
        $('taList').textContent = '';
        people.forEach(addCard);
        syncCards();
    }

    function focusField(p, key) {
        cardOf(p.id).querySelector('[data-field="' + key + '"]').focus();
    }

    $('taMore').addEventListener('click', function () {
        if (people.length >= MAX) {
            return;
        }
        var p = newPerson();
        people.push(p);
        addCard(p);
        syncCards();
        focusField(p, 'name');
    });

    $('taList').addEventListener('input', function (e) {
        var key = e.target.dataset.field;
        var card = e.target.closest('[data-person]');
        if (!key || !card) {
            return;
        }
        var p = people.filter(function (x) { return String(x.id) === card.dataset.person; })[0];
        p[key] = e.target.value;
        if (card.querySelector('[data-error="' + key + '"]')) {
            fieldError(p, key, '');
        }
        if (key === 'name') {
            syncCards();
        }
    });

    $('taList').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-remove]');
        if (btn) {
            var id = btn.closest('[data-person]').dataset.person;
            removePerson(people.filter(function (x) { return String(x.id) === id; })[0]);
        }
    });

    document.querySelectorAll('input[name="taPass"]').forEach(function (x) {
        x.addEventListener('change', syncCards);
    });

    function removePerson(p) {
        var ask = isEmpty(p) ? Promise.resolve(true) : UI.confirm({
            title: 'นำ ' + (p.name.trim() || 'คนนี้') + ' ออกจากรายการ?',
            text: 'ข้อมูลที่กรอกไว้ของคนนี้จะหายไป',
            ok: 'นำออก',
            danger: true
        });
        ask.then(function (yes) {
            if (!yes) {
                return;
            }
            var at = people.indexOf(p);
            people.splice(at, 1);
            if (!people.length) {
                people.push(newPerson());
                drawCards();
                goStep(1);
                focusStep();
                return;
            }
            drawCards();
            if (step === 2) {
                judge();
                renderReview();
                focusStep();
            } else {
                focusField(people[Math.min(at, people.length - 1)], 'name');
            }
        });
    }

    // ---------- ตรวจข้อมูล ----------
    function validate() {
        var first = null;
        var fail = function (p, key, text) {
            fieldError(p, key, text);
            first = first || [p, key];
        };
        people.forEach(function (p) {
            ['name', 'email', 'title', 'staff', 'dept'].forEach(function (k) { p[k] = p[k].trim(); });
            ['name', 'email', 'pass'].forEach(function (k) { fieldError(p, k, ''); });
            if (!p.name) {
                fail(p, 'name', 'กรุณากรอกชื่อ–นามสกุล');
            }
            if (!p.email) {
                fail(p, 'email', 'กรุณากรอกอีเมล');
            } else if (!EMAIL.test(p.email)) {
                fail(p, 'email', 'รูปแบบอีเมลไม่ถูกต้อง');
            }
            if (ownPass() && p.pass.length < 6) {
                fail(p, 'pass', 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
            }
        });
        if (first) {
            focusField(first[0], first[1]);
        }
        return !first;
    }

    function findUser(email) {
        return Api.get('/api/admin/users?per_page=50&q=' + encodeURIComponent(email)).then(function (res) {
            if (!res.ok) {
                return { ok: false, error: res.error };
            }
            var want = email.toLowerCase();
            return { ok: true, user: (res.data.users || []).filter(function (u) { return String(u.email).toLowerCase() === want; })[0] || null };
        });
    }

    function judge() {
        var seen = {};
        people.forEach(function (p) {
            var mail = p.email.toLowerCase();
            p.msgs = [];
            if (p.taken && p.taken.email === mail) {
                p.msgs.push(p.taken.text);
            }
            if (seen[mail]) {
                p.msgs.push('อีเมลซ้ำกับ ' + seen[mail] + ' ในรายการนี้');
            }
            seen[mail] = seen[mail] || p.name;
            p.warn = /(^|[@.])buu\.ac\.th$/.test(mail) ? '' : 'ไม่ใช่อีเมลมหาวิทยาลัย ตรวจอีกครั้ง';
            p.state = p.msgs.length ? 'bad' : 'ready';
        });
    }

    function moveCreated(p, temp, lost) {
        var s = p.sent || p;
        changed = true;
        people = people.filter(function (x) { return x !== p; });
        created.push({ id: p.id, name: s.name, email: s.email, title: s.title, staff: s.staff, dept: s.dept, state: 'done', msgs: lost ? ['ไม่ได้รับรหัสผ่าน ตั้งใหม่ได้จากปุ่มแก้ไขในหน้าอาจารย์'] : [], warn: '', temp: temp || '' });
        if (temp) {
            unsaved = true;
        }
    }

    function checkList() {
        return Promise.all(people.map(function (p) {
            return (p.sent ? findUser(p.sent.email) : Promise.resolve({ ok: true, user: null })).then(function (r) {
                if (!r.ok) {
                    return r;
                }
                if (p.sent && r.user) {
                    moveCreated(p, '', !p.sent.own);
                    return r;
                }
                p.sent = null;
                return findUser(p.email).then(function (f) {
                    if (f.ok) {
                        p.taken = f.user ? { email: p.email.toLowerCase(), text: 'อีเมลนี้มีบัญชีอยู่แล้ว · ' + f.user.display_name } : null;
                    }
                    return f;
                });
            });
        })).then(function (list) {
            var bad = list.filter(function (r) { return !r.ok; })[0];
            if (!bad) {
                judge();
            }
            return bad ? { ok: false, error: bad.error } : { ok: true };
        });
    }

    function setChecking(on) {
        checking = on;
        $('taNext').disabled = on;
        $('taNext').textContent = on ? 'กำลังตรวจ…' : 'ถัดไป: ตรวจข้อมูล';
        $('taForm').inert = on;
    }

    $('taForm').addEventListener('submit', function (e) {
        e.preventDefault();
        if (checking || step !== 1) {
            return;
        }
        setAlert('');
        var filled = people.filter(function (p) { return !isEmpty(p); });
        if (filled.length && filled.length < people.length) {
            people = filled;
            drawCards();
        }
        if (!validate()) {
            return;
        }
        setChecking(true);
        Promise.all([loadRole(), checkList()]).then(function (r) {
            setChecking(false);
            if (!r[0] || !r[1].ok) {
                drawCards();
                setAlert('ตรวจข้อมูลไม่สำเร็จ · ' + (r[1].ok ? 'โหลดบทบาทอาจารย์ไม่ได้' : r[1].error.message) + ' · ข้อมูลที่กรอกยังอยู่ครบ');
                return;
            }
            if (!people.length) {
                showDone();
                return;
            }
            drawCards();
            goStep(2);
            renderReview();
            focusStep();
        });
    });

    // ---------- ขั้นตอน ----------
    function goStep(n, finished) {
        step = n;
        changed = false;
        stepItems.forEach(function (item, i) {
            var no = i + 1;
            var state = no < n || (no === n && finished) ? 'done' : no === n ? 'current' : 'todo';
            item.dataset.state = state;
            item.querySelector('.eb-steps__num').textContent = state === 'done' ? '✓' : String(no);
            item.querySelector('.eb-steps__state').textContent = stateText[state];
            if (no === n) {
                item.setAttribute('aria-current', 'step');
            } else {
                item.removeAttribute('aria-current');
            }
        });
        $('taStepPill').textContent = 'ขั้นที่ ' + n + ' จาก ' + stepItems.length;
        $('taStepTitle').textContent = stepItems[n - 1].dataset.title;
        $('taStepDesc').textContent = stepItems[n - 1].dataset.desc;
        $('taForm').hidden = n !== 1;
        $('taReview').hidden = n === 1;
        $('taBack').hidden = n === 1;
        $('taBack').textContent = n === 3 ? 'เพิ่มอาจารย์ชุดใหม่' : 'ย้อนกลับ';
        $('taNext').hidden = n !== 1;
        $('taSave').hidden = n !== 2;
        $('taToList').hidden = n !== 3;
        $('taActHead').hidden = n !== 2;
        $('taPassBox').hidden = true;
        $('taPassHead').hidden = true;
        $('taRest').hidden = true;
        $('taHint').textContent = '';
        if (n === 1) {
            syncCards();
        }
    }

    function focusStep() {
        $('taSteps').scrollIntoView({ block: 'start' });
        $('taStepNow').focus({ preventScroll: true });
    }

    // ---------- ตารางตรวจข้อมูล ----------
    function actButton(name, label, attr, id) {
        var b = el('button', 'qb-act' + (name === 'remove' ? ' qb-act--danger' : ''));
        b.type = 'button';
        b.title = label;
        b.setAttribute('aria-label', label);
        b.dataset[attr] = id;
        b.innerHTML = iconOf(name).innerHTML;
        return b;
    }

    function renderRows(list) {
        var body = $('taRows');
        var showPass = !$('taPassHead').hidden;
        body.textContent = '';
        list.forEach(function (p) {
            var tr = el('tr', p.state === 'bad' ? 'is-bad' : '');
            var who = el('td');
            who.appendChild(el('b', 'block', fullName(p)));
            who.appendChild(el('small', 'muted', p.email));
            tr.appendChild(who);
            var code = el('td', 'nowrap', p.staff ? null : '—');
            if (p.staff) {
                code.appendChild(el('span', 'cat-code', p.staff));
            }
            tr.appendChild(code);
            tr.appendChild(el('td', p.dept ? '' : 'muted', p.dept || 'ยังไม่ระบุ'));
            var st = el('td');
            var badge = badges[step === 3 && p.state === 'ready' ? 'left' : p.state];
            st.appendChild(el('span', badge[0], step === 3 && p.state === 'bad' ? 'ไม่ผ่าน' : badge[1]));
            p.msgs.concat(p.warn && p.state !== 'done' ? [p.warn] : []).forEach(function (m) { st.appendChild(el('small', 'block is-msg', m)); });
            tr.appendChild(st);
            if (step === 2) {
                var act = el('td', 'qb-actions');
                act.appendChild(actButton('edit', 'แก้ไข ' + p.name, 'edit', p.id));
                act.appendChild(actButton('remove', 'นำ ' + p.name + ' ออก', 'drop', p.id));
                tr.appendChild(act);
            }
            if (showPass) {
                var pw = el('td', p.temp ? 'nowrap si-temp-cell' : 'nowrap si-temp-none', p.temp ? null : '—');
                if (p.temp) {
                    pw.appendChild(el('span', 'si-temp', p.temp));
                }
                tr.appendChild(pw);
            }
            body.appendChild(tr);
        });
    }

    function renderReview() {
        var good = byState('ready').length;
        var bad = byState('bad').length;
        var warn = people.filter(function (p) { return p.state === 'ready' && p.warn; }).length;
        $('taVerdict').dataset.tone = bad ? 'bad' : 'ok';
        setIcon('taVerdictIcon', bad ? 'bad' : 'ready');
        $('taVerdictTitle').textContent = good ? 'พร้อมสร้างบัญชี ' + num(good) + ' คน' + (bad ? ' · ต้องแก้ ' + num(bad) + ' คน' : '') : 'ต้องแก้ ' + num(bad) + ' คนก่อนสร้างบัญชี';
        $('taVerdictPill').textContent = 'ยังไม่บันทึกเข้าระบบ';
        $('taVerdictText').textContent = bad ? 'กดรูปดินสอเพื่อแก้ไข หรือนำคนที่ไม่ต้องการออก' : warn ? 'มี ' + num(warn) + ' คนที่ไม่ได้ใช้อีเมลมหาวิทยาลัย ตรวจให้แน่ใจก่อนสร้างบัญชี' : 'ตรวจชื่อและอีเมลอีกครั้ง แล้วกดสร้างบัญชี';
        $('taSave').disabled = !good;
        $('taSave').textContent = good ? 'สร้างบัญชี ' + num(good) + ' คน' : 'สร้างบัญชี';
        $('taHint').textContent = good && bad ? 'ถ้าสร้างตอนนี้ คนที่ต้องแก้ ' + num(bad) + ' คนจะยังไม่ถูกสร้าง' : '';
        renderRows(byState('bad').concat(byState('ready')));
    }

    $('taRows').addEventListener('click', function (e) {
        var b = e.target.closest('[data-edit], [data-drop]');
        if (!b) {
            return;
        }
        var id = b.dataset.edit || b.dataset.drop;
        var p = people.filter(function (x) { return String(x.id) === id; })[0];
        if (b.dataset.drop) {
            removePerson(p);
            return;
        }
        goStep(1);
        markBad();
        focusField(p, p.state === 'bad' ? 'email' : 'name');
    });

    function markBad() {
        people.forEach(function (p) {
            if (p.state === 'bad') {
                fieldError(p, 'email', p.msgs[0]);
            }
        });
    }

    // ---------- หน้าต่างสร้างบัญชี ----------
    var saveDialog = UI.modal($('taSaveModal'));
    var saveAction = null;

    function saveState(o) {
        var busy = o.state === 'busy';
        $('taSaveBox').dataset.state = o.state;
        if (busy) {
            $('taSaveBox').setAttribute('aria-busy', 'true');
        } else {
            $('taSaveBox').removeAttribute('aria-busy');
        }
        var icon = $('taSaveIcon');
        icon.textContent = '';
        icon.appendChild(busy ? el('span', 'si-save__spin') : o.state === 'fail' ? el('b', '', '!') : iconOf(o.icon));
        $('taSaveTitle').textContent = o.title;
        $('taSaveText').textContent = o.text;
        var list = $('taSaveList');
        list.textContent = '';
        (o.list || []).forEach(function (x) {
            list.appendChild(el('dt', '', x[0]));
            list.appendChild(el('dd', x[2] || '', x[1]));
        });
        list.hidden = !list.children.length;
        $('taSaveFoot').hidden = busy;
        $('taSaveCancel').hidden = !o.cancel;
        $('taSaveCancel').textContent = o.cancel || '';
        $('taSaveOk').textContent = o.ok || '';
        saveAction = o.action || null;
        (busy ? $('taSaveTitle') : $('taSaveOk')).focus();
    }

    function askSave() {
        var good = byState('ready');
        var bad = byState('bad').length;
        var warn = good.filter(function (p) { return p.warn; }).length;
        var list = [
            ['รายชื่อ', good.slice(0, 3).map(function (p) { return p.name; }).join(', ') + (good.length > 3 ? ' และอีก ' + num(good.length - 3) + ' คน' : '')],
            ['รหัสผ่าน', ownPass() ? 'ตามที่กรอกไว้' : 'ระบบสุ่มให้'],
            ['สถานะบัญชี', $('taActive').checked ? 'เปิดใช้งานทันที' : 'ปิดใช้งานไว้ก่อน']
        ];
        if (bad) {
            list.push(['ยังไม่สร้าง', 'ต้องแก้ ' + num(bad) + ' คน', 'is-note']);
        }
        if (warn) {
            list.push(['ควรตรวจก่อน', 'ไม่ใช่อีเมลมหาวิทยาลัย ' + num(warn) + ' คน', 'is-note']);
        }
        saveState({ state: 'ask', icon: 'ask', title: 'สร้างบัญชีอาจารย์ ' + num(good.length) + ' คน?', text: 'อาจารย์จะใช้อีเมลที่กรอกไว้เข้าสู่ระบบ', list: list, cancel: 'กลับไปตรวจ', ok: 'ยืนยันสร้างบัญชี', action: runSave });
    }

    $('taSave').addEventListener('click', function () {
        if (saving || !byState('ready').length) {
            return;
        }
        saveDialog.open(this, $('taSaveTitle'));
        askSave();
    });

    $('taSaveOk').addEventListener('click', function () {
        if (saveAction && !saving) {
            saveAction();
        }
    });

    saveDialog.onclose = function () {
        if (step !== 2) {
            return;
        }
        if (changed || people.some(function (p) { return p.sent; })) {
            showDone();
        } else {
            renderReview();
        }
    };

    function runSave() {
        var queue = byState('ready');
        var total = queue.length;
        var made = 0;
        var own = ownPass();
        var active = $('taActive').checked ? 1 : 0;
        saving = true;

        function next() {
            var p = queue.shift();
            if (!p) {
                finish(null);
                return;
            }
            saveState({ state: 'busy', title: 'กำลังสร้างบัญชี ' + num(total - queue.length) + ' จาก ' + num(total) + ' คน…', text: 'กรุณาอย่าปิดหรือรีเฟรชหน้านี้' });
            var body = { display_name: p.name, email: p.email, academic_title: p.title, staff_code: p.staff, department: p.dept, active: active, role_ids: [teacherRole] };
            if (own) {
                body.password = p.pass;
            }
            p.sent = { name: p.name, email: p.email, title: p.title, staff: p.staff, dept: p.dept, own: own };
            Api.post('/api/admin/users', body, { quiet: true }).then(function (res) {
                if (res.ok) {
                    made++;
                    moveCreated(p, res.data && res.data.temporary_password);
                    next();
                    return;
                }
                if (!res.status || res.status >= 500 || res.error.code === 'INVALID_RESPONSE') {
                    finish(res.error, true);
                    return;
                }
                p.sent = null;
                if (res.status === 409 || res.status === 422) {
                    p.state = 'bad';
                    p.msgs = [res.error.message];
                    if (res.status === 409) {
                        p.taken = { email: p.email.toLowerCase(), text: res.error.message };
                    }
                    next();
                    return;
                }
                finish(res.error);
            });
        }

        function finish(error, unsure) {
            saving = false;
            drawCards();
            if (error) {
                saveState({
                    state: 'fail',
                    title: unsure ? 'ไม่ได้รับผลการสร้างบัญชี' : 'สร้างบัญชีไม่สำเร็จ',
                    text: error.message + (unsure ? ' · ตรวจรายชื่ออีกครั้งก่อนสร้างต่อ' : ' · ข้อมูลที่เหลือยังอยู่ครบ'),
                    list: made ? [['สร้างแล้ว', num(made) + ' คน'], ['ยังเหลือ', num(people.length) + ' คน', 'is-note']] : [],
                    cancel: made || unsure ? 'ดูรายละเอียด' : 'กลับไปตรวจ',
                    ok: unsure ? 'ตรวจรายชื่ออีกครั้ง' : 'ลองใหม่',
                    action: unsure ? checkAgain : runSave
                });
                return;
            }
            showResult(made);
        }

        next();
    }

    function checkAgain() {
        saveState({ state: 'busy', title: 'กำลังตรวจรายชื่อ…', text: 'ดูว่าบัญชีถูกสร้างไปแล้วหรือยัง' });
        checkList().then(function (r) {
            drawCards();
            if (!r.ok) {
                saveState({ state: 'fail', title: 'ยังตรวจไม่ได้', text: r.error.message, cancel: 'ดูรายละเอียด', ok: 'ตรวจอีกครั้ง', action: checkAgain });
                return;
            }
            if (byState('ready').length) {
                askSave();
                return;
            }
            showResult(created.length);
        });
    }

    function showResult(made) {
        var temps = tempRows().length;
        var left = people.length;
        showDone();
        saveState({
            state: made ? 'done' : 'fail',
            icon: 'done',
            title: made ? 'สร้างบัญชีเรียบร้อย ' + num(made) + ' คน' : 'ยังไม่ได้สร้างบัญชี',
            text: !made ? 'ดูเหตุผลของแต่ละคนได้ในตาราง' : temps ? 'ดาวน์โหลดรหัสผ่านชั่วคราวเก็บไว้ก่อนออกจากหน้านี้ เพราะแสดงครั้งเดียว' : 'บัญชีอาจารย์อยู่ในระบบแล้ว',
            list: made && left ? [['ยังไม่ได้สร้าง', num(left) + ' คน', 'is-note']] : [],
            cancel: temps ? 'ดูรายละเอียด' : '',
            ok: temps ? 'ดาวน์โหลดรหัสผ่าน' : 'ดูรายละเอียด',
            action: function () {
                if (temps) {
                    $('taPasswords').click();
                }
                saveDialog.close();
            }
        });
    }

    // ---------- เสร็จสิ้น ----------
    function tempRows() {
        return created.filter(function (p) { return p.temp; });
    }

    function showPassState() {
        $('taPassBox').dataset.tone = unsaved ? 'bad' : 'ready';
        $('taPassPill').textContent = unsaved ? 'ยังไม่ได้ดาวน์โหลด' : 'ดาวน์โหลดแล้ว';
        $('taPassText').textContent = unsaved ? 'แสดงครั้งเดียว ออกจากหน้านี้แล้วจะดูอีกไม่ได้' : 'ส่งให้อาจารย์แต่ละคน แล้วแนะนำให้เปลี่ยนรหัสผ่านหลังเข้าสู่ระบบ';
        $('taPasswordsText').textContent = unsaved ? 'ดาวน์โหลดรหัสผ่าน' : 'ดาวน์โหลดอีกครั้ง';
    }

    function showDone() {
        var made = created.length;
        var left = people.length;
        var unsure = people.some(function (p) { return p.sent; });
        var temps = tempRows().length;
        goStep(3, !left);
        $('taVerdict').dataset.tone = left ? 'bad' : 'ready';
        setIcon('taVerdictIcon', left ? 'bad' : 'done');
        $('taVerdictTitle').textContent = made ? 'สร้างบัญชีแล้ว ' + num(made) + ' คน' + (left ? ' · เหลืออีก ' + num(left) + ' คน' : '') : 'ยังไม่ได้สร้างบัญชี ' + num(left) + ' คน';
        $('taVerdictPill').textContent = made ? 'บันทึกเข้าระบบแล้ว' : 'ยังไม่บันทึกเข้าระบบ';
        $('taVerdictText').textContent = unsure ? 'มีบางคนที่ระบบยังไม่ยืนยันผล กดแก้ไขคนที่เหลือแล้วตรวจข้อมูลอีกครั้ง' : left ? 'ดูเหตุผลในตาราง แล้วแก้ไขเพื่อสร้างต่อได้' : 'ทุกคนในรายการมีบัญชีในระบบแล้ว';
        $('taRest').hidden = !left;
        $('taPassBox').hidden = !temps;
        $('taPassHead').hidden = !temps;
        $('taPassTitle').textContent = 'รหัสผ่านชั่วคราว ' + num(temps) + ' คน';
        showPassState();
        renderRows(people.concat(created));
        focusStep();
    }

    $('taRest').addEventListener('click', function () {
        goStep(1);
        markBad();
        focusStep();
    });

    $('taPasswords').addEventListener('click', function () {
        var esc = function (v) {
            v = String(v || '');
            return '"' + (/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""') + '"';
        };
        var csv = '\uFEFF' + [['ชื่อ-นามสกุล', 'อีเมล', 'รหัสผ่านชั่วคราว'].map(esc).join(',')].concat(tempRows().map(function (p) {
            return [esc(fullName(p)), esc(p.email), '"=""' + p.temp + '"""'].join(',');
        })).join('\r\n');
        var a = el('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        a.download = 'teacher-temp-passwords-' + Api.localDay() + '.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        unsaved = false;
        showPassState();
        UI.toast('ดาวน์โหลดรหัสผ่านชั่วคราวแล้ว');
    });

    // ---------- ย้อนกลับและเริ่มใหม่ ----------
    $('taBack').addEventListener('click', function () {
        if (step === 2) {
            goStep(1);
            markBad();
            focusStep();
            return;
        }
        var risk = unsaved || people.length;
        (risk ? UI.confirm({
            title: 'เริ่มรายการใหม่?',
            text: unsaved ? 'ยังไม่ได้ดาวน์โหลดรหัสผ่านชั่วคราว เริ่มใหม่แล้วจะดูอีกไม่ได้' : 'คนที่ยังไม่ได้สร้างบัญชีจะหายไปจากรายการ',
            ok: 'เริ่มใหม่',
            danger: true
        }) : Promise.resolve(true)).then(function (yes) {
            if (yes) {
                start();
                focusStep();
            }
        });
    });

    window.addEventListener('beforeunload', function (e) {
        if (saving || unsaved || people.some(function (p) { return !isEmpty(p); })) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    // ---------- เริ่มต้น ----------
    function start() {
        created = [];
        unsaved = false;
        people = [newPerson()];
        $('taForm').reset();
        setAlert('');
        drawCards();
        goStep(1);
    }

    start();
    loadRole();
    loadDepts();
})();
