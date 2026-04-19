// ==========================================
// Firebase 初期設定
// ==========================================
const firebaseConfig = { apiKey: "AIzaSyC7HFMZyPqgBJ8gi_1fbiQ50DxmntqKX_U", authDomain: "nakase-farm.firebaseapp.com", projectId: "nakase-farm", storageBucket: "nakase-farm.firebasestorage.app", messagingSenderId: "429227214160", appId: "1:429227214160:web:41551527473610221d9855" };
if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// ==========================================
// 状態管理
// ==========================================
let currentStaffId = null, currentStaffName = null, currentStaffRole = '圃場スタッフ'; 
let currentLat = null, currentLng = null, lastDocId = null;
let isWorkMode = false;
let displayedPlanDate = ""; 
let logViewDate = getTodayStr();
const LOCATIONS = [ { name: "膝折ハウス", lat: 34.98486, lng: 136.95403 }, { name: "昭和ハウス", lat: 34.99055, lng: 136.97410 }, { name: "販売所", lat: 34.98971, lng: 136.97437 } ];

// ==========================================
// 日付フォーマット・共通関数
// ==========================================
function getTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ★ すべての日付を「〇月〇日(曜日)」に統一
function formatJapaneseDate(dateStr) {
    if(!dateStr) return '';
    const p = dateStr.split('-');
    const dateObj = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
    const days = ['日', '月', '火', '水', '木', '金', '土'];
    return `${parseInt(p[1], 10)}月${parseInt(p[2], 10)}日(${days[dateObj.getDay()]})`;
}

// ==========================================
// モード切替
// ==========================================
function toggleAppMode() {
    isWorkMode = !isWorkMode;
    const header = document.getElementById('appModeToggler'), title = document.getElementById('appHeaderTitle'), subtitle = document.getElementById('appHeaderSubtitle'), timecardApp = document.getElementById('viewTimecard'), workApp = document.getElementById('viewWorkApp'), workNav = document.getElementById('workTabNav');
    if(isWorkMode) {
        header.style.backgroundColor = '#E65100'; title.innerText = '🚜 作業確認・報告'; subtitle.innerText = 'タップで「⏱️ 勤怠管理」へ戻る';
        timecardApp.style.display = 'none'; workApp.classList.remove('hidden'); workNav.classList.remove('hidden');
        fetchTodayWorkPlans();
    } else {
        header.style.backgroundColor = '#1976D2'; title.innerText = '⏱️ 勤怠・シフト管理'; subtitle.innerText = 'タップで「🚜 作業確認・報告」へ';
        timecardApp.style.display = 'block'; workApp.classList.add('hidden'); workNav.classList.add('hidden');
    }
}

function switchWorkTab(pageId, btnElement) {
    document.querySelectorAll('.work-page-content').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.work-tab-btn').forEach(el => el.classList.remove('active'));
    document.getElementById(pageId).classList.add('active');
    btnElement.classList.add('active');
    if(pageId === 'pageLog') fetchTodayWorkLogs();
}

// ==========================================
// ログイン・認証管理（門番システム）
// ==========================================
const auth = firebase.auth();

function handleLogin() {
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    const errorMsg = document.getElementById('login-error');
    
    if (!email || !password) {
        errorMsg.innerText = "IDとパスワードを入力してください";
        errorMsg.style.display = "block";
        return;
    }

    auth.signInWithEmailAndPassword(email, password)
        .then(() => { errorMsg.style.display = "none"; })
        .catch((error) => {
            errorMsg.innerText = "IDまたはパスワードが間違っています";
            errorMsg.style.display = "block";
        });
}

function handleLogout() {
    if(confirm("ログアウトしますか？")) {
        auth.signOut();
    }
}

