const firebaseConfig = {
    apiKey: "AIzaSyC7HFMZyPqgBJ8gi_1fbiQ50DxmntqKX_U",
    authDomain: "nakase-farm.firebaseapp.com",
    projectId: "nakase-farm",
    storageBucket: "nakase-farm.firebasestorage.app",
    messagingSenderId: "429227214160",
    appId: "1:429227214160:web:41551527473610221d9855"
};

if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
let db = null;
try {
    db = firebase.firestore();
    db.enablePersistence().catch(function(err) {
        console.warn("オフライン永続化に失敗しました", err);
    });
} catch(e) {
    console.warn("Firebase未設定。ローカル動作です。");
}

const PRODUCTS = {
    '1kg': { label: '1kg', weight: 1.0 },
    '500g': { label: '500g', weight: 0.5 },
    '200g': { label: '200g', weight: 0.2 },
    '1000円': { label: '1000円', weight: 0.7 },
    '500円': { label: '500円', weight: 0.35 },
    '1kg箱': { label: '1kg箱', weight: 1.0 },
    '2kg箱': { label: '2kg箱', weight: 2.0 },
    '3kg箱': { label: '3kg箱', weight: 3.0 }
};

const KANA_ROWS = {
    'ア': ['ア','イ','ウ','エ','オ'], 'カ': ['カ','キ','ク','ケ','コ','ガ','ギ','グ','ゲ','ゴ'],
    'サ': ['サ','シ','ス','セ','ソ','ザ','ジ','ズ','ゼ','ゾ'], 'タ': ['タ','チ','ツ','テ','ト','ダ','ヂ','ヅ','デ','ド'],
    'ナ': ['ナ','ニ','ヌ','ネ','ノ'], 'ハ': ['ハ','ヒ','フ','ヘ','ホ','バ','ビ','ブ','ベ','ボ','パ','ピ','プ','ペ','ポ'],
    'マ': ['マ','ミ','ム','メ','モ'], 'ヤ': ['ヤ','ユ','ヨ'], 'ラ': ['ラ','リ','ル','レ','ロ'], 'ワ': ['ワ','ヲ','ン']
};

function safeParse(key, defaultVal) {
    try {
        const val = localStorage.getItem(key);
        return val ? JSON.parse(val) : defaultVal;
    } catch(e) {
        return defaultVal;
    }
}

function getTodayStr() {
    const d = new Date(); 
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

let state = {
    year: new Date().getFullYear(), month: new Date().getMonth(), 
    selectedCalDate: null,
    showNotDoneOnly: false,
    modalFilterKana: null,
    karteCustomer: null, 
    karteDates: [], // ★複数日選択に対応するため配列に変更
    karteType: '月間',
    karteSize: null,
    karteProducts: {},
    karteTotalWeight: 0,
    karteItems: [],
    editingRecord: null, 
    // ↓ここから4行追加
    recSize: null,
    recProducts: {},
    recTotalWeight: 0,
    recItems: [],
    // ↑ここまで
    settingsFilterKana: 'ア',
    targets: safeParse('nakaseDailyTargets', {}),
    reservations: safeParse('nakaseReservationsV3', {}),
    customers: safeParse('nakaseCustomersV3', []),
    memos: safeParse('nakaseMemosV3', ['午前中来店', '午後来店', '箱持参', '領収書必要']),
    recurring: safeParse('nakaseRecurringV1', []) // ★これを追加
};

let resModalYear = state.year;
let resModalMonth = state.month;

let lastCalendarTapTime = 0;
let lastCalendarTapDate = '';
let calendarClickTimer = null; // ★ これを追加

function playSuccessSound() {
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        const ctx = new AudioContext();
        const playTone = (freq, time, duration) => {
            const osc = ctx.createOscillator(); const gain = ctx.createGain();
            osc.type = 'sine'; osc.frequency.value = freq;
            gain.gain.setValueAtTime(0, ctx.currentTime + time);
            gain.gain.linearRampToValueAtTime(1, ctx.currentTime + time + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + time + duration);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(ctx.currentTime + time); osc.stop(ctx.currentTime + time + duration);
        };
        playTone(523.25, 0.0, 0.2); playTone(659.25, 0.1, 0.2); playTone(783.99, 0.2, 0.4);
    } catch(e){}
}

function formatJapaneseDate(dateStr) {
    if(!dateStr) return ''; const parts = dateStr.split('-'); return `${parts[0]}年${parseInt(parts[1])}月${parseInt(parts[2])}日`;
}
function getMonthKey() { return `${state.year}-${String(state.month + 1).padStart(2, '0')}`; }
function getCurrentTarget() { return state.targets[getMonthKey()] || ''; }

function toKatakana(str) {
    return str.replace(/[\u3041-\u3096]/g, function(match) {
        var chr = match.charCodeAt(0) + 0x60;
        return String.fromCharCode(chr);
    });
}

function sanitizeToKatakana(inputEl) {
    let val = inputEl.value;
    val = toKatakana(val);
    val = val.replace(/[^ァ-ンヴー 　]/g, '');
    inputEl.value = val;
}

function setupKatakanaInput(inputEl) {
    if(!inputEl) return;
    let isComposing = false;
    inputEl.addEventListener('compositionstart', () => { isComposing = true; });
    inputEl.addEventListener('compositionend', () => { 
        isComposing = false; 
        sanitizeToKatakana(inputEl); 
        inputEl.dispatchEvent(new Event('input'));
    });
    inputEl.addEventListener('input', () => { if(!isComposing) sanitizeToKatakana(inputEl); });
    inputEl.addEventListener('blur', () => { sanitizeToKatakana(inputEl); });
}

function cleanUpCustomers() {
    let changed = false;
    state.customers.forEach(c => {
        let fixedName = toKatakana(c.name).replace(/[^ァ-ンヴー 　]/g, '');
        if (!fixedName) { fixedName = 'エラーメイボ'; }
        
        if (c.name !== fixedName) {
            c.name = fixedName;
            changed = true;
        }
        if (!c.id) { 
            c.id = 'c_' + Date.now() + Math.floor(Math.random() * 1000);
            changed = true;
        }
    });
    if (changed) {
        saveData('customers');
    }
}

function setupRealtimeListeners() {
    if(!db) return;
    db.collection('system').doc('targets').onSnapshot(doc => {
        if(doc.exists) { state.targets = doc.data().data || {}; }
        const targetEl = document.getElementById('dailyTarget');
        if(targetEl) targetEl.value = getCurrentTarget();
        renderCalendar();
    });
    db.collection('system').doc('customers').onSnapshot(doc => {
        if(doc.exists) { 
            state.customers = doc.data().data || []; 
            if(document.getElementById('modalSetCustomer').style.display === 'flex') renderSettingsCustomerList();
        }
    });
    db.collection('system').doc('memos').onSnapshot(doc => {
        if(doc.exists) { 
            state.memos = doc.data().data || []; 
            if(document.getElementById('modalSetMemo').style.display === 'flex') renderSettingsMemoList();
        }
    });
   db.collection('system').doc('recurring').onSnapshot(doc => {
        if(doc.exists) { 
            state.recurring = doc.data().data || []; 
            if(document.getElementById('modalSetRecurring') && document.getElementById('modalSetRecurring').style.display === 'flex') renderRecurringList();
        }
    });
    db.collection('reservations').onSnapshot(snapshot => {
        snapshot.docChanges().forEach(change => {
            const dateKey = change.doc.id;
            if (change.type === "added" || change.type === "modified") {
                state.reservations[dateKey] = change.doc.data().records || [];
            }
            if (change.type === "removed") { delete state.reservations[dateKey]; }
        });
        
        renderCalendar();
        if(state.selectedCalDate && document.getElementById('historyModal').style.display === 'flex') {
            renderModalHistory(state.selectedCalDate);
        }
        if(state.karteCustomer && document.getElementById('customer-detail-area').style.display === 'flex') {
            renderKarteHistory();
        }
    });
}

function saveData(type, dateStr = null) {
    if(type === 'targets') {
        localStorage.setItem('nakaseDailyTargets', JSON.stringify(state.targets));
        if(db) db.collection('system').doc('targets').set({ data: state.targets });
    } else if(type === 'customers') {
        localStorage.setItem('nakaseCustomersV3', JSON.stringify(state.customers));
        if(db) db.collection('system').doc('customers').set({ data: state.customers });
    } else if(type === 'memos') { 
        localStorage.setItem('nakaseMemosV3', JSON.stringify(state.memos));
        if(db) db.collection('system').doc('memos').set({ data: state.memos });
    } else if(type === 'recurring') { 
        localStorage.setItem('nakaseRecurringV1', JSON.stringify(state.recurring));
        if(db) db.collection('system').doc('recurring').set({ data: state.recurring });
    } else if(type === 'reservations' && dateStr) {
        localStorage.setItem('nakaseReservationsV3', JSON.stringify(state.reservations));
        if(db) {
            if(state.reservations[dateStr] && state.reservations[dateStr].length > 0) {
                db.collection('reservations').doc(dateStr).set({ records: state.reservations[dateStr] });
            } else { db.collection('reservations').doc(dateStr).delete(); }
        }
    }
}

