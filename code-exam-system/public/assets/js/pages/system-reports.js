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
    var roleLooks = { admin: ['violet', 'shield'], academic_staff: ['amber', 'clip'], teacher: ['green', 'user'], student: ['blue', 'users'] };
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

    var rateHint = 'สีเขียว ≥ 80% · สีเหลือง 60–79% · สีแดง < 60%';

    function table(head, rows, title, hint) {
        var box = el('div', 'sr-paged' + (title ? ' sr-paged--titled' : ''));
        if (title) {
            box.appendChild(blockHead(title, hint, rows.length));
        }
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
            td.dataset.label = head[i][0] || '';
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

    // ---------- รายละเอียดแบบเจาะลึกและกางแถว ----------
    var drill = null;

    function skipClick(e, btn) {
        var b = e.target.closest('button');
        return e.target.closest('a') || (b && b !== btn);
    }

    function detailRow(row, r, list) {
        row.classList.add('sr-row--more');
        var td = el('td', 'sr-col-more');
        var btn = el('button', 'sr-more');
        btn.type = 'button';
        td.appendChild(btn);
        row.appendChild(td);
        if (r.inline) {
            var sub = null;
            btn.classList.add('sr-more--toggle');
            btn.setAttribute('aria-expanded', 'false');
            btn.setAttribute('aria-label', 'แสดงรายละเอียด ' + r.label);
            btn.insertAdjacentHTML('beforeend', chevron);
            row.addEventListener('click', function (e) {
                if (skipClick(e, btn)) {
                    return;
                }
                var open = btn.getAttribute('aria-expanded') !== 'true';
                btn.setAttribute('aria-expanded', String(open));
                row.classList.toggle('is-open', open);
                if (open) {
                    sub = el('tr', 'sr-sub');
                    var c = el('td');
                    c.colSpan = row.children.length;
                    var inner = el('div', 'sr-sub__box');
                    if (r.sub) {
                        inner.appendChild(el('p', 'sr-sub__title', r.sub));
                    }
                    inner.appendChild(r.detail());
                    c.appendChild(inner);
                    sub.appendChild(c);
                    row.parentNode.insertBefore(sub, row.nextSibling);
                } else if (sub) {
                    sub.remove();
                    sub = null;
                }
            });
            return;
        }
        btn.setAttribute('aria-label', 'ดูรายละเอียด ' + r.label);
        btn.appendChild(el('span', '', 'รายละเอียด'));
        btn.insertAdjacentHTML('beforeend', chevron);
        row.addEventListener('click', function (e) {
            if (skipClick(e, btn)) {
                return;
            }
            openDrill(list, list.indexOf(r), r.label);
        });
    }

    function openDrill(list, at, label) {
        var box = $('srContent');
        if (!drill) {
            drill = {
                main: box.firstElementChild,
                search: !$('srSearchWrap').hidden,
                filter: !$('srFilter').hidden,
                term: !$('srTermFilter').hidden,
                back: label
            };
            drill.main.hidden = true;
            drill.view = el('div', 'sr-content sr-dv');
            box.appendChild(drill.view);
            $('srSearchWrap').hidden = true;
            $('srFilter').hidden = true;
            $('srTermFilter').hidden = true;
            $('srTermLink').hidden = true;
            history.pushState({ srDrill: current }, '', window.location.hash || '#' + current);
        }
        drill.list = list;
        drill.at = Math.max(0, at);
        renderDrill();
    }

    function stepBtn(text, label, to) {
        var b = el('button', 'btn btn--ghost btn--sm', text);
        b.type = 'button';
        b.setAttribute('aria-label', label);
        b.disabled = to < 0 || to >= drill.list.length;
        b.addEventListener('click', function () {
            drill.at = to;
            renderDrill();
        });
        return b;
    }

    function renderDrill() {
        var r = drill.list[drill.at];
        var v = drill.view;
        drill.back = r.label;
        v.textContent = '';
        var top = el('div', 'sr-dv__top');
        var nav = el('nav', 'sr-crumb');
        nav.setAttribute('aria-label', 'ตำแหน่งในรายงาน');
        var back = el('button', 'sr-crumb__back');
        back.type = 'button';
        back.insertAdjacentHTML('beforeend', '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>');
        back.appendChild(el('span', '', 'กลับไปรายการทั้งหมด'));
        back.addEventListener('click', leaveDrill);
        nav.appendChild(back);
        top.appendChild(nav);
        if (drill.list.length > 1) {
            var step = el('div', 'sr-dv__step');
            step.appendChild(stepBtn('‹ ก่อนหน้า', 'รายการก่อนหน้า', drill.at - 1));
            step.appendChild(el('span', 'muted', num(drill.at + 1) + ' / ' + num(drill.list.length)));
            step.appendChild(stepBtn('ถัดไป ›', 'รายการถัดไป', drill.at + 1));
            top.appendChild(step);
        }
        v.appendChild(top);
        var head = el('div', 'sr-dv__head');
        var h = el('h3', 'sr-dv__title', r.label);
        h.tabIndex = -1;
        head.appendChild(h);
        if (r.sub) {
            head.appendChild(el('p', 'muted', r.sub));
        }
        v.appendChild(head);
        v.appendChild(r.detail());
        if ($('srHeading').getBoundingClientRect().top < 0) {
            $('srHeading').scrollIntoView({ block: 'start' });
        }
        h.focus({ preventScroll: true });
    }

    function closeDrill() {
        if (!drill) {
            return;
        }
        var d = drill;
        drill = null;
        d.view.remove();
        d.main.hidden = false;
        $('srSearchWrap').hidden = !d.search;
        $('srFilter').hidden = !d.filter;
        $('srTermFilter').hidden = !d.term;
        $('srTermLink').hidden = !d.term;
        var again = Array.prototype.filter.call(d.main.querySelectorAll('.sr-more'), function (b) { return b.getAttribute('aria-label') === 'ดูรายละเอียด ' + d.back; })[0];
        if (again) {
            again.focus({ preventScroll: true });
            again.closest('tr').scrollIntoView({ block: 'center' });
        }
    }

    function leaveDrill() {
        if (history.state && history.state.srDrill) {
            history.back();
        } else {
            closeDrill();
        }
    }

    window.addEventListener('popstate', function () {
        if (drill && !(history.state && history.state.srDrill)) {
            closeDrill();
        }
    });

    function icon(name, className) {
        var box = el('span', className);
        box.setAttribute('aria-hidden', 'true');
        box.appendChild($('srIcons').content.querySelector('[data-icon="' + name + '"]').firstElementChild.cloneNode(true));
        return box;
    }

    function rateTone(v) {
        return v === null ? 'none' : v >= 80 ? 'good' : v >= 60 ? 'mid' : 'low';
    }

    function blockHead(title, hint, count) {
        var head = el('div', 'sr-block__head');
        var text = el('div', 'sr-block__text');
        text.appendChild(el('h3', '', title));
        if (hint) {
            text.appendChild(el('p', '', hint));
        }
        head.appendChild(text);
        if (count !== undefined) {
            head.appendChild(el('span', 'sr-group__count', num(count) + ' รายการ'));
        }
        return head;
    }

    function bars(title, items, unit, emptyText) {
        var percent = unit === '%';
        var box = el('section', 'sr-bars');
        box.appendChild(blockHead(title, percent && items.length ? rateHint : ''));
        if (!items.length) {
            box.appendChild(el('p', 'muted sr-bars__empty', emptyText));
            return box;
        }
        var max = percent ? 100 : items.reduce(function (m, it) { return Math.max(m, Number(it[1]) || 0); }, 0) || 1;
        var list = el('ul', 'sr-bars__list');
        items.forEach(function (it) {
            var li = el('li', Number(it[1]) ? '' : 'is-zero');
            var top = el('div', 'sr-bars__top');
            top.appendChild(el('span', 'sr-bars__label', it[0]));
            top.appendChild(el('b', '', percent ? pctText(it[1]) : num(it[1]) + ' ' + unit));
            li.appendChild(top);
            var bar = el('span', 'sr-bars__bar' + (percent ? ' sr-bars__bar--' + rateTone(it[1]) : ''));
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

    function countBar(value, max) {
        var box = el('div', 'sr-count');
        box.appendChild(el('b', '', num(value)));
        var bar = el('span', 'sr-count__bar');
        bar.setAttribute('aria-hidden', 'true');
        var fill = el('span');
        fill.style.width = Math.round((Number(value) || 0) / (max || 1) * 100) + '%';
        bar.appendChild(fill);
        box.appendChild(bar);
        return box;
    }

    function person(name, sub) {
        var box = el('div', 'sr-person');
        box.appendChild(el('b', '', name || '—'));
        if (sub) {
            box.appendChild(el('small', '', sub));
        }
        return box;
    }

    function maxOf(list, fn) {
        return list.reduce(function (m, x) { return Math.max(m, Number(fn(x)) || 0); }, 0);
    }

    function note(title, text, tone) {
        var alert = tone === 'warn' || tone === 'danger';
        var box = el('div', (alert ? 'sr-alert sr-alert--' : 'empty sr-note sr-note--') + (tone || 'plain'));
        box.appendChild(icon(alert ? 'bell' : tone === 'good' ? 'check' : 'search', 'sr-note__icon'));
        var body = el('div');
        body.appendChild(el('b', '', title));
        if (text) {
            body.appendChild(el('span', '', text));
        }
        box.appendChild(body);
        return box;
    }

    function sumTone(label, value) {
        if (/ผ่าน \/ ไม่ผ่าน/.test(label) || /^0(\D|$)/.test(String(value)) || value === '—') {
            return '';
        }
        if (/ไม่ผ่าน|ไม่สำเร็จ|ขาดสอบ/.test(label)) {
            return 'red';
        }
        if (/รอตรวจ|ยังไม่|ซ้ำ|เกินมา|พัก/.test(label)) {
            return 'amber';
        }
        return /อัตราผ่าน|กำลังศึกษา|สำเร็จการศึกษา|ไม่มีคนขาด/.test(label) ? 'green' : '';
    }

    function sumIcon(label) {
        return [[/^(นิสิต|อาจารย์|เจ้าหน้าที่|ผู้)|ไม่ผ่าน(ทั้ง|มาก)/, 'users'], [/อัตรา|สัดส่วน|เฉลี่ย|จาก/, 'chart'], [/รอตรวจ/, 'bell'], [/ล่าสุด$/, 'calendar'], [/ส่งออก(ทั้ง|คำ)|30 วัน/, 'download'], [/เข้าสู่ระบบ|ไม่สำเร็จ/, 'lock'],
            [/ข้อสอบ.*ซ้ำ|เกินมา/, 'layers'], [/วิชา/, 'book'], [/ชุด/, 'clip'], [/ข้อสอบ|ระบุบท/, 'file'], [/แนวคิด|กลุ่ม|บทเรียน|เลื่อนชั้น/, 'layers'], [/ผ่าน|จบ|สำเร็จ/, 'check']]
            .filter(function (r) { return r[0].test(label); }).map(function (r) { return r[1]; })[0] || 'users';
    }

    var plainTones = ['blue', 'violet', 'teal', 'pink'];

    function summary(items) {
        var dl = el('dl', 'sr-sum');
        var plain = 0;
        dl.dataset.count = items.length;
        items.forEach(function (it) {
            var d = el('div');
            d.dataset.tone = it[2] || sumTone(it[0], it[1]) || plainTones[plain++ % plainTones.length];
            d.appendChild(el('dt', '', it[0]));
            var dd = el('dd', '');
            dd.appendChild(icon(it[3] || sumIcon(it[0]), 'sr-sum__icon'));
            dd.appendChild(document.createTextNode(it[1]));
            d.appendChild(dd);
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
        if (resultKeys[current]) {
            parts.unshift(termState.id ? termState.label : 'ทุกภาคการศึกษา');
        }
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
        var dr = drill && drill.list[drill.at];
        if (dr && dr.pick !== undefined && exporter.pick) {
            f.elements.scope.value = 'pick';
            list.querySelectorAll('input').forEach(function (c) { c.checked = c.value === String(dr.pick); });
        }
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
        var top = [];
        if (o.meta) {
            var cond = conditions(o);
            top = [[$('srTitle').textContent], [$('srSub').textContent], cond.length ? ['เงื่อนไข', cond.join(' · ')] : null,
                ['ออกรายงานเมื่อ', stamp()], root.dataset.userName ? ['ผู้ออกรายงาน', root.dataset.userName] : null, []].filter(Boolean);
        }
        var csv = '﻿' + top.concat([headRow], rows).map(function (r) { return r.map(Api.csvCell).join(','); }).join('\r\n');
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        a.download = exporter.file + '-' + Api.localDay() + '.csv';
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
            var copy = sum.cloneNode(true);
            copy.querySelectorAll('.sr-sum__icon').forEach(function (n) { n.remove(); });
            paper.appendChild(copy);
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
        document.title = title + ' ' + Api.localDay();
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
            box.appendChild(note('บัญชีนี้ไม่มีสิทธิ์ดูรายชื่อผู้ใช้', 'ต้องมีสิทธิ์ดูหรือจัดการผู้ใช้'));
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
            var lookOf = function (k) { return roleLooks[k] || ['gray', 'user']; };
            var active = r.users.filter(function (u) { return u.active; }).length;
            $('srSub').textContent = 'ผู้ใช้ทั้งหมด ' + num(r.users.length) + ' คน · ใช้งานอยู่ ' + num(active) + ' · ระงับ ' + num(r.users.length - active);
            box.appendChild(summary(keys.map(function (k) { return [label(k), num(byRole[k].length) + ' คน'].concat(lookOf(k)); })));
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
                    var coded = byRole[k].some(function (u) { return u.student_code; });
                    holder.appendChild(group(label(k), list.length, table(
                        [['ชื่อและอีเมล']].concat(coded ? [['รหัสนิสิต', 'nowrap']] : [], [['สถานะ', 'sr-col-status']]),
                        list.map(function (u) {
                            return [person(u.display_name, u.email)].concat(coded ? [u.student_code] : [], el('span', 'badge ex-status--' + (u.active ? 'published' : 'archived'), u.active ? 'ใช้งาน' : 'ระงับ'));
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
            box.appendChild(summary([['รายวิชาทั้งหมด', num(r.courses.length) + ' วิชา'], ['กลุ่มวิชา', num(r.groups.length) + ' กลุ่ม'], ['กลุ่มที่ยังไม่มีวิชา', num(emptyGroups) + ' กลุ่ม']]));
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
                        [['รหัสวิชา', 'sr-col-code'], ['ชื่อวิชา'], ['ผู้สร้าง', 'nowrap']],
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
                            pick: String(x.course.id_courses),
                            detail: function () { return conceptDetail(x); }
                        };
                    }), 'แนวคิดของแต่ละวิชา', 'กดแถวเพื่อดูชื่อแนวคิดหลักและแนวคิดย่อย'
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
            a.appendChild(icon(l[3], 'sr-link__icon'));
            var text = el('span', 'sr-link__text');
            text.appendChild(el('b', '', l[0]));
            text.appendChild(el('small', '', l[1]));
            a.appendChild(text);
            a.appendChild(icon('arrow', 'sr-link__go'));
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
        var today = Api.localDay();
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
                ? note('พบข้อสอบที่โจทย์ซ้ำกัน', 'อาจารย์ผู้รับผิดชอบรายวิชาตรวจและลบข้อที่ซ้ำได้ที่คลังข้อสอบ', 'warn')
                : note('ไม่พบข้อสอบที่ซ้ำกัน', '', 'good'));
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
                            cells: [el('span', 'cat-code', c.course_code), c.course_name, countBar(c.question_count, maxOf(courses, function (x) { return x.question_count; })),
                                num((byCourse[c.courses_id] || []).length), num((conceptsBy[c.courses_id] || []).length)],
                            pick: String(c.courses_id),
                            detail: courseDetail(c)
                        };
                    }), 'จำนวนข้อสอบแต่ละวิชา', 'เรียงจากมากไปน้อย · กดแถวเพื่อดูแยกตามบทและแนวคิดหลัก'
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
            var holder = el('div', 'sr-stack');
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
                        return [el('span', 'cat-code', c.course_code), c.main_concept_name, countBar(c.question_count, maxOf(rows, function (x) { return x.question_count; }))];
                    }), 'จำนวนข้อสอบแต่ละแนวคิด', 'เรียงจากมากไปน้อย'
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
            box.appendChild(summary([[unit === 'ชุด' ? 'ชุดสอบที่ออก' : 'ข้อสอบที่ออก', num(total) + ' ' + unit], ['อาจารย์ผู้ออก', num(rows.length) + ' คน'], ['เฉลี่ยต่อคน', num(Math.round(total / rows.length * 10) / 10) + ' ' + unit]]));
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
                    [['ชื่อและอีเมล'], ['จำนวน (' + unit + ')', 'center']],
                    list.map(function (u) { return [person(u.display_name, u.email), countBar(u[key], maxOf(rows, function (x) { return x[key]; }))]; }),
                    unit === 'ชุด' ? 'จำนวนชุดสอบของแต่ละคน' : 'จำนวนข้อสอบของแต่ละคน', 'เรียงจากมากไปน้อย'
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

    // ---------- ผลการสอบ: ภาคการศึกษาและข้อมูล ----------
    var resultKeys = { 'r-course': true, 'r-program': true, 'r-year': true, 'r-absent': true, 'o-term': true, 'g-offerings': true };
    var termState = { id: null, label: 'ทุกภาคการศึกษา', ready: null };
    var examStatusLabels = { published: 'เปิดสอบ', closed: 'ปิดแล้ว', ended: 'หมดเวลาสอบ', draft: 'ฉบับร่าง', archived: 'เก็บถาวร' };

    function examStatus(e) {
        var close = e.close_at ? new Date(String(e.close_at).replace(' ', 'T')) : null;
        return e.status === 'published' && close && new Date() > close ? 'ended' : e.status;
    }

    function examOver(e) {
        return ['closed', 'archived', 'ended'].indexOf(examStatus(e)) !== -1;
    }

    function loadTerms() {
        if (!termState.ready) {
            termState.ready = Api.get('/academic-terms').then(function (res) {
                var terms = res.ok ? res.data.academic_terms || res.data.terms || [] : [];
                terms = terms.slice().sort(function (a, b) {
                    return (Number(b.academic_year) - Number(a.academic_year)) || (Number(b.term_no) - Number(a.term_no));
                });
                var sel = $('srTerm');
                terms.forEach(function (t) {
                    var o = el('option', '', 'ภาค ' + t.term_no + '/' + t.academic_year + (t.status === 'active' ? ' (ปัจจุบัน)' : ''));
                    o.value = t.id_academic_terms;
                    sel.appendChild(o);
                });
                var active = terms.filter(function (t) { return t.status === 'active'; })[0];
                if (termState.id === null) {
                    termState.id = active ? String(active.id_academic_terms) : '';
                }
                sel.value = termState.id;
                termState.label = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].textContent : 'ทุกภาคการศึกษา';
            });
        }
        return termState.ready;
    }

    $('srTerm').addEventListener('change', function () {
        termState.id = this.value;
        termState.label = this.options[this.selectedIndex].textContent;
        show(current);
    });
    $('srTermFilter').addEventListener('submit', function (e) { e.preventDefault(); });

    function withResults(box, fn) {
        var seq = renderSeq;
        loadTerms().then(function () {
            var id = termState.id || '';
            return once('exsum?' + id, function () {
                return Api.get('/api/admin/reports/exam-summary' + (id ? '?academic_terms_id=' + encodeURIComponent(id) : '')).then(function (res) {
                    return res.ok ? { exams: res.data.exams || [] } : { error: res.error };
                });
            }).then(function (d) {
                if (d.error) {
                    delete cache['exsum?' + id];
                }
                return d;
            });
        }).then(function (d) {
            if (seq !== renderSeq) {
                return;
            }
            if (d.error) {
                box.appendChild(note('โหลดผลการสอบไม่สำเร็จ', d.error.message, 'danger'));
                return;
            }
            var exams = d.exams.filter(function (e) { return e.status !== 'draft' && Number(e.eligible_count) > 0; });
            if (!exams.length) {
                box.appendChild(note('ยังไม่มีผลการสอบใน' + (termState.id ? termState.label : 'ระบบ'), 'นับเฉพาะชุดสอบที่เผยแพร่หรือปิดแล้ว และมีนิสิตมีสิทธิ์สอบ'));
                return;
            }
            fn(exams);
        });
    }

    function pct(a, b) {
        return b ? Math.round(a * 1000 / b) / 10 : null;
    }

    function pctText(v) {
        return v === null ? '—' : v.toLocaleString('th-TH', { maximumFractionDigits: 1 }) + '%';
    }

    function tally(list) {
        var t = { exams: list.length, eligible: 0, submitted: 0, doing: 0, notyet: 0, absent: 0, passed: 0, failed: 0 };
        list.forEach(function (e) {
            t.eligible += Number(e.eligible_count) || 0;
            t.submitted += Number(e.submitted_count) || 0;
            t.doing += Number(e.in_progress_count) || 0;
            t.notyet += Number(e.not_started_count) || 0;
            t.absent += Number(e.absent_count) || 0;
            t.passed += Number(e.passed_count) || 0;
            t.failed += Number(e.failed_count) || 0;
        });
        t.pending = Math.max(0, t.submitted - t.passed - t.failed);
        t.rate = pct(t.passed, t.passed + t.failed);
        return t;
    }

    function rateBadge(v) {
        return el('span', 'sr-rate sr-rate--' + rateTone(v), pctText(v));
    }

    function groupBy(list, keyFn) {
        var map = {};
        var order = [];
        list.forEach(function (e) {
            var k = keyFn(e);
            if (!map[k]) {
                map[k] = [];
                order.push(k);
            }
            map[k].push(e);
        });
        return order.map(function (k) { return { key: k, exams: map[k], t: tally(map[k]) }; });
    }

    function resultNotes() {
        return defBox([
            'อัตราผ่าน = ผ่าน ÷ (ผ่าน + ไม่ผ่าน) นับเฉพาะคนที่ตรวจครบแล้ว ใช้เกณฑ์ผ่านของแต่ละรายวิชา',
            'รอตรวจ = ส่งแล้วแต่ยังมีข้อเขียนที่อาจารย์ยังไม่ได้ให้คะแนน จึงยังไม่นับผ่านหรือไม่ผ่าน',
            'ขาดสอบ = มีสิทธิ์สอบแต่ไม่ได้ส่งจนหมดเวลา · ยังไม่ได้สอบ = ชุดสอบยังไม่หมดเวลา ยังเข้าสอบได้',
            'นับเฉพาะชุดสอบที่เผยแพร่หรือปิดแล้ว · คะแนนเป็นคะแนนดิบของแต่ละชุดสอบ · ไม่มีคำตอบหรือเนื้อหาข้อสอบ'
        ]);
    }

    function examCards(list) {
        var ul = el('ul', 'sr-ex');
        list.forEach(function (e) {
            var t = tally([e]);
            var li = el('li', 'sr-ex__item');
            var top = el('div', 'sr-ex__top');
            top.appendChild(el('b', 'sr-ex__title', e.title));
            top.appendChild(t.rate === null ? el('span', 'sr-rate sr-rate--none', 'ยังไม่มีผล') : rateBadge(t.rate));
            li.appendChild(top);
            li.appendChild(el('small', 'sr-ex__meta', [examStatusLabels[examStatus(e)] || e.status, 'เกณฑ์ผ่าน ' + num(e.pass_percent) + '%', e.mean_score === null ? 'ยังไม่มีคะแนน' : 'เฉลี่ย ' + num(e.mean_score) + ' (ต่ำสุด ' + num(e.min_score) + ' · สูงสุด ' + num(e.max_score) + ')'].join(' · ')));
            stackBar(li, t);
            ul.appendChild(li);
        });
        return ul;
    }

    function stackBar(li, t, unit) {
        var bar = el('div', 'sr-ex__bar');
        bar.setAttribute('aria-hidden', 'true');
        [['pass', t.passed], ['fail', t.failed], ['wait', t.pending], ['doing', t.doing], ['notyet', t.notyet], ['absent', t.absent]].forEach(function (p) {
            if (p[1] && t.eligible) {
                var seg = el('span', 'sr-ex__seg sr-ex__seg--' + p[0]);
                seg.style.width = (p[1] / t.eligible * 100) + '%';
                bar.appendChild(seg);
            }
        });
        li.appendChild(bar);
        var legend = el('ul', 'sr-ex__legend');
        [['pass', 'ผ่าน', t.passed], ['fail', 'ไม่ผ่าน', t.failed], ['wait', 'รอตรวจ', t.pending], ['doing', 'กำลังทำ', t.doing], ['notyet', 'ยังไม่ได้สอบ', t.notyet], ['absent', 'ขาดสอบ', t.absent]].filter(function (p) {
            return p[2] || (p[0] !== 'doing' && p[0] !== 'notyet');
        }).forEach(function (p) {
            var item = el('li');
            item.appendChild(el('i', 'sr-ex__dot sr-ex__dot--' + p[0]));
            item.appendChild(document.createTextNode(p[1] + ' ' + num(p[2])));
            legend.appendChild(item);
        });
        legend.appendChild(el('li', 'sr-ex__of', 'จากผู้มีสิทธิ์ ' + num(t.eligible) + ' ' + (unit || 'คน')));
        li.appendChild(legend);
    }

    function examExportRow(e, lead) {
        var t = tally([e]);
        return lead.concat([e.title, examStatusLabels[examStatus(e)] || e.status, t.eligible, t.submitted, t.doing, t.notyet, t.absent, t.passed, t.failed, t.pending, t.rate === null ? '' : t.rate, e.pass_percent, e.mean_score === null ? '' : e.mean_score, e.min_score === null ? '' : e.min_score, e.max_score === null ? '' : e.max_score]);
    }

    var examExportHead = ['ชุดสอบ', 'สถานะ', 'มีสิทธิ์', 'ส่งแล้ว', 'กำลังทำ', 'ยังไม่ได้สอบ', 'ขาดสอบ', 'ผ่าน', 'ไม่ผ่าน', 'รอตรวจ', 'อัตราผ่าน (%)', 'เกณฑ์ผ่าน (%)', 'คะแนนเฉลี่ย', 'ต่ำสุด', 'สูงสุด'];

    function overall(t, extra) {
        return summary([
            ['อัตราผ่านรวม', pctText(t.rate)],
            ['ผ่าน / ไม่ผ่าน (คน-ชุด)', num(t.passed) + ' / ' + num(t.failed)],
            ['ส่งแล้ว ' + num(t.submitted) + ' จาก ' + num(t.eligible), pctText(pct(t.submitted, t.eligible))],
            extra || ['รอตรวจ', num(t.pending) + ' คน-ชุด']
        ]);
    }

    function subTerm(text) {
        $('srSub').textContent = (termState.id ? termState.label : 'ทุกภาคการศึกษา') + ' · ' + text;
    }

    // ---------- ผลการสอบ: แยกตามรายวิชา / หลักสูตร ----------
    function reportResultsBy(box, mode) {
        withResults(box, function (exams) {
            var isCourse = mode === 'course';
            var groups = groupBy(exams, function (e) { return isCourse ? e.course_code + '|' + e.course_name : e.program_name || 'ไม่ระบุหลักสูตร'; });
            groups.sort(function (a, b) { return (a.t.rate === null) - (b.t.rate === null) || (a.t.rate || 0) - (b.t.rate || 0) || a.key.localeCompare(b.key, 'th'); });
            var all = tally(exams);
            subTerm(num(exams.length) + ' ชุดสอบ · ' + num(groups.length) + (isCourse ? ' รายวิชา' : ' หลักสูตร'));
            box.appendChild(overall(all));
            var low = groups.filter(function (g) { return g.t.rate !== null && g.t.rate < 60; });
            if (low.length) {
                box.appendChild(note((isCourse ? 'รายวิชา' : 'หลักสูตร') + 'ที่อัตราผ่านต่ำกว่า 60% · ' + num(low.length) + ' รายการ', low.slice(0, 3).map(function (g) { return g.key.split('|')[0]; }).join(', ') + (low.length > 3 ? ' และอื่น ๆ' : ''), 'warn'));
            }
            box.appendChild(bars('อัตราผ่าน' + (isCourse ? 'รายวิชา' : 'หลักสูตร') + ' (เรียงจากน้อยไปมาก)', groups.filter(function (g) { return g.t.rate !== null; }).slice(0, 8).map(function (g) {
                return [isCourse ? g.key.replace('|', ' ') : g.key, g.t.rate];
            }), '%', 'ยังไม่มีผลที่ตรวจครบ'));
            var holder = el('div', 'sr-stack');
            box.appendChild(holder);
            function draw(q) {
                holder.textContent = '';
                var list = groups.filter(function (g) { return !q || g.key.toLowerCase().indexOf(q) !== -1 || g.exams.some(function (e) { return String(e.title).toLowerCase().indexOf(q) !== -1; }); });
                if (!list.length) {
                    holder.appendChild(note('ไม่พบตามคำค้น'));
                    return;
                }
                var head = (isCourse ? [['รหัสวิชา'], ['ชื่อวิชา']] : [['หลักสูตร']]).concat([['ชุด', 'center nowrap'], ['ส่ง/สิทธิ์', 'center nowrap'], ['ผ่าน', 'center nowrap'], ['ไม่ผ่าน', 'center nowrap'], ['รอตรวจ', 'center nowrap'], ['อัตราผ่าน', 'center nowrap']]);
                holder.appendChild(table(head, list.map(function (g) {
                    var parts = g.key.split('|');
                    var lead = isCourse ? [el('span', 'cat-code', parts[0]), parts[1]] : [g.key];
                    return {
                        label: isCourse ? parts[0] + ' ' + parts[1] : g.key,
                        sub: 'ผลการสอบรายชุดสอบ · ' + (termState.id ? termState.label : 'ทุกภาคการศึกษา'),
                        cells: lead.concat([num(g.t.exams), num(g.t.submitted) + '/' + num(g.t.eligible), num(g.t.passed), num(g.t.failed), num(g.t.pending), rateBadge(g.t.rate)]),
                        pick: g.key,
                        detail: function () {
                            var d = el('div', 'sr-stack');
                            d.appendChild(overall(g.t, ['ชุดสอบ', num(g.t.exams) + ' ชุด']));
                            if (!isCourse) {
                                var byC = groupBy(g.exams, function (e) { return e.course_code + ' ' + e.course_name; });
                                d.appendChild(bars('อัตราผ่านรายวิชาในหลักสูตร', byC.filter(function (c) { return c.t.rate !== null; }).map(function (c) { return [c.key, c.t.rate]; }), '%', 'ยังไม่มีผลที่ตรวจครบ'));
                            }
                            d.appendChild(examCards(g.exams));
                            return d;
                        }
                    };
                }), isCourse ? 'ผลสอบแต่ละรายวิชา' : 'ผลสอบแต่ละหลักสูตร', 'กดแถวเพื่อดูผลรายชุดสอบ'));
            }
            draw('');
            searchFn = draw;
            $('srSearchWrap').hidden = false;
            box.appendChild(resultNotes());
            var lead = isCourse ? ['รหัสวิชา', 'ชื่อวิชา'] : ['หลักสูตร'];
            exportReady({
                file: isCourse ? 'results-by-course' : 'results-by-program',
                unit: isCourse ? 'วิชา' : 'หลักสูตร',
                head: lead.concat(['จำนวนชุดสอบ', 'มีสิทธิ์', 'ส่งแล้ว', 'กำลังทำ', 'ยังไม่ได้สอบ', 'ขาดสอบ', 'ผ่าน', 'ไม่ผ่าน', 'รอตรวจ', 'อัตราผ่าน (%)']),
                headDetail: lead.concat(examExportHead),
                pick: { label: isCourse ? 'รายวิชา' : 'หลักสูตร', options: groups.map(function (g) { return [g.key, isCourse ? g.key.replace('|', ' ') : g.key]; }) },
                items: groups.map(function (g) {
                    var l = isCourse ? g.key.split('|') : [g.key];
                    return {
                        text: g.key + ' ' + g.exams.map(function (e) { return e.title; }).join(' '),
                        pick: g.key,
                        rows: function (detail) {
                            if (detail) {
                                return g.exams.map(function (e) { return examExportRow(e, l); });
                            }
                            return [l.concat([g.t.exams, g.t.eligible, g.t.submitted, g.t.doing, g.t.notyet, g.t.absent, g.t.passed, g.t.failed, g.t.pending, g.t.rate === null ? '' : g.t.rate])];
                        }
                    };
                })
            });
        });
    }

    // ---------- ผลการสอบ: ไม่ผ่านแยกตามชั้นปี ----------
    function yearLabel(y) {
        return y === '0' ? 'ไม่ระบุชั้นปี' : 'ชั้นปี ' + y;
    }

    function reportFailByYear(box) {
        withResults(box, function (exams) {
            var years = {};
            var totalFail = 0;
            exams.forEach(function (e) {
                var f = e.failed_by_year_level || {};
                Object.keys(f).forEach(function (y) {
                    years[y] = (years[y] || 0) + (Number(f[y]) || 0);
                    totalFail += Number(f[y]) || 0;
                });
            });
            var yearKeys = Object.keys(years).sort(function (a, b) { return (a === '0') - (b === '0') || Number(a) - Number(b); });
            var all = tally(exams);
            subTerm('ไม่ผ่าน ' + num(totalFail) + ' คน-ชุด จาก ' + num(exams.length) + ' ชุดสอบ');
            var worst = yearKeys.filter(function (y) { return y !== '0'; }).sort(function (a, b) { return years[b] - years[a]; })[0];
            box.appendChild(summary([
                ['ผลไม่ผ่านทั้งหมด', num(totalFail) + ' คน-ชุด'],
                ['สัดส่วนของผลที่ตรวจครบ', pctText(pct(all.failed, all.passed + all.failed))],
                ['ชั้นปีที่ไม่ผ่านมากที่สุด', worst ? yearLabel(worst) + ' · ' + num(years[worst]) : '—'],
                ['ชุดสอบที่มีผู้ไม่ผ่าน', num(exams.filter(function (e) { return Number(e.failed_count) > 0; }).length) + ' ชุด']
            ]));
            if (!totalFail) {
                box.appendChild(note('ไม่มีผลที่ไม่ผ่านเกณฑ์', 'นับเฉพาะผลที่ตรวจครบแล้ว'));
                box.appendChild(resultNotes());
                return;
            }
            box.appendChild(bars('ผลไม่ผ่านแยกตามชั้นปี', yearKeys.map(function (y) { return [yearLabel(y), years[y]]; }), 'คน-ชุด', ''));
            var courses = groupBy(exams.filter(function (e) { return Number(e.failed_count) > 0; }), function (e) { return e.course_code + '|' + e.course_name; });
            var holder = el('div', 'sr-stack');
            box.appendChild(holder);
            function cnt(g, y) {
                return g.exams.reduce(function (s, e) { return s + (Number((e.failed_by_year_level || {})[y]) || 0); }, 0);
            }
            function draw(q) {
                holder.textContent = '';
                var list = courses.filter(function (g) { return !q || g.key.toLowerCase().indexOf(q) !== -1; });
                if (!list.length) {
                    holder.appendChild(note('ไม่พบรายวิชาตามคำค้น'));
                    return;
                }
                var head = [['รหัสวิชา'], ['ชื่อวิชา']].concat(yearKeys.map(function (y) { return [yearLabel(y), 'center']; }), [['รวม', 'center']]);
                holder.appendChild(table(head, list.map(function (g) {
                    var p = g.key.split('|');
                    return [el('span', 'cat-code', p[0]), p[1]].concat(yearKeys.map(function (y) { var c = cnt(g, y); return c ? num(c) : '–'; }), [el('b', '', num(g.t.failed))]);
                }), 'จำนวนผลไม่ผ่านแต่ละรายวิชา', 'หน่วยเป็นคน-ชุด'));
            }
            draw('');
            searchFn = draw;
            $('srSearchWrap').hidden = false;
            var defs = resultNotes();
            defs.querySelector('ul').insertBefore(el('li', '', 'นับเป็น "คน-ชุด" คือนิสิต 1 คนที่ไม่ผ่าน 2 ชุดสอบ นับเป็น 2 · ชั้นปีคือชั้นปีปัจจุบันในทะเบียนนิสิต'), defs.querySelector('li'));
            box.appendChild(defs);
            exportReady({
                file: 'failed-by-year-level',
                unit: 'วิชา',
                head: ['รหัสวิชา', 'ชื่อวิชา'].concat(yearKeys.map(yearLabel), ['รวม']),
                pick: { label: 'รายวิชา', options: courses.map(function (g) { return [g.key, g.key.replace('|', ' ')]; }) },
                items: courses.map(function (g) {
                    var p = g.key.split('|');
                    return { text: g.key, pick: g.key, rows: function () { return [p.concat(yearKeys.map(function (y) { return cnt(g, y); }), [g.t.failed])]; } };
                })
            });
        });
    }

    // ---------- ผลการสอบ: การขาดสอบ ----------
    function reportAbsence(box) {
        withResults(box, function (exams) {
            var closed = exams.filter(examOver).map(function (e) {
                return { e: e, rate: pct(Number(e.absent_count) || 0, Number(e.eligible_count) || 0) };
            }).sort(function (a, b) { return b.rate - a.rate || String(a.e.title).localeCompare(String(b.e.title), 'th'); });
            if (!closed.length) {
                box.appendChild(note('ยังไม่มีชุดสอบที่สิ้นสุดแล้ว', 'การขาดสอบนับเมื่อชุดสอบปิดหรือหมดเวลาสอบแล้วเท่านั้น'));
                return;
            }
            var t = tally(closed.map(function (c) { return c.e; }));
            var high = closed.filter(function (c) { return c.rate >= 20; });
            subTerm(num(closed.length) + ' ชุดสอบที่สิ้นสุดแล้ว');
            box.appendChild(summary([
                ['อัตราขาดสอบรวม', pctText(pct(t.absent, t.eligible))],
                ['ขาดสอบ / มีสิทธิ์ (คน-ชุด)', num(t.absent) + ' / ' + num(t.eligible)],
                ['ชุดที่ขาดสอบ ≥ 20%', num(high.length) + ' ชุด'],
                ['ชุดที่ไม่มีคนขาด', num(closed.filter(function (c) { return !c.rate; }).length) + ' ชุด']
            ]));
            if (high.length) {
                box.appendChild(note('มีชุดสอบที่ขาดสอบตั้งแต่ 20% ขึ้นไป ' + num(high.length) + ' ชุด', 'ควรตรวจสอบกับอาจารย์ผู้รับผิดชอบว่าเกิดจากตารางสอบ การแจ้งนิสิต หรือปัญหาระบบ', 'warn'));
            }
            var holder = el('div', 'sr-stack');
            box.appendChild(holder);
            function draw(q) {
                holder.textContent = '';
                var list = closed.filter(function (c) { return !q || (c.e.title + ' ' + c.e.course_code + ' ' + c.e.course_name).toLowerCase().indexOf(q) !== -1; });
                if (!list.length) {
                    holder.appendChild(note('ไม่พบชุดสอบตามคำค้น'));
                    return;
                }
                holder.appendChild(table(
                    [['ชุดสอบ'], ['วิชา', 'nowrap'], ['มีสิทธิ์', 'center nowrap'], ['ส่งแล้ว', 'center nowrap'], ['ขาดสอบ', 'center nowrap'], ['อัตราขาด', 'center nowrap']],
                    list.map(function (c) {
                        var tone = c.rate >= 20 ? 'low' : c.rate >= 10 ? 'mid' : 'good';
                        return [c.e.title, el('span', 'cat-code', c.e.course_code), num(c.e.eligible_count), num(c.e.submitted_count), num(c.e.absent_count), el('span', 'sr-rate sr-rate--' + tone, pctText(c.rate))];
                    }), 'อัตราขาดสอบแต่ละชุดสอบ', 'สีแดง ≥ 20% · สีเหลือง 10–19% · สีเขียว < 10%'
                ));
            }
            draw('');
            searchFn = draw;
            $('srSearchWrap').hidden = false;
            box.appendChild(defBox(['ขาดสอบ = มีสิทธิ์สอบแต่ไม่เข้าสอบจนชุดสอบสิ้นสุด · อัตราขาดสอบ = ขาดสอบ ÷ มีสิทธิ์', 'นับเฉพาะชุดสอบที่ปิดหรือหมดเวลาสอบแล้ว ชุดที่ยังเปิดอยู่ดูได้ในหน้าผลสอบ']));
            exportReady({
                file: 'exam-absence',
                unit: 'ชุดสอบ',
                head: ['ชุดสอบ', 'รหัสวิชา', 'ชื่อวิชา', 'มีสิทธิ์', 'ส่งแล้ว', 'ขาดสอบ', 'อัตราขาดสอบ (%)'],
                items: closed.map(function (c) {
                    return { text: c.e.title + ' ' + c.e.course_code + ' ' + c.e.course_name, rows: function () { return [[c.e.title, c.e.course_code, c.e.course_name, Number(c.e.eligible_count) || 0, Number(c.e.submitted_count) || 0, Number(c.e.absent_count) || 0, c.rate]]; } };
                })
            });
        });
    }

    // ---------- ภาพรวมภาคการศึกษา ----------
    function kv(title, rows) {
        var sec = el('section', 'sr-kv');
        sec.appendChild(blockHead(title));
        var dl = el('dl', 'sr-kv__list');
        rows.forEach(function (r) {
            var d = el('div');
            d.appendChild(el('dt', '', r[0]));
            var dd = el('dd', '');
            if (r[1] instanceof Node) {
                dd.appendChild(r[1]);
            } else {
                dd.textContent = r[1];
            }
            if (r[2]) {
                dd.appendChild(el('small', '', r[2]));
            }
            d.appendChild(dd);
            dl.appendChild(d);
        });
        sec.appendChild(dl);
        return sec;
    }

    function defBox(lines) {
        var box = el('details', 'sr-defbox');
        box.appendChild(el('summary', '', 'คำอธิบายตัวเลขในรายงาน'));
        var ul = el('ul', 'sr-defs');
        lines.forEach(function (x) { ul.appendChild(el('li', '', x)); });
        box.appendChild(ul);
        return box;
    }

    function reportTermOverview(box) {
        var seq = renderSeq;
        var id = '';
        loadTerms().then(function () {
            id = termState.id || '';
            return Promise.all([
                once('overview', function () { return Api.get('/api/admin/dashboard/overview').then(function (r) { return r.ok ? r.data : { error: r.error }; }); }),
                once('exsum?' + id, function () { return Api.get('/api/admin/reports/exam-summary' + (id ? '?academic_terms_id=' + encodeURIComponent(id) : '')).then(function (r) { return r.ok ? { exams: r.data.exams || [] } : { error: r.error }; }); }),
                once('offer?' + id, function () { return Api.get('/course-offerings' + (id ? '?academic_terms_id=' + encodeURIComponent(id) : '')).then(function (r) { return r.ok ? { offers: r.data.course_offerings || [] } : { error: r.error }; }); })
            ]);
        }).then(function (r) {
            if (seq !== renderSeq) {
                return;
            }
            var ov = r[0];
            var ex = r[1];
            var of = r[2];
            if (ov.error || ex.error || of.error) {
                ['overview', 'exsum?' + id, 'offer?' + id].forEach(function (k, i) {
                    if (r[i].error) {
                        delete cache[k];
                    }
                });
                box.appendChild(note('โหลดข้อมูลภาพรวมไม่สำเร็จ', (ov.error || ex.error || of.error).message, 'danger'));
                return;
            }
            var withSeats = ex.exams.filter(function (e) { return e.status !== 'draft' && Number(e.eligible_count) > 0; });
            var t = tally(withSeats);
            var closed = tally(withSeats.filter(examOver));
            var byStatus = {};
            ex.exams.forEach(function (e) { byStatus[examStatus(e)] = (byStatus[examStatus(e)] || 0) + 1; });
            var courses = {};
            of.offers.forEach(function (o) { courses[o.courses_id] = true; });
            var sections = of.offers.reduce(function (s, o) { return s + (Number(o.sections_count) || 0); }, 0);
            var users = (ov.summary || {}).users_by_role || {};
            var sec = ov.security || {};
            var term = termState.id ? termState.label : 'ทุกภาคการศึกษา';
            subTerm('สรุปการเรียนการสอนและการสอบ');
            box.appendChild(summary([
                ['อัตราผ่านรวม', pctText(t.rate)],
                ['อัตราการส่งข้อสอบ', pctText(pct(t.submitted, t.eligible))],
                ['อัตราขาดสอบ (ชุดที่สิ้นสุดแล้ว)', pctText(pct(closed.absent, closed.eligible))],
                ['รอตรวจ (คน-ชุด)', num(t.pending)]
            ]));
            if (t.eligible) {
                var whole = el('section', 'sr-bars');
                whole.appendChild(blockHead('ผลของผู้มีสิทธิ์สอบทั้งหมด', 'หน่วยเป็นคน-ชุด'));
                stackBar(whole, t, 'คน-ชุด');
                box.appendChild(whole);
            }
            var grid = el('div', 'sr-kv-grid');
            grid.appendChild(kv('การเรียนการสอน · ' + term, [
                ['รายวิชาที่เปิดสอน', num(Object.keys(courses).length) + ' วิชา'],
                ['การเปิดสอน', num(of.offers.length) + ' รายการ'],
                ['กลุ่มเรียน', num(sections) + ' กลุ่ม']
            ]));
            grid.appendChild(kv('การสอบ · ' + term, [
                ['ชุดสอบทั้งหมด', num(ex.exams.length) + ' ชุด', [['published', 'เปิดสอบ'], ['ended', 'หมดเวลาสอบ'], ['closed', 'ปิดแล้ว'], ['archived', 'เก็บถาวร'], ['draft', 'ฉบับร่าง']].filter(function (s) { return byStatus[s[0]]; }).map(function (s) { return s[1] + ' ' + num(byStatus[s[0]]); }).join(' · ')],
                ['ผู้มีสิทธิ์สอบ', num(t.eligible) + ' คน-ชุด'],
                ['ส่งข้อสอบแล้ว', num(t.submitted) + ' คน-ชุด'],
                ['ผ่าน / ไม่ผ่าน', num(t.passed) + ' / ' + num(t.failed) + ' คน-ชุด']
            ]));
            grid.appendChild(kv('ผู้ใช้ในระบบ · ปัจจุบัน', [
                ['ผู้ใช้ที่ใช้งานอยู่', num(users.total_active) + ' คน'],
                ['นิสิต', num(users.student) + ' คน'],
                ['อาจารย์ผู้สอน', num(users.teacher) + ' คน'],
                ['เจ้าหน้าที่และผู้ดูแล', num((Number(users.academic_staff) || 0) + (Number(users.admin) || 0)) + ' คน']
            ]));
            grid.appendChild(kv('ความปลอดภัย · 24 ชั่วโมงล่าสุด', [
                ['เข้าสู่ระบบไม่สำเร็จ', num(sec.failed_logins_24h) + ' ครั้ง'],
                ['กำลังทำข้อสอบตอนนี้', num(sec.active_attempts_now) + ' คน']
            ]));
            box.appendChild(grid);
            box.appendChild(defBox([
                'ตัวเลขการเรียนการสอนและการสอบเป็นของภาคการศึกษาที่เลือก · ผู้ใช้และความปลอดภัยเป็นข้อมูลปัจจุบันของทั้งระบบ',
                'อัตราผ่าน = ผ่าน ÷ (ผ่าน + ไม่ผ่าน) นับเฉพาะผลที่ตรวจครบ · หน่วย "คน-ชุด" นับนิสิต 1 คนต่อ 1 ชุดสอบ',
                'ดูรายละเอียดเพิ่มได้ที่หมวดผลการสอบ และหน้าติดตามผลการสอบ'
            ]));
            var rows = [
                ['การเรียนการสอน', 'รายวิชาที่เปิดสอน', Object.keys(courses).length], ['การเรียนการสอน', 'การเปิดสอน', of.offers.length], ['การเรียนการสอน', 'กลุ่มเรียน', sections],
                ['การสอบ', 'ชุดสอบทั้งหมด', ex.exams.length], ['การสอบ', 'ผู้มีสิทธิ์สอบ (คน-ชุด)', t.eligible], ['การสอบ', 'ส่งข้อสอบแล้ว (คน-ชุด)', t.submitted],
                ['การสอบ', 'ผ่าน (คน-ชุด)', t.passed], ['การสอบ', 'ไม่ผ่าน (คน-ชุด)', t.failed], ['การสอบ', 'รอตรวจ (คน-ชุด)', t.pending],
                ['การสอบ', 'อัตราผ่าน (%)', t.rate === null ? '' : t.rate], ['การสอบ', 'อัตราการส่ง (%)', pct(t.submitted, t.eligible)], ['การสอบ', 'อัตราขาดสอบ ชุดที่สิ้นสุดแล้ว (%)', pct(closed.absent, closed.eligible)],
                ['ผู้ใช้ (ปัจจุบัน)', 'ใช้งานอยู่', users.total_active], ['ผู้ใช้ (ปัจจุบัน)', 'นิสิต', users.student], ['ผู้ใช้ (ปัจจุบัน)', 'อาจารย์ผู้สอน', users.teacher],
                ['ความปลอดภัย (24 ชม.)', 'เข้าสู่ระบบไม่สำเร็จ', sec.failed_logins_24h]
            ];
            exportReady({ file: 'term-overview', head: ['หมวด', 'รายการ', 'ค่า'], items: [{ text: '', rows: function () { return rows; } }] });
        });
    }

    // ---------- นิสิตแยกตามหลักสูตรและชั้นปี ----------
    var enrollLabels = { studying: 'กำลังศึกษา', suspended: 'พักการศึกษา', resigned: 'ลาออก', graduated: 'สำเร็จการศึกษา', dismissed: 'พ้นสภาพ' };
    var enrollOrder = ['studying', 'suspended', 'graduated', 'resigned', 'dismissed'];

    function fetchStudents(offset, acc) {
        return Api.get('/api/admin/students?limit=200&offset=' + offset).then(function (res) {
            if (!res.ok) {
                return { error: res.error };
            }
            var list = res.data.students || [];
            acc = acc.concat(list);
            return list.length === 200 && acc.length < 20000 ? fetchStudents(offset + 200, acc) : { students: acc };
        });
    }

    function isOther(s) {
        return ['suspended', 'resigned', 'dismissed'].indexOf(s.enrollment.status) !== -1;
    }

    function reportStudents(box) {
        var seq = renderSeq;
        once('students', function () { return fetchStudents(0, []); }).then(function (r) {
            if (seq !== renderSeq) {
                return;
            }
            if (r.error) {
                delete cache.students;
                box.appendChild(note('โหลดทะเบียนนิสิตไม่สำเร็จ', r.error.message, 'danger'));
                return;
            }
            var list = r.students;
            var noEnroll = list.filter(function (s) { return !s.enrollment; });
            var enrolled = list.filter(function (s) { return s.enrollment; });
            var studying = enrolled.filter(function (s) { return s.enrollment.status === 'studying'; });
            var years = {};
            studying.forEach(function (s) { years[Number(s.enrollment.current_year_level) || 0] = true; });
            var yearKeys = Object.keys(years).map(Number).sort(function (a, b) { return a - b; });
            var groups = groupBy(enrolled, function (s) { return s.enrollment.program_name + '|' + (s.enrollment.version_no || ''); });
            var inYear = function (y) { return function (s) { return s.enrollment.status === 'studying' && (Number(s.enrollment.current_year_level) || 0) === y; }; };
            var cnt = function (g, fn) { return g.exams.filter(fn).length; };
            var byStatus = {};
            enrolled.forEach(function (s) { byStatus[s.enrollment.status] = (byStatus[s.enrollment.status] || 0) + 1; });
            $('srSub').textContent = 'นิสิตในทะเบียน ' + num(list.length) + ' คน · ' + num(groups.length) + ' หลักสูตร (ฉบับ)';
            box.appendChild(summary([
                ['กำลังศึกษา', num(byStatus.studying || 0) + ' คน'],
                ['สำเร็จการศึกษา', num(byStatus.graduated || 0) + ' คน'],
                ['พัก / ลาออก / พ้นสภาพ', num((byStatus.suspended || 0) + (byStatus.resigned || 0) + (byStatus.dismissed || 0)) + ' คน'],
                ['ยังไม่ลงทะเบียนหลักสูตร', num(noEnroll.length) + ' คน']
            ]));
            if (noEnroll.length) {
                box.appendChild(note('มีนิสิต ' + num(noEnroll.length) + ' คนที่ยังไม่ได้ลงทะเบียนหลักสูตร', 'เพิ่มหลักสูตรให้ได้ที่หน้าจัดการนิสิต', 'warn'));
            }
            box.appendChild(bars('นิสิตที่กำลังศึกษาแยกตามชั้นปี', yearKeys.map(function (y) {
                return [y ? 'ชั้นปี ' + y : 'ไม่ระบุชั้นปี', studying.filter(inYear(y)).length];
            }), 'คน', 'ยังไม่มีนิสิตที่กำลังศึกษา'));
            var holder = el('div', 'sr-stack');
            box.appendChild(holder);
            function draw(q) {
                holder.textContent = '';
                var shown = groups.filter(function (g) { return !q || g.key.toLowerCase().indexOf(q) !== -1; });
                if (!shown.length) {
                    holder.appendChild(note('ไม่พบหลักสูตรตามคำค้น'));
                    return;
                }
                var head = [['หลักสูตร'], ['ฉบับ', 'center nowrap']].concat(yearKeys.map(function (y) { return [y ? 'ปี ' + y : 'ไม่ระบุ', 'center nowrap']; }), [['จบ', 'center nowrap'], ['อื่น ๆ', 'center nowrap'], ['รวม', 'center nowrap']]);
                holder.appendChild(table(head, shown.map(function (g) {
                    var p = g.key.split('|');
                    return {
                        label: p[0] + (p[1] ? ' (ฉบับ ' + p[1] + ')' : ''),
                        sub: 'นิสิตแยกตามสถานภาพและรุ่นที่เข้าศึกษา',
                        inline: true,
                        cells: [p[0], p[1] || '—'].concat(yearKeys.map(function (y) {
                            var c = cnt(g, inYear(y));
                            return c ? num(c) : '–';
                        }), [num(cnt(g, function (s) { return s.enrollment.status === 'graduated'; })), num(cnt(g, isOther)), el('b', '', num(g.exams.length))]),
                        detail: function () {
                            var d = el('div', 'sr-stack');
                            d.appendChild(bars('สถานภาพ', enrollOrder.map(function (st) { return [enrollLabels[st], cnt(g, function (s) { return s.enrollment.status === st; })]; }), 'คน', ''));
                            var adm = {};
                            g.exams.forEach(function (s) {
                                var y = s.enrollment.admission_year || 'ไม่ระบุ';
                                adm[y] = (adm[y] || 0) + 1;
                            });
                            d.appendChild(bars('รุ่นที่เข้าศึกษา', Object.keys(adm).sort().reverse().map(function (y) { return ['รุ่น ' + y, adm[y]]; }), 'คน', ''));
                            return d;
                        }
                    };
                }), 'จำนวนนิสิตแต่ละหลักสูตร', 'หน่วยเป็นคน · กดแถวเพื่อดูสถานภาพและรุ่นที่เข้าศึกษา'));
            }
            draw('');
            searchFn = draw;
            $('srSearchWrap').hidden = false;
            exportReady({
                file: 'students-by-program',
                unit: 'หลักสูตร',
                head: ['หลักสูตร', 'ฉบับ'].concat(yearKeys.map(function (y) { return y ? 'ชั้นปี ' + y : 'ไม่ระบุชั้นปี'; }), ['สำเร็จการศึกษา', 'พัก/ลาออก/พ้นสภาพ', 'รวม']),
                headDetail: ['หลักสูตร', 'ฉบับ', 'รหัสนิสิต', 'ชื่อ', 'อีเมล', 'ปีที่เข้า', 'ชั้นปี', 'สถานภาพ'],
                pick: { label: 'หลักสูตร', options: groups.map(function (g) { return [g.key, g.key.replace('|', ' ฉบับ ')]; }) },
                items: groups.map(function (g) {
                    var p = g.key.split('|');
                    return {
                        text: g.key,
                        pick: g.key,
                        rows: function (detail) {
                            if (detail) {
                                return g.exams.map(function (s) { return [p[0], p[1], s.student_code || '', s.display_name || '', s.email || '', s.enrollment.admission_year || '', Number(s.enrollment.current_year_level) || '', enrollLabels[s.enrollment.status] || s.enrollment.status]; });
                            }
                            return [p.concat(yearKeys.map(function (y) { return cnt(g, inYear(y)); }), [cnt(g, function (s) { return s.enrollment.status === 'graduated'; }), cnt(g, isOther), g.exams.length])];
                        }
                    };
                })
            });
        });
    }

    // ---------- การเปิดสอนรายภาค ----------
    var staffRoleLabels = { coordinator: 'ผู้ประสานงาน', teacher: 'ผู้สอน', assistant: 'ผู้ช่วยสอน' };

    function loadOfferings(id) {
        return once('offerfull?' + id, function () {
            return Api.get('/course-offerings' + (id ? '?academic_terms_id=' + encodeURIComponent(id) : '')).then(function (res) {
                if (!res.ok) {
                    return { error: res.error };
                }
                return Promise.all((res.data.course_offerings || []).map(function (o) {
                    return Api.get('/course-offerings/' + o.id_course_offerings + '/sections').then(function (sr) {
                        return Promise.all((sr.ok ? sr.data.sections || [] : []).map(function (s) {
                            return Promise.all([Api.get('/sections/' + s.id_sections + '/staff'), Api.get('/sections/' + s.id_sections + '/members')]).then(function (x) {
                                var mem = x[1].ok ? (x[1].data.members || x[1].data.students || []) : null;
                                return { no: s.section_no, staff: x[0].ok ? x[0].data.staff || [] : [], members: mem === null ? null : mem.length };
                            });
                        })).then(function (sections) { return { o: o, sections: sections }; });
                    });
                })).then(function (list) { return { list: list }; });
            });
        });
    }

    function reportOfferings(box) {
        var seq = renderSeq;
        var id = '';
        loadTerms().then(function () {
            id = termState.id || '';
            return loadOfferings(id);
        }).then(function (r) {
            if (seq !== renderSeq) {
                return;
            }
            if (r.error) {
                delete cache['offerfull?' + id];
                box.appendChild(note('โหลดการเปิดสอนไม่สำเร็จ', r.error.message, 'danger'));
                return;
            }
            var list = r.list;
            if (!list.length) {
                box.appendChild(note('ยังไม่มีการเปิดสอนใน' + (termState.id ? termState.label : 'ระบบ')));
                return;
            }
            var people = function (it) {
                var map = {};
                it.sections.forEach(function (s) { s.staff.forEach(function (p) { map[p.user_id] = map[p.user_id] || p; }); });
                return Object.keys(map).map(function (k) { return map[k]; });
            };
            var seats = function (it) { return it.sections.reduce(function (n, s) { return n + (s.members || 0); }, 0); };
            var noTeacher = list.filter(function (it) { return !people(it).length; });
            var allTeachers = {};
            list.forEach(function (it) { people(it).forEach(function (p) { allTeachers[p.user_id] = true; }); });
            subTerm(num(list.length) + ' รายวิชาที่เปิดสอน');
            box.appendChild(summary([
                ['รายวิชาที่เปิดสอน', num(list.length) + ' วิชา'],
                ['กลุ่มเรียน', num(list.reduce(function (n, it) { return n + it.sections.length; }, 0)) + ' กลุ่ม'],
                ['อาจารย์ที่สอน', num(Object.keys(allTeachers).length) + ' คน'],
                ['นิสิตในกลุ่มเรียน (คน-วิชา)', num(list.reduce(function (n, it) { return n + seats(it); }, 0))]
            ]));
            if (noTeacher.length) {
                box.appendChild(note('มี ' + num(noTeacher.length) + ' รายวิชาที่ยังไม่มีผู้สอน', noTeacher.slice(0, 3).map(function (it) { return it.o.course_code; }).join(', ') + ' · เพิ่มผู้สอนได้ที่หน้าการเปิดสอน', 'warn'));
            }
            var holder = el('div', 'sr-stack');
            box.appendChild(holder);
            function draw(q) {
                holder.textContent = '';
                var shown = list.filter(function (it) {
                    return !q || (it.o.course_code + ' ' + it.o.course_name + ' ' + people(it).map(function (p) { return p.display_name; }).join(' ')).toLowerCase().indexOf(q) !== -1;
                });
                if (!shown.length) {
                    holder.appendChild(note('ไม่พบรายวิชาตามคำค้น'));
                    return;
                }
                holder.appendChild(table(
                    [['รหัสวิชา'], ['ชื่อวิชา'], ['กลุ่ม', 'center nowrap'], ['นิสิต', 'center nowrap'], ['ผู้สอน'], ['เกณฑ์ผ่าน', 'center nowrap']],
                    shown.map(function (it) {
                        var ps = people(it);
                        return {
                            label: it.o.course_code + ' ' + it.o.course_name,
                            sub: 'กลุ่มเรียนและผู้สอน · ภาค ' + it.o.term_no + '/' + it.o.academic_year,
                            inline: true,
                            cells: [el('span', 'cat-code', it.o.course_code), it.o.course_name, num(it.sections.length), num(seats(it)),
                                ps.length ? ps.map(function (p) { return p.display_name; }).join(', ') : el('span', 'sr-rate sr-rate--low', 'ยังไม่มีผู้สอน'),
                                num(Number(it.o.pass_percent)) + '%'],
                            detail: function () {
                                var d = el('div', 'sr-stack');
                                it.sections.forEach(function (s) {
                                    d.appendChild(kv('กลุ่ม ' + s.no + ' · นิสิต ' + (s.members === null ? '—' : num(s.members) + ' คน'), s.staff.length ? s.staff.map(function (p) { return [staffRoleLabels[p.staff_role] || p.staff_role, p.display_name, p.email]; }) : [['ผู้สอน', 'ยังไม่มีผู้สอน']]));
                                });
                                if (!it.sections.length) {
                                    d.appendChild(note('ยังไม่มีกลุ่มเรียน'));
                                }
                                return d;
                            }
                        };
                    }), 'รายวิชาที่เปิดสอน', 'กดแถวเพื่อดูกลุ่มเรียนและผู้สอน'
                ));
            }
            draw('');
            searchFn = draw;
            $('srSearchWrap').hidden = false;
            exportReady({
                file: 'course-offerings',
                unit: 'วิชา',
                head: ['รหัสวิชา', 'ชื่อวิชา', 'ภาคการศึกษา', 'กลุ่มเรียน', 'นิสิต', 'ผู้สอน', 'เกณฑ์ผ่าน (%)'],
                headDetail: ['รหัสวิชา', 'ชื่อวิชา', 'ภาคการศึกษา', 'กลุ่ม', 'นิสิตในกลุ่ม', 'ผู้สอน', 'บทบาท', 'อีเมล'],
                items: list.map(function (it) {
                    var termText = it.o.term_no + '/' + it.o.academic_year;
                    return {
                        text: it.o.course_code + ' ' + it.o.course_name + ' ' + people(it).map(function (p) { return p.display_name; }).join(' '),
                        rows: function (detail) {
                            if (!detail) {
                                return [[it.o.course_code, it.o.course_name, termText, it.sections.length, seats(it), people(it).map(function (p) { return p.display_name; }).join(', '), Number(it.o.pass_percent)]];
                            }
                            var out = [];
                            it.sections.forEach(function (s) {
                                (s.staff.length ? s.staff : [null]).forEach(function (p) {
                                    out.push([it.o.course_code, it.o.course_name, termText, s.no, s.members === null ? '' : s.members, p ? p.display_name : '', p ? staffRoleLabels[p.staff_role] || p.staff_role : '', p ? p.email : '']);
                                });
                            });
                            return out.length ? out : [[it.o.course_code, it.o.course_name, termText, '', '', '', '', '']];
                        }
                    };
                })
            });
        });
    }

    // ---------- เลื่อนชั้นปีและจบการศึกษา ----------
    function reportBatches(box) {
        var seq = renderSeq;
        once('batches', function () {
            return Promise.all([Api.get('/api/admin/students/promotion-batches?limit=100'), Api.get('/api/admin/students/graduation-batches?limit=100')]).then(function (r) {
                if (!r[0].ok || !r[1].ok) {
                    return { error: (r[0].ok ? r[1] : r[0]).error };
                }
                return { promo: r[0].data.promotion_batches || [], grad: r[1].data.graduation_batches || [] };
            });
        }).then(function (d) {
            if (seq !== renderSeq) {
                return;
            }
            if (d.error) {
                delete cache.batches;
                box.appendChild(note('โหลดประวัติไม่สำเร็จ', d.error.message, 'danger'));
                return;
            }
            var rows = d.promo.map(function (b) {
                return { kind: 'promo', when: b.promoted_at, by: b.promoted_by_name, program: (b.program_code || b.program_name) + ' ฉบับ ' + b.version_no, programFull: b.program_name + ' (ฉบับ ' + b.version_no + ')', term: b.term_label, what: 'ชั้นปี ' + b.from_year_level + ' → ' + b.to_year_level, n: Number(b.affected_count) || 0, note: b.note };
            }).concat(d.grad.map(function (b) {
                return { kind: 'grad', when: b.graduated_at, by: b.graduated_by_name, program: (b.program_code || b.program_name) + ' ฉบับ ' + b.version_no, programFull: b.program_name + ' (ฉบับ ' + b.version_no + ')', term: b.term_label || (b.term_no ? b.term_no + '/' + b.academic_year : ''), what: 'สำเร็จการศึกษา' + (b.graduated_date ? ' วันที่ ' + thaiDate(String(b.graduated_date).slice(0, 10)) : ''), n: Number(b.affected_count) || 0, note: b.note };
            })).sort(function (a, b) { return String(b.when).localeCompare(String(a.when)); });
            var sumN = function (k) { return rows.filter(function (r) { return r.kind === k; }).reduce(function (s, r) { return s + r.n; }, 0); };
            $('srSub').textContent = 'บันทึกทั้งหมด ' + num(rows.length) + ' ครั้ง';
            box.appendChild(summary([
                ['เลื่อนชั้นปี', num(d.promo.length) + ' ครั้ง · ' + num(sumN('promo')) + ' คน'],
                ['บันทึกจบการศึกษา', num(d.grad.length) + ' ครั้ง · ' + num(sumN('grad')) + ' คน'],
                ['บันทึกล่าสุด', rows.length ? thaiDate(String(rows[0].when).slice(0, 10)) : '—']
            ]));
            if (!rows.length) {
                box.appendChild(note('ยังไม่มีการเลื่อนชั้นปีหรือบันทึกจบการศึกษา', 'ทำได้ที่หน้าจัดการนิสิต'));
                return;
            }
            var holder = el('div', 'sr-stack');
            box.appendChild(holder);
            function draw(q) {
                holder.textContent = '';
                var shown = rows.filter(function (r) { return !q || (r.programFull + ' ' + r.program + ' ' + r.by + ' ' + r.what + ' ' + r.term).toLowerCase().indexOf(q) !== -1; });
                if (!shown.length) {
                    holder.appendChild(note('ไม่พบรายการตามคำค้น'));
                    return;
                }
                holder.appendChild(table(
                    [['วันที่บันทึก', 'nowrap'], ['ประเภท', 'nowrap'], ['หลักสูตร'], ['ภาค', 'center nowrap'], ['รายการ'], ['จำนวน', 'center nowrap'], ['ผู้บันทึก']],
                    shown.map(function (r) {
                        return [thaiDate(String(r.when).slice(0, 10)), el('span', 'sr-rate ' + (r.kind === 'grad' ? 'sr-rate--good' : 'sr-rate--none'), r.kind === 'grad' ? 'จบการศึกษา' : 'เลื่อนชั้นปี'), r.program, r.term || '—', r.what + (r.note ? ' · ' + r.note : ''), num(r.n) + ' คน', r.by || '—'];
                    }), 'รายการที่บันทึก', 'เรียงจากล่าสุด'
                ));
            }
            draw('');
            searchFn = draw;
            $('srSearchWrap').hidden = false;
            exportReady({
                file: 'promotion-graduation',
                unit: 'ครั้ง',
                head: ['วันเวลาที่บันทึก', 'ประเภท', 'หลักสูตร', 'ภาคการศึกษา', 'รายการ', 'จำนวน (คน)', 'หมายเหตุ', 'ผู้บันทึก'],
                items: rows.map(function (r) {
                    return { text: r.program + ' ' + r.by + ' ' + r.what + ' ' + r.term, rows: function () { return [[r.when, r.kind === 'grad' ? 'จบการศึกษา' : 'เลื่อนชั้นปี', r.programFull, r.term || '', r.what, r.n, r.note || '', r.by || '']]; } };
                })
            });
        });
    }

    // ---------- การส่งออกข้อมูลผลสอบ ----------
    var exportActions = { EXPORT_EXAM_SCORES: 'ผลสอบรายบุคคล', EXPORT_SUBJECTIVE_WORD: 'คำตอบข้อเขียน (Word)', EXPORT_SUBJECTIVE_ANSWERS: 'คำตอบข้อเขียน' };

    function fetchAudit(action, offset, acc) {
        return Api.get('/audit-logs?limit=200&offset=' + offset + '&action=' + action).then(function (res) {
            if (!res.ok) {
                return { error: res.error };
            }
            var got = res.data.logs || [];
            acc = acc.concat(got);
            return got.length === 200 && acc.length < (Number(res.data.total) || 0) && acc.length < 5000 ? fetchAudit(action, offset + 200, acc) : { logs: acc };
        });
    }

    function auditValues(l) {
        var v = l.new_values;
        if (typeof v === 'string') {
            try {
                v = JSON.parse(v);
            } catch (e) {
                v = {};
            }
        }
        return v || {};
    }

    function reportExports(box) {
        if (!canSettings) {
            box.appendChild(note('บัญชีนี้ไม่มีสิทธิ์ดูประวัติการส่งออก', 'เฉพาะผู้ดูแลระบบ'));
            return;
        }
        var seq = renderSeq;
        once('exports', function () {
            return Promise.all(Object.keys(exportActions).map(function (a) { return fetchAudit(a, 0, []); }).concat([
                Api.get('/api/admin/reports/exam-summary').then(function (r) { return r.ok ? { exams: r.data.exams || [] } : { exams: [] }; })
            ])).then(function (r) {
                var err = r.filter(function (x) { return x.error; })[0];
                if (err) {
                    return { error: err.error };
                }
                var titles = {};
                r[r.length - 1].exams.forEach(function (e) { titles[e.id_exams] = e.course_code + ' · ' + e.title; });
                var logs = [];
                r.slice(0, -1).forEach(function (x) { logs = logs.concat(x.logs); });
                logs.sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
                return { logs: logs, titles: titles };
            });
        }).then(function (d) {
            if (seq !== renderSeq) {
                return;
            }
            if (d.error) {
                delete cache.exports;
                box.appendChild(note('โหลดประวัติการส่งออกไม่สำเร็จ', d.error.message, 'danger'));
                return;
            }
            var logs = d.logs;
            var examName = function (l) { return d.titles[l.entity_id] || (l.entity_id ? 'ชุดสอบ #' + l.entity_id : '—'); };
            var who = {};
            logs.forEach(function (l) {
                var k = l.actor_name || 'ระบบ';
                who[k] = (who[k] || 0) + 1;
            });
            var last30 = Api.localDay(30);
            $('srSub').textContent = 'ส่งออกทั้งหมด ' + num(logs.length) + ' ครั้ง';
            box.appendChild(summary([
                ['ส่งออกทั้งหมด', num(logs.length) + ' ครั้ง'],
                ['ใน 30 วันล่าสุด', num(logs.filter(function (l) { return String(l.created_at).slice(0, 10) >= last30; }).length) + ' ครั้ง'],
                ['ส่งออกคำตอบข้อเขียน', num(logs.filter(function (l) { return l.action !== 'EXPORT_EXAM_SCORES'; }).length) + ' ครั้ง'],
                ['ผู้ส่งออก', num(Object.keys(who).length) + ' คน']
            ]));
            if (!logs.length) {
                box.appendChild(note('ยังไม่มีการส่งออกข้อมูลผลสอบ'));
                return;
            }
            box.appendChild(bars('จำนวนครั้งที่ส่งออกแยกตามผู้ใช้', Object.keys(who).sort(function (a, b) { return who[b] - who[a]; }).slice(0, 8).map(function (k) { return [k, who[k]]; }), 'ครั้ง', ''));
            var holder = el('div', 'sr-stack');
            box.appendChild(holder);
            function draw(q) {
                holder.textContent = '';
                var shown = logs.filter(function (l) { return !q || ((l.actor_name || '') + ' ' + (l.actor_email || '') + ' ' + examName(l)).toLowerCase().indexOf(q) !== -1; });
                if (!shown.length) {
                    holder.appendChild(note('ไม่พบรายการตามคำค้น'));
                    return;
                }
                holder.appendChild(table(
                    [['วันเวลา', 'nowrap'], ['ผู้ส่งออก', 'nowrap'], ['ข้อมูลที่ส่งออก'], ['รูปแบบ', 'center nowrap'], ['แถว', 'center nowrap']],
                    shown.map(function (l) {
                        var v = auditValues(l);
                        var n = v.exported_row || v.exported_rows;
                        var what = el('div', 'sr-exp');
                        what.appendChild(el('span', 'sr-rate ' + (l.action === 'EXPORT_EXAM_SCORES' ? 'sr-rate--none' : 'sr-rate--mid'), exportActions[l.action] || l.action));
                        what.appendChild(el('span', 'sr-exp__exam', examName(l)));
                        return [thaiDate(String(l.created_at).slice(0, 10)) + ' ' + String(l.created_at).slice(11, 16), l.actor_name || 'ระบบ', what, String(v.format || '—').toUpperCase(), n === undefined ? '—' : num(n)];
                    }), 'รายการส่งออก', 'เรียงจากล่าสุด'
                ));
            }
            draw('');
            searchFn = draw;
            $('srSearchWrap').hidden = false;
            box.appendChild(defBox(['ข้อมูลจากบันทึกการใช้งานของระบบ · ใช้ตรวจสอบการเข้าถึงข้อมูลส่วนบุคคลของนิสิตตาม PDPA', 'คำตอบข้อเขียนมีเนื้อหาคำตอบของนิสิต จึงแสดงด้วยสีเหลืองเพื่อให้สังเกตง่าย']));
            exportReady({
                file: 'export-history',
                unit: 'ครั้ง',
                head: ['วันเวลา', 'ผู้ส่งออก', 'อีเมล', 'ข้อมูล', 'ชุดสอบ', 'รูปแบบ', 'จำนวนแถว', 'IP'],
                items: logs.map(function (l) {
                    var v = auditValues(l);
                    return { text: (l.actor_name || '') + ' ' + (l.actor_email || '') + ' ' + examName(l), rows: function () { return [[l.created_at, l.actor_name || 'ระบบ', l.actor_email || '', exportActions[l.action] || l.action, examName(l), v.format || '', v.exported_row || v.exported_rows || '', l.ip_address || '']]; } };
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
        'r-course': function (b) { reportResultsBy(b, 'course'); },
        'r-program': function (b) { reportResultsBy(b, 'program'); },
        'r-year': reportFailByYear,
        'r-absent': reportAbsence,
        'o-term': reportTermOverview,
        'g-students': reportStudents,
        'g-offerings': reportOfferings,
        'g-batches': reportBatches,
        exports: reportExports,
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
        drill = null;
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
        $('srTermFilter').hidden = !resultKeys[key];
        $('srTermLink').hidden = !resultKeys[key];
        $('srPick').value = key;
        var box = $('srContent');
        box.textContent = '';
        var inner = el('div', 'sr-content');
        box.appendChild(inner);
        handlers[key](inner);
    }

    // ---------- เมนูรายงาน: แถบเลื่อนตามรายการที่เลือก ----------
    var menu = root.querySelector('.sr-menu');
    var topBar = document.querySelector('.topbar');
    var mainBox = document.querySelector('.main');
    var smooth = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var ink = el('span', 'sr-menu__ink');
    ink.setAttribute('aria-hidden', 'true');
    menu.insertBefore(ink, menu.firstChild);

    function scroller() {
        return mainBox && /auto|scroll/.test(window.getComputedStyle(mainBox).overflowY) ? mainBox : null;
    }

    function pickMode() {
        return !menu.offsetParent;
    }

    function moveInk(animate) {
        var a = menu.querySelector('[aria-current]');
        if (!a || pickMode()) {
            ink.classList.remove('is-ready');
            return;
        }
        if (!animate || !smooth) {
            ink.classList.add('is-instant');
        }
        ink.style.setProperty('--ink-x', a.offsetLeft + 'px');
        ink.style.width = a.offsetLeft + a.offsetWidth + 'px';
        ink.style.height = a.offsetHeight + 'px';
        ink.style.transform = 'translateY(' + a.offsetTop + 'px)';
        ink.classList.add('is-ready');
        if (ink.classList.contains('is-instant')) {
            void ink.offsetWidth;
            ink.classList.remove('is-instant');
        }
    }

    function bringBodyIntoView() {
        var top = (topBar ? Math.max(0, topBar.getBoundingClientRect().bottom) : 0) + 12;
        var y = root.querySelector('.sr-body').getBoundingClientRect().top - top;
        if (y >= 0) {
            return;
        }
        var s = scroller();
        (s || window).scrollTo({ top: Math.max(0, (s ? s.scrollTop : window.scrollY) + y), behavior: smooth ? 'smooth' : 'auto' });
    }

    function syncLayout() {
        moveInk(false);
    }

    window.addEventListener('resize', function () {
        syncLayout();
    });
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () { moveInk(false); });
    }

    window.addEventListener('hashchange', function () {
        var k = window.location.hash.replace('#', '');
        if (k !== current) {
            show(k);
            moveInk(true);
            bringBodyIntoView();
        }
    });
    $('srPick').addEventListener('change', function () {
        window.location.hash = this.value;
    });
    show(window.location.hash.replace('#', ''));
    syncLayout();
})();
