// ==========================================
// モード切替
// ==========================================
let isWorkMode = false;
function toggleAppMode() {
    isWorkMode = !isWorkMode;
    const header = document.getElementById('appModeToggler');
    const title = document.getElementById('appHeaderTitle');
    const subtitle = document.getElementById('appHeaderSubtitle');
    const fieldApp = document.getElementById('viewFieldApp');
    const workApp = document.getElementById('viewWorkApp');
    const workNav = document.getElementById('workTabNav');
    
    if(isWorkMode) {
        if(header) header.style.backgroundColor = '#1565C0'; 
        if(title) title.innerText = '📋 作業管理';
        if(subtitle) subtitle.innerText = 'タップで「🌱 圃場管理」へ';
        if(fieldApp) fieldApp.classList.add('hidden');
        if(workApp) workApp.classList.remove('hidden');
        if(workNav) workNav.classList.remove('hidden');
        
        // ★新規追加：作業画面を開いた時に必ず日付をセットする（画面崩れ防止）
        const planDateEl = document.getElementById('workPlanDate');
        if(planDateEl && !planDateEl.value) {
            planDateEl.value = getTodayStr();
        }
        updateWorkDateDisplays();
        updateStaffByDate();
    } else {
        if(header) header.style.backgroundColor = 'var(--primary)'; 
        if(title) title.innerText = '🌱 圃場管理';
        if(subtitle) subtitle.innerText = 'タップで「📋 作業管理」へ';
        if(fieldApp) fieldApp.classList.remove('hidden');
        if(workApp) workApp.classList.add('hidden');
        if(workNav) workNav.classList.add('hidden');
        
        // 圃場画面に戻った時は現在のタブを描画し直す
        switchFieldTab(state.currentTab);
    }
}

// ==========================================
// Firebase 初期設定
// ==========================================
const firebaseConfig = {
    apiKey: "AIzaSyC7HFMZyPqgBJ8gi_1fbiQ50DxmntqKX_U",
    authDomain: "nakase-farm.firebaseapp.com",
    projectId: "nakase-farm",
    storageBucket: "nakase-farm.firebasestorage.app",
    messagingSenderId: "429227214160",
    appId: "1:429227214160:web:41551527473610221d9855"
};
if (firebase.apps.length === 0) { firebase.initializeApp(firebaseConfig); }

let db = null;
let storage = null;
try {
    if(firebase.apps.length > 0) {
        db = firebase.firestore();
        storage = firebase.storage();
        const syncLabel = document.getElementById('syncStatus');
        if(syncLabel) syncLabel.innerText = "☁️ 同期中";
    }
} catch(e) { console.warn("Firebase未設定"); }

// ==========================================
// 状態管理・マスターデータ
// ==========================================
const HOUSES = Array.of(
    { id: 'h1', name: '1号ハウス', fields: Array.of('①', '②') },
    { id: 'h2', name: '2号ハウス', fields: Array.of('③', '④') },
    { id: 'h3', name: '3号ハウス', fields: Array.of('⑤', '⑥') },
    { id: 's1', name: '昭和1号ハウス', fields: Array.of('S1', 'S2') },
    { id: 's2', name: '昭和2号ハウス', fields: Array.of('S3') }
);

const FIELD_AREA = { '①': 1050, '②': 936, '③': 1008, '④': 1080, '⑤': 1026, '⑥': 975, 'S1': 1560, 'S2': 1440, 'S3': 864 };

let state = {
    currentView: 'field', 
    currentField: null,
    currentHouseId: null,
    currentHouseName: null,
    currentTab: 'fert',
    fertDate: getTodayStr(),
    pestDate: getTodayStr(),
    pestCalYear: new Date().getFullYear(),
    pestCalMonth: new Date().getMonth(),
    cultData: JSON.parse(localStorage.getItem('nkFieldCult')) || {},
    fertData: JSON.parse(localStorage.getItem('nkFieldFert')) || {},
    pestData: JSON.parse(localStorage.getItem('nkFieldPest')) || {},
    pestList: JSON.parse(localStorage.getItem('nkPestList')) || Array.of('ダコニール', 'プレバソン', 'アファーム'),
    solarData: JSON.parse(localStorage.getItem('nkSolarData')) || {},
    weighingData: {}
};

let currentPhotoIndex = null;
let targetDateInput = 'fert';
let isFitMode = false;

function getTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// 曜日を自動計算して「〇月〇日(曜日)」の形式にする
function formatJapaneseDate(dateStr) {
    if(!dateStr) return '';
    const p = dateStr.split('-');
    const dateObj = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
    const days = ['日', '月', '火', '水', '木', '金', '土'];
    return `${parseInt(p[1], 10)}月${parseInt(p[2], 10)}日(${days[dateObj.getDay()]})`;
}

function formatShortDate(dateStr) {
    if(!dateStr) return '';
    const p = dateStr.split('-');
    return `${parseInt(p[1], 10)}/${parseInt(p[2], 10)}`;
}

// ==========================================
// 日付移動・ハイライト機能（時差バグ防止処理済み）
// ==========================================
function setupDateButtons() {
    const fertBtn = document.getElementById('fertDateBtn');
    if (fertBtn) {
        fertBtn.onclick = (e) => {
            const rect = fertBtn.getBoundingClientRect();
            if ((e.clientX - rect.left) < rect.width * 0.3) shiftDate('fert', -1);
            else if ((e.clientX - rect.left) > rect.width * 0.7) shiftDate('fert', 1);
        };
    }
    const pestBtn = document.getElementById('pestDateBtn');
    if (pestBtn) {
        pestBtn.onclick = (e) => {
            const rect = pestBtn.getBoundingClientRect();
            if ((e.clientX - rect.left) < rect.width * 0.3) shiftDate('pest', -1);
            else if ((e.clientX - rect.left) > rect.width * 0.7) shiftDate('pest', 1);
        };
    }
}

function shiftDate(targetType, days) {
    const currentStr = (targetType === 'fert') ? state.fertDate : state.pestDate;
    const p = currentStr.split('-');
    const d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
    d.setDate(d.getDate() + days);
    const newStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (targetType === 'fert') { state.fertDate = newStr; updateFertView(); } 
    else { state.pestDate = newStr; updatePestView(); }
}

function shiftWorkPlanDate(days) {
    let el = document.getElementById('workPlanDate');
    if(!el) return;
    if(!el.value) el.value = getTodayStr();
    const p = el.value.split('-');
    let d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
    d.setDate(d.getDate() + days);
    el.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    updateWorkDateDisplays();
    updateStaffByDate();
}

function shiftLogViewDate(days) {
    let el = document.getElementById('logViewDate');
    if(!el) return;
    if(!el.value) el.value = getTodayStr();
    const p = el.value.split('-');
    let d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
    d.setDate(d.getDate() + days);
    el.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    updateWorkDateDisplays();
    loadWorkLogs();
}

function updateWorkDateDisplays() {
    const planEl = document.getElementById('workPlanDate');
    const logEl = document.getElementById('logViewDate');
    if(planEl) applyDateHighlight('workPlanDateDisplay', planEl.value);
    if(logEl) applyDateHighlight('logViewDateDisplay', logEl.value);
}