function exportData() {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({
        customers: state.customers, memos: state.memos, targets: state.targets, reservations: state.reservations
    }));
    const a = document.createElement('a'); a.href = dataStr; a.download = `nakase_backup_all.json`;
    document.body.appendChild(a); a.click(); a.remove();
}

function changeMonth(diff) {
    state.month += diff;
    if (state.month < 0) { state.month = 11; state.year--; }
    else if (state.month > 11) { state.month = 0; state.year++; }
    document.getElementById('dailyTarget').value = getCurrentTarget();
    state.selectedCalDate = null;
    renderCalendar();
}

function saveTarget() {
    const val = parseInt(document.getElementById('dailyTarget').value);
    if (val > 0) {
        state.targets[getMonthKey()] = val; saveData('targets');
        if(!db) renderCalendar();
        alert('目標を設定しました！');
    }
}

// ★ 予約日のボタン表示を更新する関数（複数選択対応）
function updateKarteDateBtnText() {
    const btn = document.getElementById('karteDateBtn');
    if (!state.karteDates || state.karteDates.length === 0) {
        btn.innerHTML = "<span style='color:#E53935;'>📅 カレンダーで日付をタップ</span>";
    } else if (state.karteDates.length === 1) {
        btn.innerHTML = `📅 ${formatJapaneseDate(state.karteDates[0])}`;
    } else {
        // 複数選択されている場合
        const sorted = [...state.karteDates].sort();
        const dList = sorted.map(d => {
            const obj = new Date(d);
            return `${obj.getMonth()+1}/${obj.getDate()}`;
        }).join(', ');
        btn.innerHTML = `📅 ${sorted.length}日分を選択中<br><span style="font-size:0.75em; color:#666; font-weight:normal;">${dList}</span>`;
    }
}