// 常にユーザーのログイン状態を監視する
auth.onAuthStateChanged(async (user) => {
    const loginScreen = document.getElementById('login-screen');
    const mainContainer = document.getElementById('main-container');

    if (user) {
        // ログイン成功：画面を切り替え
        loginScreen.style.display = 'none';
        mainContainer.style.display = 'flex';
        
        // ★ID抽出：メールアドレスの「@」より前をスタッフIDとして扱う
        // 例: 「tanaka@nakase」でログイン -> IDは「tanaka」としてデータベースを参照
        currentStaffId = user.email.split('@')[0];
        localStorage.setItem('nakaseStaffId', currentStaffId);
        
        // アプリの起動処理を開始
        await startAppLogic();
    } else {
        // 未ログイン：ログイン画面を表示
        loginScreen.style.display = 'flex';
        mainContainer.style.display = 'none';
        currentStaffId = null;
    }
});

// ==========================================
// メイン初期化 (元の init() を修正)
// ==========================================
async function startAppLogic() {
    updateClock(); 
    if(!window.clockInterval) window.clockInterval = setInterval(updateClock, 1000); 
    generateTimeOptions(); 

    try {
        const doc = await db.collection('system').doc('staff').get();
        let cloudStaffList = (doc.exists) ? (doc.data().data || {}) : {};
        const staffData = cloudStaffList[currentStaffId];
        
        if (staffData) {
            currentStaffName = (typeof staffData === 'string') ? staffData : staffData.name;
            currentStaffRole = staffData.role || '圃場スタッフ';
            const icon = (currentStaffRole === '販売スタッフ') ? '🏪' : '🌾';
            document.getElementById('staffNameDisplay').innerHTML = `${currentStaffName} さん <span style="font-size:0.6em; color:#666; font-weight:normal; margin-left:10px;">${icon} ${currentStaffRole}</span>`;
            document.getElementById('viewTimecard').style.display = 'block';
            
            if (currentStaffRole === '販売スタッフ') {
                const toggler = document.getElementById('appModeToggler');
                toggler.onclick = null; toggler.style.cursor = 'default';
                document.getElementById('appHeaderSubtitle').innerText = '今日も一日よろしくお願いします！';
            }
            requestGPS();
        } else {
            // Firestoreのstaffリストに登録されていないIDの場合
            document.getElementById('errorApp').innerHTML = `⚠️ 登録されていないスタッフIDです。(${currentStaffId})<br><br><button onclick="handleLogout()" style="margin-top:15px; padding:10px; background:white; color:#c62828; border:1px solid #c62828; border-radius:5px; font-weight:bold; cursor:pointer;">ログアウトしてやり直す</button>`;
            document.getElementById('errorApp').style.display = 'block';
            document.getElementById('main-container').style.display = 'none';
        }
    } catch (e) { console.error(e); }
}

function updateClock() {
    const now = new Date(); const days = ['日', '月', '火', '水', '木', '金', '土'];
    document.getElementById('currentDate').innerText = `${now.getMonth() + 1}月${now.getDate()}日(${days[now.getDay()]})`;
    document.getElementById('currentTime').innerText = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function requestGPS() {
    if (!navigator.geolocation) { disableButtons(); return; }
    navigator.geolocation.getCurrentPosition(
        (position) => { 
            currentLat = position.coords.latitude; currentLng = position.coords.longitude; 
            let nearestLocation = "その他", minDistance = Infinity; 
            LOCATIONS.forEach(loc => { 
                const dist = getDistanceFromLatLonInM(currentLat, currentLng, loc.lat, loc.lng); 
                if (dist < minDistance) { minDistance = dist; if (dist <= 50) nearestLocation = loc.name; } 
            }); 
            document.getElementById('locationSelect').value = nearestLocation; 
            if (nearestLocation === "その他") {
                document.getElementById('statusMessage').innerHTML = `⚠️ エリア外です (約${Math.round(minDistance)}m)<br><span style="font-size:0.85em; color:#D32F2F;">※拠点の50m以内に入ってください</span>`;
                disableButtons(); 
            } else {
                document.getElementById('statusMessage').innerHTML = `📍 <b>${nearestLocation}</b><br>打刻可能です！`;
                enableButtons(); 
            }
            toggleBreakOption(); 
        },
        () => { document.getElementById('locationSelect').value = "未取得"; disableButtons(); }, 
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 } 
    );
}

