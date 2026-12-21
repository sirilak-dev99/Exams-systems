(function () {
    'use strict';

    var form = document.getElementById('pnForm');
    if (!window.Api || !form) {
        return;
    }

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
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

    function option(value, label) {
        var o = el('option', '', label);
        o.value = value;
        return o;
    }

    function setFieldError(input, message) {
        var box = $(input.id + 'Error');
        input.setAttribute('aria-invalid', message ? 'true' : 'false');
        if (box) {
            box.textContent = message || '';
            box.hidden = !message;
        }
    }

    function setAlert(message) {
        $('pnError').querySelector('b').textContent = message || '';
        $('pnError').hidden = !message;
    }

    function cleanName(v) {
        return String(v || '').trim().replace(/\s+/g, ' ');
    }

    function sameName(a, b) {
        return cleanName(a).toLowerCase() === cleanName(b).toLowerCase();
    }

    function byName(a, b) {
        return String(a.name).localeCompare(String(b.name), 'th');
    }

    function scroller(node) {
        for (var p = node.parentElement; p; p = p.parentElement) {
            var o = getComputedStyle(p).overflowY;
            if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) {
                return p;
            }
        }
        return null;
    }

    function scrollToTop(node) {
        var box = scroller(node);
        var bar = document.querySelector('.topbar');
        var gap = (bar ? bar.offsetHeight : 0) + 16;
        if (box) {
            box.scrollTo({ top: box.scrollTop + node.getBoundingClientRect().top - box.getBoundingClientRect().top - gap, behavior: 'smooth' });
        } else {
            window.scrollTo({ top: window.pageYOffset + node.getBoundingClientRect().top - gap, behavior: 'smooth' });
        }
    }

    // ---------- ข้อมูลในระบบ ----------
    var steps = {
        1: ['รายละเอียดหลักสูตร', 'ชื่อ รหัส และฉบับแรกของหลักสูตร'],
        2: ['กลุ่มวิชา', 'หลักสูตรนี้แบ่งรายวิชาเป็นกลุ่มอะไรบ้าง'],
        3: ['รายวิชา', 'ใส่รายวิชาของแต่ละกลุ่ม พร้อมชั้นปีและภาคที่เรียน'],
        4: ['ตรวจและบันทึก', 'ตรวจสิ่งที่จะสร้างก่อนบันทึก']
    };
    var semLabels = { 1: 'ภาค 1', 2: 'ภาค 2', 3: 'ภาคฤดูร้อน' };
    var groups = [];
    var courseByCode = {};
    var plan = [];
    var planKey = 0;
    var lastKey = '';
    var current = 1;
    var reached = 1;
    var dirty = false;
    var saving = false;
    var created = { programId: null, versionId: null };

    function systemGroup(id) {
        return groups.filter(function (g) { return String(g.id_course_groups) === String(id); })[0] || null;
    }

    Promise.all([Api.get('/course-groups'), Api.get('/courses')]).then(function (r) {
        groups = r[0].ok ? (r[0].data.course_groups || []) : [];
        var list = $('pnCourseList');
        (r[1].ok ? (r[1].data.courses || []) : []).forEach(function (c) {
            courseByCode[String(c.code).toUpperCase()] = c;
            list.appendChild(option(c.code, c.name));
        });
        renderPick();
        renderOrder();
    });

    // ---------- กลุ่มวิชาของหลักสูตร ----------
    function findPlan(key) {
        return plan.filter(function (p) { return p.key === String(key); })[0] || null;
    }

    function planById(id) {
        return plan.filter(function (p) { return p.id && p.id === String(id); })[0] || null;
    }

    function addPlan(id, name) {
        var found = id ? planById(id) : plan.filter(function (p) { return !p.id && sameName(p.name, name); })[0];
        if (found) {
            return found;
        }
        planKey++;
        var g = id ? systemGroup(id) : null;
        var item = { key: String(planKey), id: id ? String(id) : null, name: g ? g.name : cleanName(name) };
        plan.push(item);
        dirty = true;
        syncPlan();
        return item;
    }

    function removePlan(key) {
        var item = findPlan(key);
        var box = boxOf(key);
        var n = box ? box.querySelectorAll('.pn-row').length : 0;
        var go = function () {
            plan = plan.filter(function (p) { return p.key !== String(key); });
            if (box) {
                box.remove();
            }
            dirty = true;
            syncPlan();
        };
        if (!n) {
            go();
            return Promise.resolve(true);
        }
        return UI.ask('นำกลุ่ม "' + item.name + '" ออกจากหลักสูตรนี้?\nรายวิชา ' + n + ' วิชาในกลุ่มจะถูกนำออกด้วย', 'นำออก').then(function (yes) {
            if (yes) {
                go();
            }
            return yes;
        });
    }

    function movePlan(key, step) {
        var i = plan.indexOf(findPlan(key));
        var j = i + step;
        if (i < 0 || j < 0 || j >= plan.length) {
            return;
        }
        var t = plan[i];
        plan[i] = plan[j];
        plan[j] = t;
        syncPlan();
        var b = $('pnOrder').querySelector('[data-move="' + step + '"][data-key="' + key + '"]');
        (b && !b.disabled ? b : $('pnOrder').querySelector('[data-key="' + key + '"]')).focus();
    }

    function syncPlan() {
        renderPick();
        syncBoxes();
        refresh();
    }

    function renderPick() {
        var box = $('pnGroupPick');
        var q = cleanName($('pnGroupNew').value).toLowerCase();
        var left = groups.filter(function (g) { return !planById(g.id_course_groups); });
        var shown = left.filter(function (g) { return !q || String(g.name).toLowerCase().indexOf(q) >= 0; }).sort(byName);
        box.textContent = '';
        shown.forEach(function (g) {
            var b = el('button', 'pn-gsug__item');
            b.type = 'button';
            b.dataset.pick = g.id_course_groups;
            b.appendChild(el('span', 'pn-gsug__plus', '+'));
            b.appendChild(el('b', '', g.name));
            b.appendChild(el('small', '', (+g.courses_count || 0) + ' วิชา'));
            box.appendChild(b);
        });
        if (!shown.length) {
            box.appendChild(el('p', 'pn-gsug__none', !groups.length ? 'ยังไม่มีกลุ่มวิชาในระบบ · พิมพ์ชื่อด้านบนเพื่อสร้างกลุ่มแรก'
                : !left.length ? 'เลือกกลุ่มที่มีในระบบครบแล้ว'
                : 'ไม่พบกลุ่มที่ตรงกับ “' + cleanName($('pnGroupNew').value) + '”'));
        }
        var btn = $('pnGroupNewBtn');
        var name = cleanName($('pnGroupNew').value);
        var exist = groups.filter(function (g) { return sameName(g.name, name); })[0];
        btn.hidden = !name || (exist && planById(exist.id_course_groups)) || plan.some(function (p) { return sameName(p.name, name); });
        btn.textContent = exist ? '+ เพิ่มกลุ่มนี้' : '+ สร้างกลุ่มใหม่ “' + name + '”';
    }

    function renderOrder() {
        var ol = $('pnOrder');
        ol.textContent = '';
        $('pnOrderCount').textContent = plan.length ? plan.length + ' กลุ่ม · เรียงตามเล่มหลักสูตร ใช้ลูกศรเลื่อนลำดับ' : 'ยังไม่มีกลุ่ม';
        if (!plan.length) {
            ol.appendChild(el('li', 'pn-order__empty', 'ยังไม่มีกลุ่มวิชา · เลือกจากกลุ่มที่มีในระบบด้านล่าง หรือพิมพ์ชื่อเพื่อสร้างกลุ่มใหม่'));
        }
        plan.forEach(function (p, i) {
            var li = el('li', 'pn-order__item');
            li.appendChild(el('span', 'pn-order__no', String(i + 1)));
            var text = el('span', 'pn-order__text');
            text.appendChild(el('b', '', p.name));
            var box = boxOf(p.key);
            var n = box ? box.querySelectorAll('.pn-row').length : 0;
            text.appendChild(el('small', '', (p.id ? '' : 'กลุ่มใหม่ · ') + n + ' รายวิชา'));
            li.appendChild(text);
            [['-1', '↑', 'เลื่อนขึ้น', i === 0], ['1', '↓', 'เลื่อนลง', i === plan.length - 1]].forEach(function (m) {
                var b = el('button', 'icon-btn', m[1]);
                b.type = 'button';
                b.dataset.move = m[0];
                b.dataset.key = p.key;
                b.disabled = m[3];
                b.setAttribute('aria-label', m[2] + ' ' + p.name);
                li.appendChild(b);
            });
            var del = el('button', 'icon-btn pn-order__del', '✕');
            del.type = 'button';
            del.dataset.drop = p.key;
            del.dataset.key = p.key;
            del.setAttribute('aria-label', 'นำกลุ่ม ' + p.name + ' ออก');
            li.appendChild(del);
            ol.appendChild(li);
        });
    }

    $('pnGroupPick').addEventListener('click', function (e) {
        var b = e.target.closest('[data-pick]');
        if (!b) {
            return;
        }
        var next = b.nextElementSibling || b.previousElementSibling;
        var nextId = next && next.dataset ? next.dataset.pick : '';
        $('pnOrderError').hidden = true;
        addPlan(b.dataset.pick);
        var again = nextId ? $('pnGroupPick').querySelector('[data-pick="' + nextId + '"]') : null;
        (again || $('pnGroupNew')).focus();
    });

    $('pnGroupNew').addEventListener('input', function () {
        setFieldError(this, '');
        renderPick();
    });

    function createGroupInPlan() {
        var input = $('pnGroupNew');
        var name = cleanName(input.value);
        setFieldError(input, '');
        if (!name) {
            return;
        }
        var exist = groups.filter(function (g) { return sameName(g.name, name); })[0];
        if (exist) {
            addPlan(exist.id_course_groups);
        } else if (plan.some(function (p) { return sameName(p.name, name); })) {
            setFieldError(input, 'มีกลุ่มชื่อนี้ในหลักสูตรแล้ว');
            input.focus();
            return;
        } else {
            addPlan(null, name);
        }
        input.value = '';
        renderPick();
        $('pnOrderError').hidden = true;
        input.focus();
    }

    $('pnGroupNewBtn').addEventListener('click', createGroupInPlan);
    $('pnGroupNew').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            createGroupInPlan();
        }
    });

    $('pnOrder').addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) {
            return;
        }
        if (b.dataset.move) {
            movePlan(b.dataset.key, Number(b.dataset.move));
        } else if (b.dataset.drop) {
            removePlan(b.dataset.drop).then(function (yes) {
                if (yes) {
                    ($('pnOrder').querySelector('button') || $('pnGroupNew')).focus();
                }
            });
        }
    });

    // ---------- กล่องรายวิชาตามกลุ่ม ----------
    function boxes() {
        return Array.prototype.slice.call($('pnGroups').querySelectorAll('.pn-group'));
    }

    function boxOf(key) {
        return $('pnGroups').querySelector('.pn-group[data-key="' + key + '"]');
    }

    function makeBox(p) {
        var box = el('section', 'pn-group');
        box.dataset.key = p.key;
        box.setAttribute('aria-labelledby', 'pnG' + p.key);
        var head = el('div', 'pn-group__head');
        var title = el('h3', '', p.name);
        title.id = 'pnG' + p.key;
        head.appendChild(title);
        if (!p.id) {
            head.appendChild(el('span', 'pn-group__new', 'กลุ่มใหม่'));
        }
        head.appendChild(el('span', 'pn-group__count', '0 รายวิชา'));
        box.appendChild(head);

        var wrap = el('div', 'table-wrap');
        var table = el('table', 'table pn-table');
        var tr = el('tr');
        [['รหัสวิชา', 'pn-col-code'], ['ชื่อวิชา', ''], ['กลุ่มวิชา', 'pn-col-group'], ['ชั้นปี', 'pn-col-sel'], ['ภาค', 'pn-col-sel'], ['', 'pn-col-act']].forEach(function (c) {
            var th = el('th', c[1], c[0]);
            th.scope = 'col';
            if (!c[0]) {
                th.appendChild(el('span', 'sr-only', 'ลบแถว'));
            }
            tr.appendChild(th);
        });
        table.appendChild(el('thead')).appendChild(tr);
        table.appendChild(el('tbody'));
        wrap.appendChild(table);
        box.appendChild(wrap);
        box.appendChild(el('p', 'pn-group__empty', 'ยังไม่มีรายวิชาในกลุ่มนี้'));

        var add = el('button', 'btn btn--ghost btn--sm pn-group__add', '+ เพิ่มรายวิชาในกลุ่มนี้');
        add.type = 'button';
        add.dataset.addRow = p.key;
        box.appendChild(add);
        return box;
    }

    function syncBoxes() {
        var holder = $('pnGroups');
        plan.forEach(function (p) {
            holder.appendChild(boxOf(p.key) || makeBox(p));
        });
        boxes().forEach(function (b) {
            if (!findPlan(b.dataset.key)) {
                b.remove();
            }
        });
        rows().forEach(fillRowGroups);
        var paste = $('pnPasteGroup');
        var keep = paste.value;
        paste.textContent = '';
        plan.forEach(function (p) { paste.appendChild(option(p.key, p.name)); });
        paste.value = findPlan(keep) ? keep : (plan[0] ? plan[0].key : '');
    }

    // ---------- แถวรายวิชา ----------
    function rows() {
        return Array.prototype.slice.call($('pnGroups').querySelectorAll('.pn-row'));
    }

    function field(tr, f) {
        return tr.querySelector('[data-f="' + f + '"]');
    }

    function yearOptions(select, keep) {
        var years = Math.max(1, Math.min(8, parseInt($('pDuration').value, 10) || 4));
        select.textContent = '';
        select.appendChild(option('', '—'));
        for (var y = 1; y <= years; y++) {
            select.appendChild(option(String(y), 'ปี ' + y));
        }
        select.value = keep && Number(keep) <= years ? String(keep) : '';
    }

    function fillRowGroups(tr) {
        var sel = field(tr, 'group');
        var key = tr.closest('.pn-group').dataset.key;
        sel.textContent = '';
        plan.forEach(function (p) { sel.appendChild(option(p.key, p.name)); });
        sel.value = key;
        sel.disabled = !!tr.dataset.courseId || !!tr.dataset.saved;
    }

    function addRow(key, data) {
        data = data || {};
        var box = boxOf(key);
        var tr = el('tr', 'pn-row');
        var label = 'แถว ' + (rows().length + 1);

        var codeTd = el('td');
        var code = el('input', 'input input--code');
        code.dataset.f = 'code';
        code.maxLength = 20;
        code.autocomplete = 'off';
        code.setAttribute('list', 'pnCourseList');
        code.setAttribute('aria-label', 'รหัสวิชา ' + label);
        code.value = data.code || '';
        codeTd.appendChild(code);
        codeTd.appendChild(el('small', 'pn-row__state'));
        tr.appendChild(codeTd);

        var nameTd = el('td');
        var name = el('input', 'input');
        name.dataset.f = 'name';
        name.maxLength = 150;
        name.autocomplete = 'off';
        name.setAttribute('aria-label', 'ชื่อวิชา ' + label);
        name.value = data.name || '';
        nameTd.appendChild(name);
        nameTd.appendChild(el('small', 'pn-row__error'));
        tr.appendChild(nameTd);

        var groupTd = el('td');
        var group = el('select', 'select');
        group.dataset.f = 'group';
        group.setAttribute('aria-label', 'กลุ่มวิชา ' + label);
        groupTd.appendChild(group);
        tr.appendChild(groupTd);

        var yearTd = el('td');
        var year = el('select', 'select');
        year.dataset.f = 'year';
        year.setAttribute('aria-label', 'ชั้นปี ' + label);
        yearOptions(year, data.year);
        yearTd.appendChild(year);
        tr.appendChild(yearTd);

        var semTd = el('td');
        var sem = el('select', 'select');
        sem.dataset.f = 'sem';
        sem.setAttribute('aria-label', 'ภาค ' + label);
        sem.appendChild(option('', '—'));
        Object.keys(semLabels).forEach(function (k) { sem.appendChild(option(k, semLabels[k])); });
        sem.value = data.sem ? String(data.sem) : '';
        semTd.appendChild(sem);
        tr.appendChild(semTd);

        var actTd = el('td', 'pn-col-act');
        var del = el('button', 'icon-btn pn-row__del', '✕');
        del.type = 'button';
        del.dataset.delRow = '1';
        del.setAttribute('aria-label', 'ลบ ' + label);
        actTd.appendChild(del);
        tr.appendChild(actTd);

        box.querySelector('tbody').appendChild(tr);
        lastKey = key;
        fillRowGroups(tr);
        matchCode(tr);
        dirty = true;
        return tr;
    }

    function matchCode(tr) {
        var name = field(tr, 'name');
        var state = tr.querySelector('.pn-row__state');
        var value = field(tr, 'code').value.trim().toUpperCase();
        var c = courseByCode[value];
        if (c) {
            tr.dataset.courseId = String(c.id_courses);
            name.value = c.name;
            name.readOnly = true;
            state.textContent = 'มีในระบบแล้ว';
            state.className = 'pn-row__state is-found';
        } else {
            if (tr.dataset.courseId && !tr.dataset.created) {
                delete tr.dataset.courseId;
                name.value = '';
            }
            name.readOnly = false;
            state.textContent = value ? 'วิชาใหม่' : '';
            state.className = 'pn-row__state' + (value ? ' is-new' : '');
        }
        field(tr, 'group').disabled = !!tr.dataset.courseId;
    }

    function moveRow(tr, key) {
        var box = boxOf(key);
        if (!box || tr.closest('.pn-group') === box) {
            return;
        }
        box.querySelector('tbody').appendChild(tr);
        lastKey = key;
        fillRowGroups(tr);
    }

    function placeByCourse(tr) {
        var c = courseByCode[field(tr, 'code').value.trim().toUpperCase()];
        if (!c || !c.course_groups_id) {
            return;
        }
        var had = !!planById(c.course_groups_id);
        var item = addPlan(c.course_groups_id);
        if (tr.closest('.pn-group').dataset.key === item.key) {
            return;
        }
        moveRow(tr, item.key);
        UI.toast(c.code + ' อยู่ในกลุ่ม "' + item.name + '"' + (had ? ' จึงย้ายไปไว้กลุ่มนั้น' : ' จึงเพิ่มกลุ่มนี้เข้าหลักสูตรให้'));
        field(tr, 'year').focus();
    }

    function targetKey() {
        return findPlan(lastKey) ? lastKey : (plan[0] ? plan[0].key : '');
    }

    $('pnRowAdd').addEventListener('click', function () {
        var key = targetKey();
        if (!key) {
            show(2);
            return;
        }
        var tr = addRow(key);
        refresh();
        field(tr, 'code').focus();
    });

    $('pnGroups').addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) {
            return;
        }
        var box = b.closest('.pn-group');
        if (b.dataset.addRow) {
            var tr = addRow(b.dataset.addRow);
            refresh();
            field(tr, 'code').focus();
        } else if (b.dataset.delRow) {
            var row = b.closest('tr');
            var next = row.nextElementSibling || row.previousElementSibling;
            row.remove();
            dirty = true;
            refresh();
            (next ? next.querySelector('[data-del-row]') : box.querySelector('[data-add-row]')).focus();
        }
    });

    $('pnGroups').addEventListener('focusin', function (e) {
        var box = e.target.closest('.pn-group');
        if (box) {
            lastKey = box.dataset.key;
        }
    });

    $('pnGroups').addEventListener('input', function (e) {
        var tr = e.target.closest('.pn-row');
        if (!tr) {
            return;
        }
        if (e.target.dataset.f === 'code') {
            matchCode(tr);
        }
        refresh();
    });

    $('pnGroups').addEventListener('change', function (e) {
        var tr = e.target.closest('.pn-row');
        if (!tr) {
            return;
        }
        if (e.target.dataset.f === 'code') {
            e.target.value = e.target.value.trim().toUpperCase();
            matchCode(tr);
            placeByCourse(tr);
        } else if (e.target.dataset.f === 'group') {
            moveRow(tr, e.target.value);
            field(tr, 'group').focus();
        }
        refresh();
    });

    $('pDuration').addEventListener('change', function () {
        rows().forEach(function (tr) { yearOptions(field(tr, 'year'), field(tr, 'year').value); });
        refresh();
    });

    form.addEventListener('input', function (e) {
        dirty = true;
        if (e.target.closest('[data-step="1"]')) {
            refresh();
        }
    });

    window.addEventListener('beforeunload', function (e) {
        if (dirty && !saving) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    // ---------- แผงเสริม ----------
    function togglePanel(btn, panel, focus) {
        var open = panel.hidden;
        ['pnPaste', 'pnCopy'].forEach(function (id) {
            if ($(id)) {
                $(id).hidden = true;
            }
        });
        ['pnPasteBtn', 'pnCopyBtn'].forEach(function (id) {
            if ($(id)) {
                $(id).setAttribute('aria-expanded', 'false');
            }
        });
        panel.hidden = !open;
        btn.setAttribute('aria-expanded', String(open));
        if (open) {
            focus.focus();
        }
    }

    $('pnPasteBtn').addEventListener('click', function () {
        togglePanel(this, $('pnPaste'), $('pnPasteText'));
    });

    function parseLines(text) {
        var out = [];
        var skipped = 0;
        text.split(/\r?\n/).forEach(function (line) {
            var t = line.replace(/\u00a0/g, ' ').trim().replace(/^\d{1,2}[.)]\s+/, '');
            if (!t) {
                return;
            }
            var code = '';
            var rest = '';
            var parts = t.split(/\t+|\s{2,}/).map(function (s) { return s.trim(); }).filter(Boolean);
            if (parts.length > 1 && /\d/.test(parts[0]) && /^[A-Za-z0-9ก-ฮ.\-]{3,15}$/.test(parts[0].replace(/\s/g, ''))) {
                code = parts[0].replace(/\s/g, '');
                rest = parts.slice(1).join(' ');
            } else {
                var m = t.match(/^([A-Za-zก-ฮ]{0,6}\s?\d[\d\-]{2,10})\s+(.+)$/);
                if (!m) {
                    skipped++;
                    return;
                }
                code = m[1].replace(/\s/g, '');
                rest = m[2];
            }
            var name = rest.replace(/\s*\d+(\.\d+)?\s*\(\s*\d+\s*-\s*\d+\s*-\s*\d+\s*\)\s*$/, '').replace(/\s+\d+(\.\d+)?\s*(หน่วยกิต)?\s*$/, '').trim();
            out.push({ code: code.toUpperCase(), name: name });
        });
        return { items: out, skipped: skipped };
    }

    $('pnPasteRun').addEventListener('click', function () {
        var key = $('pnPasteGroup').value;
        var msg = $('pnPasteMsg');
        if (!key) {
            msg.textContent = 'เลือกกลุ่มวิชาในขั้นที่ 2 ก่อน';
            return;
        }
        var parsed = parseLines($('pnPasteText').value);
        var have = {};
        rows().forEach(function (tr) { have[field(tr, 'code').value.trim().toUpperCase()] = true; });
        var added = 0;
        var dup = 0;
        var moved = 0;
        parsed.items.forEach(function (it) {
            if (have[it.code]) {
                dup++;
                return;
            }
            var c = courseByCode[it.code];
            var k = key;
            if (c && c.course_groups_id) {
                k = addPlan(c.course_groups_id).key;
                if (k !== key) {
                    moved++;
                }
            }
            addRow(k, { code: it.code, name: c ? c.name : it.name });
            have[it.code] = true;
            added++;
        });
        rows().filter(isBlank).forEach(function (tr) { tr.remove(); });
        refresh();
        var parts = ['เพิ่ม ' + added + ' วิชา'];
        if (moved) {
            parts.push(moved + ' วิชาอยู่กลุ่มอื่นในระบบจึงจัดไปกลุ่มนั้น');
        }
        if (dup) {
            parts.push('ข้าม ' + dup + ' วิชาที่มีอยู่แล้ว');
        }
        if (parsed.skipped) {
            parts.push('อ่านไม่ได้ ' + parsed.skipped + ' บรรทัด');
        }
        msg.textContent = parts.join(' · ');
        if (added) {
            $('pnPasteText').value = '';
            UI.toast(parts[0] + ' · เลือกชั้นปีและภาคต่อในตาราง');
        }
    });

    // ---------- คัดลอกจากหลักสูตรเดิม ----------
    if ($('pnCopyBtn')) {
        $('pnCopyBtn').addEventListener('click', function () {
            togglePanel(this, $('pnCopy'), $('pnSrcProgram'));
        });

        $('pnSrcProgram').addEventListener('change', function () {
            var id = this.value;
            var sel = $('pnSrcVersion');
            sel.textContent = '';
            sel.disabled = true;
            $('pnCopyRun').disabled = true;
            if (!id) {
                sel.appendChild(option('', 'เลือกหลักสูตรก่อน'));
                return;
            }
            sel.appendChild(option('', 'กำลังโหลด…'));
            Api.get('/programs/' + encodeURIComponent(id) + '/versions').then(function (res) {
                if ($('pnSrcProgram').value !== id) {
                    return;
                }
                sel.textContent = '';
                var list = res.ok ? (res.data.versions || []).slice().sort(function (a, b) { return b.version_no - a.version_no; }) : [];
                if (!list.length) {
                    sel.appendChild(option('', res.ok ? 'ยังไม่มีฉบับ' : 'โหลดไม่สำเร็จ'));
                    return;
                }
                list.forEach(function (v) { sel.appendChild(option(v.id_program_versions, 'ฉบับที่ ' + v.version_no)); });
                var active = list.filter(function (v) { return v.status === 'active'; })[0] || list[0];
                sel.value = String(active.id_program_versions);
                sel.disabled = false;
                $('pnCopyRun').disabled = false;
            });
        });

        $('pnCopyRun').addEventListener('click', function () {
            var btn = this;
            var id = $('pnSrcVersion').value;
            if (!id) {
                return;
            }
            btn.disabled = true;
            Api.get('/program-versions/' + encodeURIComponent(id) + '/courses').then(function (res) {
                btn.disabled = false;
                if (!res.ok) {
                    $('pnSrcHint').textContent = 'โหลดรายวิชาไม่สำเร็จ: ' + res.error.message;
                    return;
                }
                var have = {};
                rows().forEach(function (tr) { have[field(tr, 'code').value.trim().toUpperCase()] = true; });
                var added = 0;
                var skipped = 0;
                (res.data.courses || []).forEach(function (b) {
                    var code = String(b.course_code).toUpperCase();
                    var c = courseByCode[code];
                    if (have[code] || !c || !c.course_groups_id) {
                        skipped++;
                        return;
                    }
                    addRow(addPlan(c.course_groups_id).key, { code: c.code, name: c.name, year: b.year_level, sem: b.semester_no });
                    have[code] = true;
                    added++;
                });
                rows().filter(isBlank).forEach(function (tr) { tr.remove(); });
                refresh();
                $('pnSrcHint').textContent = 'คัดลอกแล้ว ' + added + ' รายวิชา' + (skipped ? ' · ข้าม ' + skipped + ' วิชาที่มีอยู่แล้ว' : '');
                UI.toast('คัดลอก ' + added + ' รายวิชาแล้ว');
            });
        });
    }

    // ---------- ตรวจข้อมูล ----------
    function isBlank(tr) {
        return !field(tr, 'code').value.trim() && !field(tr, 'name').value.trim();
    }

    function check() {
        var seen = {};
        var bad = [];
        var filled = rows().filter(function (tr) { return !isBlank(tr); });
        rows().forEach(function (tr) { tr.classList.remove('is-bad'); });
        filled.forEach(function (tr) {
            var code = field(tr, 'code').value.trim().toUpperCase();
            if (!code || !field(tr, 'name').value.trim() || seen[code]) {
                bad.push(tr);
            }
            seen[code] = true;
        });
        bad.forEach(function (tr) { tr.classList.add('is-bad'); });
        var missing = bad.filter(function (tr) { return !field(tr, 'code').value.trim() || !field(tr, 'name').value.trim(); }).length;
        var issues = [];
        if (missing) {
            issues.push(['bad', 'กรอกรหัสหรือชื่อวิชาไม่ครบ ' + missing + ' แถว']);
        }
        if (bad.length > missing) {
            issues.push(['bad', 'รหัสวิชาซ้ำกันในหลักสูตร ' + (bad.length - missing) + ' แถว']);
        }
        var noYear = filled.filter(function (tr) { return !field(tr, 'year').value; }).length;
        if (noYear) {
            issues.push(['warn', 'ยังไม่ระบุชั้นปี ' + noYear + ' วิชา · บันทึกได้ แต่จะไม่อยู่ในแผนการเรียนตามชั้นปี']);
        }
        var empty = plan.filter(function (p) { return !boxOf(p.key).querySelector('.pn-row'); });
        if (empty.length) {
            issues.push(['warn', 'กลุ่มที่ยังไม่มีรายวิชา: ' + empty.map(function (p) { return p.name; }).join(', ')]);
        }
        if (!filled.length) {
            issues.push(['info', 'ยังไม่มีรายวิชา · บันทึกเป็นหลักสูตรว่างได้ แล้วเพิ่มรายวิชาทีหลัง']);
        }
        return { issues: issues, bad: bad, filled: filled, noYear: noYear };
    }

    function refresh() {
        var r = check();
        boxes().forEach(function (b) {
            var n = b.querySelectorAll('.pn-row').length;
            b.querySelector('.pn-group__count').textContent = n + ' รายวิชา';
            b.querySelector('.pn-group__empty').hidden = n > 0;
            b.querySelector('.table-wrap').hidden = n === 0;
        });
        renderOrder();
        renderSteps(r);
        return r;
    }

    function renderSummary() {
        var r = refresh();
        $('pnSumName').textContent = $('pCode').value.trim().toUpperCase() + ' · ' + $('pName').value.trim() + ' (ฉบับที่ ' + $('pVersionNo').value + ')';
        $('pnSumRows').textContent = r.filled.length;
        $('pnSumNew').textContent = r.filled.filter(function (tr) { return !tr.dataset.courseId; }).length;
        $('pnSumNoYear').textContent = r.noYear;
        var body = $('pnSumGroups');
        body.textContent = '';
        plan.forEach(function (p) {
            var list = Array.prototype.slice.call(boxOf(p.key).querySelectorAll('.pn-row')).filter(function (tr) { return !isBlank(tr); });
            var tr = el('tr');
            var th = el('th', '', p.name + (p.id ? '' : ' (กลุ่มใหม่)'));
            th.scope = 'row';
            tr.appendChild(th);
            tr.appendChild(el('td', 'num', String(list.length)));
            tr.appendChild(el('td', 'num', String(list.filter(function (x) { return !x.dataset.courseId; }).length)));
            body.appendChild(tr);
        });
        var ul = $('pnIssues');
        ul.textContent = '';
        if (!r.issues.length) {
            ul.appendChild(el('li', 'is-ok', 'ข้อมูลครบ พร้อมบันทึก'));
        }
        r.issues.forEach(function (i) { ul.appendChild(el('li', 'is-' + i[0], i[1])); });
    }

    function validateInfo() {
        var invalid = [];
        ['pName', 'pCode', 'pVersionNo', 'pDuration'].forEach(function (id) { setFieldError($(id), ''); });
        if (!$('pName').value.trim()) {
            setFieldError($('pName'), 'กรุณากรอกชื่อหลักสูตร');
            invalid.push($('pName'));
        }
        if (!$('pCode').value.trim()) {
            setFieldError($('pCode'), 'กรุณากรอกรหัสหลักสูตร');
            invalid.push($('pCode'));
        }
        var dur = Number($('pDuration').value);
        if (!Number.isInteger(dur) || dur < 1 || dur > 8) {
            setFieldError($('pDuration'), 'ระยะเวลาต้องอยู่ระหว่าง 1 ถึง 8 ปี');
            invalid.push($('pDuration'));
        }
        var ver = Number($('pVersionNo').value);
        if (!Number.isInteger(ver) || ver < 1) {
            setFieldError($('pVersionNo'), 'ฉบับที่ต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป');
            invalid.push($('pVersionNo'));
        }
        return invalid;
    }

    function validStep(n) {
        setAlert('');
        if (n === 1) {
            var invalid = created.programId ? [] : validateInfo();
            if (invalid.length) {
                return invalid[0];
            }
        } else if (n === 2) {
            if (!plan.length) {
                $('pnOrderError').textContent = 'เลือกกลุ่มวิชาอย่างน้อย 1 กลุ่ม';
                $('pnOrderError').hidden = false;
                return $('pnGroupNew');
            }
        } else if (n === 3) {
            var r = refresh();
            if (r.bad.length) {
                setAlert('แก้แถวที่ทำเครื่องหมายสีแดงก่อนไปขั้นถัดไป');
                var first = r.bad[0];
                return field(first, field(first, 'code').value.trim() ? 'name' : 'code');
            }
        }
        return null;
    }

    // ---------- ขั้นตอน ----------
    function go(n) {
        for (var s = current; s < n; s++) {
            var bad = validStep(s);
            if (bad) {
                if (s !== current) {
                    show(s, true);
                }
                bad.focus();
                return false;
            }
        }
        show(n);
        return true;
    }

    var stateText = { current: 'กำลังทำ', done: 'เสร็จแล้ว', todo: 'ยังไม่ถึง', warn: 'ควรตรวจ', error: 'ยังไม่ครบ' };

    function infoOk() {
        var dur = Number($('pDuration').value);
        var ver = Number($('pVersionNo').value);
        return !!created.programId || ($('pName').value.trim() && $('pCode').value.trim() && Number.isInteger(dur) && dur >= 1 && dur <= 8 && Number.isInteger(ver) && ver >= 1);
    }

    function stepState(k, r) {
        if (k === current) {
            return 'current';
        }
        if (k > reached) {
            return 'todo';
        }
        if (k === 1) {
            return infoOk() ? 'done' : 'error';
        }
        if (k === 2) {
            return plan.length ? 'done' : 'error';
        }
        if (k === 3) {
            return r.bad.length ? 'error' : (r.noYear || !r.filled.length ? 'warn' : 'done');
        }
        return 'todo';
    }

    function renderSteps(r) {
        document.querySelectorAll('#pnSteps .eb-steps__item').forEach(function (item) {
            var b = item.querySelector('[data-go]');
            var k = Number(b.dataset.go);
            var state = stepState(k, r);
            item.dataset.state = state;
            item.querySelector('.eb-steps__state').textContent = stateText[state];
            item.querySelector('.eb-steps__num').textContent = state === 'done' ? '✓' : state === 'warn' || state === 'error' ? '!' : String(k);
            b.disabled = state === 'todo';
            b.title = state === 'todo' ? 'ทำขั้นก่อนหน้าให้ครบก่อน' : '';
            if (state === 'current') {
                b.setAttribute('aria-current', 'step');
            } else {
                b.removeAttribute('aria-current');
            }
        });
    }

    function show(n, keepFocus) {
        current = n;
        reached = Math.max(reached, n);
        document.querySelectorAll('.pn-step').forEach(function (s) { s.hidden = Number(s.dataset.step) !== n; });
        $('pnStepOf').textContent = 'ขั้นที่ ' + n + ' จาก 4';
        $('pnStepName').textContent = steps[n][0];
        $('pnStepSub').textContent = steps[n][1];
        $('pnBack').hidden = n === 1;
        $('pnNext').hidden = n === 4;
        $('pnSave').hidden = n !== 4;
        if (n === 3 && !rows().length && plan.length) {
            addRow(plan[0].key);
        }
        if (n === 4) {
            renderSummary();
        } else {
            refresh();
        }
        scrollToTop($('pnSteps'));
        if (!keepFocus) {
            $('pnStepTitle').focus({ preventScroll: true });
        }
    }

    $('pnSteps').addEventListener('click', function (e) {
        var b = e.target.closest('[data-go]');
        if (b && !b.disabled) {
            go(Number(b.dataset.go));
        }
    });
    $('pnNext').addEventListener('click', function () { go(current + 1); });
    $('pnBack').addEventListener('click', function () { show(current - 1); });

    // ---------- บันทึก ----------
    function lockInfo() {
        ['pName', 'pCode', 'pVersionNo', 'pDuration', 'pFrom'].forEach(function (id) { $(id).readOnly = true; });
        $('pStatus').disabled = true;
    }

    function progress(text) {
        $('pnProgress').textContent = text;
    }

    function createProgram() {
        if (created.programId) {
            return Promise.resolve({ ok: true });
        }
        return Api.post('/programs', {
            code: $('pCode').value.trim().toUpperCase(),
            name: $('pName').value.trim(),
            status: $('pStatus').value,
            duration_years: Number($('pDuration').value)
        }).then(function (res) {
            if (res.ok) {
                created.programId = res.data.program.id_programs;
                lockInfo();
            }
            return res;
        });
    }

    function createVersion() {
        if (created.versionId) {
            return Promise.resolve({ ok: true });
        }
        var body = { version_no: Number($('pVersionNo').value), status: $('pStatus').value };
        if ($('pFrom').value) {
            body.effective_from = $('pFrom').value;
        }
        return Api.post('/programs/' + encodeURIComponent(created.programId) + '/versions', body).then(function (res) {
            if (res.ok) {
                created.versionId = res.data.id_program_versions;
            }
            return res;
        });
    }

    function createGroups() {
        var chain = Promise.resolve({ ok: true });
        plan.forEach(function (p) {
            chain = chain.then(function (prev) {
                if (!prev.ok || p.id || !boxOf(p.key).querySelector('.pn-row')) {
                    return prev;
                }
                return Api.post('/course-groups', { name: p.name }, { quiet: true }).then(function (res) {
                    if (res.ok) {
                        p.id = String(res.data.course_group.id_course_groups);
                        groups.push(res.data.course_group);
                    } else {
                        res.error.message = 'สร้างกลุ่ม "' + p.name + '" ไม่สำเร็จ: ' + res.error.message;
                    }
                    return res;
                });
            });
        });
        return chain;
    }

    function rowError(tr, message) {
        tr.querySelector('.pn-row__error').textContent = message || '';
        tr.classList.toggle('is-failed', !!message);
    }

    function saveRow(tr) {
        var p = findPlan(tr.closest('.pn-group').dataset.key);
        var step = tr.dataset.courseId ? Promise.resolve({ ok: true }) : Api.post('/courses', {
            code: field(tr, 'code').value.trim().toUpperCase(),
            name: field(tr, 'name').value.trim(),
            course_groups_id: parseInt(p.id, 10)
        }, { quiet: true }).then(function (res) {
            if (res.ok) {
                tr.dataset.courseId = String(res.data.course.id_courses);
                tr.dataset.created = '1';
            }
            return res;
        });
        return step.then(function (res) {
            if (!res.ok) {
                return res;
            }
            return Api.post('/program-versions/' + encodeURIComponent(created.versionId) + '/courses', {
                courses_id: parseInt(tr.dataset.courseId, 10),
                year_level: field(tr, 'year').value ? parseInt(field(tr, 'year').value, 10) : null,
                semester_no: field(tr, 'sem').value ? parseInt(field(tr, 'sem').value, 10) : null
            }, { quiet: true }).then(function (r) {
                return r.ok || (r.error && r.error.code === 'DUPLICATE_BINDING') ? { ok: true } : r;
            });
        }).then(function (res) {
            if (res.ok) {
                tr.dataset.saved = '1';
                rowError(tr, '');
                tr.querySelectorAll('input, select, button').forEach(function (x) { x.disabled = true; });
            } else {
                rowError(tr, (res.error && res.error.message) || 'บันทึกไม่สำเร็จ');
            }
            return res.ok;
        });
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (saving) {
            return;
        }
        if (current !== 4) {
            go(current + 1);
            return;
        }
        for (var s = 1; s < 4; s++) {
            var bad = validStep(s);
            if (bad) {
                show(s, true);
                validStep(s);
                bad.focus();
                return;
            }
        }
        rows().filter(isBlank).forEach(function (tr) { tr.remove(); });

        saving = true;
        var btn = $('pnSave');
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        $('pnBack').disabled = true;
        var stop = function (message, step) {
            saving = false;
            btn.disabled = false;
            btn.removeAttribute('aria-busy');
            $('pnBack').disabled = false;
            progress('');
            if (step) {
                show(step, true);
            }
            if (message) {
                setAlert(message);
                scrollToTop($('pnError'));
            }
        };

        progress('กำลังสร้างหลักสูตร…');
        createProgram().then(function (res) {
            if (!res.ok) {
                if (res.error.code === 'DUPLICATE_CODE') {
                    stop('', 1);
                    setFieldError($('pCode'), res.error.message);
                    $('pCode').focus();
                    return null;
                }
                stop(res.error.message);
                return null;
            }
            progress('กำลังสร้างฉบับหลักสูตร…');
            return createVersion();
        }).then(function (res) {
            if (!res) {
                return null;
            }
            if (!res.ok) {
                stop('สร้างหลักสูตรแล้ว แต่สร้างฉบับไม่สำเร็จ: ' + res.error.message + ' · กดบันทึกอีกครั้งเพื่อทำต่อ');
                return null;
            }
            progress('กำลังสร้างกลุ่มวิชาใหม่…');
            return createGroups();
        }).then(function (res) {
            if (!res) {
                return;
            }
            if (!res.ok) {
                stop(res.error.message + ' · กดบันทึกอีกครั้งเพื่อทำต่อ');
                return;
            }
            var todo = rows().filter(function (tr) { return !tr.dataset.saved; });
            var failed = 0;
            var chain = Promise.resolve();
            todo.forEach(function (tr, i) {
                chain = chain.then(function () {
                    progress('กำลังบันทึกรายวิชา ' + (i + 1) + ' / ' + todo.length);
                    return saveRow(tr).then(function (ok) {
                        if (!ok) {
                            failed++;
                        }
                    });
                });
            });
            return chain.then(function () {
                dirty = false;
                if (!failed) {
                    UI.flash('สร้างหลักสูตร "' + $('pName').value.trim() + '" แล้ว');
                    window.location.href = Api.url('/programs?program=' + encodeURIComponent(created.programId));
                    return;
                }
                $('pnCancel').textContent = 'ไปหน้าหลักสูตร';
                $('pnCancel').href = Api.url('/programs?program=' + encodeURIComponent(created.programId));
                stop('สร้างหลักสูตรแล้ว แต่บันทึกรายวิชาไม่สำเร็จ ' + failed + ' จาก ' + todo.length + ' วิชา · แก้แถวที่มีข้อความสีแดงในขั้นที่ 3 แล้วกดบันทึกอีกครั้ง หรือไปเพิ่มทีหลังที่หน้าหลักสูตร', 3);
            });
        });
    });

    $('pName').focus();
})();
