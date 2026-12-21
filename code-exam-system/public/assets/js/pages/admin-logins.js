(function () {
    'use strict';

    var root = document.getElementById('adminLogins');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var PAGE_SIZE = 20;
    var EXPORT_PAGE = 200;
    var EXPORT_MAX = 20000;
    var reasons = {
        invalid_password: 'รหัสผ่านไม่ถูกต้อง',
        user_not_found: 'ไม่พบบัญชีนี้',
        account_inactive: 'บัญชีถูกปิดใช้งาน',
        rate_limited: 'ลองผิดบ่อยเกินไป',
        unknown: 'ไม่ทราบสาเหตุ'
    };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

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

    function when(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) + ' ' + m[4] + ':' + m[5] : '—';
    }

    function reasonText(r) {
        return reasons[r] || r || reasons.unknown;
    }

    function device(ua) {
        ua = String(ua || '');
        if (!ua) {
            return '—';
        }
        var os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
        var br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /curl/.test(ua) ? 'curl' : 'อื่น ๆ';
        return br + (os ? ' · ' + os : '');
    }

    function setAlert(box, msg) {
        box.querySelector('b').textContent = msg || '';
        box.hidden = !msg;
    }

    function query(limit, offset) {
        var p = new URLSearchParams({ limit: limit, offset: offset });
        if ($('lgFrom').value) {
            p.set('date_from', $('lgFrom').value);
        }
        if ($('lgTo').value) {
            p.set('date_to', $('lgTo').value);
        }
        if ($('lgResult').value !== '') {
            p.set('is_success', $('lgResult').value);
        }
        if ($('lgSearch').value.trim()) {
            p.set('q', $('lgSearch').value.trim());
        }
        return '/api/admin/login-logs?' + p.toString();
    }

    // ---------- สรุป ----------
    Api.get('/api/admin/login-logs/summary?window_min=1440').then(function (res) {
        if (!res.ok) {
            return;
        }
        var o = res.data.overview || {};
        var total = Number(o.total_attempts) || 0;
        var ok = Number(o.success_count) || 0;
        var fail = Number(o.failed_count) || 0;
        var ips = Number(o.unique_failed_ips) || 0;
        var limit = Number(res.data.failed_threshold) || 0;
        $('lgStatTotal').textContent = total + ' ครั้ง';
        $('lgStatOk').textContent = ok + ' ครั้ง';
        $('lgStatOkSub').textContent = total ? 'คิดเป็น ' + Math.round(ok * 100 / total) + '% ของทั้งหมด' : 'ยังไม่มีการเข้าสู่ระบบ';
        $('lgStatFail').textContent = fail + ' ครั้ง';
        $('lgSumHint').textContent = limit ? 'เตือนเมื่อผิดซ้ำ ' + limit + ' ครั้ง' : 'รหัสผ่านหรือบัญชีไม่ถูกต้อง';
        $('lgStatIps').textContent = ips + ' IP';
        $('lgStatIpsSub').textContent = ips ? 'ดูได้ในตารางด้านล่าง' : 'ไม่พบ IP ที่น่าสงสัย';
        var list = $('lgFlagList');
        (res.data.flagged_identifiers || []).forEach(function (f) {
            list.appendChild(el('li', '', f.identifier + ' · ผิด ' + f.failed_attempts + ' ครั้ง จาก ' + f.distinct_ips + ' IP · ล่าสุด ' + when(f.last_attempt_at)));
        });
        (res.data.flagged_ips || []).forEach(function (f) {
            list.appendChild(el('li', '', 'IP ' + f.ip_address + ' · ผิด ' + f.failed_attempts + ' ครั้ง กับ ' + f.distinct_identifiers + ' บัญชี · ล่าสุด ' + when(f.last_attempt_at)));
        });
        $('lgFlags').hidden = !list.children.length;
    });

    // ---------- ไทม์ไลน์ ----------
    var page = 1;
    var seq = 0;
    var BURST_MIN = 3;
    var dayNames = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
    var monthNames = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
    var methods = { password: 'รหัสผ่าน', google: 'Google', sso: 'SSO' };

    function load() {
        var my = ++seq;
        $('lgRows').setAttribute('aria-busy', 'true');
        Api.get(query(PAGE_SIZE, (page - 1) * PAGE_SIZE)).then(function (res) {
            if (my !== seq) {
                return;
            }
            $('lgRows').removeAttribute('aria-busy');
            if (!res.ok) {
                setAlert($('lgError'), res.error.message);
                render([], 0);
                return;
            }
            setAlert($('lgError'), '');
            render(res.data.logs || [], Number(res.data.total) || 0);
        });
    }

    function isOk(l) {
        return !!l.is_success && l.is_success !== '0';
    }

    function dayKey(v) {
        return String(v || '').slice(0, 10);
    }

    function clock(v) {
        var m = /[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(v || ''));
        return m ? m[1] + ':' + m[2] + ':' + (m[3] || '00') : '—';
    }

    function timeEl(v, cls) {
        var t = clock(v);
        var node = el('span', cls || 'lgt__time');
        node.appendChild(el('b', '', t.slice(0, 5)));
        if (t.length > 5) {
            node.appendChild(el('small', '', t.slice(5)));
        }
        return node;
    }

    function dayHead(key) {
        var head = el('h3', 'lgt__dayhead');
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
        var d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
        var cal = el('span', 'lgt__cal');
        cal.setAttribute('aria-hidden', 'true');
        cal.appendChild(el('b', '', d ? String(d.getDate()) : '–'));
        cal.appendChild(el('small', '', d ? months[d.getMonth()] : ''));
        head.appendChild(cal);
        var name = el('span', 'lgt__dayname');
        var today = new Date();
        var y = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
        var rel = !d ? '' : d.toDateString() === today.toDateString() ? 'วันนี้' : d.toDateString() === y.toDateString() ? 'เมื่อวาน' : '';
        var full = d ? 'วัน' + dayNames[d.getDay()] + 'ที่ ' + d.getDate() + ' ' + monthNames[d.getMonth()] + ' ' + (d.getFullYear() + 543) : key;
        name.appendChild(el('b', '', rel || full));
        name.appendChild(el('small', '', rel ? full : ''));
        head.appendChild(name);
        var stats = el('span', 'lgt__daystats');
        head.appendChild(stats);
        return { head: head, name: name, stats: stats };
    }

    function dayQuery(key, failOnly) {
        var p = new URLSearchParams({ limit: 1, offset: 0, date_from: key, date_to: key });
        if (failOnly) {
            p.set('is_success', '0');
        } else if ($('lgResult').value !== '') {
            p.set('is_success', $('lgResult').value);
        }
        if ($('lgSearch').value.trim()) {
            p.set('q', $('lgSearch').value.trim());
        }
        return '/api/admin/login-logs?' + p.toString();
    }

    function fillDayStats(key, box, my) {
        var calls = [Api.get(dayQuery(key, false))];
        if ($('lgResult').value === '') {
            calls.push(Api.get(dayQuery(key, true)));
        }
        Promise.all(calls).then(function (r) {
            if (my !== seq || !r[0].ok) {
                return;
            }
            var all = Number(r[0].data.total) || 0;
            box.textContent = '';
            box.appendChild(el('span', 'lgt__pill', 'ทั้งวัน ' + all.toLocaleString('th-TH') + ' ครั้ง'));
            if (r[1] && r[1].ok) {
                var fail = Number(r[1].data.total) || 0;
                box.appendChild(el('span', 'lgt__pill ' + (fail ? 'lgt__pill--fail' : 'lgt__pill--ok'), fail ? 'ไม่สำเร็จ ' + fail.toLocaleString('th-TH') : 'ไม่มีครั้งที่ไม่สำเร็จ'));
            }
        });
    }

    function pivot(value) {
        $('lgSearch').value = value;
        $('lgResult').value = '';
        page = 1;
        load();
        var f = document.querySelector('.au-filters');
        if (f && f.scrollIntoView) {
            f.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        $('lgSearch').focus({ preventScroll: true });
    }

    function detailItem(dl, label, value, mono) {
        if (value === null || value === undefined || value === '') {
            return;
        }
        var wrap = el('div');
        wrap.appendChild(el('dt', '', label));
        wrap.appendChild(el('dd', mono ? 'lgt__mono' : '', String(value)));
        dl.appendChild(wrap);
    }

    function details(l) {
        var box = el('div', 'lgt__detail');
        box.hidden = true;
        var dl = el('dl', 'lgt__facts');
        detailItem(dl, 'เวลา', when(l.attempted_at) + ':' + clock(l.attempted_at).slice(6) + ' น.');
        detailItem(dl, 'ผลลัพธ์', isOk(l) ? 'สำเร็จ' : 'ไม่สำเร็จ · ' + reasonText(l.failure_reason));
        detailItem(dl, 'ชื่อผู้ใช้ที่กรอก', l.identifier, true);
        detailItem(dl, 'บัญชีในระบบ', l.display_name ? l.display_name + (l.user_email ? ' · ' + l.user_email : '') : 'ไม่พบบัญชีที่ตรงกัน');
        detailItem(dl, 'รหัสนิสิต', l.student_code, true);
        detailItem(dl, 'ช่องทาง', methods[l.login_method] || l.login_method);
        detailItem(dl, 'IP', l.ip_address, true);
        detailItem(dl, 'อุปกรณ์', l.user_agent, true);
        box.appendChild(dl);
        var acts = el('div', 'lgt__acts');
        if (l.identifier) {
            var b1 = el('button', 'btn btn--secondary btn--sm', 'ดูทุกครั้งของบัญชีนี้');
            b1.type = 'button';
            b1.addEventListener('click', function () { pivot(l.identifier); });
            acts.appendChild(b1);
        }
        if (l.ip_address) {
            var b2 = el('button', 'btn btn--ghost btn--sm', 'ดูทุกครั้งจาก IP นี้');
            b2.type = 'button';
            b2.addEventListener('click', function () { pivot(l.ip_address); });
            acts.appendChild(b2);
        }
        box.appendChild(acts);
        return box;
    }

    function toggle(btn, panel) {
        var open = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        panel.hidden = !open;
    }

    var rowSeq = 0;

    function row(l) {
        var ok = isOk(l);
        var li = el('li', 'lgt__item' + (ok ? '' : ' lgt__item--fail'));
        var btn = el('button', 'lgt__row');
        btn.type = 'button';
        btn.setAttribute('aria-expanded', 'false');
        var id = 'lgd' + (++rowSeq);
        btn.setAttribute('aria-controls', id);
        btn.appendChild(timeEl(l.attempted_at));
        var ico = el('span', 'lgt__ico', ok ? '✓' : '✕');
        ico.setAttribute('role', 'img');
        ico.setAttribute('aria-label', ok ? 'สำเร็จ' : 'ไม่สำเร็จ');
        btn.appendChild(ico);
        var who = el('span', 'lgt__who');
        who.appendChild(el('b', '', l.display_name || l.identifier || 'ไม่ทราบบัญชี'));
        var sub = ok ? (l.student_code ? l.student_code + ' · นิสิต' : l.user_email || l.identifier || '') : reasonText(l.failure_reason) + (l.display_name ? ' · ' + (l.user_email || l.identifier || '') : '');
        who.appendChild(el('small', '', sub));
        btn.appendChild(who);
        btn.appendChild(el('span', 'lgt__dev', device(l.user_agent)));
        btn.appendChild(el('span', 'lgt__ip', l.ip_address || '—'));
        var chev = el('span', 'lgt__chev', '›');
        chev.setAttribute('aria-hidden', 'true');
        btn.appendChild(chev);
        li.appendChild(btn);
        var panel = details(l);
        panel.id = id;
        li.appendChild(panel);
        btn.addEventListener('click', function () { toggle(btn, panel); });
        return li;
    }

    function burst(list) {
        var first = list[0];
        var li = el('li', 'lgt__item lgt__item--burst');
        var btn = el('button', 'lgt__row');
        btn.type = 'button';
        btn.setAttribute('aria-expanded', 'false');
        var id = 'lgd' + (++rowSeq);
        btn.setAttribute('aria-controls', id);
        var range = el('span', 'lgt__time lgt__time--range');
        range.appendChild(el('b', '', clock(list[list.length - 1].attempted_at).slice(0, 5)));
        range.appendChild(el('small', '', 'ถึง ' + clock(first.attempted_at).slice(0, 5)));
        btn.appendChild(range);
        var ico = el('span', 'lgt__ico', '!');
        ico.setAttribute('role', 'img');
        ico.setAttribute('aria-label', 'ไม่สำเร็จติดกัน');
        btn.appendChild(ico);
        var who = el('span', 'lgt__who');
        var title = el('b', '');
        title.appendChild(el('span', 'lgt__burst', list.length + ' ครั้งติดกัน'));
        title.appendChild(document.createTextNode(first.display_name || first.identifier || 'ไม่ทราบบัญชี'));
        who.appendChild(title);
        var reasonsSeen = {};
        list.forEach(function (l) { reasonsSeen[reasonText(l.failure_reason)] = true; });
        who.appendChild(el('small', '', Object.keys(reasonsSeen).join(', ')));
        btn.appendChild(who);
        var devs = {};
        var ips = {};
        list.forEach(function (l) { devs[device(l.user_agent)] = true; ips[l.ip_address || '—'] = true; });
        btn.appendChild(el('span', 'lgt__dev', Object.keys(devs).join(', ')));
        btn.appendChild(el('span', 'lgt__ip', Object.keys(ips).length > 1 ? Object.keys(ips).length + ' IP' : Object.keys(ips)[0]));
        var chev = el('span', 'lgt__chev', '›');
        chev.setAttribute('aria-hidden', 'true');
        btn.appendChild(chev);
        li.appendChild(btn);
        var inner = el('ul', 'lgt__sub');
        inner.id = id;
        inner.hidden = true;
        list.forEach(function (l) { inner.appendChild(row(l)); });
        li.appendChild(inner);
        btn.addEventListener('click', function () { toggle(btn, inner); });
        return li;
    }

    function chunk(logs) {
        var out = [];
        var i = 0;
        while (i < logs.length) {
            var l = logs[i];
            var key = String(l.identifier || '').toLowerCase();
            var j = i + 1;
            if (!isOk(l) && key) {
                while (j < logs.length && !isOk(logs[j]) && String(logs[j].identifier || '').toLowerCase() === key && dayKey(logs[j].attempted_at) === dayKey(l.attempted_at)) {
                    j++;
                }
            }
            if (j - i >= BURST_MIN) {
                out.push(logs.slice(i, j));
                i = j;
            } else {
                out.push(l);
                i++;
            }
        }
        return out;
    }

    function render(logs, total) {
        var box = $('lgRows');
        box.textContent = '';
        rowSeq = 0;
        $('lgTotal').textContent = total ? 'ทั้งหมด ' + total.toLocaleString('th-TH') + ' ครั้ง' : '';
        if (!logs.length) {
            box.appendChild(el('div', 'lgt__empty', total ? 'ไม่มีรายการในหน้านี้' : 'ไม่พบประวัติตามตัวกรอง'));
        }
        var groups = [];
        logs.forEach(function (l) {
            var key = dayKey(l.attempted_at);
            if (!groups.length || groups[groups.length - 1].key !== key) {
                groups.push({ key: key, logs: [] });
            }
            groups[groups.length - 1].logs.push(l);
        });
        var my = seq;
        groups.forEach(function (g) {
            var sec = el('section', 'lgt__day');
            var dh = dayHead(g.key);
            g.dh = dh;
            sec.appendChild(dh.head);
            var ul = el('ul', 'lgt__list');
            chunk(g.logs).forEach(function (c) { ul.appendChild(Array.isArray(c) ? burst(c) : row(c)); });
            sec.appendChild(ul);
            box.appendChild(sec);
            fillDayStats(g.key, dh.stats, my);
        });
        var start = (page - 1) * PAGE_SIZE;
        if (start > 0 && groups.length) {
            Api.get(query(1, start - 1)).then(function (res) {
                var prev = res.ok ? (res.data.logs || [])[0] : null;
                if (my === seq && prev && dayKey(prev.attempted_at) === groups[0].key) {
                    groups[0].dh.name.appendChild(el('span', 'lgt__cont', 'ต่อจากหน้าก่อน'));
                }
            });
        }
        $('lgCount').textContent = logs.length ? 'แสดง ' + (start + 1).toLocaleString('th-TH') + ' – ' + (start + logs.length).toLocaleString('th-TH') + ' จาก ' + total.toLocaleString('th-TH') + ' ครั้ง' : '';
        pager(Math.max(1, Math.ceil(total / PAGE_SIZE)));
    }

    $('lgSize').addEventListener('change', function () {
        PAGE_SIZE = Number(this.value) || 20;
        page = 1;
        load();
    });

    function pager(pages) {
        var nav = $('lgPager');
        nav.textContent = '';
        if (pages < 2) {
            return;
        }
        var nums = [1, page - 1, page, page + 1, pages].filter(function (n, i, a) { return n >= 1 && n <= pages && a.indexOf(n) === i; }).sort(function (a, b) { return a - b; });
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
    }

    $('lgPager').addEventListener('click', function (e) {
        var b = e.target.closest('[data-page]');
        if (b) {
            page = Number(b.dataset.page);
            load();
        }
    });

    ['lgFrom', 'lgTo', 'lgResult'].forEach(function (id) {
        $(id).addEventListener('change', function () { page = 1; load(); });
    });
    var typing = null;
    $('lgSearch').addEventListener('input', function () {
        clearTimeout(typing);
        typing = setTimeout(function () { page = 1; load(); }, 300);
    });

    // ---------- ส่งออก ----------
    function fetchAll(offset, acc, total) {
        return Api.get(query(EXPORT_PAGE, offset)).then(function (res) {
            if (!res.ok) {
                return res;
            }
            var list = res.data.logs || [];
            total = Number(res.data.total) || 0;
            acc = acc.concat(list);
            if (list.length === EXPORT_PAGE && acc.length < total && acc.length < EXPORT_MAX) {
                $('lgExportText').textContent = 'กำลังเตรียม ' + acc.length + '/' + total;
                return fetchAll(offset + EXPORT_PAGE, acc, total);
            }
            return { ok: true, data: { logs: acc, total: total } };
        });
    }

    $('lgExport').addEventListener('click', function () {
        var btn = this;
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        fetchAll(0, [], 0).then(function (res) {
            btn.disabled = false;
            btn.removeAttribute('aria-busy');
            $('lgExportText').textContent = 'ส่งออก CSV';
            if (!res.ok) {
                setAlert($('lgError'), res.error.message);
                return;
            }
            var got = (res.data.logs || []).length;
            if (window.UI && UI.toast) {
                UI.toast(got < res.data.total ? 'ส่งออก ' + got + ' จาก ' + res.data.total + ' รายการ (สูงสุดต่อครั้ง) · กรองช่วงวันที่เพื่อแบ่งไฟล์' : 'ส่งออก ' + got + ' รายการแล้ว');
            }
            var esc = function (v) { return '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"'; };
            var rows = [['เวลา', 'ชื่อ', 'บัญชีที่กรอก', 'ผลลัพธ์', 'สาเหตุ', 'IP', 'อุปกรณ์']].concat((res.data.logs || []).map(function (l) {
                return [l.attempted_at, l.display_name || '', l.identifier || '', l.is_success ? 'สำเร็จ' : 'ไม่สำเร็จ', l.is_success ? '' : reasonText(l.failure_reason), l.ip_address || '', l.user_agent || ''];
            }));
            var csv = '﻿' + rows.map(function (r) { return r.map(esc).join(','); }).join('\r\n');
            var a = el('a');
            a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
            a.download = 'login-logs-' + new Date().toISOString().slice(0, 10) + '.csv';
            document.body.appendChild(a);
            a.click();
            a.remove();
        });
    });

    load();
})();