function getDistanceFromLatLonInM(lat1, lon1, lat2, lon2) { const R = 6371e3; const dLat = (lat2 - lat1) * Math.PI / 180, dLon = (lon2 - lon1) * Math.PI / 180; const a = Math.sin(dLat/2) * Math.sin(dLat/2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon/2) * Math.sin(dLon/2); return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a)); }
function enableButtons() { ["btnClockIn", "btnClockOut", "btnBreakStart", "btnBreakEnd"].forEach(id => document.getElementById(id).disabled = false); }
function disableButtons() { ["btnClockIn", "btnClockOut", "btnBreakStart", "btnBreakEnd"].forEach(id => document.getElementById(id).disabled = true); }
function toggleBreakOption() { const place = document.getElementById('locationSelect').value; document.getElementById('noBreakArea').style.display = (place !== "販売所" && place !== "未取得" && place !== "その他") ? "flex" : "none"; }

function handleRecord(type) {
    const place = document.getElementById('locationSelect').value;
    if (confirm(`${place}で【${type}】を記録しますか？`)) {
        const now = new Date();
        const timeStr = `${now.getHours()}時${String(now.getMinutes()).padStart(2,'0')}分`;
        recordAttendance(type, timeStr, document.getElementById('noBreakCheck').checked);
    }
}

async function recordAttendance(type, timeStr, noBreak) {
    disableButtons();
    try {
        const docRef = await db.collection("attendance").add({ staffId: currentStaffId, staffName: currentStaffName, type: type, location: document.getElementById('locationSelect').value, noBreakDeclared: (type === '退勤' ? noBreak : false), timestamp: firebase.firestore.FieldValue.serverTimestamp(), latitude: currentLat, longitude: currentLng });
        lastDocId = docRef.id;
        document.getElementById('statusMessage').innerHTML = `✅ ${timeStr} ${type}完了`;
        setTimeout(() => { enableButtons(); document.getElementById('btnUndo').style.display = 'none'; }, 5000);
        document.getElementById('btnUndo').style.display = 'block';
    } catch (e) { alert("送信エラー"); enableButtons(); }
}

async function undoLastRecord() {
    if (lastDocId && confirm("打刻を取り消しますか？")) {
        try { await db.collection("attendance").doc(lastDocId).delete(); lastDocId = null; document.getElementById('btnUndo').style.display = 'none'; } catch (e) {}
    }
}

// --- タイムカード履歴 ---
async function showHistory() {
    const modal = document.getElementById('historyModal'), tbody = document.getElementById('historyTableBody');
    tbody.innerHTML = '<tr><td colspan="6">読み込み中...</td></tr>'; modal.style.display = 'flex';
    try {
        const now = new Date();
        const snap = await db.collection("attendance").where("staffId", "==", currentStaffId).where("timestamp", ">=", new Date(now.getFullYear(), now.getMonth(), 1)).orderBy("timestamp", "desc").get();
        if (snap.empty) { tbody.innerHTML = '<tr><td colspan="6">記録なし</td></tr>'; return; }
        const daily = {};
        snap.forEach(doc => {
            const d = doc.data(); if (!d.timestamp) return;
            const dt = d.timestamp.toDate(), key = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
            if (!daily[key]) daily[key] = { date: formatJapaneseDate(key), in: '', bs: '', be: '', out: '', nb: false }; // ★修正
            const ts = `${String(dt.getHours()).padStart(2,'0')}:${String(dt.getMinutes()).padStart(2,'0')}`;
            if (d.type === '出勤') daily[key].in = ts; else if (d.type === '退勤') { daily[key].out = ts; daily[key].nb = d.noBreakDeclared; }
            else if (d.type === '休憩開始') daily[key].bs = ts; else if (d.type === '休憩終了') daily[key].be = ts;
        });
        tbody.innerHTML = '';
        Object.keys(daily).sort().reverse().forEach(k => {
            const r = daily[k];
            tbody.innerHTML += `<tr><td>${r.date}</td><td class="type-in">${r.in}</td><td class="type-break">${r.bs}</td><td class="type-break">${r.be}</td><td class="type-out">${r.out}</td><td>${r.nb?'<span class="no-break-badge">休無</span>':''}</td></tr>`;
        });
    } catch (e) { tbody.innerHTML = 'エラー'; }
}
function closeHistory() { document.getElementById('historyModal').style.display = 'none'; }

