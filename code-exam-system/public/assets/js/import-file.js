(function () {
    'use strict';

    // ---------- อ่าน CSV ----------
    function decodeText(buf) {
        try {
            return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, '');
        } catch (e) {
            return new TextDecoder('windows-874').decode(buf);
        }
    }

    function parseCsv(text) {
        var first = text.split(/\r?\n/)[0] || '';
        var sep = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : ',';
        var rows = [];
        var row = [];
        var cell = '';
        var quoted = false;
        for (var i = 0; i < text.length; i++) {
            var c = text[i];
            if (quoted) {
                if (c === '"' && text[i + 1] === '"') {
                    cell += '"';
                    i++;
                } else if (c === '"') {
                    quoted = false;
                } else {
                    cell += c;
                }
            } else if (c === '"') {
                quoted = true;
            } else if (c === sep) {
                row.push(cell);
                cell = '';
            } else if (c === '\n' || c === '\r') {
                if (c === '\r' && text[i + 1] === '\n') {
                    i++;
                }
                row.push(cell);
                rows.push(row);
                row = [];
                cell = '';
            } else {
                cell += c;
            }
        }
        if (cell !== '' || row.length) {
            row.push(cell);
            rows.push(row);
        }
        return rows;
    }

    // ---------- อ่าน XLSX ----------
    function unzip(buf) {
        var dv = new DataView(buf);
        var u8 = new Uint8Array(buf);
        var td = new TextDecoder();
        var e = u8.length - 22;
        while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) {
            e--;
        }
        if (e < 0) {
            throw new Error('zip');
        }
        var files = {};
        var off = dv.getUint32(e + 16, true);
        for (var i = 0, n = dv.getUint16(e + 10, true); i < n; i++) {
            var nl = dv.getUint16(off + 28, true);
            files[td.decode(u8.subarray(off + 46, off + 46 + nl))] = {
                method: dv.getUint16(off + 10, true),
                size: dv.getUint32(off + 20, true),
                local: dv.getUint32(off + 42, true)
            };
            off += 46 + nl + dv.getUint16(off + 30, true) + dv.getUint16(off + 32, true);
        }
        return function (name) {
            var f = files[name.replace(/^\//, '')];
            if (!f) {
                return Promise.resolve(null);
            }
            var start = f.local + 30 + dv.getUint16(f.local + 26, true) + dv.getUint16(f.local + 28, true);
            var data = u8.subarray(start, start + f.size);
            if (f.method === 0) {
                return Promise.resolve(td.decode(data));
            }
            return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
        };
    }

    function xml(text) {
        return new DOMParser().parseFromString(text || '<x/>', 'application/xml');
    }

    function tags(node, name) {
        return Array.prototype.slice.call(node.getElementsByTagNameNS('*', name));
    }

    function textOf(node) {
        return tags(node, 't').map(function (t) { return t.textContent; }).join('');
    }

    function colIndex(ref) {
        var letters = /^[A-Z]+/.exec(ref || '');
        var n = 0;
        (letters ? letters[0] : 'A').split('').forEach(function (ch) { n = n * 26 + ch.charCodeAt(0) - 64; });
        return n - 1;
    }

    function parseXlsx(buf) {
        var read = unzip(buf);
        return Promise.all([read('xl/workbook.xml'), read('xl/_rels/workbook.xml.rels'), read('xl/sharedStrings.xml')]).then(function (r) {
            var sheet = tags(xml(r[0]), 'sheet')[0];
            var rid = sheet ? sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') : null;
            var rel = tags(xml(r[1]), 'Relationship').filter(function (x) { return x.getAttribute('Id') === rid; })[0];
            var target = rel ? rel.getAttribute('Target') : 'worksheets/sheet1.xml';
            var path = target.charAt(0) === '/' ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
            var shared = tags(xml(r[2]), 'si').map(textOf);
            return read(path).then(function (sx) {
                if (!sx) {
                    throw new Error('sheet');
                }
                var lines = [];
                tags(xml(sx), 'row').forEach(function (rowNode) {
                    var out = [];
                    tags(rowNode, 'c').forEach(function (c) {
                        var t = c.getAttribute('t');
                        var v = tags(c, 'v')[0];
                        var val = t === 's' ? shared[+(v ? v.textContent : -1)] : t === 'inlineStr' ? textOf(c) : v ? v.textContent : '';
                        out[colIndex(c.getAttribute('r'))] = val == null ? '' : val;
                    });
                    for (var i = 0; i < out.length; i++) {
                        if (out[i] === undefined) {
                            out[i] = '';
                        }
                    }
                    var at = Number(rowNode.getAttribute('r')) || lines.length + 1;
                    while (lines.length < at - 1) {
                        lines.push([]);
                    }
                    lines.push(out);
                });
                return lines;
            });
        });
    }

    // ---------- ปรับหัวคอลัมน์และตัวเลขจาก Excel ----------
    function normalize(rows, numeric, dateKey) {
        if (!rows.length) {
            return rows;
        }
        var head = rows[0].map(function (h) { return String(h || '').replace(/^\uFEFF/, '').trim().toLowerCase(); });
        rows[0] = head;
        var numAt = (numeric || []).map(function (k) { return head.indexOf(k); }).filter(function (i) { return i !== -1; });
        var dateAt = dateKey ? head.indexOf(dateKey) : -1;
        for (var i = 1; i < rows.length; i++) {
            var r = rows[i];
            numAt.forEach(function (k) {
                if (r[k] !== undefined) {
                    r[k] = String(r[k]).trim().replace(/\.0+$/, '');
                }
            });
            if (dateAt !== -1 && /^\d{5}(\.\d+)?$/.test(String(r[dateAt] || '').trim())) {
                r[dateAt] = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(r[dateAt])) * 86400000).toISOString().slice(0, 10);
            }
        }
        return rows;
    }

    function toCsv(rows) {
        var esc = function (v) {
            v = String(v === undefined || v === null ? '' : v);
            return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
        };
        return new Blob(['﻿' + rows.map(function (r) { return r.map(esc).join(','); }).join('\r\n')], { type: 'text/csv' });
    }

    // ---------- ใช้ร่วมกันหลายหน้า ----------
    function sizeText(n) {
        return n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)).toLocaleString('th-TH') + ' KB' : (n / 1024 / 1024).toFixed(1) + ' MB';
    }

    function read(f, numeric, dateKey) {
        var xlsx = /\.xlsx$/i.test(f.name);
        return f.arrayBuffer().then(function (buf) {
            return xlsx ? parseXlsx(buf) : parseCsv(decodeText(buf));
        }).then(function (lines) {
            return normalize(lines, numeric, dateKey);
        });
    }

    window.ImportFile = { read: read, decode: decodeText, toCsv: toCsv, sizeText: sizeText };
})();