function applyDateHighlight(elementId, dateStr) {
    const el = document.getElementById(elementId);
    if(!el || !dateStr) return;
    el.innerText = formatJapaneseDate(dateStr); 
    
    if(dateStr === getTodayStr()) {
        el.style.backgroundColor = '#FFF9C4'; 
        el.style.color = '#E65100'; 
        el.style.boxShadow = 'inset 0 0 0 2px #FFB74D'; 
    } else {
        el.style.backgroundColor = '';
        el.style.color = '';
        el.style.boxShadow = '';
    }
}

// ==========================================
// 初期化
// ==========================================
// ▼▼ これを丸ごと上書き ▼▼
function initFieldDropdown() {
    const select = document.getElementById('currentFieldSelect');
    if(!select) return;
    select.innerHTML = '';
    HOUSES.forEach(h => {
        h.fields.forEach(f => {
            const opt = document.createElement('option');
            opt.value = `${f}_${h.id}_${h.name}`;
            opt.innerText = `${f}圃場`;
            select.appendChild(opt);
        });
    });

    // ★★★ 新規追加：起動時に「一番上の圃場」を自動セットして停止を防ぐ ★★★
    if (select.options.length > 0 && !state.currentField) {
        select.selectedIndex = 0; // 最初の選択肢（①）を選ぶ
        const parts = select.value.split('_');
        state.currentField = parts[0]; 
        state.currentHouseId = parts[1]; 
        state.currentHouseName = parts[2];
    }
}
// ▲▲ ここまで ▲▲

// ▼▼ これを丸ごと上書き ▼▼
// ==========================================
// 管理者専用 ログイン・認証管理（厳格な門番）
// ==========================================
const ADMIN_EMAIL = "admin@nakase.com"; // ★ご自身の管理者アドレスに書き換えてください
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
        .catch((error) => {
            errorMsg.innerText = "IDまたはパスワードが間違っています";
            errorMsg.style.display = "block";
        });
}

function handleLogout() {
    if(confirm("ログアウトしますか？")) auth.signOut();
}

// ログイン状態を監視する門番
auth.onAuthStateChanged(async (user) => {
    const loginScreen = document.getElementById('login-screen');
    const mainContainer = document.getElementById('main-container');

    if (user) {
        if (user.email === ADMIN_EMAIL) {
            // 管理者の場合のみ表示し、アプリの初期化をスタート
            loginScreen.style.display = 'none';
            mainContainer.style.display = 'block'; 
            startAdminApp(); 
        } else {
            // 管理者以外は追い出す
            alert("⚠️ このアプリは管理者専用です。アクセス権限がありません。");
            await auth.signOut(); 
            loginScreen.style.display = 'flex';
            mainContainer.style.display = 'none';
        }
    } else {
        loginScreen.style.display = 'flex';
        mainContainer.style.display = 'none';
    }
});

// ==========================================
// 管理者アプリの初期化処理（元の init の中身）
// ==========================================
// ==========================================
// 管理者アプリの初期化処理
// ==========================================
function startAdminApp() {
    // 1. 基本的なUIの準備
    initFieldDropdown();
    setupFertButtons();
    setupDateButtons();

    // 2. Firebaseデータベースの監視開始
    if (db) {
        // 主要データ（栽培・肥料・農薬）の同期
        db.collection('field_app').doc('data_v1').onSnapshot(doc => {
            if (doc.exists) {
                const d = doc.data();
                state.cultData = d.cultData || {};
                state.fertData = d.fertData || {};
                state.pestData = d.pestData || {};
                state.pestList = d.pestList || Array.of('ダコニール', 'プレバソン', 'アファーム');
                
                // ★【門番スイッチ】データ受信完了後に保存を許可する
                isDataLoaded = true; 
                console.log("データ読み込み完了：保存機能が有効になりました");

                // 明示的に現在の選択中タブの関数を呼ぶ
                switchFieldTab(state.currentTab);

                // データ更新後に各画面を再描画
                if (!isWorkMode) {
                    updateCultView();
                    updateFertView();
                    updatePestView();
                }
            }
        });

        // スタッフ情報の同期
        db.collection('system').doc('staff').onSnapshot(doc => {
            if (doc.exists) {
                const rawData = doc.data().data || {};
                let newMaster = new Array();
                Object.keys(rawData).forEach(id => {
                    const data = Reflect.get(rawData, id);
                    if (data) {
                        const role = typeof data === 'string' ? '圃場スタッフ' : (data.role || '圃場スタッフ');
                        if (role !== '販売スタッフ') { 
                            const name = typeof data === 'string' ? data : (data.name || '名前未設定');
                            const order = (typeof data !== 'string' && data.order !== undefined) ? data.order : 99;
                            newMaster.push({ id: id, name: name, role: role, order: order, group: '' });
                        }
                    }
                });
                newMaster.sort((a, b) => a.order - b.order);
                allFieldStaffMaster = newMaster;
                updateStaffByDate(); 
            }
        });
        // ★★★ ここから新規追加：選果アプリ（収量）データの同期 ★★★
        db.collection('weighing_records').onSnapshot(snapshot => {
            state.weighingData = {}; // 箱を一旦空にする
            snapshot.forEach(doc => {
                // 【修正】Firebaseの構造に合わせて、「data」フィールドの中身を取り出す
                const record = doc.data();
                state.weighingData[doc.id] = record.data || {}; 
            });
            
            // データを受信した瞬間に「栽培情報」タブを開いていたら、画面の数字を更新する
            if (state.currentTab === 'cult') {
                updateCultView();
            }
        });
        // ★★★ ここまで新規追加 ★★★
    }
}

// 最後にService Workerを1回だけ登録
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js?v=30');
// ▲▲ ここまで ▲▲

// --- データの安全を守るためのグローバル変数 ---
let isDataLoaded = false; 

// --- Firebase読み込み後のフラグ管理 ---
// 既存の読み込み処理（db.collection('...').onSnapshot(...)など）の中で、
// データ受信時に必ず `isDataLoaded = true;` を実行するようにしてください。

function saveData() {
    // 【門番のチェック】データが届き切っていないなら、保存命令を即座に拒否する
    if (!isDataLoaded) {
        console.warn("保存を中断しました：データがまだ読み込まれていません（データ保護機能）");
        return;
    }

    // 【倉庫確認（トランザクション的判断）】
    // 万が一、データが空で届いていた場合、それを正しいデータで上書きしないためのチェック
    if (!state.fertData || Object.keys(state.fertData).length === 0) {
        console.error("エラー：肥料データが空です。誤った保存を防ぐため中断します。");
        return;
    }

    // すべてのデータが揃っている場合のみ保存を実行
    db.collection('field_app').doc('data_v1').set({
        cultData: state.cultData,
        fertData: state.fertData,
        pestData: state.pestData,
        pestList: state.pestList,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true }).then(() => {
        console.log("保存成功");
    }).catch(err => {
        console.error("保存失敗:", err);
    });
}

// ==========================================
// 🌱 圃場管理ロジック
// ==========================================
function openField(fieldId, houseId, houseName) {
    state.currentField = fieldId; state.currentHouseId = houseId; state.currentHouseName = houseName;
    const sel = document.getElementById('currentFieldSelect');
    if(sel) sel.value = `${fieldId}_${houseId}_${houseName}`;
    switchFieldTab('fert'); 
}

function changeFieldFromDropdown(val) {
    if(!val) return;
    const parts = val.split('_');
    state.currentField = parts[0]; state.currentHouseId = parts[1]; state.currentHouseName = parts[2];
    switchFieldTab(state.currentTab);
}

