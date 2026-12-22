(function () {
    'use strict';

    var root = document.getElementById('importCourses');
    if (!window.Api || !root || !document.getElementById('icFile')) {
        return;
    }

    var MAX_MB = Number(root.dataset.maxMb) || 10;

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

    function num(n) {
        return Number(n || 0).toLocaleString('th-TH');
    }

    function setAlert(text) {
        var box = $('icError');
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
        if (text) {
            box.scrollIntoView({ block: 'nearest' });
        }
    }

    // ---------- กลุ่มวิชา ----------
    var groups = {};
    Api.get('/course-groups').then(function (res) {
        var sel = $('icGroup');
        (res.ok ? res.data.course_groups || [] : []).forEach(function (g) {
            groups[g.id_course_groups] = g.name;
            var o = el('option', '', g.name);
            o.value = g.id_course_groups;
            sel.appendChild(o);
        });
    });

    function groupLabel(row) {
        if (row.course_groups_id) {
            return groups[row.course_groups_id] || 'กลุ่ม #' + row.course_groups_id;
        }
        return row.new_group_name ? row.new_group_name + ' (สร้างใหม่)' : '—';
    }

    // ---------- ฉบับหลักสูตร ----------
    var versions = {};
    Api.get('/programs').then(function (res) {
        var list = res.ok ? res.data.programs || [] : [];
        return Promise.all(list.map(function (p) {
            return Api.get('/programs/' + encodeURIComponent(p.id_programs) + '/versions').then(function (v) {
                return (v.ok ? v.data.versions || [] : []).map(function (ver) {
                    return { id: ver.id_program_versions, label: (p.code || p.name) + ' ฉบับ ' + ver.version_no, name: p.name, status: ver.status };
                });
            });
        })).then(function (lists) {
            var all = [].concat.apply([], lists);
            var sel = $('icPv');
            var ul = $('icPvList');
            ul.textContent = '';
            if (!res.ok) {
                ul.appendChild(el('li', 'muted', 'โหลดรายการหลักสูตรไม่สำเร็จ'));
                return;
            }
            if (!all.length) {
                ul.appendChild(el('li', 'muted', 'ยังไม่มีฉบับหลักสูตรในระบบ'));
            }
            all.forEach(function (v) {
                versions[v.id] = v;
                var o = el('option', '', v.label + ' · ' + v.name + (v.status !== 'active' ? ' (ไม่ใช้งาน)' : ''));
                o.value = v.id;
                sel.appendChild(o);
                var li = el('li');
                li.appendChild(el('b', 'code', String(v.id)));
                li.appendChild(el('span', '', v.label + ' · ' + v.name));
                ul.appendChild(li);
            });
        });
    });

    function planLabel(row) {
        if (!row.program_versions_id) {
            return 'ไม่ผูกหลักสูตร';
        }
        var v = versions[row.program_versions_id];
        var parts = [v ? v.label : 'ฉบับ #' + row.program_versions_id];
        parts.push(row.year_level ? 'ปี ' + row.year_level : 'ไม่ระบุปี');
        parts.push(row.semester_no ? 'ภาค ' + row.semester_no : 'ไม่ระบุภาค');
        parts.push(Number(row.is_required) === 0 ? 'วิชาเลือก' : 'วิชาบังคับ');
        return parts.join(' · ');
    }

    // ---------- ส่งไฟล์ ----------
    var file = null;

    function send(dryRun) {
        var fd = new FormData();
        fd.append('file', file);
        fd.append('dry_run', dryRun ? '1' : '0');
        if ($('icGroup').value) {
            fd.append('course_groups_id', $('icGroup').value);
        }
        if ($('icPv').value) {
            fd.append('program_versions_id', $('icPv').value);
        }
        return Api.upload('/api/import/courses', fd);
    }

    // ---------- เลือกไฟล์ ----------
    var drop = $('icDrop');

    $('icFile').addEventListener('change', function () {
        if (this.files.length) {
            pick(this.files[0]);
        }
        this.value = '';
    });
    ['dragenter', 'dragover'].forEach(function (t) {
        drop.addEventListener(t, function (e) {
            e.preventDefault();
            drop.classList.add('is-over');
        });
    });
    ['dragleave', 'drop'].forEach(function (t) {
        drop.addEventListener(t, function () { drop.classList.remove('is-over'); });
    });
    drop.addEventListener('drop', function (e) {
        e.preventDefault();
        if (e.dataTransfer.files.length) {
            pick(e.dataTransfer.files[0]);
        }
    });

    function pick(f) {
        setAlert('');
        if (!/\.(xlsx|csv)$/i.test(f.name)) {
            setAlert('รองรับเฉพาะไฟล์ .xlsx หรือ .csv (ถ้าเป็น .xls ให้บันทึกเป็น .xlsx ก่อน)');
            return;
        }
        if (f.size > MAX_MB * 1024 * 1024) {
            setAlert('ไฟล์ต้องมีขนาดไม่เกิน ' + MAX_MB + ' MB');
            return;
        }
        file = f;
        $('icProgress').textContent = 'กำลังตรวจ ' + f.name + '…';
        drop.classList.add('is-busy');
        send(true).then(function (res) {
            drop.classList.remove('is-busy');
            $('icProgress').textContent = '';
            if (!res.ok) {
                setAlert(res.error.message);
                return;
            }
            showReview(res.data);
        });
    }

    // ---------- ขั้นที่ 2 ----------
    var linkOnly = {};

    function rowsFrom(data, done) {
        var rows = [];
        if (!done) {
            linkOnly = {};
            (data.preview_valid || []).forEach(function (r) {
                if (r.existing_course_id) {
                    linkOnly[r.row_no] = true;
                }
            });
        }
        (done ? data.inserted || [] : data.preview_valid || []).forEach(function (r) {
            var link = !!linkOnly[r.row_no];
            rows.push({
                line: r.row_no,
                code: r.code,
                name: r.name,
                group: link ? 'ตามวิชาเดิม' : groupLabel(r),
                plan: planLabel(r),
                state: done ? (link ? 'linked' : 'done') : (link ? 'link' : 'ready'),
                msgs: []
            });
        });
        (data.skipped || []).forEach(function (r) {
            rows.push({ line: r.row_no, code: r.code, name: '', group: '', plan: '', state: 'skip', msgs: [r.reason] });
        });
        (data.errors || []).forEach(function (r) {
            rows.push({ line: r.row_no, code: r.code, name: '', group: '', plan: '', state: 'bad', msgs: r.reasons || [] });
        });
        return rows.sort(function (a, b) { return a.line - b.line; });
    }

    var stateBadge = {
        ready: ['badge badge--draft', 'พร้อมนำเข้า'],
        done: ['badge badge--active', 'นำเข้าแล้ว'],
        link: ['badge badge--draft', 'ผูกวิชาเดิมเข้าหลักสูตร'],
        linked: ['badge badge--active', 'ผูกเข้าหลักสูตรแล้ว'],
        skip: ['badge badge--draft', 'ข้าม'],
        bad: ['badge badge--closed', 'ข้อมูลไม่ถูกต้อง']
    };

    function renderRows(rows) {
        var body = $('icRows');
        body.textContent = '';
        rows.forEach(function (r) {
            var tr = el('tr', r.state === 'bad' ? 'is-bad' : '');
            tr.appendChild(el('td', '', String(r.line)));
            tr.appendChild(el('td', 'code nowrap', r.code || '—'));
            tr.appendChild(el('td', '', r.name || '—'));
            tr.appendChild(el('td', '', r.group || '—'));
            tr.appendChild(el('td', '', r.plan || '—'));
            var st = el('td');
            var b = stateBadge[r.state];
            st.appendChild(el('span', b[0], b[1]));
            r.msgs.forEach(function (m) { st.appendChild(el('small', 'block is-msg', m)); });
            tr.appendChild(st);
            body.appendChild(tr);
        });
    }

    function step(n) {
        $('icPick').hidden = n !== 1;
        $('icReview').hidden = n !== 2;
        $('icStep1').className = n === 1 ? 'is-current' : 'is-done';
        $('icStep2').className = n === 2 ? 'is-current' : '';
    }

    function showReview(data) {
        step(2);
        $('icDone').hidden = true;
        $('icToList').hidden = true;
        $('icSave').hidden = false;
        $('icBack').disabled = false;
        var good = Number(data.valid_count || 0);
        var extra = [];
        if (data.skipped_count) {
            extra.push('ข้าม ' + num(data.skipped_count));
        }
        if (data.error_count) {
            extra.push('มีปัญหา ' + num(data.error_count) + ' (จะไม่นำเข้า)');
        }
        $('icReviewSub').textContent = file.name + ' · ' + num(data.total_rows) + ' แถว · พร้อมนำเข้า ' + num(good) + (extra.length ? ' · ' + extra.join(' · ') : '');
        $('icSave').textContent = 'นำเข้า ' + num(good) + ' วิชา';
        $('icSave').disabled = good === 0;
        $('icSaveHint').textContent = good ? 'กลุ่มวิชาที่มีคำว่า "สร้างใหม่" จะถูกเพิ่มเข้าระบบพร้อมกัน' : 'แก้ไขไฟล์แล้วเลือกไฟล์ใหม่';
        renderRows(rowsFrom(data, false));
        $('icReview').scrollIntoView({ block: 'start' });
    }

    $('icBack').addEventListener('click', function () {
        step(1);
        file = null;
        $('icFile').focus();
    });

    // ---------- นำเข้า ----------
    $('icSave').addEventListener('click', function () {
        if (!file) {
            return;
        }
        setAlert('');
        var btn = this;
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        $('icBack').disabled = true;
        $('icSaveHint').textContent = 'กำลังนำเข้า…';
        send(false).then(function (res) {
            btn.removeAttribute('aria-busy');
            $('icBack').disabled = false;
            if (!res.ok) {
                btn.disabled = false;
                $('icSaveHint').textContent = '';
                setAlert(res.error.message);
                return;
            }
            var d = res.data;
            renderRows(rowsFrom(d, true));
            var parts = [];
            if (d.linked_count) {
                parts.push('ผูกเข้าหลักสูตร ' + num(d.linked_count) + ' วิชา');
            }
            if (d.skipped_count) {
                parts.push('ข้าม ' + num(d.skipped_count) + ' วิชา');
            }
            if (d.error_count) {
                parts.push('ข้อมูลไม่ถูกต้อง ' + num(d.error_count) + ' แถว');
            }
            var box = $('icDone');
            box.className = 'alert ' + (d.inserted_count ? 'alert--success' : 'alert--danger');
            box.querySelector('b').textContent = d.inserted_count ? 'นำเข้าเรียบร้อย ' + num(d.inserted_count) + ' วิชา' : 'ไม่มีรายวิชาที่นำเข้าได้';
            box.querySelector('span').textContent = parts.length ? ' · ' + parts.join(' · ') : '';
            box.hidden = false;
            box.focus();
            btn.hidden = true;
            $('icToList').hidden = false;
            $('icSaveHint').textContent = parts.length ? 'แถวที่มีปัญหาแสดงเหตุผลในคอลัมน์ "ผล"' : '';
            file = null;
            if (d.inserted_count) {
                UI.toast('นำเข้ารายวิชา ' + d.inserted_count + ' วิชาเรียบร้อย', 'success');
            }
        });
    });
})();
