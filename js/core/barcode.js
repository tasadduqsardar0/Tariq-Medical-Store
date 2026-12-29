/* barcode.js - Code 128 (subset B) barcodes as SVG. Code 128 is read by every normal barcode scanner.
   Barcode.svg('TMS100001', { height: 40 }) -> SVG text. Text may use letters, numbers and normal symbols (ASCII 32 to 126). */
(function (w) {
  // bar and space widths of the 106 symbols (value 0 to 105); 104 = Start B
  var P = ['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
    '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
    '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
    '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
    '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
    '114131','311141','411131','211412','211214','211232'];
  var STOP = '2331112', START_B = 104, QUIET = 10;
  var Barcode = {
    // list of widths (in modules): bar, space, bar, space ... starting with a bar
    widths: function (text) {
      text = String(text);
      if (!text) throw new Error('The barcode text is empty.');
      var codes = [START_B], sum = START_B, i;
      for (i = 0; i < text.length; i++) {
        var c = text.charCodeAt(i);
        if (c < 32 || c > 126) throw new Error('A barcode can use only letters, numbers and normal symbols.');
        codes.push(c - 32); sum += (c - 32) * (i + 1);
      }
      codes.push(sum % 103);
      var out = [];
      codes.forEach(function (v) { P[v].split('').forEach(function (d) { out.push(+d); }); });
      STOP.split('').forEach(function (d) { out.push(+d); });
      return out;
    },
    // the barcode as a string of 1 (bar) and 0 (space), without quiet zones (used by tests)
    bits: function (text) {
      var s = '', bar = true;
      Barcode.widths(text).forEach(function (n) { for (var i = 0; i < n; i++) s += bar ? '1' : '0'; bar = !bar; });
      return s;
    },
    svg: function (text, o) {
      o = o || {}; var h = o.height || 40, ws = Barcode.widths(text), x = QUIET, bar = true, total = QUIET * 2, rects = '';
      ws.forEach(function (n) { total += n; });
      ws.forEach(function (n) { if (bar) rects += '<rect x="' + x + '" y="0" width="' + n + '" height="' + h + '"/>'; x += n; bar = !bar; });
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + h + '" preserveAspectRatio="none" shape-rendering="crispEdges" fill="#000" role="img" aria-label="Barcode ' + String(text).replace(/[^\w -]/g, '') + '">' + rects + '</svg>';
    }
  };
  w.Barcode = Barcode;
})(window);
