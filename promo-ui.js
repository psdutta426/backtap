(async function () {
  if (document.getElementById("bs-ai-promo-panel")) return;

  // Load SheetJS to read .xls, .xlsx, and .csv files directly in the browser
  if (typeof XLSX === "undefined") {
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  // Create Floating UI Panel
  const panel = document.createElement("div");
  panel.id = "bs-ai-promo-panel";
  panel.style.cssText = `
    position: fixed; top: 15px; right: 15px; z-index: 999999;
    width: 350px; background: #ffffff; border: 2px solid #1a73e8;
    border-radius: 10px; box-shadow: 0 8px 24px rgba(0,0,0,0.25);
    padding: 16px; font-family: Arial, sans-serif; font-size: 13px; color: #222;
  `;

  panel.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
      <strong style="font-size:15px; color:#1a73e8;">Banglar Shiksha Auto-Promote</strong>
      <button id="bs-close-btn" style="border:none; background:#eee; border-radius:4px; padding:2px 8px; cursor:pointer;">✕</button>
    </div>

    <label style="display:block; font-weight:bold; margin-top:8px;">1. Banglar Shiksha Student List (.xls/.xlsx/.csv):</label>
    <input type="file" id="bs-file-master" accept=".xls,.xlsx,.csv" style="width:100%; margin-top:4px;" />

    <label style="display:block; font-weight:bold; margin-top:10px;">2. WBBME Registration List (.xls/.xlsx/.csv):</label>
    <input type="file" id="bs-file-reg" accept=".xls,.xlsx,.csv" style="width:100%; margin-top:4px;" />

    <label style="display:block; font-weight:bold; margin-top:10px;">3. Gemini API Key (Optional for AI fuzzy match):</label>
    <input type="password" id="bs-api-key" placeholder="AIzaSy... (leave blank for built-in matcher)" style="width:100%; padding:5px; margin-top:4px; box-sizing:border-box; border:1px solid #ccc; border-radius:4px;" />

    <div style="margin-top:10px; font-size:12px; color:#555; background:#f8f9fa; padding:6px; border-radius:4px;">
      • Sec A: Max 250 (Rolls 11–260; 1–10 empty)<br>
      • Sec B: Max 250 (Rolls 1–250)
    </div>

    <button id="bs-run-btn" style="width:100%; margin-top:12px; padding:9px; background:#1a73e8; color:#fff; border:none; border-radius:6px; font-weight:bold; cursor:pointer;">
      Compare & Fill Portal
    </button>

    <div id="bs-status" style="margin-top:10px; font-size:12px; line-height:1.4; color:#333;"></div>
    <button id="bs-download-btn" style="display:none; width:100%; margin-top:8px; padding:8px; background:#188038; color:#fff; border:none; border-radius:6px; font-weight:bold; cursor:pointer;">
      ⬇ Download Missing Students (.csv)
    </button>
  `;

  document.body.appendChild(panel);
  document.getElementById("bs-close-btn").onclick = () => panel.remove();

  // Helpers
  const cleanName = (s) => String(s || "").toUpperCase().replace(/[^A-Z]/g, "");
  function normDate(val) {
    if (!val) return "";
    if (typeof val === "number") {
      const d = new Date(Math.round((val - 25569) * 86400 * 1000));
      return `${String(d.getUTCDate()).padStart(2, "0")}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${d.getUTCFullYear()}`;
    }
    const months = { jan:"01", feb:"02", mar:"03", apr:"04", may:"05", jun:"06", jul:"07", aug:"08", sep:"09", oct:"10", nov:"11", dec:"12" };
    let s = String(val).toLowerCase().replace(/,/g, "").trim();
    let m1 = s.match(/(\d{1,2})\s+([a-z]{3})\s+(\d{4})/);
    if (m1) return `${m1[1].padStart(2, "0")}-${months[m1[2]]}-${m1[3]}`;
    let m2 = s.match(/(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
    if (m2) return `${m2[1].padStart(2, "0")}-${m2[2].padStart(2, "0")}-${m2[3]}`;
    return s;
  }

  async function readExcel(file) {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
    return rows.map((r) => {
      const keys = Object.keys(r);
      const nameKey = keys.find((k) => /name/i.test(k) && !/father|mother|guardian/i.test(k)) || keys[1];
      const dobKey = keys.find((k) => /birth|dob/i.test(k)) || keys[2];
      const codeKey = keys.find((k) => /code|id/i.test(k));
      const phoneKey = keys.find((k) => /contact|mobile|phone/i.test(k));
      return {
        rawName: String(r[nameKey] || "").trim(),
        rawDob: String(r[dobKey] || "").trim(),
        name: cleanName(r[nameKey]),
        dob: normDate(r[dobKey]),
        code: codeKey ? String(r[codeKey] || "").trim() : "",
        phone: phoneKey ? String(r[phoneKey] || "").replace(/\D/g, "").slice(-10) : ""
      };
    }).filter((x) => x.name.length >= 2);
  }

  // Optional Gemini AI Matching for Unresolved Students
  async function aiResolveMatches(apiKey, unresolvedReg, masterList) {
    if (!apiKey || unresolvedReg.length === 0) return [];
    const prompt = `Match these registration students to the school master list despite spelling or minor DOB typos. Return ONLY a valid JSON array of objects: [{"regIndex": number, "masterCode": string, "masterName": string}].
Registration Unmatched: ${JSON.stringify(unresolvedReg.map((s, i) => ({ i, name: s.rawName, dob: s.dob, phone: s.phone })))}
Master List: ${JSON.stringify(masterList.map((m) => ({ code: m.code, name: m.rawName, dob: m.dob, phone: m.phone })))}`;

    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    });
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    return jsonMatch ? JSON.parse(jsonMatch[0]) : [];
  }

  function triggerCsvDownload(missingList) {
    const headers = ["Sl No", "Student Name", "Date of Birth", "Contact No", "Status"];
    const csvRows = [headers.join(",")];
    missingList.forEach((s, i) => {
      const row = [
        i + 1,
        `"${s.rawName.replace(/"/g, '""')}"`,
        `"${s.dob || s.rawDob}"`,
        `"${s.phone}"`,
        `"Pending Transfer-In / Not Found"`
      ];
      csvRows.push(row.join(","));
    });
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "missing_students_pending_TI.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  document.getElementById("bs-run-btn").onclick = async () => {
    const masterFile = document.getElementById("bs-file-master").files[0];
    const regFile = document.getElementById("bs-file-reg").files[0];
    const apiKey = document.getElementById("bs-api-key").value.trim();
    const statusEl = document.getElementById("bs-status");
    const dlBtn = document.getElementById("bs-download-btn");

    if (!masterFile || !regFile) {
      statusEl.innerHTML = `<span style="color:red;">Please select both Excel/CSV files first.</span>`;
      return;
    }

    dlBtn.style.display = "none";
    statusEl.innerHTML = "Reading Excel files & comparing...";
    const masterList = await readExcel(masterFile);
    const regList = await readExcel(regFile);

    const approvedCodes = new Set();
    const approvedExact = new Set();
    const approvedFuzzy = new Set();
    let unresolved = [];

    // Step A: Compare Registration List against Master Student List
    regList.forEach((reg) => {
      let found = masterList.find((m) => m.name === reg.name && m.dob === reg.dob);
      if (!found && reg.phone.length === 10) {
        found = masterList.find((m) => m.phone === reg.phone && m.name.slice(0, 4) === reg.name.slice(0, 4));
      }
      if (!found) {
        found = masterList.find((m) => m.dob === reg.dob && m.name.slice(0, 5) === reg.name.slice(0, 5));
      }

      if (found) {
        if (found.code && !found.code.includes("E+")) approvedCodes.add(found.code);
        approvedExact.add(`${found.name}|${found.dob}`);
        approvedFuzzy.add(`${found.name.slice(0, 5)}|${found.dob}`);
      } else {
        unresolved.push(reg);
      }
    });

    // Step B: Run Gemini AI if API Key is provided
    if (apiKey && unresolved.length > 0) {
      statusEl.innerHTML = `Running Gemini AI on ${unresolved.length} tricky records...`;
      try {
        const aiMatches = await aiResolveMatches(apiKey, unresolved, masterList);
        const resolvedIndices = new Set();
        aiMatches.forEach((m) => {
          if (typeof m.regIndex === "number") resolvedIndices.add(m.regIndex);
          if (m.masterCode) approvedCodes.add(String(m.masterCode).trim());
          if (m.masterName) approvedFuzzy.add(cleanName(m.masterName).slice(0, 6));
        });
        unresolved = unresolved.filter((_, idx) => !resolvedIndices.has(idx));
      } catch (e) {
        console.error("AI match error:", e);
      }
    }

    // Step C: Fill Banglar Shiksha Promotion Table on the Current Page
    let countA = 0, countB = 0;
    let rollA = 11, rollB = 1;
    const filledRows = new Set();

    document.querySelectorAll("table tbody tr").forEach((row, idx) => {
      if (filledRows.has(idx)) return;
      const rowText = row.innerText;
      const cells = Array.from(row.querySelectorAll("td")).map((td) => td.innerText.trim());
      const dobMatch = rowText.match(/\d{2}[-\/]\d{2}[-\/]\d{4}|\d{2}\s+[A-Za-z]{3},?\s+\d{4}/);
      const rowDob = dobMatch ? normDate(dobMatch[0]) : "";

      let isMatch = false;
      for (let code of approvedCodes) {
        if (code.length >= 10 && rowText.includes(code)) {
          isMatch = true;
          break;
        }
      }
      if (!isMatch && rowDob) {
        for (let cell of cells) {
          const cName = cleanName(cell);
          if (cName.length < 3) continue;
          if (approvedExact.has(`${cName}|${rowDob}`) || approvedFuzzy.has(`${cName.slice(0, 5)}|${rowDob}`)) {
            isMatch = true;
            break;
          }
        }
      }

      if (isMatch) {
        filledRows.add(idx);
        let sec = "", assignedRoll = 0;
        if (countA < 250) {
          sec = "A"; countA++; assignedRoll = rollA++;
        } else if (countB < 250) {
          sec = "B"; countB++; assignedRoll = rollB++;
        } else {
          return;
        }

        row.querySelectorAll("select").forEach((sel) => {
          const opts = Array.from(sel.options);
          const promoOpt = opts.find((o) => o.text.trim().toLowerCase() === "promoted");
          const secOpt = opts.find((o) => o.text.trim().toUpperCase() === sec);
          if (promoOpt) {
            sel.value = promoOpt.value;
            sel.dispatchEvent(new Event("change", { bubbles: true }));
          } else if (secOpt) {
            sel.value = secOpt.value;
            sel.dispatchEvent(new Event("change", { bubbles: true }));
          }
        });

        const rollInput = row.querySelector("input[type='text'], input[type='number']");
        if (rollInput) {
          rollInput.value = assignedRoll;
          rollInput.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
    });

    statusEl.innerHTML = `<div style="background:#e6f4ea; padding:8px; border-radius:6px; color:#137333;">
      <strong>Complete!</strong><br>
      • Section A: <b>${countA}</b> (Rolls 11–${rollA - 1})<br>
      • Section B: <b>${countB}</b> (Rolls 1–${rollB - 1})<br>
      • Pending TI / Unmatched: <b>${unresolved.length}</b>
    </div>`;

    if (unresolved.length > 0) {
      dlBtn.style.display = "block";
      dlBtn.onclick = () => triggerCsvDownload(unresolved);
    }
  };
})();