function switchFieldTab(tabName) {
    state.currentTab = tabName;
    ['Cult','Fert','Pest'].forEach(t => {
        const btn = document.getElementById(`tabBtn${t}`);
        const tab = document.getElementById(`tab${t}`);
        if(btn) btn.classList.toggle('active', t.toLowerCase() === tabName);
        if(tab) tab.classList.toggle('hidden', t.toLowerCase() !== tabName);
    });
    if(tabName === 'cult') updateCultView();
    if(tabName === 'fert') updateFertView();
    if(tabName === 'pest') updatePestView();
}

// ▼▼ これを丸ごと上書き ▼▼
function updateCultView() {
    const f = state.currentField; 
    if(!f) return;
    const d = Reflect.get(state.cultData, f) || {};
    
    const setVal = (id, val) => { const el = document.getElementById(id); if(el) el.value = val || ''; };
    
    setVal('cultVariety', d.variety);
    setVal('dateSeeding', d.seeding);
    setVal('datePlanting', d.planting);
    setVal('dateFlowering', d.flowering);
    setVal('dateHarvestStart', d.h_start);
    setVal('datePinching', d.pinching);
    setVal('dateHarvestEnd', d.h_end);
    setVal('cultRemark', d.remark);

    // ★★★ 修正版：絶対にエラーで止まらない収量計算 ★★★
    let totalYield = 0;
    if (state.weighingData && typeof state.weighingData === 'object') {
        for (const dateKey in state.weighingData) {
            const dayData = state.weighingData[dateKey];
            if (dayData && dayData[f]) {
                // 万が一配列じゃなくてもエラーで止まらないようにチェック
                if (Array.isArray(dayData[f])) {
                    totalYield += dayData[f].reduce((a, b) => a + (Number(b) || 0), 0);
                } else if (typeof dayData[f] === 'number') {
                    totalYield += dayData[f];
                }
            }
        }
    }
    const yieldEl = document.getElementById('cultYieldAuto');
    if (yieldEl) {
        // JSの計算誤差（例: 1.00000001）を防ぐために四捨五入
        yieldEl.innerText = `${Math.round(totalYield * 10) / 10} kg`;
    }
    // ★★★ ここまで ★★★
    
    renderTimeline(d); 
    renderPhotoGallery();
}

function saveCultivation() {
    const f = state.currentField; 
    if(!f) return;
    
    // 現在の入力値を一時保存用に取得
    const getVal = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };

    // 既存のデータを取得（なければ空のオブジェクト）
    const curC = state.cultData[f] || {};

    const data = {
        variety: getVal('cultVariety'),
        seeding: getVal('dateSeeding'),
        planting: getVal('datePlanting'),
        flowering: getVal('dateFlowering'),
        h_start: getVal('dateHarvestStart'),
        pinching: getVal('datePinching'),
        h_end: getVal('dateHarvestEnd'),
        remark: getVal('cultRemark'),
        photos: curC.photos || [] // 写真データは消さないように維持
    };

    // stateを更新
    state.cultData[f] = data;

    // ★重要：saveData() 内で全データを確実に保存するようにする
    // 直接 db.collection を叩くのではなく、共通の saveData を呼ぶことで整合性を保ちます
    saveData(); 
    alert('保存しました');
}

function handlePhotoUpload(event) {
    const file = event.target.files[0]; if(!file) return;
    event.target.value = ''; 
    if(!storage) { alert('通信エラーです'); return; }

    const f = state.currentField;
    const dStr = getTodayStr();
    const fileName = `field_photos/${f}/${dStr}_${Date.now()}.jpg`;
    const storageRef = storage.ref().child(fileName);

    const gallery = document.getElementById('photoGallery');
    if(gallery) {
        const loader = document.createElement('div');
        loader.id = 'photoLoader'; loader.innerHTML = '⏳ 送信中...';
        gallery.prepend(loader);
    }
    const syncLabel = document.getElementById('syncStatus');
    if(syncLabel) syncLabel.innerText = "☁️ 写真アップロード中...";
    
    storageRef.put(file).then((snapshot) => {
        snapshot.ref.getDownloadURL().then((url) => {
            let curCult = Reflect.get(state.cultData, f);
            if(!curCult) { curCult = {}; Reflect.set(state.cultData, f, curCult); }
            let currentPhotos = curCult.photos || new Array();
            if(!Array.isArray(currentPhotos)) currentPhotos = Object.values(currentPhotos);
            currentPhotos.push({ date: dStr, url: url });
            Reflect.set(curCult, 'photos', currentPhotos);
            saveData();
            renderPhotoGallery();
            if(syncLabel) syncLabel.innerText = "☁️ 同期待機中";
            if(document.getElementById('photoLoader')) document.getElementById('photoLoader').remove();
        });
    }).catch((e) => {
        console.error(e);
        if(syncLabel) syncLabel.innerText = "☁️ エラー";
        if(document.getElementById('photoLoader')) document.getElementById('photoLoader').remove();
    });
}

function renderPhotoGallery() {
    const f = state.currentField;
    const gallery = document.getElementById('photoGallery');
    if(!gallery) return;
    gallery.innerHTML = '';
    
    const curCult = Reflect.get(state.cultData, f);
    let photos = (curCult && curCult.photos) || new Array();
    if(!Array.isArray(photos)) photos = Object.values(photos);
    
    Array.from(photos).reverse().forEach((p, displayIndex) => {
        const originalIndex = photos.length - 1 - displayIndex;
        const div = document.createElement('div');
        div.className = 'photo-item';
        div.onclick = () => openPhotoModal(p.url, p.date, originalIndex);
        const img = document.createElement('img'); img.src = p.url;
        const badge = document.createElement('div'); badge.className = 'photo-date-badge'; badge.innerText = formatShortDate(p.date);
        div.appendChild(img); div.appendChild(badge); gallery.appendChild(div);
    });
}

function openPhotoModal(url, date, index) {
    currentPhotoIndex = index;
    const imgEl = document.getElementById('modalImage');
    const dateEl = document.getElementById('modalDate');
    const modalEl = document.getElementById('photoModal');
    
    if(imgEl) imgEl.src = url;
    if(dateEl) dateEl.innerText = `撮影日: ${formatShortDate(date)}`;
    if(modalEl) modalEl.classList.remove('hidden');
}

function closePhotoModal() { 
    const modalEl = document.getElementById('photoModal');
    if(modalEl) modalEl.classList.add('hidden'); 
    currentPhotoIndex = null; 
}

function deleteCurrentPhoto() {
    if(currentPhotoIndex === null) return;
    if(!confirm('この写真を削除しますか？\n（元に戻せません）')) return;

    const f = state.currentField;
    const curCult = Reflect.get(state.cultData, f) || {};
    let photos = curCult.photos || new Array();
    if(!Array.isArray(photos)) photos = Object.values(photos);

    const photo = photos.at(currentPhotoIndex);
    if(storage && photo.url) {
        try { storage.refFromURL(photo.url).delete().catch(e=>console.warn(e)); } 
        catch(e) { console.warn(e); }
    }

    photos.splice(currentPhotoIndex, 1);
    Reflect.set(curCult, 'photos', photos);
    Reflect.set(state.cultData, f, curCult);
    saveData(); renderPhotoGallery(); closePhotoModal();
}

