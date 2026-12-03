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

    function weeks(a, b) {
        var x = /^(\d{4})-(\d{2})-(\d{2})/.exec(a || '');
        var y = /^(\d{4})-(\d{2})-(\d{2})/.exec(b || '');
        if (!x || !y) {
            return '—';
        }
        var days = Math.round((Date.UTC(+y[1], +y[2] - 1, +y[3]) - Date.UTC(+x[1], +x[2] - 1, +x[3])) / 864e5) + 1;
        return days >= 14 ? Math.round(days / 7) + ' สัปดาห์' : days + ' วัน';
    }

    function label(t) {
        return 'ภาค ' + t.term_no + '/' + t.academic_year;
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

    // ---------- ตาราง ----------
    function render() {
        var year = $('fYear').value.trim();
        var status = $('fStatus').value;
        var shown = terms.filter(function (t) {
            return (!year || String(t.academic_year) === year) && (!status || t.status === status);
        }).sort(function (a, b) { return b.academic_year - a.academic_year || b.term_no - a.term_no; });

        var body = $('termRows');
        body.textContent = '';
        shown.forEach(function (t) {
            var tr = el('tr', t.status === 'active' ? 'at-row--active' : '');
            var td = el('td', 'nowrap');
            td.appendChild(el('b', '', label(t)));
            tr.appendChild(td);
            tr.appendChild(el('td', 'nowrap', thaiDate(t.start_date)));
            tr.appendChild(el('td', 'nowrap', thaiDate(t.end_date)));
            tr.appendChild(el('td', 'nowrap muted', weeks(t.start_date, t.end_date)));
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
            td0.colSpan = canManage ? 6 : 5;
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
            render();
        });
    }

    $('fYear').addEventListener('input', render);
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
                    return Promise.all(demote).then(function () {
                        setBusy(btn, false);
                        dialog.close();
                        UI.toast((editing ? 'บันทึก' : 'เพิ่ม') + 'ภาค ' + values.term_no + '/' + values.academic_year + ' แล้ว');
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
                                UI.toast('เปลี่ยน' + label(t) + ' เป็นจัดเก็บแล้ว');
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

    render();
})();