function renderCalendar() {
    document.getElementById('calTitle').innerText = `${state.year}年 ${state.month + 1}月`;
    const calBody = document.getElementById('calBody'); calBody.innerHTML = '';
    const firstDayOfWeek = new Date(state.year, state.month, 1).getDay(); 
    const lastDate = new Date(state.year, state.month + 1, 0).getDate();
    const currentTarget = parseInt(getCurrentTarget()) || 0;
    
    const karteModal = document.getElementById('karteInputModal');
    const isKarteOpen = karteModal && karteModal.style.display === 'flex';

    let row = document.createElement('tr');
    if (firstDayOfWeek !== 0) {
        for (let i = 0; i < firstDayOfWeek - 1; i++) { const td = document.createElement('td'); td.className = 'empty-cell'; row.appendChild(td); }
    }
    
    for (let d = 1; d <= lastDate; d++) {
        const dateStr = `${state.year}-${String(state.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        if (new Date(state.year, state.month, d).getDay() === 0) continue; 
        
        if (row.children.length === 6) { calBody.appendChild(row); row = document.createElement('tr'); }
        
        const td = document.createElement('td');
        let total = 0; let samedayTotal = 0;
        if (state.reservations[dateStr]) {
            state.reservations[dateStr].forEach(r => {
                total += Number(r.qty); if (r.type === '当日') samedayTotal += Number(r.qty);
            });
        }
        
        if(currentTarget > 0) {
            const ratio = total / currentTarget;
            if (ratio >= 1.0) td.style.backgroundColor = 'var(--color-danger)';
            else if (ratio >= 0.8) td.style.backgroundColor = 'var(--color-warning)';
        }
        
        td.innerHTML = `
            <div class="cal-date">${d}</div>
            <div class="cal-total">${total > 0 ? (Math.round(total*10)/10) : '-'}</div>
            ${samedayTotal > 0 ? `<div class="cal-sameday-wrap"><span class="cal-sameday">${Math.round(samedayTotal*10)/10}kg</span></div>` : ''}
        `;
        
        // ★ 開いている時に選択された日付をハイライト
        if (isKarteOpen && state.karteDates && state.karteDates.includes(dateStr)) {
            td.classList.add('selected');
        }

       td.addEventListener('click', (e) => {
            const currentTime = new Date().getTime();
            const tapLength = currentTime - lastCalendarTapTime;
            
            if (tapLength < 300 && tapLength > 0 && lastCalendarTapDate === dateStr) {
                // ダブルタップ（履歴モーダルを開く）
                clearTimeout(calendarClickTimer);
                openHistoryModal(dateStr);
                e.preventDefault();
                lastCalendarTapTime = 0; 
            } else {
                // シングルタップ
                lastCalendarTapTime = currentTime;
                lastCalendarTapDate = dateStr;

                if (document.getElementById('karteInputModal').style.display === 'flex') {
                    // カルテ入力中（複数選択など）は即時反映
                    if (state.editingRecord) {
                        state.karteDates = [dateStr];
                    } else {
                        if (state.karteDates.includes(dateStr)) {
                            state.karteDates = state.karteDates.filter(d => d !== dateStr);
                        } else {
                            state.karteDates.push(dateStr);
                        }
                    }
                    updateKarteDateBtnText();
                    checkKarteSubmitReady();
                    renderCalendar(); 
                } else {
                    // カルテが閉じていて、顧客が選択されている場合のみ「新規予約」を開く
                    if (state.karteCustomer) {
                        // ダブルタップ判定のために0.3秒だけ待つ
                        calendarClickTimer = setTimeout(() => {
                            state.selectedCalDate = dateStr;
                            openKarteInputModal(null);
                        }, 300);
                    }
                }
            }
        });

        row.appendChild(td);
    }
    if (row.children.length > 0) {
        while (row.children.length < 6) { const td = document.createElement('td'); td.className = 'empty-cell'; row.appendChild(td); }
        calBody.appendChild(row);
    }
}

function openHistoryModal(dateStr) {
    state.selectedCalDate = dateStr;
    const dObj = new Date(dateStr);
    document.getElementById('modalDateTitle').innerText = `${dObj.getMonth() + 1}月${dObj.getDate()}日 の受付履歴`;
    setModalFilter(null, false); 
    state.showNotDoneOnly = false;
    const btn = document.getElementById('toggleNotDoneBtn');
    btn.classList.remove('active');
    btn.innerHTML = '◻️ 未受渡(未済) のみ';
    btn.style.background = '#fff';
    btn.style.color = '#00838F';
    
    renderModalHistory(dateStr);
    document.getElementById('historyModal').style.display = 'flex';
}

function closeHistoryModal() { 
    cancelRightInlineEdit(); 
    document.getElementById('historyModal').style.display = 'none'; 
    state.selectedCalDate = null; 
}

function setModalFilter(kana, doRender = true) {
    state.modalFilterKana = kana;
    document.querySelectorAll('#modalFilterGrid .filter-btn').forEach(b => {
        b.classList.toggle('active', b.innerText === (kana || '全て'));
    });
    if(doRender && state.selectedCalDate) renderModalHistory(state.selectedCalDate);
}

function toggleNotDoneFilter() {
    state.showNotDoneOnly = !state.showNotDoneOnly;
    const btn = document.getElementById('toggleNotDoneBtn');
    if(state.showNotDoneOnly) { 
        btn.classList.add('active'); 
        btn.innerHTML = '☑ 未受渡(未済) のみ'; 
        btn.style.background = '#e0f7fa';
    } else { 
        btn.classList.remove('active'); 
        btn.innerHTML = '◻️ 未受渡(未済) のみ'; 
        btn.style.background = '#fff';
    }
    if(state.selectedCalDate) renderModalHistory(state.selectedCalDate);
}

function bulkDeleteDoneReservations() {
    if(!state.selectedCalDate) return;
    const dStr = state.selectedCalDate;
    if(!state.reservations[dStr]) return;

    const doneCount = state.reservations[dStr].filter(r => r.isDone).length;
    if(doneCount === 0) {
        alert('この日に削除できる「済」の予約はありません。');
        return;
    }

    if(confirm(`この日の「済」になっている予約（${doneCount}件）をすべて一括削除しますか？\n※この操作は元に戻せません。`)) {
        state.reservations[dStr] = state.reservations[dStr].filter(r => !r.isDone);
        if(state.reservations[dStr].length === 0) delete state.reservations[dStr];
        saveData('reservations', dStr);
        
        if(!db) {
            renderCalendar();
            renderModalHistory(dStr);
        }
        alert('「済」の予約を一括削除しました。');
    }
}

// 右ペイン（カレンダー横）での名前インライン修正機能
function startRightInlineEdit() {
    if(!state.karteCustomer) return;
    document.getElementById('rightCustomerHeader').style.display = 'none';
    document.getElementById('rightInlineEditArea').style.display = 'block';
    
    document.getElementById('editRightName').value = state.karteCustomer.name;
    document.getElementById('editRightRemark').value = state.karteCustomer.remark || '';
    document.getElementById('editRightName').focus();
}

function cancelRightInlineEdit() {
    const editArea = document.getElementById('rightInlineEditArea');
    const header = document.getElementById('rightCustomerHeader');
    if(editArea) editArea.style.display = 'none';
    if(header) header.style.display = 'flex';
}

function saveRightInlineEdit() {
    let newName = document.getElementById('editRightName').value.trim();
    let newRemark = document.getElementById('editRightRemark').value.trim();
    const targetId = state.karteCustomer.id;

    newName = toKatakana(newName).replace(/[^ァ-ンヴー 　]/g, '');
    if(!newName) { alert("お名前はカタカナで入力してください。"); return; }

    const cIdx = state.customers.findIndex(c => c.id === targetId);
    if(cIdx >= 0) {
        state.customers[cIdx].name = newName;
        state.customers[cIdx].remark = newRemark;
        saveData('customers');
    }

    for(let dStr in state.reservations) {
        let dailyChanged = false;
        state.reservations[dStr].forEach(r => {
            if(r.customerId === targetId || (r.name === state.karteCustomer.name && r.remark === state.karteCustomer.remark)) {
                r.name = newName;
                r.remark = newRemark;
                r.customerId = targetId; 
                dailyChanged = true;
            }
        });
        if(dailyChanged) saveData('reservations', dStr);
    }

    state.karteCustomer.name = newName;
    state.karteCustomer.remark = newRemark;

    document.getElementById('rightCustomerName').innerHTML = `👤 ${newName} 様 <span style="font-size:0.6em; color:#888; font-weight:normal;">${newRemark}</span> <span style="font-size:0.7em; color:#1976D2;">✏️</span>`;
    
    cancelRightInlineEdit();
    renderKarteHistory();
    if(!db) renderCalendar();
    
    alert(`「${newName}」様に修正しました。`);
}


function renderModalHistory(dateStr) {
    const listEl = document.getElementById('modalHistoryList'); listEl.innerHTML = '';
    const msgEl = document.getElementById('modalNoHistoryMsg');
    const dailyRecords = state.reservations[dateStr] || [];

    let totalL = 0, totalM = 0, totalS = 0, totalNone = 0, sumAll = 0; 
    if (dailyRecords.length > 0) {
        let recordsWithIndex = dailyRecords.map((r, i) => ({ ...r, originalIndex: i }));
        if (state.modalFilterKana) {
            const targets = KANA_ROWS[state.modalFilterKana];
            recordsWithIndex = recordsWithIndex.filter(r => targets.includes(r.name.charAt(0)));
        }
        if (state.showNotDoneOnly) recordsWithIndex = recordsWithIndex.filter(r => !r.isDone);

        if (recordsWithIndex.length === 0) msgEl.style.display = 'block';
        else msgEl.style.display = 'none';

        recordsWithIndex.forEach((record) => {
            if (record.items) {
                record.items.forEach(item => {
                    const w = item.weight * item.count;
                    if (item.size === '大') totalL += w; else if (item.size === '中') totalM += w; else if (item.size === '小') totalS += w; else totalNone += w;
                });
            } else {
                const rSize = record.size || '指定なし';
                if (rSize === '大') totalL += record.qty; else if (rSize === '中') totalM += record.qty; else if (rSize === '小') totalS += record.qty; else totalNone += record.qty;
            }
            sumAll += record.qty;

            const li = document.createElement('li');
            li.className = `history-item ${record.type === '当日' ? 'sameday-bg' : ''} ${record.isDone ? 'completed' : ''}`;
            
            let cRemarkHtml = record.remark ? `<span class="h-remark-c">${record.remark}</span>` : '';
            let rMemoHtml = record.reservationMemo ? `<span class="h-remark-r">${record.reservationMemo}</span>` : '';
            let detailHtml = '';

            if (record.items && record.items.length > 0) {
                const parts = record.items.map(item => {
                    const sizeMark = item.size !== '指定なし' ? `<span class="h-size-inline">${item.size}</span>` : '';
                    return `${sizeMark}${PRODUCTS[item.id].label}×${item.count}`;
                });
                detailHtml = `<div class="h-item-detail">${parts.join('<span style="margin:0 4px;"> </span>')}</div>`;
            } else if (record.itemDetail) {
                detailHtml = `<div class="h-item-detail">${record.itemDetail.replace(/、/g, '<span style="margin:0 4px;"> </span>')}</div>`;
            } else if (record.qty > 0) {
                const sizeMark = record.size && record.size !== '指定なし' ? `<span class="h-size-inline">${record.size}</span>` : '';
                detailHtml = `<div class="h-item-detail">${sizeMark}${Math.round(record.qty * 100) / 100} kg</div>`;
            }

            li.innerHTML = `
                <div class="h-content">
                    <div class="h-row">
                        <span class="h-name">${record.originalIndex + 1}. ${record.name} 様</span>
                        ${cRemarkHtml}
                    </div>
                    <div class="h-row">${detailHtml}${rMemoHtml}</div>
                </div>
                <div class="history-actions">
                    <button class="btn-action btn-delete" onclick="deleteReservationRecord('${dateStr}', ${record.originalIndex}, event)">取消</button>
                </div>
            `;

            li.addEventListener('contextmenu', (e) => {
                if(!e.target.closest('.btn-delete')) e.preventDefault();
            });

            let pressTimer = null; let isPressing = false; let startY = 0; let isLongPress = false;
            li.addEventListener('pointerdown', (e) => {
                if(e.target.tagName === 'BUTTON') return; 
                isPressing = true; isLongPress = false; startY = e.clientY;
                pressTimer = setTimeout(() => {
                    if(isPressing) {
                        isLongPress = true; 
                        toggleDone(dateStr, record.originalIndex);
                        if(navigator.vibrate) navigator.vibrate(50);
                        isPressing = false;
                    }
                }, 500); 
            });
            li.addEventListener('pointermove', (e) => {
                if(isPressing && Math.abs(e.clientY - startY) > 10) { clearTimeout(pressTimer); isPressing = false; }
            });
            const handlePointerUp = (e) => { 
                clearTimeout(pressTimer); 
                isPressing = false; 
            };
            li.addEventListener('pointerup', handlePointerUp); 
            li.addEventListener('pointercancel', handlePointerUp); 

            let lastTap = 0;
            li.addEventListener('click', (e) => {
                if(e.target.tagName === 'BUTTON') return;
                const currentTime = new Date().getTime();
                const tapLength = currentTime - lastTap;
                
                if(tapLength < 400 && tapLength > 0) {
                    closeHistoryModal();
                    
                    let targetCustomer = state.customers.find(c => c.id === record.customerId);
                    if(!targetCustomer) {
                        targetCustomer = state.customers.find(c => c.name === record.name && c.remark === record.remark);
                    }
                    if(!targetCustomer) {
                        targetCustomer = { id: record.customerId || null, name: record.name, remark: record.remark || '' };
                    }
                    
                    state.karteCustomer = targetCustomer;
                    document.getElementById('rightCustomerName').innerHTML = `👤 ${targetCustomer.name} 様 <span style="font-size:0.6em; color:#888; font-weight:normal;">${targetCustomer.remark||''}</span> <span style="font-size:0.7em; color:#1976D2;">✏️</span>`;
                    document.getElementById('karteEmptyState').style.display = 'none';
                    document.getElementById('customer-detail-area').style.display = 'flex';
                    
                    
                    document.getElementById('mainSearchInput').value = '';
                    document.getElementById('mainSuggestList').style.display = 'none';

                    renderKarteHistory();
                    
                    openKarteInputModal({ dateStr: dateStr, originalIndex: record.originalIndex }); 
                    e.preventDefault();
                }
                lastTap = currentTime;
            });

            listEl.appendChild(li);
        });
    } else {

    }

    document.getElementById('modalStats').innerHTML = `
        <span class="stat-badge">表示合計: ${Math.round(sumAll * 10) / 10}kg</span>
        <span class="stat-badge">大: ${Math.round(totalL * 10) / 10}kg</span>
        <span class="stat-badge">中: ${Math.round(totalM * 10) / 10}kg</span>
        <span class="stat-badge">小: ${Math.round(totalS * 10) / 10}kg</span>
        <span class="stat-badge">指定なし: ${Math.round(totalNone * 10) / 10}kg</span>
    `;
}

function toggleDone(dateStr, idx) {
    state.reservations[dateStr][idx].isDone = !state.reservations[dateStr][idx].isDone;
    saveData('reservations', dateStr);
    if(!db) {
        if(document.getElementById('historyModal').style.display === 'flex') renderModalHistory(dateStr);
        if(document.getElementById('customer-detail-area').style.display === 'flex') renderKarteHistory();
    }
}

function deleteReservationRecord(dateStr, idx, event) {
    if(event) event.stopPropagation();
    if(confirm('この予約を完全に削除しますか？\n（※カレンダー・カルテの両方から消去されます）')) {
        state.reservations[dateStr].splice(idx, 1);
        if(state.reservations[dateStr].length === 0) delete state.reservations[dateStr];
        saveData('reservations', dateStr);
        
        if(!db) { 
            renderCalendar();
            if(document.getElementById('historyModal').style.display === 'flex') renderModalHistory(dateStr);
            if(document.getElementById('customer-detail-area').style.display === 'flex') renderKarteHistory();
        }
    }
}

function handleMainSearch(e) {
    const query = e.target.value.trim();
    const list = document.getElementById('mainSuggestList');
    list.innerHTML = '';
    if(!query) { list.style.display = 'none'; return; }
    
    list.style.display = 'block';

    const queryKana = toKatakana(query).replace(/[^ァ-ンヴー 　]/g, '');

    if (!queryKana) {
        const warnDiv = document.createElement('div');
        warnDiv.className = 'suggest-item';
        warnDiv.innerHTML = `<span style="color:#E53935; font-size:0.9em;">※カタカナで入力してください</span>`;
        list.appendChild(warnDiv);
        return;
    }

    const matched = state.customers.filter(c => c.name.includes(queryKana) || (c.remark && c.remark.includes(query)));

    if(matched.length > 0) {
        matched.forEach(c => {
            let hasReservation = false;
            for(let dStr in state.reservations) {
                if(state.reservations[dStr].some(r => {
                    let isMatch = false;
                    if (r.customerId && c.id) { isMatch = (r.customerId === c.id); } 
                    else { isMatch = (r.name === c.name && r.remark === c.remark); }
                    
                    return isMatch && !r.hideInKarte && r.type === '月間';
                })) {
                    hasReservation = true; break;
                }
            }
            const resBadge = hasReservation ? `<span style="font-size:0.7em; background:#E53935; color:white; padding:2px 6px; border-radius:10px; margin-left:8px; vertical-align:middle;">予約アリ</span>` : '';
            
            const div = document.createElement('div'); div.className = 'suggest-item'; 
            
            div.innerHTML = `
                <div style="flex:1;">
                    <span class="s-name">${c.name} 様${resBadge}</span>
                    <span class="s-remark">${c.remark || ''}</span>
                </div>
            `;
            
            div.onmousedown = (ev) => { 
                if(ev.target.tagName === 'BUTTON') return; 
                ev.preventDefault(); 
                
                document.querySelectorAll('.suggest-item').forEach(el => el.classList.remove('preview-active'));
                div.classList.add('preview-active');
                
                previewMainCustomer(c);
            };

            list.appendChild(div);
        });
    }

    const addDiv = document.createElement('div');
    addDiv.className = 'suggest-item sticky-action';
    addDiv.innerHTML = `
        <div style="flex:1;">
            <span style="color:#1976D2; font-weight:bold;">➕ 「${queryKana}」様を新規顧客として受付</span>
        </div>
    `;
    
    addDiv.onmousedown = (ev) => {
        if(ev.target.tagName === 'BUTTON') return;
        ev.preventDefault();
        document.querySelectorAll('.suggest-item').forEach(el => el.classList.remove('preview-active'));
        addDiv.classList.add('preview-active');
        
        document.getElementById('mainSuggestList').style.display = 'none';
        quickRegisterCustomer(queryKana); 
    };

    list.appendChild(addDiv);
}

function previewMainCustomer(customer) {
    state.karteCustomer = customer;
    document.getElementById('karteEmptyState').style.display = 'none';
    document.getElementById('customer-detail-area').style.display = 'flex';
    document.getElementById('rightCustomerName').innerHTML = `👤 ${customer.name} 様 <span style="font-size:0.6em; color:#888; font-weight:normal;">${customer.remark||''}</span> <span style="font-size:0.7em; color:#1976D2;">✏️</span>`;
    renderKarteHistory();
}

function confirmMainCustomer(customer) {
    state.karteCustomer = customer;
    document.getElementById('mainSearchInput').value = ''; 
    document.getElementById('karteEmptyState').style.display = 'none';
    document.getElementById('customer-detail-area').style.display = 'flex';
    document.getElementById('rightCustomerName').innerHTML = `👤 ${customer.name} 様 <span style="font-size:0.6em; color:#888; font-weight:normal;">${customer.remark||''}</span> <span style="font-size:0.7em; color:#1976D2;">✏️</span>`;
    renderKarteHistory();
}

function quickRegisterCustomer(name) {
    const kanaName = toKatakana(name).replace(/[^ァ-ンヴー 　]/g, '');
    if (!kanaName) {
        alert("顧客名はカタカナで入力してください。");
        return;
    }
    const newCustomer = { id: 'c_' + Date.now(), name: kanaName, remark: '' };
    state.customers.push(newCustomer);
    saveData('customers');
    if(!db) renderSettingsCustomerList();
    
    document.getElementById('mainSearchInput').value = '';
    previewMainCustomer(newCustomer);
}

function renderKarteHistory() {
    const listEl = document.getElementById('karteHistoryList'); listEl.innerHTML = '';
    const msgEl = document.getElementById('karteNoHistoryMsg');
    if(!state.karteCustomer) return;

    let records = [];
    for(let dStr in state.reservations) {
        state.reservations[dStr].forEach((r, i) => {
            let isMatch = false;
            if (r.customerId && state.karteCustomer.id) {
                isMatch = (r.customerId === state.karteCustomer.id);
            } else {
                isMatch = (r.name === state.karteCustomer.name && r.remark === state.karteCustomer.remark);
            }

            if(isMatch && !r.hideInKarte) {
                records.push({ dateStr: dStr, originalIndex: i, ...r });
            }
        });
    }
    records.sort((a,b) => a.dateStr.localeCompare(b.dateStr)); 

    if(records.length === 0) { msgEl.style.display = 'block'; }
    else {
        msgEl.style.display = 'none';
        records.forEach(r => {
            const li = document.createElement('li');
            li.className = `history-item ${r.type === '当日' ? 'sameday-bg' : ''} ${r.isDone ? 'completed' : ''}`;
            
            const dObj = new Date(r.dateStr);
            const dayStr = ['日','月','火','水','木','金','土'][dObj.getDay()];
            
            let detailHtml = '';
            if (r.items && r.items.length > 0) {
                detailHtml = r.items.map(i => `<span class="h-size-inline">${i.size}</span>${PRODUCTS[i.id].label}×${i.count}`).join(' ');
            } else if(r.qty > 0) {
                detailHtml = `${r.size ? `<span class="h-size-inline">${r.size}</span>` : ''}${Math.round(r.qty*100)/100}kg`;
            }

            li.innerHTML = `
                <div class="h-content">
                    <div class="h-row">
                        <span class="h-date">${dObj.getMonth()+1}/${dObj.getDate()} (${dayStr})</span> 
                        <span style="font-weight:bold; color:#555;">${r.type}</span>
                    </div>
                    <div class="h-row">
                        <div class="h-item-detail">${detailHtml}</div> 
                        ${r.reservationMemo ? `<span class="h-remark-r">${r.reservationMemo}</span>` : ''}
                    </div>
                </div>
                <div class="history-actions">
                    <button class="btn-action btn-delete" onclick="deleteReservationRecord('${r.dateStr}', ${r.originalIndex}, event)">取消</button>
                </div>
            `;

            li.addEventListener('contextmenu', (e) => {
                if(!e.target.closest('.btn-delete')) e.preventDefault();
            });
            
            let pressTimer = null; let isPressing = false; let startY = 0; let isLongPress = false;
            li.addEventListener('pointerdown', (e) => { 
                if(e.target.tagName==='BUTTON') return; 
                isPressing = true; isLongPress = false; startY = e.clientY;
                pressTimer = setTimeout(()=>{ 
                    if(isPressing){ 
                        isLongPress = true;
                        toggleDone(r.dateStr, r.originalIndex);
                        if(navigator.vibrate) navigator.vibrate(50);
                        isPressing=false; 
                    } 
                }, 500); 
            });
            li.addEventListener('pointermove', (e) => {
                if(isPressing && Math.abs(e.clientY - startY) > 10) { clearTimeout(pressTimer); isPressing = false; }
            });
            const handlePointerUp = () => { 
                clearTimeout(pressTimer); 
                isPressing = false; 
            };
            li.addEventListener('pointerup', handlePointerUp); 
            li.addEventListener('pointercancel', handlePointerUp); 

            let lastTap = 0;
            li.addEventListener('click', (e) => {
                if(e.target.tagName === 'BUTTON') return;

                const currentTime = new Date().getTime();
                const tapLength = currentTime - lastTap;
                if(tapLength < 400 && tapLength > 0) {
                    document.getElementById('mainSearchInput').value = ''; 
                    document.getElementById('mainSuggestList').style.display = 'none';

                    openKarteInputModal({ dateStr: r.dateStr, originalIndex: r.originalIndex }); 
                    e.preventDefault();
                }
                lastTap = currentTime;
            });

            listEl.appendChild(li);
        });
    }
}

function promptCalendarSelect() {
    const cal = document.getElementById('viewCal');
    cal.style.transition = '0.3s';
    cal.style.boxShadow = '0 0 0 5px #FF9800'; 
    setTimeout(() => {
        cal.style.boxShadow = '0 2px 4px rgba(0,0,0,0.1)';
    }, 800);
}

function openKarteInputModal(editTarget = null) {
    if(!state.karteCustomer) {
        alert("先にお客様を検索・選択してください"); return;
    }
    
    document.getElementById('mainSearchInput').value = ''; 
    document.getElementById('mainSuggestList').style.display = 'none';

    state.editingRecord = editTarget;
    const modal = document.getElementById('karteInputModal');
    const titleEl = document.getElementById('karteInputModalTitle');
    const btn = document.getElementById('karteSummary');

    if(editTarget) {
        const r = state.reservations[editTarget.dateStr][editTarget.originalIndex];
        state.karteDates = [editTarget.dateStr]; // ★ Array
        state.karteType = r.type || '月間';
        
        state.karteProducts = {};
        if(r.items && r.items.length > 0) {
            r.items.forEach(i => { state.karteProducts[`${i.id}_${i.size}`] = i.count; });
        }
        state.karteSize = null;
        document.getElementById('karteMemo').value = r.reservationMemo || '';
        
        // ★ タップ機能を外して太字表示のみ
        titleEl.innerHTML = `
            <div style="display:flex; flex-direction:column; gap:4px; width:100%;">
                <div style="font-size:1.3em; color:#C62828; font-weight:bold;">${r.name} 様</div>
                <div style="font-size:0.8em; color:#666; font-weight:normal;">✏️ 予約内容の変更</div>
            </div>
        `;
        btn.classList.add('edit-mode');
    } else {
        state.karteProducts = {};
        state.karteSize = null;
        document.getElementById('karteMemo').value = '';
        
        const defaultDate = state.selectedCalDate ? state.selectedCalDate : getTodayStr();
        state.karteDates = [defaultDate];
        
        // ★ タップ機能を外して太字表示のみ、複数選択のアナウンスを追加
        titleEl.innerHTML = `
            <div style="display:flex; flex-direction:column; gap:4px; width:100%;">
                <div style="font-size:1.3em; color:#1565C0; font-weight:bold;">${state.karteCustomer.name} 様</div>
                <div style="font-size:0.8em; color:#666; font-weight:normal;">➕ 新しい予約 <span style="color:#E53935;">(カレンダーで複数選択可)</span></div>
            </div>
        `;
        btn.classList.remove('edit-mode');
    }

    updateKarteDateBtnText();
    selectKarteType(state.karteType); 
    Array.from(document.getElementById('karteSizeTabs').children).forEach(b => b.classList.remove('active'));
    
    updateKarteProductSummary();
    renderKarteProductGrid();

    document.getElementById('rightPaneBlocker').style.display = 'block';
    
    modal.style.display = 'flex';
    renderCalendar(); 
}

function closeKarteInputModal() {
    document.getElementById('rightPaneBlocker').style.display = 'none'; 
    document.getElementById('karteInputModal').style.display = 'none';
    
    document.getElementById('karteInputModal').classList.remove('date-select-mode');
    
    state.editingRecord = null;
    renderCalendar(); 
}

function selectKarteType(type) {
    state.karteType = type;
    const tabs = document.getElementById('karteTypeTabs').children;
    tabs[0].classList.toggle('active', type === '月間');
    tabs[1].classList.toggle('active', type === '当日');
}

// ==== カルテ（通常予約）のサイズ選択ロジック ====
function selectKarteSize(size) { 
    // 同じサイズを押したら解除
    state.karteSize = (state.karteSize === size) ? null : size;
    
    // UIのボタンの見た目を更新
    Array.from(document.getElementById('karteSizeTabs').children).forEach(b => {
        b.classList.toggle('active', b.innerText === state.karteSize);
    });

    // 選択されたサイズがある場合、カート内の「指定なし」商品だけをそのサイズに変換する
    if (state.karteSize) {
        let changed = false;
        const newProducts = {};

        for (const k in state.karteProducts) {
            if (state.karteProducts[k] > 0) {
                const [id, sz] = k.split('_');

                // ▼ 変更点：「指定なし」の商品だけを新しいサイズに変換！既にサイズが決まっているものはそのままキープ！
                if (sz === '指定なし') {
                    const newKey = `${id}_${state.karteSize}`;
                    newProducts[newKey] = (newProducts[newKey] || 0) + state.karteProducts[k];
                    changed = true;
                } else {
                    newProducts[k] = (newProducts[k] || 0) + state.karteProducts[k];
                }
            }
        }
        
        if (changed) {
            state.karteProducts = newProducts;
            updateKarteProductSummary();
            renderKarteProductGrid();
        }
    }
}

// ==== 定期予約設定のサイズ選択ロジック ====
function selectRecSize(size) { 
    state.recSize = (state.recSize === size) ? null : size;
    Array.from(document.getElementById('recSizeTabs').children).forEach(b => {
        b.classList.toggle('active', b.innerText === state.recSize);
    });

    if (state.recSize) {
        let changed = false;
        const newProducts = {};

        for (const k in state.recProducts) {
            if (state.recProducts[k] > 0) {
                const [id, sz] = k.split('_');

                if (sz === '指定なし') {
                    const newKey = `${id}_${state.recSize}`;
                    newProducts[newKey] = (newProducts[newKey] || 0) + state.recProducts[k];
                    changed = true;
                } else {
                    newProducts[k] = (newProducts[k] || 0) + state.recProducts[k];
                }
            }
        }
        
        if (changed) {
            state.recProducts = newProducts;
            updateRecProductSummary();
            renderRecProductGrid();
        }
    }
}

function renderKarteProductGrid() {
    const grid = document.getElementById('karteProductGrid'); grid.innerHTML = '';
    for (const [key, data] of Object.entries(PRODUCTS)) {
        let count = 0; for(let pk in state.karteProducts) { if(pk.startsWith(key+'_')) count += state.karteProducts[pk]; }
        const btn = document.createElement('div');
        btn.className = `product-btn ${count > 0 ? 'selected' : ''}`;
        btn.innerHTML = `${data.label}<div class="product-badge">${count > 0 ? count : ''}</div>`;
        btn.onclick = () => {
            const sz = state.karteSize || '指定なし'; const pKey = `${key}_${sz}`;
            let unique = Object.values(state.karteProducts).filter(v=>v>0).length;
            
            // ★ ここを 3 から 4 に変更しました
            if(!state.karteProducts[pKey] && unique >= 4) { 
                alert('1件の予約は最大4種類までです'); 
                return; 
            }
            
            state.karteProducts[pKey] = (state.karteProducts[pKey] || 0) + 1;
            updateKarteProductSummary(); renderKarteProductGrid();
        };
        grid.appendChild(btn);
    }
}

function clearKarteProducts() { 
    state.karteProducts = {}; 
    state.karteSize = null; // 追加：サイズ状態をクリア
    Array.from(document.getElementById('karteSizeTabs').children).forEach(b => b.classList.remove('active')); // 追加：ボタンの青色を解除
    updateKarteProductSummary(); 
    renderKarteProductGrid(); 
}

function updateKarteProductSummary() {
    let total = 0; let items = [];
    for (const [k, count] of Object.entries(state.karteProducts)) {
        if(count > 0) {
            const [id, sz] = k.split('_'); const w = PRODUCTS[id].weight;
            total += Math.round(w*1000) * count;
            items.push({ id: id, size: sz, count: count, weight: w });
        }
    }
    state.karteTotalWeight = total / 1000;
    state.karteItems = items;
    checkKarteSubmitReady();
}

function handleMemoSuggest(query) {
    const list = document.getElementById('memoSuggestList'); list.innerHTML = '';
    if(!query) { list.style.display = 'none'; return; }
    const matched = state.memos.filter(m => m.includes(query) || toKatakana(m).includes(toKatakana(query)));
    if(matched.length > 0) {
        list.style.display = 'block';
        matched.forEach(m => {
            const div = document.createElement('div'); div.className = 'suggest-item'; div.innerText = m;
            div.onmousedown = (e) => { e.preventDefault(); document.getElementById('karteMemo').value = m; list.style.display = 'none'; checkKarteSubmitReady(); };
            list.appendChild(div);
        });
    } else list.style.display = 'none';
}

function checkKarteSubmitReady() {
    const hasDate = state.karteDates && state.karteDates.length > 0;
    const hasProducts = state.karteTotalWeight > 0;
    const hasMemo = document.getElementById('karteMemo').value.trim().length > 0;
    const btn = document.getElementById('karteSummary');
    
    if(!hasDate || (!hasProducts && !hasMemo)) {
        btn.classList.remove('ready'); btn.innerHTML = "日付と商品(またはメモ)を指定してください";
    } else {
        btn.classList.add('ready');
        let txt = '';
        if(hasProducts) {
            const textParts = state.karteItems.map(i => {
                const szStr = i.size !== '指定なし' ? `<span class="btn-size-badge">${i.size}</span>` : '';
                return `<span>${szStr}${PRODUCTS[i.id].label}×${i.count}</span>`;
            });
            const weightDisplay = `<span class="btn-weight-badge">計${Math.round(state.karteTotalWeight * 10) / 10}kg</span>`;

            btn.innerHTML = `
                <div class="summary-maintext">
                    ${textParts.join('<span style="margin:0 4px;"> </span>')} 
                    ${weightDisplay}
                </div>
                <div class="summary-subtext">${state.editingRecord ? '変更を保存する' : '確定する'}</div>
            `;
        } else {
            btn.innerHTML = `
                <div class="summary-maintext" style="color:#E53935;">✍️ 変則注文 (メモの内容で登録)</div>
                <div class="summary-subtext">${state.editingRecord ? '変更を保存する' : '確定する'}</div>
            `;
        }
    }
}

function submitKarteReservation() {
    const btn = document.getElementById('karteSummary');
    if(!btn.classList.contains('ready')) return;

    const memo = document.getElementById('karteMemo').value.trim();
    const itemDetail = state.karteItems.map(i => `${i.size!=='指定なし'?`[${i.size}]`:''}${PRODUCTS[i.id].label}×${i.count}`).join('、');

    if(state.editingRecord) {
        // 編集時は1つの日付のみ
        const targetDate = state.karteDates[0];
        const oldDate = state.editingRecord.dateStr;
        const idx = state.editingRecord.originalIndex;

        const newRecord = {
            customerId: state.karteCustomer.id || null, 
            name: state.karteCustomer.name, remark: state.karteCustomer.remark,
            reservationMemo: memo, qty: state.karteTotalWeight, itemDetail: itemDetail, items: state.karteItems,
            isDone: state.reservations[oldDate][idx].isDone, 
            type: state.karteType, timestamp: Date.now()
        };

        if(oldDate === targetDate) {
            state.reservations[oldDate][idx] = newRecord;
            saveData('reservations', oldDate);
        } else {
            state.reservations[oldDate].splice(idx, 1);
            if(state.reservations[oldDate].length === 0) delete state.reservations[oldDate];
            saveData('reservations', oldDate);
            
            if(!state.reservations[targetDate]) state.reservations[targetDate] = [];
            state.reservations[targetDate].push(newRecord);
            saveData('reservations', targetDate);
        }
    } else {
        // ★ 新規作成時は複数日付に対応
        state.karteDates.forEach(targetDate => {
            const newRecord = {
                customerId: state.karteCustomer.id || null, 
                name: state.karteCustomer.name, remark: state.karteCustomer.remark,
                reservationMemo: memo, qty: state.karteTotalWeight, itemDetail: itemDetail, items: state.karteItems,
                isDone: false, type: state.karteType, timestamp: Date.now()
            };
            if(!state.reservations[targetDate]) state.reservations[targetDate] = [];
            state.reservations[targetDate].push(newRecord);
            saveData('reservations', targetDate);
        });
    }
    
    playSuccessSound();
    closeKarteInputModal();
    if(!db) {
        renderCalendar();
        renderKarteHistory();
    }
}

// ★ 追加：編集中にどの定期予約を触っているかを記憶する変数
let editingRecIndex = null;

// モーダルを開いたときの初期化処理を追加
// モーダルを開いたときの初期化処理
function openSettingsModal(type, prefillName = '') {
    if (type === 'customer') {
        document.getElementById('modalSetCustomer').style.display = 'flex';
        document.getElementById('newCName').value = '';
        document.getElementById('newCRemark').value = '';
        if(prefillName) {
            document.getElementById('newCName').value = prefillName;
            sanitizeToKatakana(document.getElementById('newCName'));
        }
        renderSettingsCustomerList();
    } else if (type === 'memo') {
        document.getElementById('modalSetMemo').style.display = 'flex';
        document.getElementById('newMemoText').value = '';
        renderSettingsMemoList();
    } else if (type === 'recurring') {
        document.getElementById('modalSetRecurring').style.display = 'flex';
        
        document.getElementById('recCustomerName').value = '';
        document.getElementById('recCustomerRemark').value = '';
        editingRecIndex = null; // ★ 追加：モーダルを開くときは編集モードをリセットする
        clearRecProducts(); 
        document.getElementById('recDatesInput').value = '';
        document.getElementById('recMemo').value = '';
        renderRecurringList();
    }
}
// ★ 新規追加：ダブルタップされた時に編集モードに切り替える関数
function editRecurring(idx) {
    const r = state.recurring[idx];
    editingRecIndex = idx; // 編集中フラグを立てる

    document.getElementById('recCustomerName').value = r.name;
    document.getElementById('recCustomerRemark').value = r.remark || '';
    
    document.getElementById('recPatternType').value = r.patternType;
    toggleRecPatternUI(); 
    
    if (r.patternType === 'weekly') document.getElementById('recWeeklyDow').value = r.p_weekly_dow;
    else if (r.patternType === 'nth_dow') {
        document.getElementById('recNthWeek').value = r.p_nth_week;
        document.getElementById('recNthDow').value = r.p_nth_dow;
    }
    else if (r.patternType === 'odd_weeks' || r.patternType === 'even_weeks') {
        document.getElementById('recOddEvenDow').value = r.p_odd_even_dow;
    }
    else if (r.patternType === 'dates') document.getElementById('recDatesInput').value = r.p_dates;

    document.getElementById('recMemo').value = r.memo || '';

    // 商品の復元
    state.recProducts = {};
    if (r.items && r.items.length > 0) {
        r.items.forEach(item => {
            state.recProducts[`${item.id}_${item.size}`] = item.count;
        });
    }
    state.recSize = null;
    Array.from(document.getElementById('recSizeTabs').children).forEach(b => b.classList.remove('active'));

    updateRecProductSummary();
    renderRecProductGrid();
    
    // ▼ ここにあった alert の行を削除しました！
}

function closeSettingsModal(type) {
    if (type === 'customer') document.getElementById('modalSetCustomer').style.display = 'none';
    else if (type === 'memo') document.getElementById('modalSetMemo').style.display = 'none';
    else if (type === 'recurring') document.getElementById('modalSetRecurring').style.display = 'none';
}

function setSettingsCustomerFilter(kana) {
    state.settingsFilterKana = kana;
    document.querySelectorAll('#setCustomerFilterGrid .filter-btn').forEach(b => b.classList.toggle('active', b.innerText === kana));
    renderSettingsCustomerList();
}

function renderSettingsCustomerList() {
    const listEl = document.getElementById('setCustomerList'); listEl.innerHTML = '';
    const targets = KANA_ROWS[state.settingsFilterKana];
    
    let filtered = state.customers.map((c,i)=>({...c, oIdx:i})).filter(c => targets.includes(c.name.charAt(0)));
    if(document.getElementById('sortOrder').value === 'kana') filtered.sort((a,b)=>a.name.localeCompare(b.name,'ja'));
    else filtered.sort((a,b)=>b.oIdx - a.oIdx);
    
    filtered.forEach(c => {
        const li = document.createElement('li'); li.className = 'customer-item';
        li.innerHTML = `<div class="c-info"><span class="c-name">${c.name} 様</span><span class="c-remark">${c.remark||''}</span></div>
                        <button class="btn-delete" style="background:#fff; border:1px solid #f44336; color:#f44336; padding:6px; border-radius:4px;" onclick="deleteCustomer(${c.oIdx})">削除</button>`;
        listEl.appendChild(li);
    });
}

function addCustomerFromSettings() {
    const nameEl = document.getElementById('newCName'); 
    const remarkEl = document.getElementById('newCRemark');
    let name = nameEl.value.trim(); 
    const remark = remarkEl.value.trim();
    
    name = toKatakana(name).replace(/[^ァ-ンヴー 　]/g, '');

    if (name === '') { alert('お名前(カタカナ)を正しく入力してください。'); return; }
    
    state.customers.push({ id: 'c_' + Date.now(), name: name, remark: remark }); 
    saveData('customers');
    
    nameEl.value = ''; remarkEl.value = ''; 
    const kanaFirst = name.charAt(0);
    for(let k in KANA_ROWS) { if(KANA_ROWS[k].includes(kanaFirst)) setSettingsCustomerFilter(k); }
    
    if(!db) renderSettingsCustomerList(); 
    alert(`名簿に「${name}」様を追加しました！`);
}

function deleteCustomer(idx) {
    if(confirm(`顧客リストから削除しますか？`)) {
        state.customers.splice(idx, 1); saveData('customers');
        if(!db) renderSettingsCustomerList();
    }
}

function renderSettingsMemoList() {
    const listEl = document.getElementById('setMemoList'); listEl.innerHTML = '';
    state.memos.forEach((m,i) => {
        const li = document.createElement('li'); li.className = 'customer-item';
        li.innerHTML = `<span class="c-name">${m}</span> <button class="btn-delete" style="background:#fff; border:1px solid #f44336; color:#f44336; padding:6px; border-radius:4px;" onclick="deleteMemo(${i})">削除</button>`;
        listEl.appendChild(li);
    });
}

function addMemo() {
    const el = document.getElementById('newMemoText'); const v = el.value.trim();
    if(v && !state.memos.includes(v)) { state.memos.push(v); saveData('memos'); el.value=''; if(!db) renderSettingsMemoList(); }
}
function deleteMemo(i) { if(confirm('削除しますか？')) { state.memos.splice(i, 1); saveData('memos'); if(!db) renderSettingsMemoList(); } }

// ====== ★ 定期予約関連の処理 ======

// モーダルを開いたときの初期化処理を追加
function openSettingsModal(type, prefillName = '') {
    if (type === 'customer') {
        document.getElementById('modalSetCustomer').style.display = 'flex';
        document.getElementById('newCName').value = '';
        document.getElementById('newCRemark').value = '';
        if(prefillName) {
            document.getElementById('newCName').value = prefillName;
            sanitizeToKatakana(document.getElementById('newCName'));
        }
        renderSettingsCustomerList();
    } else if (type === 'memo') {
        document.getElementById('modalSetMemo').style.display = 'flex';
        document.getElementById('newMemoText').value = '';
        renderSettingsMemoList();
    } else if (type === 'recurring') {
        document.getElementById('modalSetRecurring').style.display = 'flex';
        clearRecProducts();
        document.getElementById('recDatesInput').value = '';
        document.getElementById('recMemo').value = '';
        renderRecurringList();
    }
}

function toggleRecPatternUI() {
    const type = document.getElementById('recPatternType').value;
    document.getElementById('recUiWeekly').style.display = (type === 'weekly') ? 'block' : 'none';
    document.getElementById('recUiNth').style.display = (type === 'nth_dow') ? 'block' : 'none';
    document.getElementById('recUiOddEven').style.display = (type === 'odd_weeks' || type === 'even_weeks') ? 'block' : 'none';
    document.getElementById('recUiDates').style.display = (type === 'dates') ? 'block' : 'none';
}



function renderRecProductGrid() {
    const grid = document.getElementById('recProductGrid'); grid.innerHTML = '';
    for (const [key, data] of Object.entries(PRODUCTS)) {
        let count = 0; for(let pk in state.recProducts) { if(pk.startsWith(key+'_')) count += state.recProducts[pk]; }
        const btn = document.createElement('div');
        btn.className = `product-btn ${count > 0 ? 'selected' : ''}`;
        btn.innerHTML = `${data.label}<div class="product-badge">${count > 0 ? count : ''}</div>`;
        btn.onclick = () => {
            const sz = state.recSize || '指定なし'; const pKey = `${key}_${sz}`;
            let unique = Object.values(state.recProducts).filter(v=>v>0).length;
            if(!state.recProducts[pKey] && unique >= 4) { alert('1件の予約は最大4種類までです'); return; }
            state.recProducts[pKey] = (state.recProducts[pKey] || 0) + 1;
            updateRecProductSummary(); renderRecProductGrid();
        };
        grid.appendChild(btn);
    }
}

function clearRecProducts() { 
    state.recProducts = {}; 
    state.recSize = null;
    Array.from(document.getElementById('recSizeTabs').children).forEach(b => b.classList.remove('active'));
    updateRecProductSummary(); 
    renderRecProductGrid(); 
}

function updateRecProductSummary() {
    let total = 0; let items = [];
    for (const [k, count] of Object.entries(state.recProducts)) {
        if(count > 0) {
            const [id, sz] = k.split('_'); const w = PRODUCTS[id].weight;
            total += Math.round(w*1000) * count;
            items.push({ id: id, size: sz, count: count, weight: w });
        }
    }
    state.recTotalWeight = total / 1000;
    state.recItems = items;
    checkRecSubmitReady();
}

function checkRecSubmitReady() {
    const hasProducts = state.recTotalWeight > 0;
    const hasMemo = document.getElementById('recMemo').value.trim().length > 0;
    const btn = document.getElementById('recSummary');
    
    if(!hasProducts && !hasMemo) {
        btn.classList.remove('ready'); 
        btn.innerHTML = "商品(またはメモ)を指定してください";
        btn.style.background = ""; 
    } else {
        btn.classList.add('ready');
        // ★ 編集モード時はボタンをオレンジ色にする
        const isEditing = (editingRecIndex !== null);
        btn.style.background = isEditing ? "linear-gradient(135deg, #F57C00 0%, #E65100 100%)" : "linear-gradient(135deg, #AB47BC 0%, #6A1B9A 100%)"; 
        
        if(hasProducts) {
            const textParts = state.recItems.map(i => {
                const szStr = i.size !== '指定なし' ? `<span class="btn-size-badge">${i.size}</span>` : '';
                return `<span>${szStr}${PRODUCTS[i.id].label}×${i.count}</span>`;
            });
            const weightDisplay = `<span class="btn-weight-badge">計${Math.round(state.recTotalWeight * 10) / 10}kg</span>`;
            btn.innerHTML = `
                <div class="summary-maintext">${textParts.join('<span style="margin:0 4px;"> </span>')} ${weightDisplay}</div>
                <div class="summary-subtext">${isEditing ? '✏️ この変更を保存する' : 'このパターンを登録する'}</div>
            `;
        } else {
            btn.innerHTML = `
                <div class="summary-maintext" style="color:#fff;">✍️ 変則注文 (メモの内容で登録)</div>
                <div class="summary-subtext">${isEditing ? '✏️ この変更を保存する' : 'このパターンを登録する'}</div>
            `;
        }
    }
}


// ==== 登録とリスト表示 ====
// ==== 登録とリスト表示 ====
function submitRecReservation() {
    const btn = document.getElementById('recSummary');
    if(!btn.classList.contains('ready')) return;

    let name = document.getElementById('recCustomerName').value.trim();
    name = toKatakana(name).replace(/[^ァ-ンヴー 　]/g, '');
    if(!name) { alert("お客様の名前（カタカナ）を入力してください。"); return; }
    
    let remark = document.getElementById('recCustomerRemark').value.trim();

    // 顧客の検索・新規登録を自動で行う
    let customer = state.customers.find(c => c.name === name && c.remark === remark);
    if(!customer) {
        customer = { id: 'c_' + Date.now(), name: name, remark: remark };
        state.customers.push(customer);
        saveData('customers'); 
    }

    const type = document.getElementById('recPatternType').value;
    const p_weekly_dow = document.getElementById('recWeeklyDow').value;
    const p_nth_week = document.getElementById('recNthWeek').value;
    const p_nth_dow = document.getElementById('recNthDow').value;
    const p_odd_even_dow = document.getElementById('recOddEvenDow').value;
    let p_dates = document.getElementById('recDatesInput').value.trim();

    if(type === 'dates') {
        if(!p_dates) { alert("指定日を入力してください。(例: 4,10)"); return; }
        p_dates = p_dates.replace(/[０-９]/g, s => String.fromCharCode(s.charCodeAt(0) - 0xFEE0)).replace(/[^0-9,]/g, '');
    }

    const memo = document.getElementById('recMemo').value.trim();
    const itemDetail = state.recItems.map(i => `${i.size!=='指定なし'?`[${i.size}]`:''}${PRODUCTS[i.id].label}×${i.count}`).join('、');

    const newRecord = {
        customerId: customer.id, name: customer.name, remark: customer.remark,
        patternType: type, p_weekly_dow, p_nth_week, p_nth_dow, p_odd_even_dow, p_dates,
        itemDetail: itemDetail, items: state.recItems, qty: state.recTotalWeight, memo: memo
    };

    // ★ 編集時は上書きし、そうでない場合は新規追加する
    if (editingRecIndex !== null) {
        state.recurring[editingRecIndex] = newRecord;
        editingRecIndex = null; // 編集モード終了
    } else {
        state.recurring.push(newRecord);
    }

    saveData('recurring');
    
    document.getElementById('recCustomerName').value = '';
    document.getElementById('recCustomerRemark').value = '';
    clearRecProducts();
    document.getElementById('recDatesInput').value = '';
    document.getElementById('recMemo').value = '';
    
    if(!db) renderRecurringList();
    playSuccessSound();
}

function renderRecurringList() {
    const listEl = document.getElementById('setRecurringList'); listEl.innerHTML = '';
    state.recurring.forEach((r, i) => {
        const li = document.createElement('li'); 
        li.className = 'history-item'; 
        
        let patternStr = '';
        const dowStrs = ['日','月','火','水','木','金','土'];
        if(r.patternType === 'weekly') patternStr = `毎週 ${dowStrs[r.p_weekly_dow]}曜日`;
        else if(r.patternType === 'nth_dow') patternStr = `第${r.p_nth_week} ${dowStrs[r.p_nth_dow]}曜日`;
        else if(r.patternType === 'odd_weeks') patternStr = `第1,3,5 ${dowStrs[r.p_odd_even_dow]}曜日`;
        else if(r.patternType === 'even_weeks') patternStr = `第2,4 ${dowStrs[r.p_odd_even_dow]}曜日`;
        else if(r.patternType === 'dates') patternStr = `毎月 ${r.p_dates} 日`;

        let detailHtml = '';
        if (r.items && r.items.length > 0) {
            detailHtml = r.items.map(item => `<span class="h-size-inline" style="border-color:#ce93d8; color:#8E24AA; background:#f3e5f5;">${item.size}</span>${PRODUCTS[item.id].label}×${item.count}`).join(' ');
        }

        li.innerHTML = `
            <div class="h-content">
                <div class="h-row">
                    <span class="h-date" style="background:#f3e5f5; color:#8E24AA; border-color:#ce93d8;">${patternStr}</span> 
                    <span class="h-name" style="font-size:1em;">${r.name} 様</span>
                    ${r.remark ? `<span class="h-remark-c">${r.remark}</span>` : ''}
                </div>
                <div class="h-row">
                    <div class="h-item-detail">${detailHtml}</div> 
                    ${r.memo ? `<span class="h-remark-r">${r.memo}</span>` : ''}
                </div>
            </div>
            <div class="history-actions">
                <button class="btn-action btn-delete" onclick="deleteRecurring(${i})">削除</button>
            </div>
        `;

        // ★ 追加：ダブルタップ検知
        let lastTap = 0;
        li.addEventListener('click', (e) => {
            if(e.target.tagName === 'BUTTON') return;
            const currentTime = new Date().getTime();
            const tapLength = currentTime - lastTap;
            if(tapLength < 400 && tapLength > 0) {
                editRecurring(i);
                e.preventDefault();
            }
            lastTap = currentTime;
        });

        listEl.appendChild(li);
    });
}

function deleteRecurring(idx) {
    if(confirm("この定期予約パターンを削除しますか？")) {
        state.recurring.splice(idx, 1);
        saveData('recurring');
        if(!db) renderRecurringList();
    }
}

// 魔法のボタン：今月分の一括生成処理
function generateRecurringForMonth() {
    if(!state.recurring || state.recurring.length === 0) {
        alert("定期予約のパターンが登録されていません。\nまずは「⚙️ 定期予約設定」から登録してください。"); return;
    }
    const y = state.year; const m = state.month;
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    let addedCount = 0;

    if(!confirm(`${y}年${m+1}月のカレンダーに、登録済みの定期予約を一括で配置しますか？\n（※すでに同じ日に同じお客様の予約がある場合は、重複防止のためスキップされます）`)) return;

    state.recurring.forEach(tmpl => {
        for(let d = 1; d <= daysInMonth; d++) {
            const dateObj = new Date(y, m, d);
            const dow = dateObj.getDay();
            let isMatch = false;

            if(tmpl.patternType === 'weekly' && dow === parseInt(tmpl.p_weekly_dow)) {
                isMatch = true;
            } else if(tmpl.patternType === 'nth_dow') {
                const nth = Math.ceil(d / 7);
                if(dow === parseInt(tmpl.p_nth_dow) && nth === parseInt(tmpl.p_nth_week)) isMatch = true;
            } else if(tmpl.patternType === 'odd_weeks') {
                const nth = Math.ceil(d / 7);
                if(dow === parseInt(tmpl.p_odd_even_dow) && (nth === 1 || nth === 3 || nth === 5)) isMatch = true;
            } else if(tmpl.patternType === 'even_weeks') {
                const nth = Math.ceil(d / 7);
                if(dow === parseInt(tmpl.p_odd_even_dow) && (nth === 2 || nth === 4)) isMatch = true;
            } else if(tmpl.patternType === 'dates') {
                const targetDates = tmpl.p_dates.split(',').map(n => parseInt(n));
                if(targetDates.includes(d)) isMatch = true;
            }

            if(isMatch) {
                const dateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                
                // 重複チェック（同じ日に同じ顧客IDの予約があればスキップ）
                if(!state.reservations[dateStr]) state.reservations[dateStr] = [];
                const isDup = state.reservations[dateStr].some(r => r.customerId === tmpl.customerId);
                
                if(!isDup) {
                    const newRecord = {
                        customerId: tmpl.customerId, name: tmpl.name, remark: tmpl.remark,
                        reservationMemo: tmpl.memo ? tmpl.memo + " (定期)" : "(定期)", 
                        qty: tmpl.qty, itemDetail: tmpl.itemDetail, items: tmpl.items,
                        isDone: false, type: '月間', timestamp: Date.now()
                    };
                    state.reservations[dateStr].push(newRecord);
                    saveData('reservations', dateStr);
                    addedCount++;
                }
            }
        }
    });

    renderCalendar();
    alert(`✨ 処理が完了しました！\n今月カレンダーに ${addedCount} 件の定期予約を自動で配置しました。`);
}
function initApp() {
    const syncEl = document.getElementById('syncStatus');
    if(syncEl && db) syncEl.innerText = "☁️ 同期中";

    cleanUpCustomers();

    const mainSearch = document.getElementById('mainSearchInput');
    if(mainSearch) {
        mainSearch.value = '';
        setupKatakanaInput(mainSearch);
        mainSearch.addEventListener('input', handleMainSearch);
        mainSearch.addEventListener('click', handleMainSearch);
    }
    
    const newCName = document.getElementById('newCName');
    if(newCName) setupKatakanaInput(newCName);

    const editRightName = document.getElementById('editRightName');
    if(editRightName) setupKatakanaInput(editRightName);

    // initApp() の中（editRightName の設定のすぐ下あたり）に追加
    const recCustomerName = document.getElementById('recCustomerName');
    if(recCustomerName) setupKatakanaInput(recCustomerName);
    
    const karteMemo = document.getElementById('karteMemo');
    if(karteMemo) {
        karteMemo.addEventListener('input', (e) => { handleMemoSuggest(e.target.value); checkKarteSubmitReady(); });
    }

    document.addEventListener('click', (e) => { 
        const memoList = document.getElementById('memoSuggestList');
        const mainSuggestList = document.getElementById('mainSuggestList');
        if(e.target.id !== 'karteMemo' && memoList) memoList.style.display='none'; 
        if(e.target.id !== 'mainSearchInput' && mainSuggestList) mainSuggestList.style.display='none';
    });

    // ★ モーダル外枠などをクリックした時にカレンダーハイライト状態をリセットする処理
    const karteBox = document.getElementById('karteInputBox');
    if (karteBox) {
        karteBox.addEventListener('click', () => {
            document.getElementById('karteInputModal').classList.remove('date-select-mode');
        });
    }


    renderCalendar();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}
/* ▼ ログイン・認証の処理を追加 ▼ */
const auth = firebase.auth();
let isAppInitialized = false;

// 認証状態の監視
auth.onAuthStateChanged(user => {
    if (user && user.email === 'admin@nakase.com') {
        // ログイン成功時
        document.getElementById('loginOverlay').style.display = 'none';
        
        // データベースの監視はログイン成功後に開始する
        if (!isAppInitialized) {
            setupRealtimeListeners();
            isAppInitialized = true;
        }
    } else {
        // 未ログイン時、または別のアカウントの場合
        document.getElementById('loginOverlay').style.display = 'flex';
        if (user) auth.signOut(); // 許可されていないアカウントは弾く
    }
});

function loginAdmin() {
    const email = document.getElementById('loginEmail').value;
    const pass = document.getElementById('loginPass').value;
    const errorEl = document.getElementById('loginError');
    errorEl.innerText = "認証中...";
    
    auth.signInWithEmailAndPassword(email, pass)
        .catch(error => {
            errorEl.innerText = "パスワードが間違っています。";
            console.warn("Login Error:", error);
        });
}

function logoutAdmin() {
    if(confirm("ログアウトしますか？")) {
        auth.signOut();
        // ログアウトすると自動的にonAuthStateChangedが発火し、ログイン画面に戻ります
    }
}
/* ▲ ここまで ▲ */