// ==========================================
// ★ 作業確認・報告システム
// ==========================================
async function fetchTodayWorkPlans() {
    const emptyMsg = document.getElementById('workEmptyMsg');
    emptyMsg.innerHTML = `🔄 読み込み中...`;
    try {
        const snap = await db.collection('work_plans').orderBy('date', 'desc').limit(1).get();
        if (!snap.empty) {
            todayWorkPlans = snap.docs[0].data().plans;
            displayedPlanDate = snap.docs[0].data().date;
            renderWorkPage();
        } else { emptyMsg.innerHTML = `🚜 作業指示なし`; }
    } catch (e) { console.error(e); }
}

function renderWorkPage() {
    const area = document.getElementById('workActiveArea');
    document.getElementById('workEmptyMsg').style.display = 'none'; area.style.display = 'block';
    
    // ★ 修正：作業内容のヘッダーも「〇月〇日(曜日)」に
    let html = `<div style="background:#E3F2FD; color:#1565C0; padding:10px; text-align:center; font-weight:bold; margin-bottom:15px; border-radius:8px;">📅 ${formatJapaneseDate(displayedPlanDate)} の指示</div>`;
    const colors = { 'A': '#C62828', 'B': '#1565C0', 'C': '#2E7D32', 'D': '#F57F17' };
    
    for(const [g, data] of Object.entries(todayWorkPlans)) {
        const staffNames = data.staffText ? data.staffText.split(',').map(s => s.trim()).filter(s => s) : [];
        const badgesHtml = staffNames.map(name => `<div class="assigned-staff-badge">${name}</div>`).join('');

        html += `<div class="work-confirm-card" style="border-top:6px solid ${colors[g]};">
                    <h3 style="margin:0 0 10px 0; color:${colors[g]};">${g}グループ</h3>
                    <div class="assigned-staff-list" id="assigned-${g}">${badgesHtml}</div>`;
        
        if(data.remark) html += `<div style="background:#fff3e0; padding:8px; border-radius:8px; font-size:0.9em; margin-bottom:10px; border:1px solid #ffe0b2;">${data.remark}</div>`;
        html += `<div id="view-mode-${g}">`;
        data.tasksRaw.forEach((rawStr, i) => {
            if(rawStr.includes('合流')) { html += `<div style="color:#E65100; margin-bottom:5px;">${i+1}. ${rawStr}</div>`; return; }
            const p = rawStr.split('_'); 
            html += `<div style="font-weight:bold; margin-bottom:5px;">${i+1}. ${p[0]} <span style="color:var(--primary);">${p[1]}${p[2]||''}</span></div>`;
        });
        html += `<button class="btn-report" style="background:#1976D2;" onclick="openReportUI('${g}')">📝 報告する</button></div>`;
        html += `<div id="report-mode-${g}" style="display:none; margin-top:10px; border-top:1px dashed #ccc; padding-top:10px;">
                    <textarea id="memo-${g}" class="remark-area" style="background:#fff;" placeholder="班の進捗や備考を入力"></textarea>
                    <div class="prog-grid" id="prog-${g}-0" style="grid-template-columns: repeat(4, 1fr); margin-bottom:15px;">
                        ${[100, 80, 50, 20].map(v => `<div class="prog-btn" onclick="selP('${g}',0,${v},this)"><span>${v==100?'✅':v==80?'🌖':v==50?'🌗':'🌘'}</span>${v==100?'完了':v+'%'}</div>`).join('')}
                    </div>
                    <div style="display:flex; gap:10px;">
                        <button style="flex:1; padding:10px; border-radius:8px; border:1px solid #ccc; background:#fff;" onclick="cancelReportUI('${g}')">戻る</button>
                        <button id="btn-report-${g}" style="flex:2; padding:10px; background:#E65100; color:white; border-radius:8px; border:none; font-weight:bold;" onclick="submitReport('${g}')">📤 送信</button>
                    </div></div></div>`;
    }
    area.innerHTML = html;
}

