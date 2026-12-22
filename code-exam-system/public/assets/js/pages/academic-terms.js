(function () {
    'use strict';

    var page = document.getElementById('termPage');
    if (!window.Api || !page) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var canManage = page.dataset.canManage === '1';
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var statusLabels = { active: 'ภาคปัจจุบัน', upcoming: 'ภาคถัดไป', inactive: 'ปิดใช้งาน', archived: 'จัดเก็บแล้ว' };
    var terms = [];
    var editing = null;

    try {
        terms = JSON.parse(document.getElementById('termData').textContent || '[]');
    } catch (e) {
        terms = [];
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
        if (text !== undefined && text !== null) {
            node.textContent = text;
        }
        return node;
    }

    function icon(path) {
        var s = el('span');
        s.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
        return s.firstChild;
    }

    var paths = {
        pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
        trash: '<path d="M4 7h16"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4h6v3"/>'
    };

    function thaiDate(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) : '—';
    }

    function toDay(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || '');
        return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : null;
    }

    function today() {
        var n = new Date();
        return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 864e5;
    }

    function span(t) {
        var a = toDay(t.start_date);
        var b = toDay(t.end_date);
        return a === null || b === null ? null : b - a + 1;
    }

    function weeks(t) {
        var days = span(t);
        if (days === null) {
            return '—';
        }
        return days >= 14 ? Math.round(days / 7) + ' สัปดาห์' : days + ' วัน';
    }

    function termName(n) {
        return n === 3 ? 'ภาคฤดูร้อน' : 'ภาค ' + n;
    }

    function label(t) {
        return termName(t.term_no) + '/' + t.academic_year;
    }

    function progress(t) {
        var a = toDay(t.start_date);
        var b = toDay(t.end_date);
        if (a === null || b === null) {
            return null;
        }
        var now = today();
        var total = b - a + 1;
        var done = Math.min(total, Math.max(0, now - a + 1));
        return {
            before: now < a,
            after: now > b,
            pct: Math.round(done / total * 100),
            week: Math.min(Math.ceil(total / 7), Math.max(1, Math.ceil(done / 7))),
            weeks: Math.ceil(total / 7),
            left: Math.max(0, b - now),
            until: Math.max(0, a - now)
        };
    }

    function setBusy(btn, busy) {
        btn.disabled = busy;
        if (busy) {
            btn.setAttribute('aria-busy', 'true');
        } else {
            btn.removeAttribute('aria-busy');
        }
    }

    function setFieldError(input, text) {
        var box = $(input.id + 'Error');
        input.setAttribute('aria-invalid', text ? 'true' : 'false');
        if (box) {
            box.textContent = text || '';
            box.hidden = !text;
        }
    }

    function setAlert(box, text) {
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    // ---------- ภาคปัจจุบัน ----------
    function renderNow() {
        var sorted = terms.slice().sort(function (a, b) { return b.academic_year - a.academic_year || b.term_no - a.term_no; });
        var cur = sorted.filter(function (t) { return t.status === 'active'; })[0];
        var next = sorted.filter(function (t) { return t.status === 'upcoming'; }).pop();
        var t = cur || next;
        var box = $('termNow');
        box.classList.toggle('at-now--empty', !t);
        $('termNowEyebrow').textContent = cur ? 'ภาคปัจจุบัน' : next ? 'ยังไม่มีภาคปัจจุบัน · ภาคถัดไป' : 'ยังไม่มีภาคปัจจุบัน';
        $('termNowTitle').textContent = t ? label(t) : 'ยังไม่ได้ตั้งภาคการศึกษา';
        $('termNowDates').textContent = t
            ? thaiDate(t.start_date) + ' – ' + thaiDate(t.end_date) + ' · ' + weeks(t) + (cur && next ? ' · ภาคถัดไป ' + label(next) : '')
            : (canManage ? 'เพิ่มภาคการศึกษาเพื่อใช้เปิดสอนรายวิชา' : 'ติดต่อเจ้าหน้าที่เพื่อเพิ่มภาคการศึกษา');
        var p = t ? progress(t) : null;
        $('termNowProgress').hidden = !p;
        if (p) {
            $('termNowWeek').textContent = p.before ? 'ยังไม่เปิดภาค' : p.after ? 'ปิดภาคแล้ว' : 'สัปดาห์ที่ ' + p.week + ' จาก ' + p.weeks;
            $('termNowLeft').textContent = p.before ? 'เปิดภาคอีก ' + p.until + ' วัน' : p.after ? 'ควรเปลี่ยนสถานะเป็นจัดเก็บแล้ว' : 'เหลืออีก ' + p.left + ' วัน';
            $('termNowBar').setAttribute('aria-valuenow', p.pct);
            $('termNowBar').firstElementChild.style.width = p.pct + '%';
        }
    }

    function fillYears() {
        var sel = $('fYear');
        var keep = sel.value || sel.dataset.value || '';
        sel.dataset.value = '';
        var years = terms.map(function (t) { return t.academic_year; }).filter(function (y, i, a) { return a.indexOf(y) === i; }).sort(function (a, b) { return b - a; });
        while (sel.options.length > 1) {
            sel.remove(1);
        }
        years.forEach(function (y) {
            var o = el('option', '', 'ปีการศึกษา ' + y);
            o.value = String(y);
            sel.appendChild(o);
        });
        sel.value = years.indexOf(+keep) !== -1 ? keep : '';
    }

    function renderChips() {
        var box = $('termChips');
        box.textContent = '';
        ['active', 'upcoming', 'archived', 'inactive'].forEach(function (st) {
            var n = terms.filter(function (t) { return t.status === st; }).length;
            if (!n) {
                return;
            }
            var b = el('button', 'at-chip at-chip--' + st + ($('fStatus').value === st ? ' is-on' : ''));
            b.type = 'button';
            b.dataset.status = st;
            b.setAttribute('aria-pressed', $('fStatus').value === st ? 'true' : 'false');
            b.appendChild(el('b', '', String(n)));
            b.appendChild(document.createTextNode(' ' + statusLabels[st]));
            box.appendChild(b);
        });
    }

    // ---------- ตาราง ----------
    function render() {
        renderNow();
        renderChips();
        var year = $('fYear').value;
        var status = $('fStatus').value;
        var shown = terms.filter(function (t) {
            return (!year || String(t.academic_year) === year) && (!status || t.status === status);
        }).sort(function (a, b) { return b.academic_year - a.academic_year || b.term_no - a.term_no; });

        var body = $('termRows');
        body.textContent = '';
        shown.forEach(function (t) {
            var tr = el('tr', t.status === 'active' ? 'at-row--active' : '');
            var who = el('td');
            var wrap = el('div', 'at-term');
            var tile = el('span', 'at-term__tile at-term__tile--' + t.status);
            tile.setAttribute('aria-hidden', 'true');
            tile.appendChild(el('b', '', t.term_no === 3 ? 'S' : String(t.term_no)));
            tile.appendChild(el('small', '', String(t.academic_year)));
            wrap.appendChild(tile);
            var txt = el('div');
            txt.appendChild(el('b', 'block', label(t)));
            txt.appendChild(el('small', 'muted', 'ปีการศึกษา ' + t.academic_year));
            wrap.appendChild(txt);
            who.appendChild(wrap);
            tr.appendChild(who);

            var when = el('td', 'nowrap');
            when.appendChild(el('span', 'block', thaiDate(t.start_date) + ' – ' + thaiDate(t.end_date)));
            var p = progress(t);
            if (t.status === 'active' && p) {
                var bar = el('div', 'at-bar at-bar--sm');
                bar.setAttribute('role', 'progressbar');
                bar.setAttribute('aria-valuemin', '0');
                bar.setAttribute('aria-valuemax', '100');
                bar.setAttribute('aria-valuenow', String(p.pct));
                bar.setAttribute('aria-label', 'ผ่านไปแล้ว ' + p.pct + '% ของภาค');
                var fill = el('span');
                fill.style.width = p.pct + '%';
                bar.appendChild(fill);
                when.appendChild(bar);
            } else if (t.status === 'upcoming' && p && p.before) {
                when.appendChild(el('small', 'muted', 'เปิดภาคอีก ' + p.until + ' วัน'));
            }
            tr.appendChild(when);
            var dur = el('td', 'center');
            dur.appendChild(el('span', 'at-dur', weeks(t)));
            tr.appendChild(dur);
            var st = el('td');
            st.appendChild(el('span', 'badge badge--' + t.status, statusLabels[t.status] || t.status));
            tr.appendChild(st);
            if (canManage) {
                var acts = el('td', 'qb-actions');
                var ed = el('button', 'qb-act');
                ed.type = 'button';
                ed.setAttribute('aria-label', 'แก้ไข ' + label(t));
                ed.title = 'แก้ไข';
                ed.appendChild(icon(paths.pencil));
                ed.addEventListener('click', function () { openForm(ed, t); });
                acts.appendChild(ed);
                var del = el('button', 'qb-act qb-act--danger');
                del.type = 'button';
                del.setAttribute('aria-label', 'ลบ ' + label(t));
                del.title = 'ลบ';
                del.appendChild(icon(paths.trash));
                del.addEventListener('click', function () { removeTerm(del, t); });
                acts.appendChild(del);
                tr.appendChild(acts);
            }
            body.appendChild(tr);
        });
        if (!shown.length) {
            var tr0 = el('tr');
            var td0 = el('td');
            td0.colSpan = canManage ? 5 : 4;
            var box = el('div', 'empty');
            box.appendChild(el('b', '', terms.length ? 'ไม่พบภาคการศึกษาที่ตรงกับเงื่อนไข' : 'ยังไม่มีภาคการศึกษา'));
            if (!terms.length && canManage) {
                box.appendChild(el('span', '', 'กด "+ เพิ่มภาคการศึกษา" เพื่อเริ่มต้น'));
            }
            td0.appendChild(box);
            tr0.appendChild(td0);
            body.appendChild(tr0);
        }
        $('termCount').textContent = shown.length === terms.length
            ? 'ทั้งหมด ' + terms.length + ' ภาคการศึกษา'
            : 'แสดง ' + shown.length + ' จาก ' + terms.length + ' ภาคการศึกษา';

        var active = terms.filter(function (t) { return t.status === 'active'; });
        var warn = $('termWarn');
        warn.hidden = active.length < 2;
        warn.textContent = active.length > 1
            ? 'มีภาคปัจจุบัน ' + active.length + ' ภาค (' + active.map(label).join(', ') + ') · ควรเหลือภาคเดียว แก้สถานะภาคเก่าเป็น "จัดเก็บแล้ว"'
            : '';
    }

    function reload() {
        return Api.get('/academic-terms').then(function (res) {
            if (res.ok) {
                terms = (res.data.academic_terms || []).map(function (t) {
                    return Object.assign({}, t, { academic_year: +t.academic_year, term_no: +t.term_no });
                });
            }
            fillYears();
            render();
        });
    }

    $('fYear').addEventListener('change', render);
    $('termChips').addEventListener('click', function (e) {
        var b = e.target.closest('[data-status]');
        if (b) {
            $('fStatus').value = $('fStatus').value === b.dataset.status ? '' : b.dataset.status;
            render();
        }
    });
    $('fStatus').addEventListener('change', render);

    // ---------- ฟอร์ม ----------
    var form = $('termForm');
    var dialog = form ? UI.modal($('termModal')) : null;

    function checkedTerm() {
        var r = form.querySelector('input[name="tTerm"]:checked');
        return r ? +r.value : 1;
    }

    function openForm(trigger, t) {
        editing = t || null;
        form.reset();
        ['tYear', 'tStart', 'tEnd'].forEach(function (id) { setFieldError($(id), ''); });
        setAlert($('termFormError'), '');
        $('termModalTitle').textContent = editing ? 'แก้ไข' + label(editing) : 'เพิ่มภาคการศึกษา';
        $('termModalSub').textContent = editing ? 'แก้ปี ภาค วันที่ หรือสถานะได้ · ต้องไม่ซ้ำกับภาคอื่น' : 'ปีการศึกษาและภาคเรียนต้องไม่ซ้ำกับภาคที่มีอยู่';
        if (editing) {
            $('tYear').value = editing.academic_year;
            form.querySelector('input[name="tTerm"][value="' + editing.term_no + '"]').checked = true;
            $('tStart').value = editing.start_date || '';
            $('tEnd').value = editing.end_date || '';
            $('tStatus').value = editing.status;
        } else {
            var latest = terms.slice().sort(function (a, b) { return b.academic_year - a.academic_year || b.term_no - a.term_no; })[0];
            var next = latest ? (latest.term_no >= 2 ? { y: latest.academic_year + 1, n: 1 } : { y: latest.academic_year, n: latest.term_no + 1 }) : { y: new Date().getFullYear() + 543, n: 1 };
            $('tYear').value = next.y;
            form.querySelector('input[name="tTerm"][value="' + next.n + '"]').checked = true;
            $('tStatus').value = 'upcoming';
        }
        dialog.open(trigger, $('tYear'));
    }

    if (form) {
        $('termNewBtn').addEventListener('click', function () { openForm(this, null); });

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            ['tYear', 'tStart', 'tEnd'].forEach(function (id) { setFieldError($(id), ''); });
            setAlert($('termFormError'), '');

            var values = {
                academic_year: parseInt($('tYear').value, 10),
                term_no: checkedTerm(),
                start_date: $('tStart').value || null,
                end_date: $('tEnd').value || null,
                status: $('tStatus').value
            };

            var bad = null;
            if (!values.academic_year || values.academic_year < 2500 || values.academic_year > 2700) {
                setFieldError($('tYear'), 'กรอกปีการศึกษาเป็น พ.ศ. เช่น 2569');
                bad = bad || $('tYear');
            }
            if (!values.start_date) {
                setFieldError($('tStart'), 'กรุณาเลือกวันเปิดภาค');
                bad = bad || $('tStart');
            }
            if (!values.end_date) {
                setFieldError($('tEnd'), 'กรุณาเลือกวันปิดภาค');
                bad = bad || $('tEnd');
            }
            if (values.start_date && values.end_date && values.end_date < values.start_date) {
                setFieldError($('tEnd'), 'วันปิดภาคต้องไม่ก่อนวันเปิดภาค');
                bad = bad || $('tEnd');
            }
            var dup = terms.filter(function (t) {
                return t.academic_year === values.academic_year && t.term_no === values.term_no && (!editing || t.id_academic_terms !== editing.id_academic_terms);
            })[0];
            if (dup) {
                setFieldError($('tYear'), label(dup) + ' มีอยู่แล้ว');
                bad = bad || $('tYear');
            }
            if (bad) {
                bad.focus();
                return;
            }

            var otherActive = terms.filter(function (t) {
                return t.status === 'active' && (!editing || t.id_academic_terms !== editing.id_academic_terms);
            });
            var ask = values.status === 'active' && otherActive.length
                ? UI.confirm({
                    title: 'ตั้งเป็นภาคปัจจุบัน?',
                    text: 'ตอนนี้ ' + otherActive.map(label).join(', ') + ' เป็นภาคปัจจุบันอยู่ · จะเปลี่ยนภาคนั้นเป็น "จัดเก็บแล้ว" ให้ด้วย',
                    ok: 'ตั้งเป็นภาคปัจจุบัน'
                })
                : Promise.resolve(true);

            ask.then(function (yes) {
                if (!yes) {
                    return;
                }
                var btn = $('termSave');
                setBusy(btn, true);
                var path = editing ? '/academic-terms/' + encodeURIComponent(editing.id_academic_terms) : '/academic-terms';
                Api.post(path, values, { quiet: true }).then(function (res) {
                    if (!res.ok) {
                        setBusy(btn, false);
                        var code = res.error && res.error.code;
                        if (code === 'DUPLICATE_TERM' || code === 'INVALID_YEAR') {
                            setFieldError($('tYear'), res.error.message);
                            $('tYear').focus();
                        } else if (code === 'INVALID_DATE_RANGE') {
                            setFieldError($('tEnd'), 'วันปิดภาคต้องไม่ก่อนวันเปิดภาค');
                            $('tEnd').focus();
                        } else {
                            setAlert($('termFormError'), res.error.message);
                        }
                        return;
                    }
                    var demote = values.status === 'active' ? otherActive.map(function (t) {
                        return Api.post('/academic-terms/' + encodeURIComponent(t.id_academic_terms), { status: 'archived' }, { quiet: 'success' });
                    }) : [];
                    return Promise.all(demote).then(function (done) {
                        setBusy(btn, false);
                        dialog.close();
                        UI.toast((editing ? 'บันทึก' : 'เพิ่ม') + 'ภาค ' + values.term_no + '/' + values.academic_year + ' แล้ว' + promotedText([res].concat(done)));
                        return reload();
                    });
                });
            });
        });
    }

    // ---------- ลบ ----------
    function removeTerm(btn, t) {
        UI.confirm({
            title: 'ลบ' + label(t) + '?',
            text: 'ลบได้เฉพาะภาคที่ยังไม่มีการเปิดสอนหรือประวัติชั้นปีผูกอยู่ · ถ้าลบไม่ได้ ให้เปลี่ยนสถานะเป็น "จัดเก็บแล้ว" แทน',
            ok: 'ลบภาคการศึกษา',
            danger: true
        }).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            Api.post('/academic-terms/' + encodeURIComponent(t.id_academic_terms) + '/delete', {}, { quiet: true }).then(function (res) {
                if (res.ok) {
                    UI.toast('ลบ' + label(t) + ' แล้ว');
                    reload();
                    return;
                }
                btn.disabled = false;
                if (res.error && res.error.code === 'TERM_IN_USE') {
                    UI.confirm({
                        title: label(t) + ' ลบไม่ได้',
                        text: 'มีรายวิชาที่เปิดสอนหรือประวัติชั้นปีผูกกับภาคนี้อยู่ · เปลี่ยนสถานะเป็น "จัดเก็บแล้ว" แทนไหม',
                        ok: 'เปลี่ยนเป็นจัดเก็บแล้ว'
                    }).then(function (ok) {
                        if (!ok) {
                            return;
                        }
                        Api.post('/academic-terms/' + encodeURIComponent(t.id_academic_terms), { status: 'archived' }, { quiet: 'success' }).then(function (r) {
                            if (r.ok) {
                                UI.toast('เปลี่ยน' + label(t) + ' เป็นจัดเก็บแล้ว' + promotedText([r]));
                            }
                            reload();
                        });
                    });
                } else {
                    UI.toast((res.error && res.error.message) || 'ลบไม่สำเร็จ', 'danger');
                }
            });
        });
    }

    // ---------- ผลเลื่อนชั้นปีเมื่อปิดภาค 2 ----------
    function promotedText(list) {
        var n = list.reduce(function (sum, r) {
            var p = r && r.ok && r.data && r.data.progression && r.data.progression.promotion;
            return sum + (p && p.promoted ? Number(p.promoted) : 0);
        }, 0);
        return n ? ' · เลื่อนชั้นปีนิสิต ' + n + ' คนอัตโนมัติ' : '';
    }

    fillYears();
    render();
})();