function renderTimeline(d) {
    const tl = document.getElementById('cultTimeline'); 
    if(!tl) return;
    tl.innerHTML = '';
    const stages = [{key:'seeding',name:'種まき'},{key:'planting',name:'定植'},{key:'flowering',name:'開花'},{key:'h_start',name:'収穫始'},{key:'pinching',name:'摘心'},{key:'h_end',name:'収穫終'}];
    stages.forEach((s, i) => {
        const dateStr = Reflect.get(d, s.key); const isFilled = !!dateStr;
        const node = document.createElement('div'); node.className = 'tl-node';
        node.innerHTML = `<div class="tl-circle ${isFilled?'':'empty'}">${s.name}</div><div class="tl-date">${formatShortDate(dateStr)||'未定'}</div>`;
        tl.appendChild(node);
        if (i < stages.length - 1) {
            const nextDate = Reflect.get(d, stages[i+1].key);
            const line = document.createElement('div'); line.className = `tl-connector ${isFilled && nextDate ? 'active' : ''}`;
            if (isFilled && nextDate) { line.innerHTML = `<span class="tl-days">${Math.floor((new Date(nextDate)-new Date(dateStr))/86400000)}日</span>`; }
            tl.appendChild(line);
        }
    });
}

function exportAndResetField() {
    const f = state.currentField; const hId = state.currentHouseId;
    const cult = Reflect.get(state.cultData, f) || {};
    const fileName = `${cult.seeding || '未定'}_${f}圃場データ.json`;

    if(!confirm(`⚠️【重要確認】\n「${f}」のデータをバックアップし、リセットしますか？`)) return;

    let exportObj = { field: f, houseId: hId, cultData: cult, fertData: {}, pestData: {} };
    for (const dKey in state.fertData) { 
        const dVal = Reflect.get(state.fertData, dKey);
        if (Reflect.get(dVal, f)) Reflect.set(exportObj.fertData, dKey, Reflect.get(dVal, f)); 
    }
    for (const dKey in state.pestData) { 
        const dVal = Reflect.get(state.pestData, dKey);
        if (Reflect.get(dVal, hId)) Reflect.set(exportObj.pestData, dKey, Reflect.get(dVal, hId)); 
    }

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportObj));
    const link = document.createElement('a'); link.href = dataStr; link.download = fileName;
    document.body.appendChild(link); link.click(); link.remove();

    setTimeout(() => {
        if(confirm('バックアップを保存しましたか？「OK」でデータを完全にリセットします。')) {
            Reflect.deleteProperty(state.cultData, f);
            for (const dKey in state.fertData) { 
                const dVal = Reflect.get(state.fertData, dKey);
                Reflect.deleteProperty(dVal, f); 
                if(Object.keys(dVal).length === 0) Reflect.deleteProperty(state.fertData, dKey); 
            }
            for (const dKey in state.pestData) { 
                const dVal = Reflect.get(state.pestData, dKey);
                Reflect.deleteProperty(dVal, hId); 
                if(Object.keys(dVal).length === 0) Reflect.deleteProperty(state.pestData, dKey); 
            }
            saveData(); updateCultView(); updateFertView(); updatePestView();
            alert(`「${f}」のデータをリセットしました。`);
        }
    }, 1000);
}

function importFieldData(event) {
    const file = event.target.files[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const imported = JSON.parse(e.target.result);
            if(!imported.field || !imported.houseId) throw new Error("不正なファイル");
            const f = imported.field; const hId = imported.houseId;
            if(imported.cultData) Reflect.set(state.cultData, f, imported.cultData);
            if(imported.fertData) { 
                for(const dKey in imported.fertData) { 
                    if(!Reflect.get(state.fertData, dKey)) Reflect.set(state.fertData, dKey, {}); 
                    Reflect.set(Reflect.get(state.fertData, dKey), f, Reflect.get(imported.fertData, dKey)); 
                } 
            }
            if(imported.pestData) { 
                for(const dKey in imported.pestData) { 
                    if(!Reflect.get(state.pestData, dKey)) Reflect.set(state.pestData, dKey, {}); 
                    Reflect.set(Reflect.get(state.pestData, dKey), hId, Reflect.get(imported.pestData, dKey)); 
                } 
            }
            saveData();
            if(state.currentField === f) { updateCultView(); updateFertView(); updatePestView(); }
            alert(`「${f}」のデータを復元しました！`);
        } catch(err) { alert('読み込み失敗。正しいJSONを選択してください。'); }
        event.target.value = '';
    };
    reader.readAsText(file, 'UTF-8');
}

// ==========================================
// 肥料タブのUI制御ロジック
// ==========================================
let isSmallFertMode = { 1: false, 2: false }; // 1回目・2回目の少量施肥モード状態

function toggleSmallFert(slot, forceState = null) {
    // forceStateが指定されていればそれに従い、なければ現在の状態を反転
    isSmallFertMode[slot] = forceState !== null ? forceState : !isSmallFertMode[slot];
    
    const btn = document.getElementById(`btnSmallFert${slot}`);
    if (btn) {
        if (isSmallFertMode[slot]) {
            btn.classList.add('active');
            btn.innerText = '戻す (通常施肥)';
        } else {
            btn.classList.remove('active');
            btn.innerText = '💧 少量施肥にする';
        }
    }
    renderFertButtons(slot);
    // ボタン再描画後にハイライトを付け直すための一時的な遅延処理
    setTimeout(() => {
        const f = state.currentField;
        const dStr = state.fertDate;
        const cData = (Reflect.get(state.fertData, dStr) || {})[f] || {t1:0, t2:0};
        const target = slot === 1 ? cData.t1 : cData.t2;
        const c = document.getElementById(`fertTabs${slot}`);
        if(c) {
            Array.from(c.children).forEach(b => {
                b.classList.toggle('active', parseFloat(b.innerText) === target);
            });
        }
    }, 10);
}

function setupFertButtons() {
    renderFertButtons(1);
    renderFertButtons(2);
}

function renderFertButtons(slot) {
    const container = document.getElementById(`fertTabs${slot}`);
    if (!container) return;
    container.innerHTML = '';
    
    // 通常は10個のボタン(0.5〜2までは0.5刻み、以降1刻み)。少量時は0.1〜0.4
    const values = isSmallFertMode[slot] 
        ? [0.1, 0.2, 0.3, 0.4] 
        : [0.5, 1, 1.5, 2, 3, 4, 5, 6, 7, 8];

    values.forEach(v => {
        const btn = document.createElement('button'); 
        btn.className = 'fert-btn'; 
        btn.innerText = v;
        btn.onclick = () => recordFertilizer(slot, v); 
        container.appendChild(btn);
    });
}

function recordFertilizer(slot, val) {
    const f = state.currentField; const d = state.fertDate;
    let fData = Reflect.get(state.fertData, d) || {}; Reflect.set(state.fertData, d, fData);
    let cData = Reflect.get(fData, f) || {t1:0, t2:0}; Reflect.set(fData, f, cData);
    const curVal = slot === 1 ? cData.t1 : cData.t2;
    if(slot === 1) cData.t1 = (curVal === val) ? 0 : val; else cData.t2 = (curVal === val) ? 0 : val;
    saveData(); updateFertView();
}

