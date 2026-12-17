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

    // ---------- ตาราง ----------
    var page = 1;
    var seq = 0;

    function load() {
        var my = ++seq;
        Api.get(query(PAGE_SIZE, (page - 1) * PAGE_SIZE)).then(function (res) {
            if (my !== seq) {
                return;
            }
            if (!res.ok) {
                setAlert($('lgError'), res.error.message);
                render([], 0);
                return;
            }
            setAlert($('lgError'), '');
            render(res.data.logs || [], Number(res.data.total) || 0);
        });
    }

    function render(logs, total) {
        var body = $('lgRows');
        body.textContent = '';
        if (!logs.length) {
            var tr0 = el('tr');
            var td0 = el('td');
            td0.colSpan = 5;
            var e = el('div', 'empty');
            e.appendChild(el('b', '', total ? 'ไม่มีรายการในหน้านี้' : 'ไม่พบประวัติตามตัวกรอง'));
            td0.appendChild(e);
            tr0.appendChild(td0);
            body.appendChild(tr0);
        }
        logs.forEach(function (l) {
            var tr = el('tr');
            tr.appendChild(el('td', 'nowrap', when(l.attempted_at)));
            var who = el('td');
            who.appendChild(el('b', 'block', l.display_name || l.identifier || '—'));
            who.appendChild(el('small', 'muted', l.display_name ? (l.student_code || l.user_email || l.identifier || '') : l.failure_reason === 'user_not_found' ? 'ไม่พบบัญชีนี้ในระบบ' : 'บัญชีที่กรอก'));
            tr.appendChild(who);
            var st = el('td');
            st.appendChild(el('span', 'badge ex-status--' + (l.is_success ? 'published' : 'archived'), l.is_success ? 'สำเร็จ' : 'ไม่สำเร็จ'));
            if (!l.is_success) {
                st.appendChild(el('small', 'block muted', reasonText(l.failure_reason)));
            }
            tr.appendChild(st);
            tr.appendChild(el('td', 'nowrap', l.ip_address || '—'));
            var dv = el('td', 'nowrap', device(l.user_agent));
            dv.title = l.user_agent || '';
            tr.appendChild(dv);
            body.appendChild(tr);
        });
        var start = (page - 1) * PAGE_SIZE;
        $('lgCount').textContent = logs.length ? 'แสดง ' + (start + 1) + ' – ' + (start + logs.length) + ' จาก ' + total + ' รายการ' : '';
        pager(Math.max(1, Math.ceil(total / PAGE_SIZE)));
    }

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
