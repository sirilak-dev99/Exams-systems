(function () {
    'use strict';

    var root = document.getElementById('tracking');
    var T = window.TrackingData;
    if (!root || !T) {
        return;
    }
    var el = T.el;
    var PAGE_SIZE = 20;

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

    function setError(text) {
        var box = $('tkError');
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function emptyRow(text) {
        var body = $('tkRows');
        body.textContent = '';
        var tr = el('tr');
        var td = el('td');
        td.colSpan = 6;
        var box = el('div', 'empty');
        box.appendChild(el('b', '', text));
        td.appendChild(box);
        tr.appendChild(td);
        body.appendChild(tr);
    }

    // ---------- สถานะ ----------
    var state = { show: 'low', year: '', page: 1, printing: false };
    var registry = [];
    var termInfo = null;
    var data = null;
    var rows = [];
    var seq = 0;

    // ---------- โหลดข้อมูล ----------
    Promise.all([T.terms(), T.students(), Api.get('/programs')]).then(function (r) {
        termInfo = r[0];
        if (!termInfo.ok || !termInfo.list.length) {
            setError(termInfo.ok ? 'ยังไม่มีภาคการศึกษาในระบบ' : termInfo.error.message);
            emptyRow('ไม่มีข้อมูล');
            return;
        }
        if (!r[1].ok) {
            setError('โหลดทะเบียนนิสิตไม่สำเร็จ: ' + r[1].error.message);
        }
        registry = r[1].list || [];
        T.fillTerms($('tkTerm'), termInfo, T.urlParam('term'));
        var programs = r[2].ok ? r[2].data.programs || [] : [];
        programs.forEach(function (p) { $('tkProgram').appendChild(T.option(p.id_programs, p.name)); });
        load();
    });

    function load() {
        var termId = $('tkTerm').value;
        var mine = ++seq;
        data = null;
        $('tkCsv').disabled = true;
        $('tkPrint').disabled = true;
        emptyRow('กำลังโหลดผลสอบ…');
        T.loadTerm(termId, {
            onProgress: function (what, done, total) {
                if (mine === seq) {
                    $('tkProgress').textContent = total ? 'กำลังโหลด' + what + ' ' + done + ' / ' + total : '';
                }
            }
        }).then(function (res) {
            if (mine !== seq) {
                return;
            }
            $('tkProgress').textContent = '';
            if (!res.ok) {
                setError(res.error.message);
                emptyRow('โหลดผลสอบไม่สำเร็จ');
                return;
            }
            setError(res.partial ? 'โหลดผลสอบบางรายการไม่สำเร็จ ' + res.partial + ' รายการ ตัวเลขอาจไม่ครบ' : '');
            data = res;
            var url = new URL(window.location.href);
            url.searchParams.set('term', termId);
            window.history.replaceState(null, '', url);
            $('tkAsOf').textContent = res.asOf ? ' · ข้อมูลถึง ' + T.dateText(res.asOf) : '';
            build();
        });
    }

    // ---------- รวมข้อมูลรายคน ----------
    function build() {
        var program = $('tkProgram').value;
        var seen = {};
        rows = [];
        registry.forEach(function (s) {
            var en = s.enrollment || {};
            if (program && String(en.id_programs) !== program) {
                return;
            }
            seen[String(s.id_users)] = true;
            rows.push({
                id: s.id_users,
                code: s.student_code,
                name: s.display_name,
                program: en.program_name || '',
                year: en.current_year_level ? String(en.current_year_level) : '',
                p: data.people[String(s.id_users)] || null
            });
        });
        if (!program) {
            Object.keys(data.people).forEach(function (id) {
                if (!seen[id]) {
                    var p = data.people[id];
                    rows.push({ id: p.users_id, code: p.code, name: p.name, program: '', year: '', p: p });
                }
            });
        }
        rows.forEach(function (x) { x.st = T.standing(x.p); });
        renderStats();
        renderYears();
        renderList();
        $('tkCsv').disabled = false;
        $('tkPrint').disabled = false;
    }

    function renderStats() {
        var total = rows.length;
        var taken = rows.filter(function (x) { return x.p && x.p.taken; }).length;
        var low = rows.filter(function (x) { return x.st.key === 'low' || x.st.key === 'urgent'; }).length;
        var urgent = rows.filter(function (x) { return x.st.key === 'urgent'; }).length;
        var share = function (n) { return total ? Math.round(100 * n / total) + '%' : '0%'; };
        $('tkTotal').textContent = total.toLocaleString('th-TH');
        $('tkTotalSub').textContent = $('tkProgram').value ? $('tkProgram').selectedOptions[0].textContent : 'ทุกหลักสูตร';
        $('tkTaken').textContent = taken.toLocaleString('th-TH');
        $('tkTakenSub').textContent = share(taken) + ' ของทั้งหมด';
        $('tkLow').textContent = low.toLocaleString('th-TH');
        $('tkLowSub').textContent = share(low) + ' ของทั้งหมด';
        $('tkUrgent').textContent = urgent.toLocaleString('th-TH');
    }

    function renderYears() {
        var box = $('tkYears');
        box.textContent = '';
        var years = { 1: { total: 0, low: 0 }, 2: { total: 0, low: 0 }, 3: { total: 0, low: 0 }, 4: { total: 0, low: 0 } };
        rows.forEach(function (x) {
            var k = x.year || '';
            years[k] = years[k] || { total: 0, low: 0 };
            years[k].total++;
            if (x.st.key === 'low' || x.st.key === 'urgent') {
                years[k].low++;
            }
        });
        var keys = Object.keys(years).sort(function (a, b) { return (a || '99') - (b || '99'); });
        keys.forEach(function (k) {
            var y = years[k];
            var share = y.total ? 100 * y.low / y.total : 0;
            var level = !y.total ? 'is-empty' : share >= 10 ? 'is-high' : y.low ? 'is-some' : 'is-none';
            var b = el('button', 'tk-year ' + level);
            b.type = 'button';
            b.dataset.year = k;
            b.disabled = !y.total;
            b.setAttribute('aria-pressed', String(state.year === k));
            b.setAttribute('aria-label', (k ? 'ชั้นปีที่ ' + k : 'ไม่ระบุชั้นปี') + ' ต่ำกว่าเกณฑ์ ' + y.low + ' จาก ' + y.total + ' คน');
            b.appendChild(el('span', 'tk-year__badge', k || '?'));
            var name = el('span', 'tk-year__name');
            name.appendChild(el('b', '', k ? 'ชั้นปีที่ ' + k : 'ไม่ระบุชั้นปี'));
            name.appendChild(el('small', '', y.total ? 'นิสิต ' + y.total + ' คน' : 'ไม่มีนิสิต'));
            b.appendChild(name);
            var bar = el('span', 'rc-meter tk-meter');
            var fill = el('span', 'rc-meter__fill' + (share >= 10 ? ' is-low' : ''));
            fill.style.width = Math.min(100, share) + '%';
            bar.appendChild(fill);
            b.appendChild(bar);
            var num = el('span', 'tk-year__num');
            num.appendChild(el('b', '', String(y.low)));
            num.appendChild(el('small', '', 'คนต่ำกว่าเกณฑ์'));
            b.appendChild(num);
            b.appendChild(el('span', 'tk-year__pct', y.total ? Math.round(share) + '%' : '—'));
            box.appendChild(b);
        });
    }

    function filtered() {
        var q = $('tkSearch').value.trim().toLowerCase();
        return rows.filter(function (x) {
            return (state.year === '' || x.year === state.year)
                && (state.show === 'all' || (state.show === 'urgent' ? x.st.key === 'urgent' : (x.st.key === 'low' || x.st.key === 'urgent')))
                && (!q || (String(x.code || '') + ' ' + String(x.name || '')).toLowerCase().indexOf(q) !== -1);
        }).sort(function (a, b) {
            var la = a.p ? a.p.low.length : 0;
            var lb = b.p ? b.p.low.length : 0;
            if (la !== lb) {
                return lb - la;
            }
            var va = a.p && a.p.avg !== null ? a.p.avg : 999;
            var vb = b.p && b.p.avg !== null ? b.p.avg : 999;
            return va - vb || String(a.code || '').localeCompare(String(b.code || ''));
        });
    }

    function renderList() {
        var list = filtered();
        var titles = { low: 'นิสิตที่ต่ำกว่าเกณฑ์', urgent: 'ติดตามเร่งด่วน', all: 'นิสิตทั้งหมด' };
        $('tkListText').textContent = titles[state.show] + (state.year ? ' · ชั้นปีที่ ' + state.year : '') + ' (' + list.length + ')';
        var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
        state.page = Math.min(state.page, pages);
        var nav = $('tkPager');
        nav.textContent = '';
        for (var i = 1; i <= pages && pages > 1; i++) {
            var pb = el('button', 'pager__btn' + (i === state.page ? ' is-current' : ''), String(i));
            pb.type = 'button';
            pb.dataset.page = i;
            pb.setAttribute('aria-label', 'หน้า ' + i);
            nav.appendChild(pb);
        }
        if (!list.length) {
            emptyRow('ไม่พบนิสิตตามตัวกรองนี้');
            $('tkCount').textContent = '';
            return;
        }
        var start = state.printing ? 0 : (state.page - 1) * PAGE_SIZE;
        var shown = state.printing ? list : list.slice(start, start + PAGE_SIZE);
        var body = $('tkRows');
        body.textContent = '';
        var term = $('tkTerm').value;
        shown.forEach(function (x) {
            var tr = el('tr');
            var who = el('td');
            var wrap = el('div', 'au-user');
            var av = el('span', 'au-avatar', T.initials(x.name));
            av.setAttribute('aria-hidden', 'true');
            wrap.appendChild(av);
            var t = el('div');
            t.appendChild(el('b', 'block', x.name || '—'));
            t.appendChild(el('small', 'muted', x.code || ''));
            wrap.appendChild(t);
            who.appendChild(wrap);
            tr.appendChild(who);
            tr.appendChild(el('td', '', x.program ? x.program + (x.year ? ' · ปี ' + x.year : '') : (x.year ? 'ปี ' + x.year : 'ไม่อยู่ในทะเบียนหลักสูตร')));
            var lowCell = el('td');
            var chips = el('div', 'tk-lows');
            if (x.p && x.p.low.length) {
                x.p.low.forEach(function (c) { chips.appendChild(el('span', 'qb-pill is-bad', T.courseName(c) + ' · ' + T.pct(c.pct))); });
            } else {
                chips.appendChild(el('span', 'muted', x.p && x.p.taken ? 'ไม่มี' : 'ยังไม่มีผลสอบ'));
            }
            lowCell.appendChild(chips);
            tr.appendChild(lowCell);
            tr.appendChild(el('td', 'center nowrap tk-avg' + (x.p && x.p.low.length ? ' is-low' : ''), x.p ? T.pct(x.p.avg) : '—'));
            var st = el('td');
            st.appendChild(el('span', 'badge ' + x.st.badge, x.st.label));
            tr.appendChild(st);
            var act = el('td', 'center tk-noprint');
            var a = el('a', 'btn btn--secondary btn--sm', 'ดูรายคน');
            a.href = Api.url('/?view=results&student=' + encodeURIComponent(x.id) + '&term=' + encodeURIComponent(term));
            a.setAttribute('aria-label', 'ดูผลสอบของ ' + (x.name || x.code));
            act.appendChild(a);
            tr.appendChild(act);
            body.appendChild(tr);
        });
        $('tkCount').textContent = 'แสดง ' + (start + 1) + ' – ' + (start + shown.length) + ' จาก ' + list.length + ' คน';
    }

    // ---------- เหตุการณ์ ----------
    $('tkTerm').addEventListener('change', function () { state.page = 1; load(); });
    $('tkProgram').addEventListener('change', function () {
        state.page = 1;
        state.year = '';
        if (data) {
            build();
        }
    });
    $('tkSearch').addEventListener('input', function () {
        state.page = 1;
        if (data) {
            renderList();
        }
    });
    $('tkYears').addEventListener('click', function (e) {
        var b = e.target.closest('[data-year]');
        if (!b) {
            return;
        }
        state.year = state.year === b.dataset.year ? '' : b.dataset.year;
        state.page = 1;
        renderYears();
        renderList();
    });
    root.querySelector('.tk-chips').addEventListener('click', function (e) {
        var b = e.target.closest('[data-show]');
        if (!b) {
            return;
        }
        state.show = b.dataset.show;
        state.page = 1;
        root.querySelectorAll('.tk-chips [data-show]').forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); });
        if (data) {
            renderList();
        }
    });
    $('tkPager').addEventListener('click', function (e) {
        var b = e.target.closest('[data-page]');
        if (b) {
            state.page = Number(b.dataset.page);
            renderList();
        }
    });

    // ---------- ส่งออก ----------
    $('tkCsv').addEventListener('click', function () {
        var term = $('tkTerm').selectedOptions[0] ? $('tkTerm').selectedOptions[0].textContent.replace(/\s*\(.*\)$/, '') : '';
        var out = [['รหัสนิสิต', 'ชื่อ-นามสกุล', 'หลักสูตร', 'ชั้นปี', 'วิชาที่ต่ำกว่าเกณฑ์', 'จำนวนวิชาที่ต่ำกว่าเกณฑ์', 'คะแนนเฉลี่ย (%)', 'ชุดสอบที่ส่งแล้ว', 'สถานะ']];
        filtered().forEach(function (x) {
            out.push([
                x.code || '', x.name || '', x.program, x.year,
                x.p ? x.p.low.map(function (c) { return T.courseName(c) + ' (' + T.pct(c.pct) + ')'; }).join('; ') : '',
                x.p ? x.p.low.length : 0,
                x.p && x.p.avg !== null ? x.p.avg.toFixed(1) : '',
                x.p ? x.p.taken : 0,
                x.st.label
            ]);
        });
        T.csv(out, 'ติดตามผลการสอบ_' + term.replace('/', '-') + '.csv');
    });

    $('tkPrint').addEventListener('click', function () { window.print(); });
    window.addEventListener('beforeprint', function () {
        if (data) {
            state.printing = true;
            renderList();
        }
    });
    window.addEventListener('afterprint', function () {
        if (state.printing) {
            state.printing = false;
            renderList();
        }
    });
})();