function updateFertView() {
    const f = state.currentField; 
    if(!f) return;
    
    // データがない場合は空オブジェクトを扱う（初期ロード時用）
    const fertDataList = state.fertData || {};
    const dStr = state.fertDate; 
    applyDateHighlight('fertDateBtn', dStr);
    
    // 【改善案】 データが見つからない場合、ハウスIDで代用されている可能性を考慮する
let cData = (Reflect.get(state.fertData, dStr) || {})[f];
if (!cData) {
    // 圃場IDが見つからない場合、念のためその圃場が属するハウスIDでデータを探索
    const house = HOUSES.find(h => h.fields.includes(f));
    if (house) {
        cData = (Reflect.get(state.fertData, dStr) || {})[house.id] || {t1:0, t2:0};
    }
}
cData = cData || {t1:0, t2:0};

    // ★スマート切り替え: 記録されている値が0.5未満(0を除く)なら自動で少量モード表示にする
    const needSmall1 = (cData.t1 > 0 && cData.t1 < 0.5);
    const needSmall2 = (cData.t2 > 0 && cData.t2 < 0.5);
    if (isSmallFertMode[1] !== needSmall1) toggleSmallFert(1, needSmall1);
    if (isSmallFertMode[2] !== needSmall2) toggleSmallFert(2, needSmall2);

    // ボタンのハイライト処理
    [1, 2].forEach(slot => {
        const c = document.getElementById(`fertTabs${slot}`);
        if(!c) return;
        const target = slot === 1 ? cData.t1 : cData.t2;
        Array.from(c.children).forEach(btn => {
            const btnVal = parseFloat(btn.innerText);
            btn.classList.toggle('active', btnVal === target);
        });
    });
    
    // --- 本日の投入量 ---
    const dailyTotal = cData.t1 + cData.t2;
    const area = Reflect.get(FIELD_AREA, f) || 1000;
    const dailyTotalEl = document.getElementById('fertDailyTotal');
    if(dailyTotalEl) {
        // 小数点第1位まで表示(0.1+0.2=0.30004みたいなJS特有の計算バグを防ぐため)
        const displayTotal = Math.round(dailyTotal * 10) / 10;
        dailyTotalEl.innerHTML = `${displayTotal}<br><span style="font-size:0.65em; font-weight:bold; color:#FF9800;">(${((dailyTotal/area)*100).toFixed(2)})</span>`;
    }
    
    // --- 累計計算の復元 ---
    const cult = Reflect.get(state.cultData, f) || {};
    const plantingDate = cult.planting;
    
    let cumTotal = 0;
    let solarCum = 0;
    
    if (plantingDate) {
        const pDate = new Date(plantingDate);
        const targetDate = new Date(dStr);
        
        for (const [dateKey, fObj] of Object.entries(state.fertData)) {
            const curDate = new Date(dateKey);
            if (curDate >= pDate && curDate <= targetDate) {
                const fieldFert = Reflect.get(fObj, f);
                if (fieldFert) {
                    cumTotal += (fieldFert.t1 || 0) + (fieldFert.t2 || 0);
                }
            }
        }
        
        for (const [dateKey, solarVal] of Object.entries(state.solarData)) {
            const curDate = new Date(dateKey);
            if (curDate >= pDate && curDate < targetDate) {
                solarCum += solarVal;
            }
        }
    }
    
    const cumTotalEl = document.getElementById('fertCumTotal');
    // JSの小数計算のズレを補正
    if(cumTotalEl) cumTotalEl.innerText = Math.round(cumTotal * 10) / 10; 
    
    const per100El = document.getElementById('fertPer100');
    if(per100El) per100El.innerText = ((cumTotal / area) * 100).toFixed(2);
    
    // --- 経過日数 ---
    const elapsedSelect = document.getElementById('elapsedTypeSelect');
    const elapsedEl = document.getElementById('fertElapsedDays');
    if(elapsedSelect && elapsedEl) {
        const baseDateStr = Reflect.get(cult, elapsedSelect.value);
        if(baseDateStr) {
            const diffTime = new Date(dStr) - new Date(baseDateStr);
            const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
            elapsedEl.innerText = diffDays >= 0 ? `${diffDays} 日目` : '-';
        } else {
            elapsedEl.innerText = '-';
        }
    }
    
    // --- 前日の日射量 ---
    const solarYestEl = document.getElementById('solarYesterday');
    if(solarYestEl) {
        const targetDateObj = new Date(dStr);
        targetDateObj.setDate(targetDateObj.getDate() - 1);
        const yestStr = `${targetDateObj.getFullYear()}-${String(targetDateObj.getMonth() + 1).padStart(2, '0')}-${String(targetDateObj.getDate()).padStart(2, '0')}`;
        const yestSolar = Reflect.get(state.solarData, yestStr);
        solarYestEl.innerText = yestSolar !== undefined ? yestSolar.toFixed(1) : '-';
    }
    
    // --- 積算日射量 ---
    const solarCumEl = document.getElementById('solarCumulative');
    if(solarCumEl) {
        solarCumEl.innerText = plantingDate ? solarCum.toFixed(1) : '-';
    }
    // 累計計算の部分
    for (const [dateKey, fObj] of Object.entries(fertDataList)) {
        // 既存の計算ロジック
    }
}

// ↓すでにある updatePestView を以下に差し替えてください
function updatePestView() {
    applyDateHighlight('pestDateBtn', state.pestDate);
    const grid = document.getElementById('pestBtnGrid'); if(!grid) return;
    grid.innerHTML = '';
    const currentSprays = (Reflect.get(state.pestData, state.pestDate) || {})[state.currentHouseId] || [];
    state.pestList.forEach(p => {
        const btn = document.createElement('button'); btn.className = `pest-btn ${currentSprays.includes(p)?'active':''}`; btn.innerText = p;
        btn.onclick = () => recordPesticide(p); grid.appendChild(btn);
    });
    
    // ★この1行を追加（カレンダーの描画を呼び出す）
    if (typeof renderPestCalendar === 'function') renderPestCalendar();
}

function recordPesticide(p) {
    const h = state.currentHouseId; const d = state.pestDate;
    let pData = Reflect.get(state.pestData, d) || {}; Reflect.set(state.pestData, d, pData);
    let arr = Reflect.get(pData, h) || []; Reflect.set(pData, h, arr);
    const idx = arr.indexOf(p);
    if(idx >= 0) arr.splice(idx, 1); else if(arr.length < 3) arr.push(p); else alert('最大3種類まで');
    saveData(); updatePestView();
}

