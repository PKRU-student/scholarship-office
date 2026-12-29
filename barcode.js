(function (global) {
  "use strict";

  // ISO/IEC 15417 Code 128 Barcode Generator (Code Set B - printable ASCII 32..126)
  // Renders crisp 1D barcodes to <canvas> 100% offline.

  const PATTERNS = [
    "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
    "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
    "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
    "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
    "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
    "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
    "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
    "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
    "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
    "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
    "114131", "311141", "411131", "211412", "211214", "211232", "2331112"
  ];

  const START_B = 104;
  const STOP = 106;

  function encodeCode128B(text) {
    const str = String(text || "").trim();
    if (!str) throw new Error("Empty barcode payload");

    const codes = [START_B];
    let checksum = START_B;

    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      if (ch < 32 || ch > 126) {
        throw new Error("Code 128 supports ASCII characters (English/numbers/symbols) only");
      }
      const val = ch - 32;
      codes.push(val);
      checksum += val * (i + 1);
    }

    codes.push(checksum % 103);
    codes.push(STOP);

    const bars = [];
    codes.forEach((code) => {
      const pattern = PATTERNS[code];
      for (let j = 0; j < pattern.length; j++) {
        bars.push({ isBar: j % 2 === 0, width: Number(pattern[j]) });
      }
    });

    return { text: str, bars };
  }

  function drawToCanvas(canvas, text, options = {}) {
    const {
      barHeight = 76,
      moduleWidth = 2,
      quietModules = 10,
      showText = true
    } = options;

    const encoded = encodeCode128B(text);
    const totalBarModules = encoded.bars.reduce((s, b) => s + b.width, 0);
    const totalModules = totalBarModules + quietModules * 2;
    const width = Math.max(240, totalModules * moduleWidth);
    const padTop = 12;
    const textArea = showText ? 26 : 12;
    const height = padTop + barHeight + textArea;

    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    const contentWidth = totalBarModules * moduleWidth;
    let x = Math.floor((width - contentWidth) / 2);

    ctx.fillStyle = "#0f172a";
    encoded.bars.forEach((seg) => {
      const w = seg.width * moduleWidth;
      if (seg.isBar) {
        ctx.fillRect(x, padTop, w, barHeight);
      }
      x += w;
    });

    if (showText) {
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(encoded.text, width / 2, padTop + barHeight + 6);
    }

    return { width, height };
  }

  global.SimpleBarcode = {
    PATTERNS,
    encodeCode128B,
    drawToCanvas
  };
})(window);
