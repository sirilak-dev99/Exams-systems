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
            show: function (x, y, value, label) {
                tip.textContent = '';
                tip.appendChild(el('b', '', value));
                tip.appendChild(el('span', '', label));
                tip.hidden = false;
                var w = box.clientWidth;
                tip.style.left = Math.min(Math.max(8, x - tip.offsetWidth / 2), w - tip.offsetWidth - 8) + 'px';
                tip.style.top = Math.max(0, y - tip.offsetHeight - 10) + 'px';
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
        box.textContent = '';
        box.classList.add('rc');
        var bins = binScores(percents);
        var max = Math.max(1, Math.max.apply(null, bins.map(function (b) { return b.count; })));
        var W = 560;
        var H = 240;
        var top = 26;
        var bottom = 34;
        var plotH = H - top - bottom;
        var gap = 10;
        var barW = (W - gap * (bins.length - 1)) / bins.length;
        var svg = node('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'การกระจายคะแนนร้อยละ' }, box);
        node('line', { x1: 0, x2: W, y1: top + plotH, y2: top + plotH, class: 'rc-axis' }, svg);
        var tip = tooltip(box);
        bins.forEach(function (b, i) {
            var x = i * (barW + gap);
            var h = b.count ? Math.max(4, plotH * b.count / max) : 0;
            var y = top + plotH - h;
            var pass = passPercent === null || b.from >= passPercent;
            var g = node('g', { class: 'rc-bar', tabindex: '0', role: 'img', 'aria-label': b.label + '%: ' + b.count + ' คน' }, svg);
            node('rect', { x: x, y: top, width: barW, height: plotH, fill: 'transparent' }, g);
            if (h) {
                node('path', { d: roundedTop(x + 6, y, barW - 12, h, 4), class: pass ? 'rc-fill-pass' : 'rc-fill-low' }, g);
            }
            var t = node('text', { x: x + barW / 2, y: y - 8, class: 'rc-value', 'text-anchor': 'middle' }, g);
            t.textContent = String(b.count);
            var l = node('text', { x: x + barW / 2, y: H - 10, class: 'rc-label', 'text-anchor': 'middle' }, g);
            l.textContent = b.label;
            var show = function () {
                var r = box.getBoundingClientRect();
                var s = svg.getBoundingClientRect();
                var scale = s.width / W;
                tip.show((x + barW / 2) * scale + (s.left - r.left), y * scale + (s.top - r.top), b.count + ' คน', 'คะแนน ' + b.label + '%');
            };
            g.addEventListener('pointerenter', show);
            g.addEventListener('focus', show);
            g.addEventListener('pointerleave', tip.hide);
            g.addEventListener('blur', tip.hide);
        });
        return bins;
    }

    function roundedTop(x, y, w, h, r) {
        r = Math.min(r, h, w / 2);
        return 'M' + x + ',' + (y + h) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + h) + 'Z';
    }

    // ---------- เส้นคะแนนเฉลี่ย ----------
    function line(box, points, passPercent) {
        box.textContent = '';
        box.classList.add('rc');
        var W = 560;
        var H = 230;
        var left = 34;
        var right = 16;
        var top = 22;
        var bottom = 34;
        var plotW = W - left - right;
        var plotH = H - top - bottom;
        var svg = node('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'คะแนนเฉลี่ยร้อยละรายชุดสอบ' }, box);
        var yOf = function (v) { return top + plotH - plotH * v / 100; };
        var xOf = function (i) { return left + (points.length === 1 ? plotW / 2 : plotW * i / (points.length - 1)); };
        [0, 20, 40, 60, 80, 100].forEach(function (v) {
            node('line', { x1: left, x2: W - right, y1: yOf(v), y2: yOf(v), class: 'rc-grid' }, svg);
            var t = node('text', { x: left - 8, y: yOf(v) + 4, class: 'rc-label', 'text-anchor': 'end' }, svg);
            t.textContent = String(v);
        });
        if (passPercent !== null) {
            node('line', { x1: left, x2: W - right, y1: yOf(passPercent), y2: yOf(passPercent), class: 'rc-threshold' }, svg);
            var pt = node('text', { x: W - right, y: yOf(passPercent) - 6, class: 'rc-label', 'text-anchor': 'end' }, svg);
            pt.textContent = 'เกณฑ์ผ่าน ' + passPercent + '%';
        }
        var valid = points.filter(function (p) { return p.value !== null; });
        if (valid.length > 1) {
            var d = '';
            points.forEach(function (p, i) {
                if (p.value !== null) {
                    d += (d ? 'L' : 'M') + xOf(i) + ',' + yOf(p.value);
                }
            });
            node('path', { d: d, class: 'rc-line' }, svg);
        }
        var tip = tooltip(box);
        points.forEach(function (p, i) {
            var anchor = points.length > 1 && i === 0 ? 'start' : (points.length > 1 && i === points.length - 1 ? 'end' : 'middle');
            var lab = node('text', { x: anchor === 'start' ? xOf(i) - 6 : anchor === 'end' ? xOf(i) + 6 : xOf(i), y: H - 10, class: 'rc-label', 'text-anchor': anchor }, svg);
            lab.textContent = p.label.length > 14 ? p.label.slice(0, 13) + '…' : p.label;
            if (p.value === null) {
                return;
            }
            var g = node('g', { class: 'rc-point', tabindex: '0', role: 'img', 'aria-label': p.label + ': ' + p.value.toFixed(0) + '%' }, svg);
            node('circle', { cx: xOf(i), cy: yOf(p.value), r: 14, fill: 'transparent' }, g);
            node('circle', { cx: xOf(i), cy: yOf(p.value), r: 5, class: 'rc-dot' }, g);
            var v = node('text', { x: xOf(i), y: yOf(p.value) - 12, class: 'rc-value', 'text-anchor': 'middle' }, g);
            v.textContent = p.value.toFixed(0) + '%';
            var show = function () {
                var r = box.getBoundingClientRect();
                var s = svg.getBoundingClientRect();
                var scale = s.width / W;
                tip.show(xOf(i) * scale + (s.left - r.left), yOf(p.value) * scale + (s.top - r.top), p.value.toFixed(1) + '%', p.label);
            };
            g.addEventListener('pointerenter', show);
            g.addEventListener('focus', show);
            g.addEventListener('pointerleave', tip.hide);
            g.addEventListener('blur', tip.hide);
        });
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

    window.ReportCharts = { histogram: histogram, line: line, meter: meter, binScores: binScores };
})();
