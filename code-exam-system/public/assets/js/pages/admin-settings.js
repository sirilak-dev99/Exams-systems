(function () {
    'use strict';

    var root = document.getElementById('adminSettings');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

    // ---------- สถานะ ----------
    var settings = [];
    var inputs = {};
    var saving = false;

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

    function fmtNum(v) {
        var n = Number(v);
        return isFinite(n) ? String(n) : String(v);
    }

    function dayTime(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        if (!m) {
            return '';
        }
        return +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) + ' ' + m[4] + ':' + m[5] + ' น.';
    }

    function unitOf(s) {
        var m = /\(([^)]+)\)\s*$/.exec(s.label || '');
        if (m) {
            return m[1];
        }
        if (/attempts|threshold/.test(s.key)) {
            return 'ครั้ง';
        }
        if (/percent/.test(s.key)) {
            return '%';
        }
        if (/_min$/.test(s.key)) {
            return 'นาที';
        }
        return /_mb$/.test(s.key) ? 'MB' : '';
    }

    function nameOf(s) {
        return (s.label || s.key).replace(/\s*\([^)]+\)\s*$/, '');
    }

    function withUnit(v, unit) {
        return fmtNum(v) + (unit ? (unit === '%' ? '' : ' ') + unit : '');
    }

    function groupIcon(g) {
        var tpl = $('asIcons');
        var src = tpl.content.querySelector('[data-g="' + g + '"]') || tpl.content.querySelector('[data-g="default"]');
        return src.firstElementChild.cloneNode(true);
    }

    function current(s) {
        var box = inputs[s.key];
        return box ? box.input.value.trim() : '';
    }

    function isDirty(s) {
        var v = current(s);
        return v === '' || Number(v) !== Number(s.value);
    }

    function dirtyList() {
        return settings.filter(isDirty);
    }

    function setFieldError(key, text) {
        var box = inputs[key];
        if (!box) {
            return;
        }
        box.error.textContent = text || '';
        box.error.hidden = !text;
        if (text) {
            box.input.setAttribute('aria-invalid', 'true');
        } else {
            box.input.removeAttribute('aria-invalid');
        }
    }

    function localCheck(s) {
        var v = current(s);
        if (v === '') {
            return 'กรุณากรอกค่า';
        }
        var n = Number(v);
        if (!isFinite(n)) {
            return 'กรุณากรอกเป็นตัวเลข';
        }
        if (s.type === 'int' && Math.floor(n) !== n) {
            return 'กรุณากรอกเป็นจำนวนเต็ม';
        }
        if (s.min !== null && s.min !== undefined && n < Number(s.min) || s.max !== null && s.max !== undefined && n > Number(s.max)) {
            return 'กรอกได้ระหว่าง ' + fmtNum(s.min) + '–' + fmtNum(s.max);
        }
        return '';
    }

    // ---------- สรุป ----------
    function renderSummary() {
        var groups = {};
        var custom = settings.filter(function (x) {
            groups[x.group || 'other'] = 1;
            return Number(x.value) !== Number(x.default_value);
        });
        $('stAll').textContent = settings.length + ' รายการ';
        $('stAllSub').textContent = 'แบ่งเป็น ' + Object.keys(groups).length + ' หมวด';
        $('stCustom').textContent = custom.length + ' รายการ';
        $('stCustomSub').textContent = custom.length ? custom.map(nameOf).slice(0, 2).join(', ') + (custom.length > 2 ? ' และอื่น ๆ' : '') : 'ทุกค่าเป็นค่าเริ่มต้นของระบบ';
        $('stCustomSub').title = custom.map(nameOf).join(', ');
        var idle = settings.filter(function (x) { return x.key === 'idle_timeout_min'; })[0];
        if (idle) {
            $('stIdle').textContent = fmtNum(idle.value) + ' นาที';
        }
        var last = settings.filter(function (x) { return x.updated_by_name && x.updated_at; }).sort(function (a, b) {
            return a.updated_at < b.updated_at ? 1 : -1;
        })[0];
        $('stLast').textContent = last ? dayTime(last.updated_at).replace(/ \d{2}:\d{2} น\.$/, '') : 'ยังไม่มี';
        $('stLastSub').textContent = last ? 'โดย ' + last.updated_by_name : 'ยังไม่มีการแก้ไขจากผู้ดูแล';
        $('stLastSub').title = last ? nameOf(last) : '';
    }

    // ---------- แถบบันทึก ----------
    function syncBar() {
        var n = dirtyList().length;
        $('asDirty').textContent = n ? 'แก้ไขแล้ว ' + n + ' รายการ' : 'ยังไม่มีการแก้ไข';
        $('asSubmit').disabled = !n || saving;
        $('asUndo').disabled = !n || saving;
        $('asSave').classList.toggle('is-dirty', n > 0);
        settings.forEach(function (s) {
            var box = inputs[s.key];
            if (box) {
                box.row.classList.toggle('is-changed', isDirty(s));
                box.reset.hidden = Number(current(s)) === Number(s.default_value);
                box.state.textContent = isDirty(s) ? 'ยังไม่บันทึก' : Number(s.value) === Number(s.default_value) ? 'ใช้ค่าเริ่มต้น' : 'ปรับแล้ว';
                box.state.className = 'st-state st-state--' + (isDirty(s) ? 'dirty' : Number(s.value) === Number(s.default_value) ? 'default' : 'custom');
            }
        });
    }

    // ---------- วาดรายการ ----------
    function render() {
        var holder = $('asGroups');
        holder.textContent = '';
        inputs = {};
        var groups = [];
        var byKey = {};
        settings.forEach(function (s) {
            var g = s.group || 'other';
            if (!byKey[g]) {
                byKey[g] = { key: g, label: s.group_label || 'อื่น ๆ', items: [] };
                groups.push(byKey[g]);
            }
            byKey[g].items.push(s);
        });
        if (!groups.length) {
            var card = el('div', 'card');
            var e = el('div', 'empty empty--sm');
            e.appendChild(el('b', '', 'ยังไม่มีค่าที่ปรับได้'));
            card.appendChild(e);
            holder.appendChild(card);
            return;
        }
        groups.forEach(function (g) {
            var sec = el('section', 'card card--flush as-group');
            var head = el('div', 'card__head');
            var h = el('h2');
            h.id = 'asG-' + g.key;
            h.appendChild(groupIcon(g.key));
            h.appendChild(el('span', '', g.label));
            head.appendChild(h);
            head.appendChild(el('span', 'as-group__count', g.items.length + ' รายการ'));
            sec.setAttribute('aria-labelledby', h.id);
            sec.appendChild(head);
            var list = el('div', 'as-list');
            g.items.forEach(function (s) {
                list.appendChild(row(s));
            });
            sec.appendChild(list);
            holder.appendChild(sec);
        });
        $('asSave').hidden = false;
        renderSummary();
        syncBar();
    }

    function row(s) {
        var id = 'as-' + s.key;
        var unit = unitOf(s);
        var r = el('div', 'as-row');
        var info = el('div', 'as-row__info');
        var top = el('div', 'st-row__top');
        var lab = el('label', 'field__label', nameOf(s));
        lab.htmlFor = id;
        top.appendChild(lab);
        var state = el('span', 'st-state');
        top.appendChild(state);
        info.appendChild(top);
        if (s.description) {
            info.appendChild(el('p', 'as-row__desc', s.description));
        }
        var meta = el('p', 'st-meta');
        meta.id = id + '-meta';
        meta.appendChild(el('span', 'st-chip', 'ค่าเริ่มต้น ' + withUnit(s.default_value, unit)));
        if (s.min !== null && s.min !== undefined && s.max !== null && s.max !== undefined) {
            meta.appendChild(el('span', 'st-chip', 'กรอกได้ ' + fmtNum(s.min) + '–' + withUnit(s.max, unit)));
        }
        if (s.updated_by_name) {
            meta.appendChild(el('span', 'st-meta__who', 'แก้ล่าสุด ' + (s.updated_at ? dayTime(s.updated_at) + ' ' : '') + 'โดย ' + s.updated_by_name));
        }
        info.appendChild(meta);
        r.appendChild(info);

        var ctl = el('div', 'as-row__ctl');
        var wrap = el('div', 'st-input');
        var input = el('input', 'input as-row__input');
        input.type = 'number';
        input.id = id;
        input.name = s.key;
        input.inputMode = s.type === 'int' ? 'numeric' : 'decimal';
        input.step = s.type === 'int' ? '1' : 'any';
        if (s.min !== null && s.min !== undefined) {
            input.min = String(s.min);
        }
        if (s.max !== null && s.max !== undefined) {
            input.max = String(s.max);
        }
        input.value = fmtNum(s.value);
        input.setAttribute('aria-describedby', meta.id + ' ' + id + '-err');
        input.addEventListener('input', function () {
            setFieldError(s.key, '');
            syncBar();
        });
        input.addEventListener('blur', function () {
            if (isDirty(s)) {
                setFieldError(s.key, localCheck(s));
            }
        });
        wrap.appendChild(input);
        if (unit) {
            var u = el('span', 'st-input__unit', unit);
            u.setAttribute('aria-hidden', 'true');
            wrap.appendChild(u);
        }
        ctl.appendChild(wrap);
        var reset = el('button', 'link-btn as-row__reset', 'ใช้ค่าเริ่มต้น (' + withUnit(s.default_value, unit) + ')');
        reset.type = 'button';
        reset.setAttribute('aria-label', 'ใช้ค่าเริ่มต้นของ ' + nameOf(s));
        reset.addEventListener('click', function () {
            input.value = fmtNum(s.default_value);
            setFieldError(s.key, '');
            syncBar();
            input.focus();
        });
        ctl.appendChild(reset);
        var err = el('span', 'field__error');
        err.id = id + '-err';
        err.hidden = true;
        ctl.appendChild(err);
        r.appendChild(ctl);
        inputs[s.key] = { row: r, input: input, error: err, reset: reset, state: state };
        return r;
    }

    // ---------- โหลด ----------
    function load() {
        Api.get('/api/admin/settings').then(function (res) {
            if (!res.ok) {
                var holder = $('asGroups');
                holder.textContent = '';
                var card = el('div', 'card');
                var e = el('div', 'empty empty--sm');
                e.appendChild(el('b', '', 'โหลดการตั้งค่าไม่สำเร็จ'));
                e.appendChild(el('span', '', res.error && res.error.message ? res.error.message : 'ลองรีเฟรชหน้าอีกครั้ง'));
                card.appendChild(e);
                holder.appendChild(card);
                return;
            }
            settings = res.data.settings || [];
            render();
        });
    }

    // ---------- บันทึก ----------
    $('asForm').addEventListener('submit', function (e) {
        e.preventDefault();
        if (saving) {
            return;
        }
        $('asError').hidden = true;
        var changed = dirtyList();
        if (!changed.length) {
            return;
        }
        var firstBad = null;
        changed.forEach(function (s) {
            var msg = localCheck(s);
            setFieldError(s.key, msg);
            if (msg && !firstBad) {
                firstBad = inputs[s.key].input;
            }
        });
        if (firstBad) {
            firstBad.focus();
            return;
        }
        var body = { settings: {}, reason: $('asReason').value.trim() };
        changed.forEach(function (s) {
            body.settings[s.key] = Number(current(s));
        });
        saving = true;
        $('asSubmit').textContent = 'กำลังบันทึก…';
        syncBar();
        Api.post('/api/admin/settings', body, { quiet: true }).then(function (res) {
            saving = false;
            $('asSubmit').textContent = 'บันทึกการตั้งค่า';
            if (!res.ok) {
                var errs = res.error && res.error.errors || {};
                var focusEl = null;
                Object.keys(errs).forEach(function (k) {
                    if (inputs[k]) {
                        setFieldError(k, errs[k]);
                        focusEl = focusEl || inputs[k].input;
                    }
                });
                $('asErrorText').textContent = res.error && res.error.message ? res.error.message : 'ลองอีกครั้ง';
                $('asError').hidden = false;
                syncBar();
                (focusEl || $('asError')).focus();
                return;
            }
            settings = res.data.settings || settings;
            $('asReason').value = '';
            render();
            UI.toast('บันทึกการตั้งค่า ' + changed.length + ' รายการแล้ว');
        });
    });

    $('asUndo').addEventListener('click', function () {
        settings.forEach(function (s) {
            if (inputs[s.key]) {
                inputs[s.key].input.value = fmtNum(s.value);
                setFieldError(s.key, '');
            }
        });
        $('asError').hidden = true;
        syncBar();
    });

    window.addEventListener('beforeunload', function (e) {
        if (!saving && dirtyList().length) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    load();
})();
