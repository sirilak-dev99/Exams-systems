(function () {
    'use strict';

    // ---------- ค่าพื้นฐาน ----------
    var NS = 'http://www.w3.org/2000/svg';
    var BINS = [[0, 39], [40, 49], [50, 59], [60, 69], [70, 79], [80, 89], [90, 100]];

    function node(tag, attrs, parent) {
        var n = document.createElementNS(NS, tag);
        Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
        if (parent) {
            parent.appendChild(n);
        }
        return n;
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

    // ---------- tooltip ----------
    function tooltip(box) {
        var tip = el('div', 'rc-tip');
        tip.setAttribute('role', 'status');
        tip.hidden = true;
        box.appendChild(tip);
        return {
            show: function (x, y, value, label, flip) {
                tip.textContent = '';
                tip.appendChild(el('b', '', value));
                tip.appendChild(el('span', '', label));
                tip.hidden = false;
                var w = box.clientWidth;
                tip.style.left = Math.min(Math.max(8, x - tip.offsetWidth / 2), w - tip.offsetWidth - 8) + 'px';
                var above = y - tip.offsetHeight - 10;
                tip.style.top = (flip && above < 0 ? y + 14 : Math.max(0, above)) + 'px';
            },
            hide: function () { tip.hidden = true; }
        };
    }

    // ---------- แจกแจงคะแนน ----------
    function binScores(percents) {
        return BINS.map(function (b) {
            return {
                from: b[0],
                to: b[1],
                label: b[0] + '–' + b[1],
                count: percents.filter(function (p) { return p >= b[0] && (b[1] === 100 ? p <= 100 : p < b[1] + 1); }).length
            };
        });
    }

    function histogram(box, percents, passPercent) {
        box.classList.add('rc');
        var drawn = 0;
        var draw = function () {
            var width = Math.round(box.clientWidth);
            if (width && width !== drawn) {
                drawn = width;
                drawHistogram(box, percents, passPercent, width);
            }
        };
        if (box.histogramWatcher) {
            box.histogramWatcher.disconnect();
        }
        draw();
        if (window.ResizeObserver) {
            box.histogramWatcher = new ResizeObserver(draw);
            box.histogramWatcher.observe(box);
        }
    }

    function passLineX(passPercent, colW) {
        for (var i = 0; i < BINS.length; i++) {
            var from = BINS[i][0];
            var end = i === BINS.length - 1 ? 100 : BINS[i][1] + 1;
            if (passPercent >= from && passPercent < end) {
                return colW * (i + (passPercent - from) / (end - from));
            }
        }
        return colW * BINS.length;
    }

    function drawHistogram(box, percents, passPercent, W) {
        box.textContent = '';
        var bins = binScores(percents);
        var max = Math.max(1, Math.max.apply(null, bins.map(function (b) { return b.count; })));
        var small = W < 560;
        var H = small ? 230 : 290;
        var top = 56;
        var bottom = 34;
        var plotH = H - top - bottom;
        var colW = W / bins.length;
        var barW = Math.min(84, colW - (small ? 8 : 24));
        var svg = node('svg', { viewBox: '0 0 ' + W + ' ' + H, height: H, role: 'group', 'aria-label': 'การกระจายคะแนนร้อยละ' }, box);
        var tip = tooltip(box);
        bins.forEach(function (b, i) {
            var mid = colW * (i + 0.5);
            var x = mid - barW / 2;
            var h = b.count ? Math.max(6, plotH * b.count / max) : 0;
            var y = top + plotH - h;
            var pass = passPercent === null || b.from >= passPercent;
            var share = Math.round(100 * b.count / percents.length);
            var g = node('g', { class: 'rc-bar', tabindex: '0', role: 'img', 'aria-label': b.label + '%: ' + b.count + ' คน' }, svg);
            node('path', { d: roundedTop(x, top, barW, plotH, 10), class: 'rc-track' }, g);
            if (h) {
                node('path', { d: roundedTop(x, y, barW, h, 10), class: pass ? 'rc-fill-pass' : 'rc-fill-low' }, g);
                node('text', { x: mid, y: y - 8, class: 'rc-value rc-value--bar', 'text-anchor': 'middle' }, g).textContent = b.count + (small ? '' : ' คน');
            }
            node('text', { x: mid, y: H - 10, class: 'rc-label' + (b.count ? ' is-on' : ''), 'text-anchor': 'middle' }, g).textContent = b.label;
            var show = function () {
                tip.show(mid, y, b.count + ' คน (' + share + '%)', 'คะแนน ' + b.label + '%', true);
            };
            g.addEventListener('pointerenter', show);
            g.addEventListener('focus', show);
            g.addEventListener('pointerleave', tip.hide);
            g.addEventListener('blur', tip.hide);
        });
        node('line', { x1: 0, x2: W, y1: top + plotH, y2: top + plotH, class: 'rc-axis' }, svg);
        if (passPercent !== null) {
            var px = passLineX(passPercent, colW);
            node('line', { x1: px, x2: px, y1: 24, y2: top + plotH, class: 'rc-threshold' }, svg);
            var anchor = px < 60 ? 'start' : px > W - 60 ? 'end' : 'middle';
            node('text', { x: px, y: 15, class: 'rc-pass', 'text-anchor': anchor }, svg).textContent = 'เกณฑ์ผ่าน ' + passPercent + '%';
        }
    }

    function roundedTop(x, y, w, h, r) {
        r = Math.min(r, h, w / 2);
        return 'M' + x + ',' + (y + h) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + h) + 'Z';
    }

    // ---------- เส้นคะแนนเฉลี่ย ----------
    var SLOT = 108;
    var MIN_SLOT = 52;
    var redraw = null;
    var closeTip = null;

    function line(box, points, passPercent) {
        redraw = function () { drawLine(box, points, passPercent); };
        redraw();
    }

    window.addEventListener('resize', function () {
        if (redraw) {
            redraw();
        }
    });

    document.addEventListener('click', function (e) {
        if (closeTip && !e.target.closest('.rc-trend__hit')) {
            closeTip();
        }
    });
    document.addEventListener('keydown', function (e) {
        if (closeTip && e.key === 'Escape') {
            closeTip();
        }
    });

    function drawLine(box, points, passPercent) {
        box.textContent = '';
        box.classList.add('rc');
        var axisW = 34;
        var H = 282;
        var top = 28;
        var plotH = 186;
        var labelY = top + plotH + 26;
        var wrap = el('div', 'rc-trend');
        box.appendChild(wrap);
        var axis = node('svg', { style: 'width:' + axisW + 'px;height:' + H + 'px', 'aria-hidden': 'true', class: 'rc-trend__axis' }, wrap);
        var scroller = el('div', 'rc-trend__scroll');
        scroller.tabIndex = 0;
        scroller.setAttribute('role', 'region');
        scroller.setAttribute('aria-label', 'กราฟคะแนนเฉลี่ยรายชุดสอบ เลื่อนซ้ายขวาได้');
        wrap.appendChild(scroller);
        var W = scroller.clientWidth / points.length >= MIN_SLOT ? scroller.clientWidth : points.length * SLOT;
        var slot = W / points.length;
        var svg = node('svg', { viewBox: '0 0 ' + W + ' ' + H, style: 'width:' + W + 'px', role: 'group', 'aria-label': 'คะแนนเฉลี่ยร้อยละรายชุดสอบ' }, scroller);
        var yOf = function (v) { return top + plotH - plotH * v / 100; };
        var xOf = function (i) { return slot * (i + 0.5); };
        [0, 20, 40, 60, 80, 100].forEach(function (v) {
            node('line', { x1: 0, x2: W, y1: yOf(v), y2: yOf(v), class: 'rc-grid' }, svg);
            node('text', { x: axisW - 8, y: yOf(v) + 4, class: 'rc-label', 'text-anchor': 'end' }, axis).textContent = String(v);
        });
        if (passPercent !== null) {
            node('line', { x1: 0, x2: W, y1: yOf(passPercent), y2: yOf(passPercent), class: 'rc-threshold' }, svg);
        }
        if (points.length > 1) {
            node('path', { d: points.map(function (p, i) { return (i ? 'L' : 'M') + xOf(i) + ',' + yOf(p.value); }).join(''), class: 'rc-line' }, svg);
        }
        var tip = tooltip(box);
        var opened = -1;
        closeTip = function () {
            tip.hide();
            opened = -1;
        };
        points.forEach(function (p, i) {
            var name = node('foreignObject', { x: xOf(i) - slot / 2 + 3, y: labelY, width: slot - 6, height: H - labelY, class: 'rc-trend__hit' }, svg);
            name.appendChild(el('div', 'rc-trend__name', p.label.replace(/^\s*\[[^\]]*\]\s*/, '') || p.label));
            var around = [points[i - 1], points[i + 1]].filter(Boolean);
            var mean = around.reduce(function (a, n) { return a + n.value; }, 0) / (around.length || 1);
            var below = around.length > 0 && p.value < mean;
            var gap = passPercent === null ? 0 : (below ? 1 : -1) * (yOf(passPercent) - yOf(p.value));
            if (gap > 5 && gap < 28 && Math.abs(p.value - mean) < 15) {
                below = !below;
            }
            var g = node('g', { class: 'rc-point rc-trend__hit', tabindex: '0', role: 'button', 'aria-label': p.label + ': ' + p.value.toFixed(0) + '%' }, svg);
            node('circle', { cx: xOf(i), cy: yOf(p.value), r: 14, fill: 'transparent' }, g);
            node('circle', { cx: xOf(i), cy: yOf(p.value), r: 5, class: 'rc-dot' }, g);
            node('text', { x: xOf(i), y: yOf(p.value) + (below ? 22 : -12), class: 'rc-value rc-trend__value', 'text-anchor': 'middle' }, g).textContent = p.value.toFixed(0) + '%';
            var toggle = function () {
                if (opened === i) {
                    closeTip();
                    return;
                }
                opened = i;
                var r = box.getBoundingClientRect();
                var s = svg.getBoundingClientRect();
                tip.show(xOf(i) + s.left - r.left, yOf(p.value) + s.top - r.top, p.value.toFixed(1) + '%', p.label + (p.sub ? ' · ' + p.sub : ''), true);
            };
            g.addEventListener('click', toggle);
            name.addEventListener('click', toggle);
            g.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggle();
                }
            });
            if (p.current) {
                scroller.scrollLeft = xOf(i) - scroller.clientWidth / 2;
            }
        });
        scroller.addEventListener('scroll', closeTip);
    }

    // ---------- แถบเทียบเกณฑ์ ----------
    function meter(value, passPercent) {
        var wrap = el('div', 'rc-meter');
        var fill = el('span', 'rc-meter__fill' + (passPercent !== null && value < passPercent ? ' is-low' : ''));
        fill.style.width = Math.max(0, Math.min(100, value)) + '%';
        wrap.appendChild(fill);
        if (passPercent !== null) {
            var mark = el('span', 'rc-meter__mark');
            mark.style.left = passPercent + '%';
            wrap.appendChild(mark);
        }
        return wrap;
    }

    // ---------- คุณภาพข้อสอบ ----------
    var MIN_TAKERS = 4;
    var FEW_TEXT = 'ข้อมูลน้อย ยังสรุปไม่ได้';

    function average(items, key) {
        var vals = items.filter(function (x) { return x[key] !== null && x[key] !== undefined; }).map(function (x) { return Number(x[key]); });
        return vals.length ? vals.reduce(function (a, v) { return a + v; }, 0) / vals.length : null;
    }

    function rated(value, few, good, goodText, badText) {
        if (value === null) {
            return { value: null, text: '—', tag: few ? FEW_TEXT : '', tone: 'mute' };
        }
        return { value: value, text: value.toFixed(2), tag: few ? FEW_TEXT : good ? goodText : badText, tone: few ? 'mute' : good ? 'good' : 'warn' };
    }

    function quality(data) {
        var st = data && data.statistics;
        if (!st) {
            return null;
        }
        var items = data.item_statistics || [];
        var few = Number(st.sample_size || 0) < MIN_TAKERS;
        var p = average(items, 'p_value');
        var r = average(items, 'r_value');
        var kr = st.reliability_kr20 !== null && st.reliability_kr20 !== undefined ? Number(st.reliability_kr20) : null;
        return {
            few: few,
            sample: Number(st.sample_size || 0),
            items: items.length,
            p: rated(p, false, p >= 0.2 && p <= 0.8, 'เหมาะสม', p < 0.2 ? 'ยากเกินไป' : 'ง่ายเกินไป'),
            r: rated(r, few, r >= 0.2, r >= 0.3 ? 'ดี' : 'พอใช้', 'ต่ำ'),
            kr: rated(kr, few, kr >= 0.7, 'เชื่อถือได้', 'ควรปรับปรุง')
        };
    }

    // ---------- ป้ายชื่อช่องสำหรับตารางแบบการ์ด ----------
    function labelCells(body) {
        var heads = body.closest('table').querySelectorAll('thead th');
        body.querySelectorAll('tr').forEach(function (tr) {
            Array.prototype.forEach.call(tr.children, function (td, i) {
                if (!td.hasAttribute('colspan') && heads[i]) {
                    td.setAttribute('data-label', heads[i].textContent);
                }
            });
        });
    }

    window.ReportCharts = { labelCells: labelCells, histogram: histogram, line: line, meter: meter, binScores: binScores, quality: quality, MIN_TAKERS: MIN_TAKERS, FEW_TEXT: FEW_TEXT };
})();