async function fetchRecentSolarData() {
    try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=34.978&longitude=136.965&daily=shortwave_radiation_sum&timezone=Asia%2FTokyo&past_days=92`;
        const res = await fetch(url); const data = await res.json();
        if (data && data.daily) {
            data.daily.time.forEach((date, i) => { Reflect.set(state.solarData, date, data.daily.shortwave_radiation_sum[i]); });
            localStorage.setItem('nkSolarData', JSON.stringify(state.solarData));
        }
    } catch(e) { console.error(e); }
}

// ==========================================
// 📋 作業管理ロジック
// ==========================================
function switchWorkTab(pageId, btnElement) {
    document.querySelectorAll('.work-page-content').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.work-tab-btn').forEach(el => el.classList.remove('active'));
    
    const pageEl = document.getElementById(pageId);
    if(pageEl) pageEl.classList.add('active');
    
    if(btnElement) btnElement.classList.add('active');
    
    const bf = document.getElementById('btnWorkSubmit');
    if(bf) bf.style.display = (pageId === 'pageTask') ? 'block' : 'none';

    if(pageId === 'pageLog') {
        const logDateEl = document.getElementById('logViewDate');
        if(logDateEl && !logDateEl.value) {
            logDateEl.value = getTodayStr();
        }
        updateWorkDateDisplays();
        loadWorkLogs();
    }
}

let allFieldStaffMaster = new Array();
let workStaffData = new Array();

function formatShortName(fullName) {
    if(!fullName) return '';
    const parts = fullName.split(/\s+/); 
    return parts.length >= 2 ? `${parts[0]}(${parts[1].charAt(0)})` : fullName; 
}

async function updateStaffByDate() {
    const planEl = document.getElementById('workPlanDate');
    if (!planEl || !db) return;
    
    const targetDate = planEl.value;
    if (!targetDate) return;
    
    const parts = targetDate.split('-');
    const monthStr = `${parts[0]}-${parts[1]}`;
    const dayKey = parts[2];
    const dayKeyNum = String(parseInt(dayKey, 10));

    try {
        const snapshot = await db.collection('shifts').where('month', '==', monthStr).get();
        const shiftMap = {};
        snapshot.forEach(doc => { const d = doc.data(); if(d.staffId) shiftMap[d.staffId] = d.shifts || {}; });

        workStaffData = allFieldStaffMaster.filter(s => {
            const sMap = shiftMap[s.id];
            const val = sMap ? (Reflect.get(sMap, dayKey) || Reflect.get(sMap, dayKeyNum) || '') : '';
            return ['〇','○','◎','△'].some(mark => String(val).includes(mark));
        });
        workStaffData.forEach(s => s.group = '');
        renderWorkStaffList(); 
    } catch (e) { console.error(e); }
}

function renderWorkStaffList() {
    const area = document.getElementById('staffListArea');
    if(!area) return;
    
    if (workStaffData.length === 0) {
        area.innerHTML = '<div style="padding:20px; text-align:center; color:#E65100;">出勤予定スタッフがいません</div>';
    } else {
        area.innerHTML = workStaffData.map(s => {
            const btns = ['A','B','C','D'].map(g => `<div class="g-btn ${s.group===g?'active-'+g.toLowerCase():''}" onclick="toggleWorkStaffGroup('${s.id}','${g}')">${g}</div>`).join('');
            return `<div class="staff-row"><span class="staff-name">${s.name}</span><div class="group-toggles">${btns}</div></div>`;
        }).join('');
    }
    ['A','B','C','D'].forEach(g => {
        const assigned = workStaffData.filter(s => s.group === g);
        const el = document.getElementById(`assigned-${g}`);
        if(el) el.innerHTML = assigned.length > 0 ? assigned.map(s => `<div class="assigned-staff-badge">${formatShortName(s.name)}</div>`).join('') : '<span style="color:#aaa; font-size:0.85em;">担当未設定</span>';
    });
}

function toggleWorkStaffGroup(id, g) {
    const s = workStaffData.find(x => x.id === id);
    if (s) { s.group = (s.group === g) ? '' : g; renderWorkStaffList(); }
}

let workG = ''; let workT = ''; let workP = ''; let workZ = '';
function openTaskModal(g) {
    workG = g; 
    const titleEl = document.getElementById('modalTitle');
    if(titleEl) titleEl.innerText = `${g}班の作業を追加`;
    
    document.querySelectorAll('.step-area').forEach(el => el.classList.remove('active'));
    
    const stepTaskEl = document.getElementById('stepTask');
    if(stepTaskEl) stepTaskEl.classList.add('active');
    
    renderTaskButtons(); 
    const modalEl = document.getElementById('taskModal');
    if(modalEl) modalEl.style.display = 'flex';
}

function renderTaskButtons() {
    const r = (arr, id) => { 
        const el = document.getElementById(id);
        if(el) el.innerHTML = arr.map(t => `<div class="select-btn" onclick="selectTask('${t}')">${t}</div>`).join(''); 
    };
    
    const joinEl = document.getElementById('btnsJoinTask');
    if(joinEl) joinEl.innerHTML = ['A','B','C','D'].filter(g => g !== workG).map(g => `<div class="select-btn" style="color:#E65100;" onclick="finishJoin('${g}に合流')">${g}に合流</div>`).join('');
    
    r(['収穫'], 'btnsHarvestTask');
    r(['除草','種まき','定植','苗広げ','誘引','芽かき','ホルモン','全摘芯','根詰まり','葉かき','片付け','ベッド洗い'], 'btnsNormalTask');
    r(['苗移植','苗移動','定植準備'], 'btnsNaeTask');
}

function selectTask(t) {
    workT = t; 
    const dispEl = document.getElementById('dispSelectedTask');
    if(dispEl) dispEl.innerText = `【${t}】`;
    
    const stepT = document.getElementById('stepTask');
    const stepP = document.getElementById('stepPlace');
    if(stepT) stepT.classList.remove('active'); 
    if(stepP) stepP.classList.add('active');
    
    const ps = ['苗移植','苗移動','定植準備'].includes(t) ? ['苗場','苗場S'] : ['①','②','③','④','⑤','⑥','S1','S2','S3'];
    const btnsP = document.getElementById('btnsPlace');
    if(btnsP) btnsP.innerHTML = ps.map(p => `<div class="select-btn" onclick="selectPlace('${p}')">${p}</div>`).join('');
}

function selectPlace(p) {
    workP = p;
    if(workT === '収穫') {
        const dispP = document.getElementById('dispSelectedPlace');
        if(dispP) dispP.innerText = `【${p}】`;
        
        const stepP = document.getElementById('stepPlace');
        const stepZ = document.getElementById('stepZone');
        if(stepP) stepP.classList.remove('active'); 
        if(stepZ) stepZ.classList.add('active');
        
        const zs = ['①','②','③','④','⑤','⑥'].includes(p) ? ['北','南','全'] : ['東','西','全'];
        const btnsZ = document.getElementById('btnsZone');
        if(btnsZ) btnsZ.innerHTML = zs.map(z => `<div class="select-btn" onclick="selectZone('${z}')">${z}</div>`).join('');
    } else if (['苗移植','苗移動','定植準備'].includes(workT)) { finishSelection(false); } else { openContinueStep(); }
}
function selectZone(z) { workZ = z; openContinueStep(); }

function openContinueStep() {
    const stepP = document.getElementById('stepPlace');
    const stepZ = document.getElementById('stepZone');
    const stepC = document.getElementById('stepContinue');
    
    if(stepP) stepP.classList.remove('active'); 
    if(stepZ) stepZ.classList.remove('active');
    if(stepC) stepC.classList.add('active');
    
    const dispD = document.getElementById('dispSelectedDetails');
    if(dispD) dispD.innerText = `【${workT} ${workP}${workZ}】`;
}

function finishJoin(txt) {
    const list = document.getElementById(`taskList-${workG}`);
    if(list) list.innerHTML += `<div class="task-item" data-raw="${txt}"><div style="color:#E65100;"><span class="t-num">${list.children.length+1}.</span> ${txt}</div><div style="color:red; font-size:1.4em;" onclick="this.parentElement.remove();reNum('${workG}')">×</div></div>`;
    const modalEl = document.getElementById('taskModal');
    if(modalEl) modalEl.style.display = 'none';
}

function finishSelection(isC) {
    const list = document.getElementById(`taskList-${workG}`);
    if(!list) return;
    
    const raw = `${workT}_${workP}_${workZ}_${isC}`;
    let html = `<span class="t-num">${list.children.length+1}.</span> ${workT} <span style="color:var(--primary);">${workP}${workZ}</span>`;
    if(isC) html += `<span style="font-size:0.8em; color:#E65100; border:1px solid #E65100; padding:1px 4px; border-radius:4px; margin-left:5px;">つづき</span>`;
    list.innerHTML += `<div class="task-item" data-raw="${raw}"><div>${html}</div><div style="color:red; font-size:1.4em;" onclick="this.parentElement.remove();reNum('${workG}')">×</div></div>`;
    
    const modalEl = document.getElementById('taskModal');
    if(modalEl) modalEl.style.display = 'none';
}
function reNum(g) { document.querySelectorAll(`#taskList-${g} .t-num`).forEach((el,i) => el.innerText = (i+1)+'.'); }

async function sendPlanToWork() {
    const dateEl = document.getElementById('workPlanDate');
    if(!dateEl) return;
    const date = dateEl.value;
    
    if(!date || !confirm(`${formatJapaneseDate(date)} の指示を送信しますか？`)) return;
    let plans = {};
    ['A','B','C','D'].forEach(g => {
        const items = document.querySelectorAll(`#taskList-${g} .task-item`);
        const remEl = document.getElementById(`remark-${g}`);
        if(items.length > 0) plans[g] = { tasksRaw: Array.from(items).map(el => el.getAttribute('data-raw')), staffText: Array.from(document.querySelectorAll(`#assigned-${g} .assigned-staff-badge`)).map(el => el.innerText).join(', '), remark: remEl ? remEl.value || '' : '' };
    });
    if(Object.keys(plans).length === 0) return alert("作業がありません");
    
    try { 
        // 1. Firebaseへデータを保存
        await db.collection('work_plans').doc(date).set({ date, plans, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }); 
        
        // 2. 保存成功後、LINEを起動するか確認
        if(confirm("送信完了しました。\n続けてスタッフへLINEで通知を送りますか？")) {
            const message = "お疲れ様です。明日の仕事内容が更新されました。詳しくは農園アプリで確認してください。";
            const encodedMessage = encodeURIComponent(message);
            // LINEの送信画面を開く
            window.open(`https://line.me/R/msg/text/?${encodedMessage}`, '_blank');
        }
    } catch(e) { 
        alert("エラーが発生しました"); 
    }
}

async function loadWorkLogs() {
    const dateEl = document.getElementById('logViewDate');
    const area = document.getElementById('logTimeline');
    if(!dateEl || !area) return;
    
    const date = dateEl.value;
    applyDateHighlight('logViewDateDisplay', date);
    area.innerHTML = `⏳ 読み込み中...`;
    try {
        const doc = await db.collection('work_logs').doc(date).get();
        if(!doc.exists) { area.innerHTML = `<div style="padding:40px; text-align:center; color:#888;">報告はありません</div>`; return; }
        const logs = doc.data(); let html = `<div class="log-date-header">${formatJapaneseDate(date)} の実績報告</div>`;
        const colors = { 'A': '#C62828', 'B': '#1565C0', 'C': '#2E7D32', 'D': '#F57F17' };
        ['A','B','C','D'].forEach(g => {
            const d = logs[g];
            if (d && d.tasks) {
                let taskHtml = d.tasks.map((t, i) => {
                    let icon = (t.progress == '100') ? '✅' : (t.progress == '80'?'🌖': t.progress=='50'?'🌗':'🌘');
                    return `<div class="log-task-item">${i+1}. ${t.title} <span style="font-size:1.2em;">${icon}</span></div>`;
                }).join('');
                html += `<div class="log-card bd-${g.toLowerCase()}" style="border-left:8px solid ${colors[g]};">
                    <div class="log-group-title"><span style="color:${colors[g]}; font-weight:bold;">🔠 ${g}グループ</span><span style="font-size:0.85em; color:#888;">報告者: ${d.reportedBy||'不明'}</span></div>
                    <div style="font-size:0.9em; margin-bottom:10px;">👨‍🌾 担当: ${d.staffText||'未設定'}</div>
                    <div style="background:#f9f9f9; padding:10px; border-radius:8px;">${taskHtml}</div>
                    ${d.memo ? `<div style="background:#fffef0; padding:10px; border-radius:6px; font-size:0.95em; border:1px solid #ffe0b2; margin-top:10px; white-space:pre-wrap;">📝 備考:<br>${d.memo}</div>` : ''}
                </div>`;
            }
        });
        area.innerHTML = html;
    } catch(e) { area.innerHTML = "エラー"; }
}

// ==========================================
// ★ 作業歴カレンダー
// ==========================================
function toggleCalSize() { 
    const c = document.getElementById('calGridContainer'); 
    const b = document.getElementById('btnCalToggle'); 
    if(!c || !b) return;
    isFitMode = !isFitMode; 
    if(isFitMode) { c.classList.add('fit-mode'); b.innerText = "拡大表示にする"; } 
    else { c.classList.remove('fit-mode'); b.innerText = "全体表示にする"; } 
}

async function openWorkHistory() {
    const modal = document.getElementById('workCalModal');
    if(!modal) return;
    modal.style.display = 'flex';
    
    const body = document.getElementById('workCalendarBody'); 
    if(!body) return;
    
    body.innerHTML = '<div style="padding:40px; grid-column: span 7; text-align:center;">読み込み中...</div>';
    
    const planDateEl = document.getElementById('workPlanDate');
    const curVal = planDateEl ? planDateEl.value : getTodayStr();
    
    const parts = curVal.split('-');
    const y = parseInt(parts[0], 10), m = parseInt(parts[1], 10);
    const startStr = `${y}-${String(m).padStart(2,'0')}-01`, endStr = `${y}-${String(m).padStart(2,'0')}-31`;

    try {
        const [snapPlans, snapLogs] = await Promise.all([
            db.collection('work_plans').where('date', '>=', startStr).where('date', '<=', endStr).get(),
            db.collection('work_logs').where(firebase.firestore.FieldPath.documentId(), '>=', startStr).where(firebase.firestore.FieldPath.documentId(), '<=', endStr).get()
        ]);
        const monthPlans = {}; snapPlans.forEach(doc => { monthPlans[doc.data().date.split('-')[2]] = doc.data().plans; });
        const monthLogs = {}; snapLogs.forEach(doc => { monthLogs[doc.id.split('-')[2]] = doc.data(); });

        body.innerHTML = '';
        const daysInMonth = new Date(y, m, 0).getDate();
        const firstDay = new Date(y, m - 1, 1).getDay();
        for(let i=0; i<firstDay; i++) body.innerHTML += `<div class="work-cal-day" style="background:#f9f9f9;"></div>`;

        for(let d=1; d<=daysInMonth; d++) {
            const key = String(d).padStart(2,'0'); const plans = monthPlans[key]; const logs = monthLogs[key];
            let itemsHtml = '';
            if(plans) {
                const uniqueTasks = {};
                ['A','B','C','D'].forEach(g => {
                    if(plans[g] && plans[g].tasksRaw) {
                        plans[g].tasksRaw.forEach(raw => {
                            if(raw.includes('合流')) { uniqueTasks[raw] = ''; return; }
                            const p = raw.split('_'); const title = `${p[0]} ${p[1]}${p[2]||''}`;
                            const disp = `${p[1]}${p[2]||''}` || p[0];
                            let icon = '';
                            if(logs && logs[g] && logs[g].tasks) {
                                const t = logs[g].tasks.find(tk => tk.title === title || tk.title === "全体進捗");
                                if(t) {
                                    const pVal = t.progress;
                                    icon = (pVal == '100') ? '' : (pVal == '80'?'🌖': pVal=='50'?'🌗': pVal=='20'?'🌘':'');
                                }
                            }
                            if(!uniqueTasks[disp] || icon) uniqueTasks[disp] = icon;
                        });
                    }
                });
                itemsHtml = Object.entries(uniqueTasks).map(([txt, icn]) => `
                    <div class="work-cal-item" style="font-size:0.75em; padding:2px; background:#E8F5E9; border-radius:3px; margin-bottom:2px; border-left:3px solid var(--primary); display:flex; justify-content:space-between; align-items:center;">
                        <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${txt}</span>
                        <span style="font-size:1.1em;">${icn}</span>
                    </div>`).join('');
            }
            body.innerHTML += `<div class="work-cal-day" style="border:1px solid #eee; padding:4px; min-height:80px; background:#fff;">
                <div style="font-weight:bold; font-size:0.9em; color:#666; margin-bottom:4px;">${d}</div>${itemsHtml}</div>`;
        }
    } catch(e) { body.innerHTML = "エラー"; }
}

function closeWorkCalendar() { 
    const modal = document.getElementById('workCalModal');
    if(modal) modal.style.display = 'none'; 
}

function closeTaskModal() {
    const modal = document.getElementById('taskModal');
    if(modal) modal.style.display = 'none';
}
// ==========================================
// 💊 農薬カレンダー機能
// ==========================================
function changePestMonth(diff) {
    state.pestCalMonth += diff;
    if (state.pestCalMonth > 11) {
        state.pestCalMonth = 0;
        state.pestCalYear++;
    } else if (state.pestCalMonth < 0) {
        state.pestCalMonth = 11;
        state.pestCalYear--;
    }
    renderPestCalendar();
}

function renderPestCalendar() {
    const body = document.getElementById('pestCalendarBody');
    const monthLabel = document.getElementById('pestCalMonthLabel');
    if (!body) return;

    if (monthLabel) {
        monthLabel.innerText = `${state.pestCalYear}年 ${state.pestCalMonth + 1}月`;
    }

    body.innerHTML = '';
    const daysInMonth = new Date(state.pestCalYear, state.pestCalMonth + 1, 0).getDate();
    const firstDay = new Date(state.pestCalYear, state.pestCalMonth, 1).getDay();

    let html = '';
    
    // 1日の前の空白を埋める
    for (let i = 0; i < firstDay; i++) {
        html += `<div style="background:#f9f9f9; border:1px solid #eee;"></div>`;
    }

    const hId = state.currentHouseId;

    // 日付を生成する
    for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${state.pestCalYear}-${String(state.pestCalMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const sprays = (Reflect.get(state.pestData, dateStr) || {})[hId] || [];

        let sprayHtml = '';
        if (sprays.length > 0) {
            // ★修正箇所：「〇種」ではなく、農薬名をリスト表示する
            const pestNames = sprays.map(p => `<div style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; background:#ffebee; margin-bottom:2px; padding:2px; border-radius:3px;">${p}</div>`).join('');
            sprayHtml = `<div style="font-size:0.75em; color:#C62828; margin-top:4px; line-height:1.1;">${pestNames}</div>`;
        }

        const isToday = (dateStr === getTodayStr());
        const isSelected = (dateStr === state.pestDate);

        let bg = isSelected ? '#BBDEFB' : (isToday ? '#FFF9C4' : '#fff');
        let border = isSelected ? '2px solid #1976D2' : '1px solid #eee';

        html += `<div onclick="selectPestDate('${dateStr}')" style="background:${bg}; border:${border}; padding:5px; text-align:center; cursor:pointer; min-height:60px; display:flex; flex-direction:column; justify-content:flex-start;">
            <div style="font-weight:bold; font-size:0.9em; color:${isToday ? '#E65100' : '#333'}">${d}</div>
            ${sprayHtml}
        </div>`;
    }
    body.innerHTML = html;
}

function selectPestDate(dateStr) {
    state.pestDate = dateStr;
    updatePestView();
}
// ▼▼ ここから追加：日またぎ（バックグラウンド復帰）時の日付自動更新 ▼▼
let lastKnownToday = getTodayStr();

document.addEventListener('visibilitychange', () => {
    // 画面が再び表示された（アクティブになった）瞬間にチェック
    if (document.visibilityState === 'visible') {
        const actualToday = getTodayStr();
        
        // 端末の時計が「次の日」に進んでいた場合のみ実行
        if (lastKnownToday !== actualToday) {
            
            // もしユーザーが意図的に過去を見ていなければ、「新しい今日」にリセットする
            if (state.fertDate === lastKnownToday) state.fertDate = actualToday;
            if (state.pestDate === lastKnownToday) state.pestDate = actualToday;
            
            const planEl = document.getElementById('workPlanDate');
            if (planEl && planEl.value === lastKnownToday) planEl.value = actualToday;
            
            const logEl = document.getElementById('logViewDate');
            if (logEl && logEl.value === lastKnownToday) logEl.value = actualToday;

            lastKnownToday = actualToday; // 内部の「今日」を最新に更新

            // 画面を再描画して最新の日付を反映
            if (!isWorkMode) {
                switchFieldTab(state.currentTab);
            } else {
                updateWorkDateDisplays();
                if (typeof updateStaffByDate === 'function') updateStaffByDate();
                if (typeof loadWorkLogs === 'function') loadWorkLogs();
            }
            console.log("日を跨いだため、表示日付を最新に更新しました");
        }
    }
});
// ▲▲ ここまで追加 ▲▲

// ==========================================
// 【修正版】「追加」ボタンが押された時の処理
// ==========================================
function addNewPesticide() {
  const inputElement = document.getElementById('newPestName');
  if (!inputElement) return;

  const pesticideName = inputElement.value.trim();

  // 1. 空白チェック
  if (pesticideName === '') {
    alert('農薬名を入力してください。');
    return;
  }

  // 2. 現在の農薬リスト（state.pestList）を取得
  let currentList = state.pestList || [];

  // 3. 重複チェック
  if (currentList.includes(pesticideName)) {
    alert('「' + pesticideName + '」はすでに登録されています。');
    inputElement.value = '';
    return;
  }

  // 4. リストに追加
  currentList.push(pesticideName);
  state.pestList = currentList; // stateを更新

  // 5. Firebaseに保存（既存の関数を利用！）
  saveData();

  // 6. 画面を再描画（既存の関数を利用！）
  updatePestView();

  // 7. 入力欄を空に戻す
  inputElement.value = '';
}

// ⚠️ 注意：
// 先ほど追加した `loadCustomPesticides` や `createPesticideButton` は不要になったので消去してOKです。
// （既存の `updatePestView` 関数が、自動的にボタンを生成してくれます）