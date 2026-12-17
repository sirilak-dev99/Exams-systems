(function () {
    'use strict';

    var root = document.getElementById('systemReports');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var canUsers = root.dataset.users === '1';
    var canSettings = root.dataset.settings === '1';
    var roleLabels = { admin: 'ผู้ดูแลระบบ', academic_staff: 'เจ้าหน้าที่วิชาการ', teacher: 'อาจารย์ผู้สอน', student: 'นิสิต' };
    var roleOrder = ['admin', 'academic_staff', 'teacher', 'student'];
    var cache = {};
    var current = null;
    var exporter = null;
    var lastQuery = '';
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

    var chevron = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

    function table(head, rows) {
        var box = el('div', 'sr-paged');
        var wrap = el('div', 'table-wrap');
        var t = el('table', 'table qb-table sr-table');
        var thead = el('thead');
        var tr = el('tr');
        var more = rows.filter(function (r) { return !Array.isArray(r) && r.detail; });
        head.forEach(function (h) {
            var th = el('th', h[1] || '', h[0]);
            th.scope = 'col';
            tr.appendChild(th);
        });
        if (more.length) {
            var thm = el('th', 'sr-col-more');
            thm.scope = 'col';
            thm.appendChild(el('span', 'sr-only', 'รายละเอียด'));
            tr.appendChild(thm);
        }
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
                var cells = Array.isArray(r) ? r : r.cells;
                var row = el('tr');
                cells.forEach(function (c, i) { row.appendChild(cell(c, i)); });
                if (!Array.isArray(r) && r.detail) {
                    detailRow(row, r, more);
                } else if (more.length) {
                    row.appendChild(el('td'));
                }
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

    // ---------- แผงรายละเอียด ----------
    var drawer = window.UI && UI.modal ? UI.modal($('srDrawer')) : null;
    var drawerList = [];
    var drawerAt = 0;

    function detailRow(row, r, list) {
        row.classList.add('sr-row--more');
        var td = el('td', 'sr-col-more');
        var btn = el('button', 'sr-more');
        btn.type = 'button';
        btn.setAttribute('aria-haspopup', 'dialog');
        btn.setAttribute('aria-label', 'ดูรายละเอียด ' + r.label);
        btn.appendChild(el('span', '', 'รายละเอียด'));
        btn.insertAdjacentHTML('beforeend', chevron);
        td.appendChild(btn);
        row.appendChild(td);
        row.addEventListener('click', function (e) {
            if (e.target.closest('a') || (e.target.closest('button') && e.target.closest('button') !== btn)) {
                return;
            }
            openDrawer(list, list.indexOf(r), btn);
        });
    }

    function openDrawer(list, at, trigger) {
        if (!drawer) {
            return;
        }
        drawerList = list;
        drawerAt = Math.max(0, at);
        renderDrawer();
        drawer.open(trigger, $('srDrClose'));
    }

    function renderDrawer() {
        var r = drawerList[drawerAt];
        $('srDrEyebrow').textContent = $('srTitle').textContent;
        $('srDrTitle').textContent = r.label;
        $('srDrSub').textContent = r.sub || '';
        var body = $('srDrBody');
        body.textContent = '';
        body.appendChild(r.detail());
        body.scrollTop = 0;
        var many = drawerList.length > 1;
        $('srDrPos').parentNode.hidden = !many;
        $('srDrPos').textContent = many ? num(drawerAt + 1) + ' / ' + num(drawerList.length) : '';
        $('srDrPrev').disabled = drawerAt === 0;
        $('srDrNext').disabled = drawerAt === drawerList.length - 1;
    }

    $('srDrPrev').addEventListener('click', function () {
        if (drawerAt > 0) {
            drawerAt--;
            renderDrawer();
        }
    });
    $('srDrNext').addEventListener('click', function () {
        if (drawerAt < drawerList.length - 1) {
            drawerAt++;
            renderDrawer();
        }
    });

    function bars(title, items, unit, emptyText) {
        var box = el('section', 'sr-bars');
        box.appendChild(el('h3', 'sr-bars__title', title));
        if (!items.length) {
            box.appendChild(el('p', 'muted sr-bars__empty', emptyText));
            return box;
        }
        var max = items.reduce(function (m, it) { return Math.max(m, Number(it[1]) || 0); }, 0) || 1;
        var list = el('ul', 'sr-bars__list');
        items.forEach(function (it) {
            var li = el('li', Number(it[1]) ? '' : 'is-zero');
            var top = el('div', 'sr-bars__top');
            top.appendChild(el('span', 'sr-bars__label', it[0]));
            top.appendChild(el('b', '', num(it[1]) + ' ' + unit));
            li.appendChild(top);
            var bar = el('span', 'sr-bars__bar');
            bar.setAttribute('aria-hidden', 'true');
            var fill = el('span');
            fill.style.width = Math.round((Number(it[1]) || 0) / max * 100) + '%';
            bar.appendChild(fill);
            li.appendChild(bar);
            list.appendChild(li);
        });
        box.appendChild(list);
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

    // ---------- ข้อมูลสำหรับส่งออก ----------
    function exportReady(def) {
        exporter = def;
        $('srExportBtn').hidden = false;
    }

    function stamp() {
        var d = new Date();
        var mon = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
        return d.getDate() + ' ' + mon[d.getMonth()] + ' ' + (d.getFullYear() + 543) + ' เวลา '
            + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' น.';
    }

    function readOptions() {
        var f = $('srExForm');
        var picked = {};
        $('srExPickList').querySelectorAll('input:checked').forEach(function (c) { picked[c.value] = true; });
        var roles = {};
        $('srExRoles').querySelectorAll('input:checked').forEach(function (c) { roles[c.value] = true; });
        return {
            format: f.elements.format.value,
            detail: !!exporter.headDetail && f.elements.level.value === 'detail',
            scope: f.elements.scope.value,
            picked: picked,
            roles: roles,
            status: f.elements.status.value,
            meta: f.elements.meta.checked
        };
    }

    function itemPass(it, o) {
        if (o.scope === 'search' && lastQuery && it.text.toLowerCase().indexOf(lastQuery) === -1) {
            return false;
        }
        if (o.scope === 'pick' && !o.picked[it.pick]) {
            return false;
        }
        if (exporter.roles && !o.roles[it.role]) {
            return false;
        }
        if (exporter.status && o.status !== 'all' && (o.status === 'active') !== it.active) {
            return false;
        }
        return true;
    }

    function exportRows(o) {
        var rows = [];
        exporter.items.forEach(function (it) {
            if (itemPass(it, o)) {
                rows = rows.concat(it.rows(o.detail));
            }
        });
        return rows;
    }

    function conditions(o) {
        var parts = filterText(bankKind[current]);
        if (exporter.headDetail) {
            parts.push(o.detail ? 'รวมรายละเอียด' : 'สรุปรายการละ 1 แถว');
        }
        if (o.scope === 'search' && lastQuery) {
            parts.push('คำค้น "' + lastQuery + '"');
        } else if (o.scope === 'pick' && exporter.pick) {
            var names = exporter.pick.options.filter(function (p) { return o.picked[p[0]]; }).map(function (p) { return p[1]; });
            parts.push(exporter.pick.label + ': ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ' และอีก ' + (names.length - 3) : ''));
        }
        if (exporter.roles) {
            var all = exporter.roles.every(function (r) { return o.roles[r[0]]; });
            if (!all) {
                parts.push('กลุ่มผู้ใช้: ' + exporter.roles.filter(function (r) { return o.roles[r[0]]; }).map(function (r) { return r[1]; }).join(', '));
            }
        }
        if (exporter.status && o.status !== 'all') {
            parts.push(o.status === 'active' ? 'เฉพาะบัญชีที่ใช้งานอยู่' : 'เฉพาะบัญชีที่ระงับ');
        }
        return parts;
    }

    function isWhole(o) {
        return o.scope === 'all' && (!exporter.roles || exporter.roles.every(function (r) { return o.roles[r[0]]; })) && (!exporter.status || o.status === 'all');
    }

    // ---------- หน้าต่างส่งออก ----------
    var exDialog = window.UI && UI.modal ? UI.modal($('srExport')) : null;

    function fillExport() {
        var f = $('srExForm');
        $('srExReport').textContent = $('srTitle').textContent;
        var ft = filterText(bankKind[current]);
        $('srExFilter').hidden = !ft.length;
        $('srExFilter').textContent = ft.length ? 'ข้อมูลผ่านตัวกรองแล้ว: ' + ft.join(' · ') + ' (เปลี่ยนได้ที่ตัวกรองบนหน้ารายงาน)' : '';
        f.elements.level.value = 'summary';
        f.elements.scope.value = 'all';
        f.elements.status.value = 'all';
        $('srExLevelSet').hidden = !exporter.headDetail;
        $('srExLevelHint').textContent = exporter.detailHint ? '(' + exporter.detailHint + ')' : '';
        var many = exporter.items.length > 1;
        $('srExScopeSet').hidden = !many;
        $('srExAllLabel').textContent = 'ทั้งหมด (' + num(exporter.items.length) + ' ' + (exporter.unit || 'รายการ') + ')';
        $('srExSearchOpt').hidden = !lastQuery;
        $('srExSearchLabel').textContent = 'ตามคำค้น "' + lastQuery + '"';
        $('srExPickOpt').hidden = !exporter.pick;
        $('srExPickBox').hidden = true;
        var list = $('srExPickList');
        list.textContent = '';
        if (exporter.pick) {
            $('srExPickLabel').textContent = 'เลือก' + exporter.pick.label + 'เอง';
            exporter.pick.options.forEach(function (p) {
                var lab = el('label', 'sr-export__check');
                var cb = el('input');
                cb.type = 'checkbox';
                cb.value = p[0];
                cb.checked = true;
                lab.appendChild(cb);
                lab.appendChild(el('span', '', p[1]));
                list.appendChild(lab);
            });
        }
        $('srExRoleSet').hidden = !exporter.roles;
        var roles = $('srExRoles');
        roles.textContent = '';
        (exporter.roles || []).forEach(function (r) {
            var lab = el('label', 'sr-export__check');
            var cb = el('input');
            cb.type = 'checkbox';
            cb.value = r[0];
            cb.checked = true;
            lab.appendChild(cb);
            lab.appendChild(el('span', '', r[1]));
            roles.appendChild(lab);
        });
        $('srExStatusSet').hidden = !exporter.status;
        updateCount();
    }

    function updateCount() {
        var o = readOptions();
        $('srExPickBox').hidden = o.scope !== 'pick';
        var n = exportRows(o).length;
        $('srExCount').textContent = n ? 'จะส่งออก ' + num(n) + ' แถว' : 'ไม่มีข้อมูลตามเงื่อนไขที่เลือก';
        $('srExCount').classList.toggle('is-empty', !n);
        $('srExGo').disabled = !n;
        $('srExGo').textContent = o.format === 'pdf' ? 'เปิดหน้าพิมพ์ / PDF' : 'ดาวน์โหลด Excel';
    }

    $('srExportBtn').addEventListener('click', function () {
        if (!exporter || !exDialog) {
            return;
        }
        fillExport();
        exDialog.open(this);
    });
    $('srExForm').addEventListener('change', updateCount);
    $('srExPickAll').addEventListener('click', function () {
        $('srExPickList').querySelectorAll('input').forEach(function (c) { c.checked = true; });
        updateCount();
    });
    $('srExPickNone').addEventListener('click', function () {
        $('srExPickList').querySelectorAll('input').forEach(function (c) { c.checked = false; });
        updateCount();
    });
    $('srExForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var o = readOptions();
        var rows = exportRows(o);
        if (!rows.length) {
            return;
        }
        var headRow = o.detail ? exporter.headDetail : exporter.head;
        exDialog.close();
        if (o.format === 'pdf') {
            printReport(headRow, rows, o);
        } else {
            downloadCsv(headRow, rows, o);
        }
    });

    function downloadCsv(headRow, rows, o) {
        var esc = function (v) {
            var t = v === null || v === undefined ? '' : String(v);
            return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
        };
        var top = [];
        if (o.meta) {
            var cond = conditions(o);
            top = [[$('srTitle').textContent], [$('srSub').textContent], cond.length ? ['เงื่อนไข', cond.join(' · ')] : null,
                ['ออกรายงานเมื่อ', stamp()], root.dataset.userName ? ['ผู้ออกรายงาน', root.dataset.userName] : null, []].filter(Boolean);
        }
        var csv = '﻿' + top.concat([headRow], rows).map(function (r) { return r.map(esc).join(','); }).join('\r\n');
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        a.download = exporter.file + '-' + new Date().toISOString().slice(0, 10) + '.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        if (window.UI && UI.toast) {
            UI.toast('ดาวน์โหลดไฟล์ Excel แล้ว · ' + num(rows.length) + ' แถว');
        }
    }

    function printReport(headRow, rows, o) {
        var paper = el('div', 'srp');
        paper.id = 'srPrint';
        var title = $('srTitle').textContent;
        if (o.meta) {
            var head = el('header', 'srp__head');
            head.appendChild(el('p', 'srp__org', 'ระบบคลังข้อสอบ คณะพยาบาลศาสตร์ มหาวิทยาลัยบูรพา'));
            head.appendChild(el('h1', '', title));
            if ($('srSub').textContent) {
                head.appendChild(el('p', 'srp__sub', $('srSub').textContent));
            }
            var cond = conditions(o);
            if (cond.length) {
                head.appendChild(el('p', 'srp__sub', 'เงื่อนไข: ' + cond.join(' · ')));
            }
            head.appendChild(el('p', 'srp__meta', 'ออกรายงานเมื่อ ' + stamp() + (root.dataset.userName ? ' · โดย ' + root.dataset.userName : '')));
            paper.appendChild(head);
        } else {
            paper.appendChild(el('h1', 'srp__plain', title));
        }
        var sum = $('srContent').querySelector('.sr-sum');
        if (sum && isWhole(o)) {
            paper.appendChild(sum.cloneNode(true));
        }
        var t = el('table', 'srp__table');
        var thead = el('thead');
        var hr = el('tr');
        headRow.forEach(function (h) { hr.appendChild(el('th', '', h)); });
        thead.appendChild(hr);
        t.appendChild(thead);
        var tb = el('tbody');
        rows.forEach(function (r) {
            var tr = el('tr');
            r.forEach(function (c) { tr.appendChild(el('td', typeof c === 'number' ? 'num' : '', c === null || c === undefined || c === '' ? '—' : String(c))); });
            tb.appendChild(tr);
        });
        t.appendChild(tb);
        paper.appendChild(t);
        paper.appendChild(el('p', 'srp__foot', 'รายงานนี้แสดงเฉพาะตัวเลขสรุป ไม่มีเนื้อหาข้อสอบ · ทั้งหมด ' + num(rows.length) + ' แถว'));
        document.body.appendChild(paper);
        document.body.classList.add('is-printing-report');
        var keepTitle = document.title;
        document.title = title + ' ' + new Date().toISOString().slice(0, 10);
        var cleanup = function () {
            window.removeEventListener('afterprint', cleanup);
            document.body.classList.remove('is-printing-report');
            document.title = keepTitle;
            paper.remove();
        };
        window.addEventListener('afterprint', cleanup);
        window.print();
    }

    $('srSearch').addEventListener('input', function () {
        lastQuery = this.value.trim().toLowerCase();
        if (searchFn) {
            searchFn(lastQuery);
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
            var label = function (k) { return roleLabels[k] || (k === 'none' ? 'ไม่มีบทบาท' : k); };
            var active = r.users.filter(function (u) { return u.active; }).length;
            $('srSub').textContent = 'ผู้ใช้ทั้งหมด ' + num(r.users.length) + ' คน · ใช้งานอยู่ ' + num(active) + ' · ระงับ ' + num(r.users.length - active);
            box.appendChild(summary(keys.map(function (k) { return [label(k), num(byRole[k].length) + ' คน']; })));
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
                    holder.appendChild(group(label(k), list.length, table(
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
            var items = [];
            keys.forEach(function (k) {
                byRole[k].forEach(function (u) {
                    items.push({
                        text: [u.display_name, u.email, u.student_code].join(' '),
                        role: k,
                        active: !!u.active,
                        rows: function () { return [[label(k), u.display_name, u.email, u.student_code || '', u.active ? 'ใช้งาน' : 'ระงับ']]; }
                    });
                });
            });
            exportReady({
                file: 'users-by-role',
                unit: 'แถว',
                head: ['กลุ่มผู้ใช้', 'ชื่อ', 'อีเมล', 'รหัสนิสิต', 'สถานะ'],
                roles: keys.map(function (k) { return [k, label(k)]; }),
                status: true,
                items: items
            });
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
            var items = [];
            names.forEach(function (n) {
                byGroup[n].forEach(function (c) {
                    items.push({ text: c.code + ' ' + c.name, pick: n, rows: function () { return [[n, c.code, c.name, c.created_by_name || '']]; } });
                });
            });
            exportReady({
                file: 'courses-by-group',
                unit: 'วิชา',
                head: ['กลุ่มวิชา', 'รหัสวิชา', 'ชื่อวิชา', 'ผู้สร้าง'],
                pick: { label: 'กลุ่มวิชา', options: names.map(function (n) { return [n, n]; }) },
                items: items
            });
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
            var subOf = function (x) { return x.list.reduce(function (s, m) { return s + (Number(m.sub_concepts_count) || 0); }, 0); };
            var holder = el('div', 'sr-stack');
            box.appendChild(holder);
            function draw(q) {
                holder.textContent = '';
                var list = sorted.filter(function (x) { return !q || (x.course.code + ' ' + x.course.name).toLowerCase().indexOf(q) !== -1; });
                if (!list.length) {
                    holder.appendChild(note('ไม่พบรายวิชาตามคำค้น'));
                    return;
                }
                holder.appendChild(table(
                    [['รหัสวิชา'], ['ชื่อวิชา'], ['แนวคิดหลัก', 'center'], ['แนวคิดย่อย', 'center']],
                    list.map(function (x) {
                        return {
                            label: x.course.code + ' ' + x.course.name,
                            sub: 'แนวคิดหลัก ' + num(x.list.length) + ' หัวข้อ · แนวคิดย่อย ' + num(subOf(x)) + ' หัวข้อ',
                            cells: [el('span', 'cat-code', x.course.code), x.course.name, x.ok ? num(x.list.length) : 'โหลดไม่ได้', num(subOf(x))],
                            detail: function () { return conceptDetail(x); }
                        };
                    })
                ));
            }
            draw('');
            searchFn = draw;
            $('srSearchWrap').hidden = false;
            exportReady({
                file: 'main-concepts-by-course',
                unit: 'วิชา',
                head: ['รหัสวิชา', 'ชื่อวิชา', 'จำนวนแนวคิดหลัก', 'จำนวนแนวคิดย่อย'],
                headDetail: ['รหัสวิชา', 'ชื่อวิชา', 'รหัสแนวคิดหลัก', 'แนวคิดหลัก', 'จำนวนแนวคิดย่อย'],
                detailHint: 'แนวคิดหลักแต่ละหัวข้อเป็น 1 แถว',
                pick: { label: 'รายวิชา', options: sorted.map(function (x) { return [String(x.course.id_courses), x.course.code + ' ' + x.course.name]; }) },
                items: sorted.map(function (x) {
                    return {
                        text: x.course.code + ' ' + x.course.name,
                        pick: String(x.course.id_courses),
                        rows: function (detail) {
                            if (!detail) {
                                return [[x.course.code, x.course.name, x.list.length, subOf(x)]];
                            }
                            if (!x.list.length) {
                                return [[x.course.code, x.course.name, '', '', '']];
                            }
                            return x.list.map(function (m) { return [x.course.code, x.course.name, m.code || '', m.name, Number(m.sub_concepts_count) || 0]; });
                        }
                    };
                })
            });
        });
    }

    function conceptDetail(x) {
        var wrap = el('div', 'sr-drill');
        if (!x.list.length) {
            wrap.appendChild(note('วิชานี้ยังไม่มีแนวคิดหลัก'));
            return wrap;
        }
        var ol = el('ol', 'sr-concepts');
        x.list.forEach(function (m) {
            var li = el('li');
            var top = el('div', 'sr-concepts__top');
            top.appendChild(el('b', '', (m.code ? m.code + ' ' : '') + m.name));
            top.appendChild(el('span', 'muted', 'แนวคิดย่อย ' + num(m.sub_concepts_count) + ' หัวข้อ'));
            li.appendChild(top);
            if (m.description) {
                li.appendChild(el('p', 'sr-concepts__desc', m.description));
            }
            var subs = el('ul', 'sr-concepts__subs');
            if (Number(m.sub_concepts_count)) {
                subs.appendChild(el('li', 'muted', 'กำลังโหลด…'));
                once('sub-' + m.id_main_concepts, function () {
                    return Api.get('/main-concepts/' + encodeURIComponent(m.id_main_concepts) + '/sub-concepts');
                }).then(function (res) {
                    subs.textContent = '';
                    var list = res.ok ? res.data.sub_concepts || [] : [];
                    if (!res.ok) {
                        subs.appendChild(el('li', 'muted', 'โหลดแนวคิดย่อยไม่สำเร็จ'));
                    }
                    list.forEach(function (sc) { subs.appendChild(el('li', '', (sc.code ? sc.code + ' ' : '') + sc.name)); });
                });
            } else {
                subs.appendChild(el('li', 'muted', 'ยังไม่มีแนวคิดย่อย'));
            }
            li.appendChild(subs);
            ol.appendChild(li);
        });
        wrap.appendChild(ol);
        return wrap;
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

    // ---------- ตัวกรองข้อมูล ----------
    var bankKind = { duplicates: 'q', 'q-course': 'q', 'q-concept': 'q', 'q-author': 'q', 'e-author': 'e' };
    var filters = { q: { from: '', to: '', status: '' }, e: { from: '', to: '', status: '' } };
    var statusOptions = {
        q: [['', 'ทุกสถานะ'], ['published', 'เผยแพร่แล้ว'], ['draft', 'ฉบับร่าง']],
        e: [['', 'ทุกสถานะ'], ['draft', 'ฉบับร่าง'], ['published', 'เผยแพร่แล้ว'], ['closed', 'ปิดแล้ว']]
    };

    function thaiDate(ymd) {
        var p = ymd.split('-');
        var mon = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
        return Number(p[2]) + ' ' + mon[Number(p[1]) - 1] + ' ' + (Number(p[0]) + 543);
    }

    function filterActive(k) {
        var f = k && filters[k];
        return !!(f && (f.from || f.to || f.status));
    }

    function filterText(k) {
        if (!filterActive(k)) {
            return [];
        }
        var f = filters[k];
        var what = k === 'q' ? 'ข้อสอบ' : 'ชุดสอบ';
        var parts = [];
        if (f.from && f.to) {
            parts.push(what + 'ที่สร้างระหว่าง ' + thaiDate(f.from) + ' – ' + thaiDate(f.to));
        } else if (f.from) {
            parts.push(what + 'ที่สร้างตั้งแต่ ' + thaiDate(f.from));
        } else if (f.to) {
            parts.push(what + 'ที่สร้างถึง ' + thaiDate(f.to));
        }
        if (f.status) {
            var label = statusOptions[k].filter(function (s) { return s[0] === f.status; })[0];
            parts.push('สถานะ' + what + ': ' + (label ? label[1] : f.status));
        }
        return parts;
    }

    function bankQuery(k) {
        var f = filters[k];
        var keys = k === 'q' ? ['date_from', 'date_to', 'question_status'] : ['exam_date_from', 'exam_date_to', 'exam_status'];
        var vals = [f.from, f.to, f.status];
        var qs = [];
        keys.forEach(function (name, i) {
            if (vals[i]) {
                qs.push(name + '=' + encodeURIComponent(vals[i]));
            }
        });
        return qs.join('&');
    }

    function filterMsg(text) {
        $('srFiMsg').textContent = text || '';
        $('srFiMsg').hidden = !text;
        ['srFiFrom', 'srFiTo'].forEach(function (id) {
            if (text) {
                $(id).setAttribute('aria-invalid', 'true');
            } else {
                $(id).removeAttribute('aria-invalid');
            }
        });
    }

    function setupFilter() {
        var k = bankKind[current];
        $('srFilter').hidden = !k;
        if (!k) {
            return;
        }
        var f = filters[k];
        $('srFiStatusLabel').textContent = k === 'q' ? 'สถานะข้อสอบ' : 'สถานะชุดสอบ';
        var sel = $('srFiStatus');
        sel.textContent = '';
        statusOptions[k].forEach(function (s) {
            var o = el('option', '', s[1]);
            o.value = s[0];
            sel.appendChild(o);
        });
        sel.value = f.status;
        var today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        $('srFiFrom').value = f.from;
        $('srFiTo').value = f.to;
        $('srFiFrom').max = f.to || today;
        $('srFiTo').min = f.from;
        $('srFiTo').max = today;
        $('srFiClear').hidden = !filterActive(k);
        $('srFiFrom').classList.toggle('is-set', !!f.from);
        $('srFiTo').classList.toggle('is-set', !!f.to);
        sel.classList.toggle('is-set', !!f.status);
        filterMsg('');
    }

    $('srFilter').addEventListener('change', function () {
        var k = bankKind[current];
        if (!k) {
            return;
        }
        var from = $('srFiFrom').value;
        var to = $('srFiTo').value;
        if (from && to && from > to) {
            filterMsg('วันที่เริ่มต้นต้องไม่หลังวันที่สิ้นสุด');
            return;
        }
        filters[k] = { from: from, to: to, status: $('srFiStatus').value };
        show(current);
    });
    $('srFilter').addEventListener('submit', function (e) { e.preventDefault(); });
    $('srFiClear').addEventListener('click', function () {
        var k = bankKind[current];
        filters[k] = { from: '', to: '', status: '' };
        show(current);
        $('srFiFrom').focus();
    });

    // ---------- สรุปคลังข้อสอบ ----------
    var renderSeq = 0;

    function loadBank() {
        var qs = bankQuery(bankKind[current]);
        return once('bank?' + qs, function () {
            return Api.get('/api/admin/dashboard/question-bank-summary' + (qs ? '?' + qs : '')).then(function (res) {
                return res.ok ? res.data || {} : { error: res.error };
            });
        }).then(function (d) {
            if (d.error) {
                delete cache['bank?' + qs];
            }
            return d;
        });
    }

    function withBank(box, fn) {
        var seq = renderSeq;
        loadBank().then(function (d) {
            if (seq !== renderSeq) {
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
            exportReady({
                file: 'duplicate-questions',
                head: ['กลุ่มข้อสอบที่ซ้ำ', 'ข้อที่เกินมา'],
                items: [{ text: '', rows: function () { return [[groups, extra]]; } }]
            });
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
            box.appendChild(summary([[filterActive('q') ? 'ข้อสอบตามตัวกรอง' : 'ข้อสอบทั้งหมด', num(total) + ' ข้อ'],['วิชาที่มีข้อสอบ', num(courses.length - none) + ' วิชา'], ['วิชาที่ยังไม่มีข้อสอบ', num(none) + ' วิชา']]));
            if (!courses.length) {
                box.appendChild(note('ยังไม่มีรายวิชา'));
                return;
            }
            var byCourse = {};
            chapters.forEach(function (ch) { (byCourse[ch.courses_id] = byCourse[ch.courses_id] || []).push(ch); });
            var conceptsBy = {};
            (d.by_main_concept || []).forEach(function (mc) { (conceptsBy[mc.courses_id] = conceptsBy[mc.courses_id] || []).push(mc); });
            var unplaced = function (c) {
                var inChapters = (byCourse[c.courses_id] || []).reduce(function (s2, ch) { return s2 + (Number(ch.question_count) || 0); }, 0);
                return Math.max(0, (Number(c.question_count) || 0) - inChapters);
            };
            function courseDetail(c) {
                return function () {
                    var wrap = el('div', 'sr-drill');
                    var chList = byCourse[c.courses_id] || [];
                    var mcList = conceptsBy[c.courses_id] || [];
                    wrap.appendChild(summary([['ข้อสอบในคลัง', num(c.question_count) + ' ข้อ'], ['บทเรียน', num(chList.length) + ' บท'],
                        ['แนวคิดหลัก', num(mcList.length) + ' หัวข้อ'], ['ยังไม่ระบุบท', num(unplaced(c)) + ' ข้อ']]));
                    var chs = chList.map(function (ch) { return [ch.chapter_title, ch.question_count]; });
                    if (unplaced(c)) {
                        chs.push(['ยังไม่ระบุบท', unplaced(c)]);
                    }
                    wrap.appendChild(bars('แยกตามบท', chs, 'ข้อ', 'วิชานี้ยังไม่มีบทเรียน'));
                    var mcs = mcList.slice().sort(function (a, b) { return b.question_count - a.question_count; })
                        .map(function (mc) { return [mc.main_concept_name, mc.question_count]; });
                    wrap.appendChild(bars('แยกตามแนวคิดหลัก', mcs, 'ข้อ', 'วิชานี้ยังไม่มีแนวคิดหลัก'));
                    wrap.appendChild(el('p', 'muted sr-drill__note', 'แสดงเฉพาะจำนวนข้อ ไม่แสดงเนื้อหาข้อสอบ'));
                    return wrap;
                };
            }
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
                    [['รหัสวิชา'], ['ชื่อวิชา'], ['จำนวนข้อสอบ', 'center'], ['บท', 'center'], ['แนวคิดหลัก', 'center']],
                    list.map(function (c) {
                        return {
                            label: c.course_code + ' ' + c.course_name,
                            sub: 'จำนวนข้อสอบในคลังของวิชานี้ แยกตามบทและแนวคิดหลัก',
                            cells: [el('span', 'cat-code', c.course_code), c.course_name, num(c.question_count),
                                num((byCourse[c.courses_id] || []).length), num((conceptsBy[c.courses_id] || []).length)],
                            detail: courseDetail(c)
                        };
                    })
                ));
            }
            draw('');
            searchFn = draw;
            $('srSearchWrap').hidden = false;
            exportReady({
                file: 'questions-by-course',
                unit: 'วิชา',
                head: ['รหัสวิชา', 'ชื่อวิชา', 'จำนวนข้อสอบ', 'จำนวนบท', 'จำนวนแนวคิดหลัก', 'ยังไม่ระบุบท'],
                headDetail: ['รหัสวิชา', 'ชื่อวิชา', 'แยกตาม', 'รายการ', 'จำนวนข้อสอบ'],
                detailHint: 'แยกตามบทและแนวคิดหลัก',
                pick: { label: 'รายวิชา', options: courses.map(function (c) { return [String(c.courses_id), c.course_code + ' ' + c.course_name]; }) },
                items: courses.map(function (c) {
                    return {
                        text: c.course_code + ' ' + c.course_name,
                        pick: String(c.courses_id),
                        rows: function (detail) {
                            var qc = Number(c.question_count) || 0;
                            if (!detail) {
                                return [[c.course_code, c.course_name, qc, (byCourse[c.courses_id] || []).length, (conceptsBy[c.courses_id] || []).length, unplaced(c)]];
                            }
                            var out = [[c.course_code, c.course_name, 'รวมทั้งวิชา', '', qc]];
                            (byCourse[c.courses_id] || []).forEach(function (ch) { out.push([c.course_code, c.course_name, 'บท', ch.chapter_title, Number(ch.question_count) || 0]); });
                            if (unplaced(c)) {
                                out.push([c.course_code, c.course_name, 'บท', 'ยังไม่ระบุบท', unplaced(c)]);
                            }
                            (conceptsBy[c.courses_id] || []).forEach(function (mc) { out.push([c.course_code, c.course_name, 'แนวคิดหลัก', mc.main_concept_name, Number(mc.question_count) || 0]); });
                            return out;
                        }
                    };
                })
            });
        });
    }

    // ---------- 5. ข้อสอบแยกตามแนวคิดหลัก ----------
    function reportQuestionsByConcept(box) {
        withBank(box, function (d) {
            var rows = (d.by_main_concept || []).slice().sort(function (a, b) {
                return b.question_count - a.question_count
                    || String(a.course_code).localeCompare(String(b.course_code))
                    || String(a.main_concept_name).localeCompare(String(b.main_concept_name), 'th');
            });
            var total = rows.reduce(function (s, c) { return s + (Number(c.question_count) || 0); }, 0);
            var none = rows.filter(function (c) { return !Number(c.question_count); }).length;
            $('srSub').textContent = 'แนวคิดหลักทั้งหมด ' + num(rows.length) + ' แนวคิด · รวม ' + num(total) + ' ข้อ';
            box.appendChild(summary([
                ['แนวคิดหลักทั้งหมด', num(rows.length) + ' แนวคิด'],
                ['แนวคิดที่มีข้อสอบ', num(rows.length - none) + ' แนวคิด'],
                ['แนวคิดที่ยังไม่มีข้อสอบ', num(none) + ' แนวคิด']
            ]));
            if (!rows.length) {
                box.appendChild(note('ยังไม่มีข้อมูลแนวคิดหลัก'));
                return;
            }
            var holder = el('div');
            box.appendChild(holder);
            function draw(q) {
                holder.textContent = '';
                var list = rows.filter(function (c) {
                    return !q || (c.course_code + ' ' + c.main_concept_name).toLowerCase().indexOf(q) !== -1;
                });
                if (!list.length) {
                    holder.appendChild(note('ไม่พบแนวคิดหลักตามคำค้น'));
                    return;
                }
                holder.appendChild(table(
                    [['รหัสวิชา'], ['แนวคิดหลัก'], ['จำนวนข้อสอบ', 'center']],
                    list.map(function (c) {
                        return [el('span', 'cat-code', c.course_code), c.main_concept_name, num(c.question_count)];
                    })
                ));
            }
            draw('');
            searchFn = draw;
            $('srSearchWrap').hidden = false;
            var codes = [];
            rows.forEach(function (c) {
                if (codes.indexOf(c.course_code) === -1) {
                    codes.push(c.course_code);
                }
            });
            exportReady({
                file: 'questions-by-main-concept',
                unit: 'แนวคิด',
                head: ['รหัสวิชา', 'แนวคิดหลัก', 'จำนวนข้อสอบ'],
                pick: { label: 'รายวิชา', options: codes.sort().map(function (k) { return [k, k]; }) },
                items: rows.map(function (c) {
                    return { text: c.course_code + ' ' + c.main_concept_name, pick: c.course_code, rows: function () { return [[c.course_code, c.main_concept_name, Number(c.question_count) || 0]]; } };
                })
            });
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
                box.appendChild(filterActive(bankKind[current]) ? note('ไม่พบข้อมูลตามตัวกรอง', 'ลองขยายช่วงวันที่หรือเลือกทุกสถานะ') : note('ยังไม่มีข้อมูล'));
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
            exportReady({
                file: file,
                unit: 'คน',
                head: ['ชื่อ', 'อีเมล', 'จำนวน (' + unit + ')'],
                items: rows.map(function (u) {
                    return { text: u.display_name + ' ' + u.email, rows: function () { return [[u.display_name, u.email, Number(u[key]) || 0]]; } };
                })
            });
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
        renderSeq++;
        exporter = null;
        lastQuery = '';
        closedGroups = {};
        searchFn = null;
        $('srExportBtn').hidden = true;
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
        setupFilter();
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