function openReportUI(g) { document.getElementById(`view-mode-${g}`).style.display = 'none'; document.getElementById(`report-mode-${g}`).style.display = 'block'; }
function cancelReportUI(g) { document.getElementById(`view-mode-${g}`).style.display = 'block'; document.getElementById(`report-mode-${g}`).style.display = 'none'; }
function selP(g, i, val, btn) { const p = document.getElementById(`prog-${g}-${i}`); p.querySelectorAll('.prog-btn').forEach(b => b.classList.remove('active-100','active-80','active-50','active-20')); btn.classList.add('active-'+val); btn.setAttribute('data-val', val); }

async function submitReport(g) {
    const activeBtn = document.querySelector(`#prog-${g}-0 .prog-btn[class*="active-"]`);
    if(!activeBtn) { alert("進捗を選んでください"); return; }
    try {
        const data = todayWorkPlans[g];
        const progVal = activeBtn.getAttribute('data-val');
        
        let reportTasks = [];
        data.tasksRaw.forEach(rawStr => {
            if(rawStr.includes('合流')) return; 
            const p = rawStr.split('_');
            reportTasks.push({ title: `${p[0]} ${p[1]}${p[2]||''}`, progress: progVal });
        });
        if(reportTasks.length === 0) reportTasks.push({ title: "全体進捗", progress: progVal });

        await db.collection('work_logs').doc(displayedPlanDate).set({ 
            [g]: { 
                staffText: data.staffText, 
                tasks: reportTasks, 
                memo: document.getElementById(`memo-${g}`).value, 
                timestamp: Date.now() 
            }
        }, { merge: true });
        
        alert("送信完了"); cancelReportUI(g); fetchTodayWorkLogs();
    } catch (e) { alert("エラー"); }
}

// --- 報告履歴表示 ---
async function fetchTodayWorkLogs() {
    const area = document.getElementById('logAreaInner');
    const targetDate = logViewDate;
    
    // ★ 修正：作業報告のナビゲーションも「〇月〇日(曜日)」に
    let navHtml = `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px; background:#eee; padding:10px; border-radius:8px;">
        <button style="border:none; background:none; font-size:1.2em; padding:0 10px;" onclick="shiftLogDate(-1)">◀</button>
        <div onclick="document.getElementById('logDateInput').showPicker()" style="font-weight:bold;">${formatJapaneseDate(targetDate)}</div>
        <input type="date" id="logDateInput" value="${targetDate}" style="display:none;" onchange="logViewDate=this.value; fetchTodayWorkLogs();">
        <button style="border:none; background:none; font-size:1.2em; padding:0 10px;" onclick="shiftLogDate(1)">▶</button>
    </div>`;
    
    area.innerHTML = navHtml + `<div style="padding:20px; text-align:center;">読み込み中...</div>`;
    
    try {
        const [logDoc, planDoc] = await Promise.all([
            db.collection('work_logs').doc(targetDate).get(),
            db.collection('work_plans').doc(targetDate).get()
        ]);

        if (logDoc.exists) {
            const logs = logDoc.data();
            const plans = planDoc.exists ? planDoc.data().plans : {};
            let logHtml = '';
            const colors = { 'A': '#C62828', 'B': '#1565C0', 'C': '#2E7D32', 'D': '#F57F17' };
            
            ['A','B','C','D'].forEach(g => {
                if (logs[g]) {
                    const d = logs[g];
                    const pData = plans[g] || {};
                    const prog = d.tasks && d.tasks[0] ? d.tasks[0].progress : '0';
                    const icon = (prog == '100') ? '✅' : (prog == '80'?'🌖': prog=='50'?'🌗':'🌘');
                    
                    let taskHtml = '';
                    
                    if (pData.tasksRaw && pData.tasksRaw.length > 0) {
                        pData.tasksRaw.forEach((rawStr, i) => {
                            if(rawStr.includes('合流')) {
                                taskHtml += `<div style="font-size:0.95em; color:#E65100; margin-top:6px; font-weight:bold;">${i+1}. ${rawStr}</div>`;
                            } else {
                                const p = rawStr.split('_');
                                taskHtml += `<div style="font-size:0.95em; color:#333; margin-top:6px; padding-left:8px; border-left:3px solid #ccc; font-weight:bold; display:flex; justify-content:space-between; align-items:center;">
                                                <span>${i+1}. ${p[0]} <span style="color:var(--primary);">${p[1]}${p[2]||''}</span></span>
                                                <span style="font-size:1.2em;">${icon}</span>
                                             </div>`;
                            }
                        });
                    } else if (d.tasks && d.tasks.length > 0) {
                        d.tasks.forEach((t, i) => {
                            if (t.title !== "全体進捗") {
                                let tIcon = (t.progress == '100') ? '✅' : (t.progress == '80'?'🌖': t.progress=='50'?'🌗': t.progress=='20'?'🌘' : icon);
                                taskHtml += `<div style="font-size:0.95em; color:#333; margin-top:6px; padding-left:8px; border-left:3px solid #ccc; font-weight:bold; display:flex; justify-content:space-between; align-items:center;">
                                                <span>${i+1}. ${t.title}</span>
                                                <span style="font-size:1.2em;">${tIcon}</span>
                                             </div>`;
                            }
                        });
                    }

                    logHtml += `<div class="log-card bd-${g.toLowerCase()}" style="margin-bottom:15px; padding:15px; border-radius:8px; background:#fff; border-left:6px solid ${colors[g]}; box-shadow:0 2px 4px rgba(0,0,0,0.05);">
                                    <div class="log-group-title" style="margin-bottom:10px; border-bottom:1px solid #eee; padding-bottom:5px;">
                                        <span style="color:${colors[g]}; font-weight:bold; font-size:1.1em;">${g}グループ</span>
                                    </div>
                                    <div style="font-size:0.85em; color:#666; margin-bottom:10px;">👨‍🌾 担当: ${d.staffText || '未設定'}</div>
                                    <div style="background:#f9f9f9; padding:8px 10px; border-radius:6px;">${taskHtml || '<span style="color:#aaa; font-size:0.9em;">(作業内容なし)</span>'}</div>
                                    ${d.memo ? `<div class="log-memo" style="margin-top:10px; background:#fffef0; padding:10px; border-radius:6px; border:1px solid #ffe0b2; font-size:0.95em; color:#444;">${d.memo}</div>` : ''}
                                </div>`;
                }
            });
            area.innerHTML = navHtml + (logHtml || '<div style="padding:20px; color:#999; text-align:center;">この日の報告はありません</div>');
        } else { 
            area.innerHTML = navHtml + '<div style="padding:20px; color:#999; text-align:center;">この日の報告はありません</div>'; 
        }
    } catch (e) { 
        area.innerHTML = navHtml + '<div style="padding:20px; color:red; text-align:center;">エラーが発生しました</div>'; 
    }
}
function shiftLogDate(d) { let dt = new Date(logViewDate); dt.setDate(dt.getDate()+d); logViewDate = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`; fetchTodayWorkLogs(); }

// ==========================================
// シフト・出勤リスト
// ==========================================
let shiftYear = new Date().getFullYear(), shiftMonth = new Date().getMonth();
function openShiftModal() { shiftYear = new Date().getFullYear(); shiftMonth = new Date().getMonth(); resetEditMode(); loadShiftData(true); document.getElementById('shiftModal').style.display = 'flex'; }
function closeShiftModal() { document.getElementById('shiftModal').style.display = 'none'; }
function changeShiftMonth(d) { shiftMonth += d; if (shiftMonth > 11) { shiftMonth = 0; shiftYear++; } else if (shiftMonth < 0) { shiftMonth = 11; shiftYear--; } resetEditMode(); loadShiftData(false); }
function resetEditMode() { isShiftEditMode = false; document.getElementById('btnEnableEdit').innerText = '✏️ 書き込む'; document.getElementById('btnSaveShift').disabled = true; }
function enableShiftEdit() { isShiftEditMode = true; document.getElementById('btnEnableEdit').innerText = '✅ 編集中'; document.getElementById('btnSaveShift').disabled = false; }

async function loadShiftData(isFirstOpen) {
    document.getElementById('shiftMonthDisplay').innerText = `${shiftYear}年 ${shiftMonth + 1}月`;
    const monthStr = `${shiftYear}-${String(shiftMonth + 1).padStart(2, '0')}`;
    let data = {};
    try { const doc = await db.collection('shifts').doc(`${currentStaffId}_${monthStr}`).get(); if (doc.exists) data = doc.data().shifts || {}; } catch (e) {}
    currentShiftData = data;
    renderShiftTable(isFirstOpen);
}

function renderShiftTable(scrollToToday) {
    const tbody = document.getElementById('shiftTableBody'); tbody.innerHTML = '';
    const daysInMonth = new Date(shiftYear, shiftMonth + 1, 0).getDate(), days = ['日','月','火','水','木','金','土'], today = new Date();
    for (let d = 1; d <= daysInMonth; d++) {
        const dt = new Date(shiftYear, shiftMonth, d), key = String(d).padStart(2, '0'), val = currentShiftData[key] || '';
        const isToday = (shiftYear === today.getFullYear() && shiftMonth === today.getMonth() && d === today.getDate());
        const tr = document.createElement('tr');
        if (isToday) tr.id = 'shift-today-row';
        tr.style.background = isToday ? '#FFF9C4' : 'transparent';
        
        // ★ 修正：シフト入力の行も「〇月〇日(曜日)」に
        tr.innerHTML = `<td style="padding:10px; border-bottom:1px solid #eee; font-weight:bold; font-size:0.95em;">${shiftMonth + 1}月${d}日(${days[dt.getDay()]})</td>
                        <td style="padding:10px; border-bottom:1px solid #eee;"><div class="shift-toggles">
                            <button class="s-btn ${val==='〇'?'active-o':''}" onclick="setShiftVal('${key}','〇')">〇</button>
                            <button class="s-btn ${val==='✖'?'active-x':''}" onclick="setShiftVal('${key}','✖')">✖</button>
                            <button class="s-btn ${val.startsWith('△')?'active-t':''}" onclick="setShiftVal('${key}','△')">${val.length>1?'時':'△'}</button>
                        </div></td>`;
        tbody.appendChild(tr);
    }
    if (scrollToToday) setTimeout(() => { const el = document.getElementById('shift-today-row'); if(el) el.scrollIntoView({ block: 'center' }); }, 150);
}

function setShiftVal(k, v) {
    if (!isShiftEditMode) return;
    if (v === '△') { pendingDayKey = k; document.getElementById('timeModal').style.display = 'flex'; } 
    else { currentShiftData[k] = (currentShiftData[k] === v) ? '' : v; renderShiftTable(false); }
}

function saveTimeCondition() {
    const s = document.getElementById('timeStart').value, e = document.getElementById('timeEnd').value;
    currentShiftData[pendingDayKey] = (s || e) ? `△(${s}〜${e})` : '△';
    renderShiftTable(false); document.getElementById('timeModal').style.display = 'none';
}

async function saveShift() {
    const m = `${shiftYear}-${String(shiftMonth + 1).padStart(2, '0')}`;
    await db.collection('shifts').doc(`${currentStaffId}_${m}`).set({ staffId: currentStaffId, staffName: currentStaffName, month: m, shifts: currentShiftData, updatedAt: Date.now() }, { merge: true });
    alert("保存完了"); closeShiftModal();
}

let listYear = new Date().getFullYear(), listMonth = new Date().getMonth();
function openStaffListModal() { listYear = new Date().getFullYear(); listMonth = new Date().getMonth(); loadStaffList(true); document.getElementById('staffListModal').style.display = 'flex'; }
function closeStaffListModal() { document.getElementById('staffListModal').style.display = 'none'; }
function changeListMonth(d) { listMonth += d; if (listMonth > 11) { listMonth = 0; listYear++; } else if (listMonth < 0) { listMonth = 11; listYear--; } loadStaffList(false); }

async function loadStaffList(isFirstOpen) {
    document.getElementById('listMonthDisplayStr').innerText = `${listYear}年 ${listMonth + 1}月`;
    const body = document.getElementById('staffListBody'); body.innerHTML = '読み込み中...';
    try {
        const staffDoc = await db.collection('system').doc('staff').get();
        let sortedStaff = Object.entries(staffDoc.data().data || {}).map(([id, d]) => ({ id, name: (typeof d === 'string' ? d : d.name), role: d.role || '圃場スタッフ', order: d.order || 99 }));
        sortedStaff.sort((a, b) => a.order - b.order);
        const m = `${listYear}-${String(listMonth + 1).padStart(2, '0')}`;
        const shiftSnap = await db.collection('shifts').where('month', '==', m).get();
        let mShifts = {}; shiftSnap.forEach(doc => { mShifts[doc.data().staffId] = doc.data().shifts || {}; });
        let html = ''; const daysLimit = new Date(listYear, listMonth + 1, 0).getDate(), days = ['日','月','火','水','木','金','土'], today = new Date();
        for (let d = 1; d <= daysLimit; d++) {
            const dt = new Date(listYear, listMonth, d), key = String(d).padStart(2, '0');
            let staffHtml = '', count = 0;
            sortedStaff.forEach(s => {
                if (s.role === currentStaffRole) {
                    const val = (mShifts[s.id] || {})[key] || '';
                    if (val.startsWith('〇') || val.startsWith('△')) {
                        staffHtml += `<div style="padding:4px 0; border-bottom:1px dashed #eee; font-weight:bold; color:#2E7D32;">${s.name}</div>`;
                        count++;
                    }
                }
            });
            const isToday = (listYear === today.getFullYear() && listMonth === today.getMonth() && d === today.getDate());
            let headerBg = '#e0e0e0'; if(dt.getDay()===0) headerBg='#ffcdd2'; if(dt.getDay()===6) headerBg='#bbdefb'; if(isToday) headerBg='#FFF9C4';
            
            // ★ 修正：出勤リストのヘッダーも「〇月〇日(曜日)」に
            html += `<div ${isToday?'id="list-today-card"':''} style="background:#fff; margin-bottom:10px; border-radius:8px; border:${isToday?'2px solid #FF9800':'1px solid #ddd'}; overflow:hidden;">
                        <div style="background:${headerBg}; padding:5px 10px; font-weight:bold; display:flex; justify-content:space-between;">
                            <span>${listMonth + 1}月${d}日(${days[dt.getDay()]})${isToday?' 本日':''}</span><span>${count}人</span>
                        </div>
                        <div style="padding:5px 10px;">${staffHtml || '<span style="color:#ccc;">予定なし</span>'}</div>
                    </div>`;
        }
        body.innerHTML = html;
        if (isFirstOpen) setTimeout(() => { const el = document.getElementById('list-today-card'); if(el) el.scrollIntoView({ block: 'center' }); }, 150);
    } catch (e) { body.innerHTML = 'エラー'; }
}

function generateTimeOptions() {
    let options = '<option value="">指定なし</option>';
    for(let h = 6; h <= 20; h++) { const hh = String(h).padStart(2, '0'); options += `<option value="${hh}:00">${hh}:00</option>`; if(h !== 20) options += `<option value="${hh}:30">${hh}:30</option>`; }
    document.getElementById('timeStart').innerHTML = options; document.getElementById('timeEnd').innerHTML = options;
}

