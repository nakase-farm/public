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

let destIndexCount = 0; 
let allShippingOrders = []; 
let currentFilteredOrders = []; 

// エラー回避：カレンダー絞り込み用の変数を初期化
let selectedFilterDate = null;

let customerMaster = JSON.parse(localStorage.getItem('nkShippingCustomers')) || [];
let currentEditGroupId = null;
let currentEditCreatedAt = null;

let productList = JSON.parse(localStorage.getItem('nkShippingProductsV2')) || [
    { name: '1kg箱', price: 1500 },
    { name: '2kg箱', price: 2800 },
    { name: '3kg箱', price: 4000 }
];

let shippingRates = JSON.parse(localStorage.getItem('nkShippingRates')) || {
    '北海道': 1500, '東北': 1000, '関東': 800, '東海': 800, '近畿': 800, '中国': 900, '九州': 1000, '沖縄': 1500,
    'size80Add': 200, 'coolAdd': 220
};

const prefRegions = {
    '北海道':'北海道', '青森県':'東北', '岩手県':'東北', '宮城県':'東北', '秋田県':'東北', '山形県':'東北', '福島県':'東北',
    '茨城県':'関東', '栃木県':'関東', '群馬県':'関東', '埼玉県':'関東', '千葉県':'関東', '東京都':'関東', '神奈川県':'関東',
    '新潟県':'関東', '長野県':'関東', '山梨県':'関東', 
    '富山県':'東海', '石川県':'東海', '福井県':'東海', '岐阜県':'東海', '静岡県':'東海', '愛知県':'東海', '三重県':'東海',
    '滋賀県':'近畿', '京都府':'近畿', '大阪府':'近畿', '兵庫県':'近畿', '奈良県':'近畿', '和歌山県':'近畿',
    '鳥取県':'中国', '島根県':'中国', '岡山県':'中国', '広島県':'中国', '山口県':'中国',
    '徳島県':'中国', '香川県':'中国', '愛媛県':'中国', '高知県':'中国', 
    '福岡県':'九州', '佐賀県':'九州', '長崎県':'九州', '熊本県':'九州', '大分県':'九州', '宮崎県':'九州', '鹿児島県':'九州', '沖縄県':'沖縄'
};

function normalizeSearchKana(str) {
    if(!str) return '';
    const kanaMap = {
        'ｶﾞ': 'ガ', 'ｷﾞ': 'ギ', 'ｸﾞ': 'グ', 'ｹﾞ': 'ゲ', 'ｺﾞ': 'ゴ', 'ｻﾞ': 'ザ', 'ｼﾞ': 'ジ', 'ｽﾞ': 'ズ', 'ｾﾞ': 'ゼ', 'ｿﾞ': 'ゾ',
        'ﾀﾞ': 'ダ', 'ﾁﾞ': 'ヂ', 'ﾂﾞ': 'ヅ', 'ﾃﾞ': 'デ', 'ﾄﾞ': 'ド', 'ﾊﾞ': 'バ', 'ﾋﾞ': 'ビ', 'ﾌﾞ': 'ブ', 'ﾍﾞ': 'ベ', 'ﾎﾞ': 'ボ',
        'ﾊﾟ': 'パ', 'ﾋﾟ': 'ピ', 'ﾌﾟ': 'プ', 'ﾍﾟ': 'ペ', 'ﾎﾟ': 'ポ', 'ｳﾞ': 'ヴ', 'ﾜﾞ': 'ヷ', 'ｦﾞ': 'ヺ',
        'ｱ': 'ア', 'ｲ': 'イ', 'ｳ': 'ウ', 'ｴ': 'エ', 'ｵ': 'オ', 'ｶ': 'カ', 'ｷ': 'キ', 'ｸ': 'ク', 'ｹ': 'ケ', 'ｺ': 'コ',
        'ｻ': 'サ', 'ｼ': 'シ', 'ｽ': 'ス', 'ｾ': 'セ', 'ｿ': 'ソ', 'ﾀ': 'タ', 'ﾁ': 'チ', 'ﾂ': 'ツ', 'ﾃ': 'テ', 'ﾄ': 'ト',
        'ﾅ': 'ナ', 'ﾆ': 'ニ', 'ﾇ': 'ヌ', 'ﾈ': 'ネ', 'ﾉ': 'ノ', 'ﾊ': 'ハ', 'ﾋ': 'ヒ', 'ﾌ': 'フ', 'ﾍ': 'ヘ', 'ﾎ': 'ホ',
        'ﾏ': 'マ', 'ﾐ': 'ミ', 'ﾑ': 'ム', 'ﾒ': 'メ', 'ﾓ': 'モ', 'ﾔ': 'ヤ', 'ﾕ': 'ユ', 'ﾖ': 'ヨ',
        'ﾗ': 'ラ', 'ﾘ': 'リ', 'ﾙ': 'ル', 'ﾚ': 'レ', 'ﾛ': 'ロ', 'ﾜ': 'ワ', 'ｦ': 'ヲ', 'ﾝ': 'ン',
        'ｧ': 'ァ', 'ｨ': 'ィ', 'ｩ': 'ゥ', 'ｪ': 'ェ', 'ｫ': 'ォ', 'ｯ': 'ッ', 'ｬ': 'ャ', 'ｭ': 'ュ', 'ｮ': 'ョ',
        'ｰ': 'ー', '･': '・', 'ﾞ': '゛', 'ﾟ': '゜'
    };
    let reg = new RegExp('(' + Object.keys(kanaMap).join('|') + ')', 'g');
    let fullWidth = str.replace(reg, match => kanaMap[match]);
    let katakana = fullWidth.replace(/[\u3041-\u3096]/g, match => String.fromCharCode(match.charCodeAt(0) + 0x60));
    return katakana.replace(/[ 　]/g, '');
}

function toKatakana(str) { return str.replace(/[\u3041-\u3096]/g, match => String.fromCharCode(match.charCodeAt(0) + 0x60)); }

function sanitizeToKatakana(inputEl) {
    let val = inputEl.value; 
    val = toKatakana(val); 
    val = val.replace(/[^ァ-ンヴー 　]/g, ''); 
    inputEl.value = val;
}

function bindAutoKana(nameId, kanaId) {
    const nameEl = document.getElementById(nameId);
    const kanaEl = document.getElementById(kanaId);
    if (!nameEl || !kanaEl) return;

    let baseKana = '';
    nameEl.addEventListener('compositionupdate', (e) => {
        const composingText = e.data;
        if (composingText && composingText.match(/^[ぁ-んー]*$/)) {
            kanaEl.value = toKatakana(baseKana + composingText).replace(/[^ァ-ンヴー 　]/g, '');
        }
    });
    nameEl.addEventListener('compositionend', () => { baseKana = kanaEl.value; });
    nameEl.addEventListener('input', (e) => {
        if (nameEl.value === '') { baseKana = ''; kanaEl.value = ''; }
    });
    kanaEl.addEventListener('blur', () => {
        kanaEl.value = toKatakana(kanaEl.value).replace(/[^ァ-ンヴー 　]/g, '');
        baseKana = kanaEl.value;
    });
}

/* ▼ Firebase Auth と初期化の処理を追加 ▼ */
const auth = firebase.auth();
let isAppInitialized = false;

auth.onAuthStateChanged(user => {
    if (user && user.email === 'admin@nakase.com') {
        document.getElementById('loginOverlay').style.display = 'none';
        if (!isAppInitialized) {
            initializeAppWithAuth(); // ログイン成功後にデータを読み込む
            isAppInitialized = true;
        }
    } else {
        document.getElementById('loginOverlay').style.display = 'flex';
        if (user) auth.signOut();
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
    }
}

// ▼ 既存の window.onload を以下のように書き換えます ▼
window.onload = function() {
    if(destIndexCount === 0) addDestination(); 
    bindAutoKana('orderer_name', 'orderer_kana');
    bindAutoKana('edit_cus_name', 'edit_cus_kana');
};

// ▼ ログイン成功後に呼ばれるデータ読み込み処理 ▼
function initializeAppWithAuth() {
    setupShippingListeners(); 
    
    if(db) {
        db.collection('system').doc('shipping_settings_v2').onSnapshot(doc => {
            if(doc.exists && doc.data().products) {
                productList = doc.data().products;
                localStorage.setItem('nkShippingProductsV2', JSON.stringify(productList));
            }
            if(doc.exists && doc.data().rates) {
                shippingRates = doc.data().rates;
                localStorage.setItem('nkShippingRates', JSON.stringify(shippingRates));
            }
        });
        
        db.collection('shipping_customers').onSnapshot(snapshot => {
            let loaded = [];
            snapshot.forEach(doc => { loaded.push(doc.data()); });
            customerMaster = loaded;
            localStorage.setItem('nkShippingCustomers', JSON.stringify(customerMaster));
            
            const countEl = document.getElementById('customerCountDisplay');
            if (countEl) countEl.innerText = `顧客登録数: ${customerMaster.length} 件`;
        });
    }
}

function switchTab(tab) {
    document.querySelectorAll('.main-nav button').forEach(b => b.classList.remove('active'));
    document.getElementById('viewEntry').classList.add('hidden');
    document.getElementById('viewList').classList.add('hidden');
    document.getElementById('viewProduct').classList.add('hidden');
    document.getElementById('viewShipping').classList.add('hidden');
    
    if(tab === 'entry') { 
        document.getElementById('tabEntry').classList.add('active'); 
        document.getElementById('viewEntry').classList.remove('hidden'); 
        if (!currentEditGroupId) {
            document.getElementById('entryFormStep').classList.add('hidden');
            document.getElementById('entrySearchStep').classList.remove('hidden');
        }
    }
    if(tab === 'list') { document.getElementById('tabList').classList.add('active'); document.getElementById('viewList').classList.remove('hidden'); renderOrderList(); }
    if(tab === 'product') { document.getElementById('tabProduct').classList.add('active'); document.getElementById('viewProduct').classList.remove('hidden'); renderProductSettingsList(); }
    if(tab === 'shipping') { document.getElementById('tabShipping').classList.add('active'); document.getElementById('viewShipping').classList.remove('hidden'); openShippingSettingsView(); }
}

function addTenkey(numStr) { const input = document.getElementById('searchTelInput'); input.value = input.value + numStr; }
function clearTenkey() { document.getElementById('searchTelInput').value = ''; }
function backspaceTenkey() { const input = document.getElementById('searchTelInput'); input.value = input.value.slice(0, -1); }
function clearSearchKana() { document.getElementById('searchKanaInput').value = ''; }

function executeTelSearch() {
    const rawTel = document.getElementById('searchTelInput').value;
    const query = rawTel.replace(/[^\d]/g, '');
    if(!query) { alert("電話番号を入力してください。"); return; }
    const matched = customerMaster.filter(c => c.tel && c.tel.replace(/[^\d]/g, '') === query);
    handleSearchResult(matched);
}

function executeKanaSearch() {
    const query = document.getElementById('searchKanaInput').value.replace(/[　\s]+/g, '');
    if(!query) { alert("フリガナを入力してください。"); return; }
    const kanaQuery = normalizeSearchKana(query);
    const matched = customerMaster.filter(c => c.kana && normalizeSearchKana(c.kana).startsWith(kanaQuery));
    handleSearchResult(matched);
}

function handleSearchResult(matched) {
    if(matched.length === 0) {
        alert("該当する顧客が見つかりません。「➕ 新規登録して作成」から進んでください。");
    } else if(matched.length === 1) {
        openCustomerEditModal(matched[0]);
    } else {
        openCustomerSelectModal(matched);
    }
}

function openCustomerEditModal(customer) {
    document.getElementById('customerEditTitle').innerHTML = `👤 顧客情報の確認・修正 <span style="font-size:0.6em; color:#888;">(※必要に応じて修正してください)</span>`;
    document.getElementById('edit_cus_name').value = customer.name || '';
    document.getElementById('edit_cus_kana').value = customer.kana || '';
    document.getElementById('edit_cus_tel').value = customer.tel || '';
    document.getElementById('edit_cus_zip').value = customer.zip || '';
    document.getElementById('edit_cus_addr').value = customer.addr || '';

    const telNum = (customer.tel || '').replace(/[^\d]/g, '');
    const kanaNorm = normalizeSearchKana(customer.kana || '');
    lastCheckedValues['edit_cus'] = telNum + "_" + kanaNorm;

    document.getElementById('customerEditModal').style.display = 'flex';
}

function openNewCustomerModal() {
    document.getElementById('customerEditTitle').innerHTML = `➕ 新規顧客として入力`;
    document.getElementById('edit_cus_name').value = '';
    document.getElementById('edit_cus_kana').value = ''; 
    document.getElementById('edit_cus_tel').value = document.getElementById('searchTelInput').value || ''; 
    document.getElementById('edit_cus_zip').value = '';
    document.getElementById('edit_cus_addr').value = '';

    lastCheckedValues['edit_cus'] = "_"; 
    document.getElementById('customerEditModal').style.display = 'flex';
}

function closeCustomerEditModal() { document.getElementById('customerEditModal').style.display = 'none'; }

function confirmCustomerEdit() {
    const cName = document.getElementById('edit_cus_name').value.trim();
    if(!cName) { alert("氏名は必ず入力してください。"); return; }

    const customerData = {
        name: cName,
        kana: document.getElementById('edit_cus_kana').value.trim(),
        tel: document.getElementById('edit_cus_tel').value.trim(),
        zip: document.getElementById('edit_cus_zip').value.trim(),
        addr: document.getElementById('edit_cus_addr').value.trim(),
    };

    updateCustomerMaster(customerData);
    openEntryWithCustomer(customerData);
    closeCustomerEditModal();
}

function openCustomerSelectModal(matchedList) {
    const body = document.getElementById('customerSelectBody');
    body.innerHTML = '';
    matchedList.forEach(c => {
        const div = document.createElement('div');
        div.className = 'clickable-row';
        div.style.padding = '15px'; div.style.borderBottom = '1px solid #ccc'; div.style.background = '#fff'; div.style.marginBottom = '5px'; div.style.borderRadius = '6px'; div.style.display = 'flex'; div.style.justifyContent = 'space-between'; div.style.alignItems = 'center';
        div.innerHTML = `
            <div>
                <div style="font-weight:bold; color:#d32f2f; font-size:1.2em;">${c.name} <span style="color:#666; font-size:0.8em;">${c.kana || ''}</span></div>
                <div style="font-size:1em; color:#333; margin-top:4px;">☎ ${c.tel || '-'}</div>
                <div style="font-size:0.9em; color:#555; margin-top:4px;">${c.zip ? '〒'+c.zip : ''} ${c.addr || '-'}</div>
            </div>
            <button class="btn-submit" style="padding:10px 20px; font-size:1em; border-radius:8px;">選択</button>
        `;
        div.onclick = () => { closeCustomerSelectModal(); openCustomerEditModal(c); };
        body.appendChild(div);
    });
    document.getElementById('customerSelectModal').style.display = 'flex';
}

function closeCustomerSelectModal() { document.getElementById('customerSelectModal').style.display = 'none'; }


// =======================
// ★ 履歴ボタンと履歴ポップアップ機能
// =======================
function checkOrdererHistoryStatus() {
    const ordererTelRaw = document.getElementById('orderer_tel').value;
    const ordererTel = ordererTelRaw.replace(/[^\d]/g, '');
    const btn = document.getElementById('btnOrdererHistory');
    
    if (ordererTel.length < 10) {
        btn.style.display = 'none';
        return;
    }

    const pastOrders = allShippingOrders.filter(o => o.orderer && o.orderer.tel && o.orderer.tel.replace(/[^\d]/g, '') === ordererTel);
    if (pastOrders.length > 0) { btn.style.display = 'block'; } else { btn.style.display = 'none'; }
}

function openOrdererHistoryModal() {
    const tbody = document.getElementById('ordererHistoryModalBody');
    const ordererTelRaw = document.getElementById('orderer_tel').value;
    const ordererTel = ordererTelRaw.replace(/[^\d]/g, '');
    
    const pastOrders = allShippingOrders.filter(o => o.orderer && o.orderer.tel && o.orderer.tel.replace(/[^\d]/g, '') === ordererTel);
    
    const groups = {};
    const orderedKeys = [];
    pastOrders.forEach(o => {
        if(!groups[o.orderGroupId]) {
            groups[o.orderGroupId] = [];
            orderedKeys.push(o.orderGroupId);
        }
        groups[o.orderGroupId].push(o);
    });

    tbody.innerHTML = '';
    
    orderedKeys.slice(0, 30).forEach(gid => {
        const orders = groups[gid];
        const firstO = orders[0];
        
        const createdDate = firstO.createdAt ? new Date(firstO.createdAt.toDate()) : new Date();
        const dateStr = `${createdDate.getMonth()+1}/${createdDate.getDate()}`;
        const recNames = orders.map(o => o.recipient.name).join('、 ');
        const products = Array.from(new Set(orders.map(o => o.product).filter(Boolean))).join(' / ') || '-';
        const groupTotal = orders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
        const totalStr = `¥${groupTotal.toLocaleString()}`;

        const tr = document.createElement('tr');
        tr.className = 'history-row';
        
        tr.innerHTML = `
            <td style="color:#555; font-size:1.2em; font-weight:bold;">${dateStr}</td>
            <td style="color:#1976D2; font-weight:bold;">${recNames} 宛 <small style="color:#888;">(${orders.length}件)</small></td>
            <td style="color:#555;">${products}</td>
            <td style="text-align:right; font-weight:bold; color:#d32f2f;">${totalStr}</td>
        `;

        let lastTap = 0;
        tr.addEventListener('touchend', (e) => {
            const currentTime = new Date().getTime();
            const tapLength = currentTime - lastTap;
            if (tapLength < 500 && tapLength > 0) {
                openHistoryActionModal(gid);
                e.preventDefault();
            }
            lastTap = currentTime;
        });
        
        tr.ondblclick = () => openHistoryActionModal(gid);
        tbody.appendChild(tr);
    });
    
    document.getElementById('ordererHistoryModal').style.display = 'flex';
}

function closeOrdererHistoryModal() {
    document.getElementById('ordererHistoryModal').style.display = 'none';
}

let pendingHistoryGroupId = null;
function openHistoryActionModal(gid) {
    pendingHistoryGroupId = gid;
    document.getElementById('historyActionModal').style.display = 'flex';
}
function closeHistoryActionModal() {
    document.getElementById('historyActionModal').style.display = 'none';
    pendingHistoryGroupId = null;
}

function executeHistoryAction(actionType) {
    if(!pendingHistoryGroupId) return;
    
    if(actionType === 'create') {
        duplicateOrderGroup(pendingHistoryGroupId);
    } else if(actionType === 'edit') {
        editOrderGroup(pendingHistoryGroupId);
    }
    
    closeHistoryActionModal();
    closeOrdererHistoryModal(); 
}

let lastCheckedValues = {}; 
let pendingSuggestPrefix = null;
let pendingSuggestCustomer = null;

function getFieldIds(prefix) {
    if (prefix.startsWith('rec_') || prefix.startsWith('sender_')) {
        const parts = prefix.split('_');
        const type = parts[0];
        const idx = parts[1];
        return { telId: `${type}_tel_${idx}`, kanaId: `${type}_kana_${idx}`, nameId: `${type}_name_${idx}`, zipId: `${type}_zip_${idx}`, addrId: `${type}_addr_${idx}` };
    } else {
        return { telId: `${prefix}_tel`, kanaId: `${prefix}_kana`, nameId: `${prefix}_name`, zipId: `${prefix}_zip`, addrId: `${prefix}_addr` };
    }
}

function checkMasterMatch(prefix) {
    if (currentEditGroupId && prefix === 'orderer') return;

    const ids = getFieldIds(prefix);
    const telEl = document.getElementById(ids.telId);
    const kanaEl = document.getElementById(ids.kanaId);

    if (!telEl || !kanaEl) return; 

    const telRaw = telEl.value;
    const kanaRaw = kanaEl.value;
    const telNum = telRaw.replace(/[^\d]/g, '');
    const kanaNorm = normalizeSearchKana(kanaRaw);

    if (telNum.length < 10 && kanaNorm.length < 2) return;

    const currentKey = telNum + "_" + kanaNorm;
    if (lastCheckedValues[prefix] === currentKey) return;
    
    lastCheckedValues[prefix] = currentKey;

    let matched = [];
    customerMaster.forEach(c => {
        const cTel = (c.tel || '').replace(/[^\d]/g, '');
        const cKana = normalizeSearchKana(c.kana || '');

        let isMatch = false;
        if (telNum.length >= 10 && cTel === telNum) isMatch = true;
        if (kanaNorm.length >= 2 && cKana.startsWith(kanaNorm)) isMatch = true;
        
        if (isMatch) matched.push(c);
    });

    if (matched.length === 0) return;

    const uniqueMap = new Map();
    matched.forEach(c => uniqueMap.set(c.name + '_' + c.tel, c));
    const uniqueMatched = Array.from(uniqueMap.values());

    pendingSuggestPrefix = prefix;

    if (uniqueMatched.length === 1) {
        pendingSuggestCustomer = uniqueMatched[0];
        document.getElementById('formSuggestInfo').innerHTML = 
            `<span style="font-weight:bold; color:#1565C0; font-size:1.2em;">${pendingSuggestCustomer.name}</span> 様 <span style="color:#666; font-size:0.9em;">(${pendingSuggestCustomer.kana || ''})</span><br>
             <span style="display:inline-block; margin-top:8px;">☎ ${pendingSuggestCustomer.tel || '-'}</span><br>
             <span style="display:inline-block; margin-top:4px;">〒${pendingSuggestCustomer.zip ? pendingSuggestCustomer.zip.slice(0,3)+'-'+pendingSuggestCustomer.zip.slice(3) : '-'}</span><br>
             <span style="display:inline-block; margin-top:4px;">${pendingSuggestCustomer.addr || '-'}</span>`;
             
        document.getElementById('formSuggestModal').style.display = 'flex';
    } else {
        const body = document.getElementById('suggestMultiBody');
        if(!body) return;
        body.innerHTML = '';
        uniqueMatched.forEach(c => {
            const div = document.createElement('div');
            div.className = 'clickable-row'; div.style.padding = '15px'; div.style.borderBottom = '1px solid #ccc'; div.style.background = '#fff'; div.style.marginBottom = '5px'; div.style.borderRadius = '6px'; div.style.display = 'flex'; div.style.justifyContent = 'space-between'; div.style.alignItems = 'center';
            div.innerHTML = `
                <div>
                    <div style="font-weight:bold; color:#1565C0; font-size:1.2em;">${c.name} <span style="color:#666; font-size:0.8em;">${c.kana || ''}</span></div>
                    <div style="font-size:1em; color:#333; margin-top:4px;">☎ ${c.tel || '-'}</div>
                    <div style="font-size:0.9em; color:#555; margin-top:4px;">${c.zip ? '〒'+c.zip : ''} ${c.addr || '-'}</div>
                </div>
                <button class="btn-submit" style="padding:10px 20px; font-size:1em; border-radius:8px;">選択</button>
            `;
            div.onclick = () => {
                pendingSuggestCustomer = c;
                applySuggestSingle();
                closeSuggestMulti();
            };
            body.appendChild(div);
        });
        document.getElementById('suggestMultiModal').style.display = 'flex';
    }
}

function applySuggestSingle() {
    if(pendingSuggestCustomer && pendingSuggestPrefix) {
        const p = pendingSuggestPrefix;
        const c = pendingSuggestCustomer;
        const ids = getFieldIds(p);

        document.getElementById(ids.nameId).value = c.name || '';
        document.getElementById(ids.kanaId).value = c.kana || '';
        document.getElementById(ids.telId).value = c.tel || '';
        document.getElementById(ids.zipId).value = c.zip || '';
        document.getElementById(ids.addrId).value = c.addr || '';

        const telNum = (c.tel || '').replace(/[^\d]/g, '');
        const kanaNorm = normalizeSearchKana(c.kana || '');
        lastCheckedValues[p] = telNum + "_" + kanaNorm;

        if (document.getElementById(ids.kanaId)) {
            document.getElementById(ids.kanaId).dispatchEvent(new Event('blur'));
        }
        
        if (p === 'orderer') {
            checkOrdererHistoryStatus(); 
        } else if(p.startsWith('rec') || p.startsWith('sender')) {
            const idx = p.split('_')[1];
            if(idx) updateShippingHint(idx);
        }
    }
    closeFormSuggest();
}

function closeFormSuggest() { document.getElementById('formSuggestModal').style.display = 'none'; }
function closeSuggestMulti() { document.getElementById('suggestMultiModal').style.display = 'none'; }

function openEntryWithCustomer(c) {
    clearForm(); currentEditGroupId = null;
    document.getElementById('btnSubmitForm').innerText = "決定する";
    document.getElementById('btnBackForm').setAttribute('onclick', 'backToSearch()'); document.getElementById('btnBackForm').innerText = "◀ 検索画面に戻る";

    document.getElementById('orderer_name').value = c.name || ''; document.getElementById('orderer_kana').value = c.kana || '';
    document.getElementById('orderer_tel').value = c.tel || ''; document.getElementById('orderer_zip').value = c.zip || ''; document.getElementById('orderer_addr').value = c.addr || '';

    const telNum = (c.tel || '').replace(/[^\d]/g, ''); const kanaNorm = normalizeSearchKana(c.kana || '');
    lastCheckedValues['orderer'] = telNum + "_" + kanaNorm;

    if (document.getElementById('orderer_kana')) { document.getElementById('orderer_kana').dispatchEvent(new Event('blur')); }

    copyFromOrderer('rec', 1); copyFromOrderer('sender', 1);

    document.getElementById('entrySearchStep').classList.add('hidden'); document.getElementById('entryFormStep').classList.remove('hidden'); 
    window.scrollTo({ top: 0, behavior: 'smooth' });
    checkOrdererHistoryStatus();
}

function backToSearch() {
    document.getElementById('entryFormStep').classList.add('hidden'); document.getElementById('entrySearchStep').classList.remove('hidden');
    clearTenkey(); document.getElementById('searchKanaInput').value = '';
}

function backToList() {
    currentEditGroupId = null;
    document.getElementById('entryFormStep').classList.add('hidden'); document.getElementById('entrySearchStep').classList.remove('hidden');
    switchTab('list');
}

function duplicateOrderGroup(groupId) {
    const orders = allShippingOrders.filter(o => o.orderGroupId === groupId);
    if(orders.length === 0) return;
    
    clearForm(); currentEditGroupId = null; 
    
    const firstO = orders[0];
    
    document.getElementById('orderer_name').value = firstO.orderer.name || ''; document.getElementById('orderer_kana').value = firstO.orderer.kana || ''; 
    document.getElementById('orderer_tel').value = firstO.orderer.tel || ''; document.getElementById('orderer_zip').value = firstO.orderer.zip || ''; document.getElementById('orderer_addr').value = firstO.orderer.addr || '';
    
    while(destIndexCount < orders.length) addDestination();

    orders.forEach((o, i) => {
        const idx = i + 1;
        document.getElementById(`rec_name_${idx}`).value = o.recipient.name || ''; document.getElementById(`rec_kana_${idx}`).value = o.recipient.kana || ''; document.getElementById(`rec_tel_${idx}`).value = o.recipient.tel || ''; document.getElementById(`rec_zip_${idx}`).value = o.recipient.zip || ''; document.getElementById(`rec_addr_${idx}`).value = o.recipient.addr || '';
        document.getElementById(`sender_name_${idx}`).value = o.sender.name || ''; document.getElementById(`sender_kana_${idx}`).value = o.sender.kana || ''; document.getElementById(`sender_tel_${idx}`).value = o.sender.tel || ''; document.getElementById(`sender_zip_${idx}`).value = o.sender.zip || ''; document.getElementById(`sender_addr_${idx}`).value = o.sender.addr || '';
        document.getElementById(`product_raw_${idx}`).value = o.product || ''; document.getElementById(`item_total_${idx}`).value = o.item_total || 0; document.getElementById(`shipping_fee_${idx}`).value = o.shipping_fee || '';
        if(document.getElementById(`cod_fee_${idx}`)) document.getElementById(`cod_fee_${idx}`).value = o.cod_fee || '';
        updateDisplayFromRaw(idx);

        const dateInput = document.getElementById(`ship_date_${idx}`);
        if(dateInput) { dateInput.value = ''; dateInput.type = 'text'; dateInput.classList.add('date-input-placeholder'); }
        document.getElementById(`ship_time_${idx}`).value = '指定なし'; document.getElementById(`remarks_${idx}`).value = o.remarks || '';
        // ▼ これに置き換えます
       
        updateShippingHint(idx);
    });
    
    document.getElementById('btnSubmitForm').innerText = "決定する";
    checkOrdererHistoryStatus();
}

// ▼ここから置き換え▼
function editOrderGroup(groupId) {
    const orders = allShippingOrders.filter(o => o.orderGroupId === groupId);
    if(orders.length === 0) return;
    clearForm(); currentEditGroupId = groupId;
    const firstO = orders[0]; currentEditCreatedAt = firstO.createdAt;
    
    document.getElementById('orderer_name').value = firstO.orderer.name || ''; document.getElementById('orderer_kana').value = firstO.orderer.kana || ''; 
    document.getElementById('orderer_tel').value = firstO.orderer.tel || ''; document.getElementById('orderer_zip').value = firstO.orderer.zip || ''; document.getElementById('orderer_addr').value = firstO.orderer.addr || '';
    
    while(destIndexCount < orders.length) addDestination();

    // ★ ループの前に、支払いボタンを復元
    setPaymentMethod(firstO.payment_method || '振込');

    orders.forEach((o, i) => {
        const idx = i + 1;
        document.getElementById(`rec_name_${idx}`).value = o.recipient.name || ''; document.getElementById(`rec_kana_${idx}`).value = o.recipient.kana || ''; document.getElementById(`rec_tel_${idx}`).value = o.recipient.tel || ''; document.getElementById(`rec_zip_${idx}`).value = o.recipient.zip || ''; document.getElementById(`rec_addr_${idx}`).value = o.recipient.addr || '';
        document.getElementById(`sender_name_${idx}`).value = o.sender.name || ''; document.getElementById(`sender_kana_${idx}`).value = o.sender.kana || ''; document.getElementById(`sender_tel_${idx}`).value = o.sender.tel || ''; document.getElementById(`sender_zip_${idx}`).value = o.sender.zip || ''; document.getElementById(`sender_addr_${idx}`).value = o.sender.addr || '';
        
        document.getElementById(`product_raw_${idx}`).value = o.product || ''; document.getElementById(`item_total_${idx}`).value = o.item_total || 0; document.getElementById(`shipping_fee_${idx}`).value = o.shipping_fee || '';
        if(document.getElementById(`cod_fee_${idx}`)) document.getElementById(`cod_fee_${idx}`).value = o.cod_fee || '';
        updateDisplayFromRaw(idx);

        document.getElementById(`ship_time_${idx}`).value = o.ship_time || '指定なし'; document.getElementById(`remarks_${idx}`).value = o.remarks || '';
        
        const dateInput = document.getElementById(`ship_date_${idx}`);
        if(dateInput) {
            if(o.ship_date) { dateInput.type = 'date'; dateInput.value = o.ship_date; dateInput.classList.remove('date-input-placeholder'); } 
            else { dateInput.type = 'text'; dateInput.value = ''; dateInput.classList.add('date-input-placeholder'); }
        }
        
        updateShippingHint(idx);
    });
    
    document.getElementById('btnSubmitForm').innerText = "修正する";
    document.getElementById('btnBackForm').setAttribute('onclick', 'backToList()'); document.getElementById('btnBackForm').innerText = "◀ リストに戻る";
    
    const delBtn = document.getElementById('btnDeleteOrder');
    if(delBtn) delBtn.style.display = 'inline-block';
    
    document.getElementById('viewList').classList.add('hidden'); document.getElementById('viewEntry').classList.remove('hidden');
    document.getElementById('entrySearchStep').classList.add('hidden'); document.getElementById('entryFormStep').classList.remove('hidden'); 
    window.scrollTo({ top: 0, behavior: 'smooth' });
    checkOrdererHistoryStatus();
}
// ▲ここまで置き換え▲
function copyFromOrderer(targetPrefix, idx) {
    document.getElementById(`${targetPrefix}_name_${idx}`).value = document.getElementById('orderer_name').value;
    document.getElementById(`${targetPrefix}_kana_${idx}`).value = document.getElementById('orderer_kana').value;
    document.getElementById(`${targetPrefix}_tel_${idx}`).value = document.getElementById('orderer_tel').value;
    document.getElementById(`${targetPrefix}_zip_${idx}`).value = document.getElementById('orderer_zip').value;
    document.getElementById(`${targetPrefix}_addr_${idx}`).value = document.getElementById('orderer_addr').value;
    if(targetPrefix === 'rec') updateShippingHint(idx);
}

function openDestHistoryModal(targetPrefix, idx) {
    const oTel = document.getElementById('orderer_tel').value.replace(/[^\d]/g, '');
    if(!oTel) { alert("先に「注文主」の電話番号を入力してください。\nその方の過去の履歴を表示します。"); return; }

    const pastOrders = allShippingOrders.filter(o => o.orderer.tel && o.orderer.tel.replace(/[^\d]/g, '') === oTel);
    if(pastOrders.length === 0) { alert("この注文主様の過去の履歴は見つかりませんでした。"); return; }

    const uniqueMap = {};
    pastOrders.forEach(o => {
        const targetData = targetPrefix === 'rec' ? o.recipient : o.sender;
        if(targetData && targetData.name) {
            const key = `${targetData.name}_${targetData.tel}_${targetData.addr}`;
            if(!uniqueMap[key]) { uniqueMap[key] = targetData; }
        }
    });

    const uniqueList = Object.values(uniqueMap);
    const body = document.getElementById('destHistoryBody');
    body.innerHTML = '';
    
    if(uniqueList.length === 0) {
        body.innerHTML = '<div style="text-align:center; padding:20px; color:#888;">履歴がありません</div>';
    } else {
        uniqueList.forEach(d => {
            const div = document.createElement('div');
            div.style.padding = '12px'; div.style.borderBottom = '1px solid #eee'; div.style.background = '#fff'; div.style.cursor = 'pointer'; div.style.marginBottom = '5px'; div.style.borderRadius = '6px';
            div.innerHTML = `<div style="font-weight:bold; color:#1976D2; font-size:1.1em;">${d.name} <small style="color:#888;">${d.tel || ''}</small></div><div style="font-size:0.9em; color:#555; margin-top:4px;">${d.zip ? '〒'+d.zip : ''} ${d.addr || ''}</div>`;
            div.onclick = () => { applyDestHistory(targetPrefix, idx, d); };
            body.appendChild(div);
        });
    }
    document.getElementById('destHistoryModal').style.display = 'flex';
}

function applyDestHistory(targetPrefix, idx, d) {
    document.getElementById(`${targetPrefix}_name_${idx}`).value = d.name || '';
    document.getElementById(`${targetPrefix}_kana_${idx}`).value = d.kana || '';
    document.getElementById(`${targetPrefix}_tel_${idx}`).value = d.tel || '';
    document.getElementById(`${targetPrefix}_zip_${idx}`).value = d.zip || '';
    document.getElementById(`${targetPrefix}_addr_${idx}`).value = d.addr || '';
    if(targetPrefix === 'rec') updateShippingHint(idx);
    closeDestHistoryModal();
}

function closeDestHistoryModal() { document.getElementById('destHistoryModal').style.display = 'none'; }

function renderProductSettingsList() {
    const ul = document.getElementById('productSettingsList'); ul.innerHTML = '';
    productList.forEach((p, idx) => {
        const li = document.createElement('li');
        li.style.display = 'flex'; li.style.justifyContent = 'space-between'; li.style.alignItems = 'center'; li.style.padding = '10px'; li.style.borderBottom = '1px solid #eee';
        li.innerHTML = `<span style="font-weight:bold; font-size:1.1em;">${p.name} <small style="color:#1565C0;">(¥${p.price.toLocaleString()})</small></span><button style="background:#fff; border:1px solid #f44336; color:#f44336; padding:6px 12px; border-radius:4px; font-weight:bold; cursor:pointer;" onclick="deleteProductMaster(${idx})">削除</button>`;
        ul.appendChild(li);
    });
}
function addProductMaster() {
    const name = document.getElementById('newProductName').value.trim();
    const price = parseInt(document.getElementById('newProductPrice').value) || 0;
    if(name && !productList.find(p => p.name === name)) {
        productList.push({ name: name, price: price }); saveProductMaster();
        document.getElementById('newProductName').value = ''; document.getElementById('newProductPrice').value = '';
        renderProductSettingsList();
    }
}
function deleteProductMaster(idx) { if(confirm('この商品をリストから削除しますか？')) { productList.splice(idx, 1); saveProductMaster(); renderProductSettingsList(); } }
function saveProductMaster() {
    localStorage.setItem('nkShippingProductsV2', JSON.stringify(productList));
    if(db) db.collection('system').doc('shipping_settings_v2').set({ products: productList }, { merge: true });
}

let currentProductDestIdx = null; let tempProducts = {}; 

function openProductModal(idx) {
    currentProductDestIdx = idx; tempProducts = {}; 
    const currentRaw = document.getElementById(`product_raw_${idx}`).value;
    if(currentRaw) {
        const parts = currentRaw.split('、');
        parts.forEach(p => { const match = p.match(/(.+)×(\d+)/); if(match && productList.find(x => x.name === match[1])) tempProducts[match[1]] = parseInt(match[2]); });
    }
    renderProductModalGrid(); document.getElementById('productModal').style.display = 'flex';
}

function renderProductModalGrid() {
    const body = document.getElementById('productModalBody'); body.innerHTML = '';
    productList.forEach(p => {
        let cnt = tempProducts[p.name] || 0;
        const row = document.createElement('div'); row.className = 'prod-modal-item';
        row.innerHTML = `<div class="prod-modal-name">${p.name} <br><small style="color:#888;">¥${p.price.toLocaleString()}</small></div><div class="prod-modal-controls"><button class="prod-btn" onclick="changeTempProduct('${p.name}', -1)">-</button><div class="prod-count" id="temp_count_${p.name}">${cnt}</div><button class="prod-btn plus" onclick="changeTempProduct('${p.name}', 1)">+</button></div>`;
        body.appendChild(row);
    });
}
function changeTempProduct(key, diff) {
    if(!tempProducts[key]) tempProducts[key] = 0;
    tempProducts[key] += diff; if(tempProducts[key] < 0) tempProducts[key] = 0;
    document.getElementById(`temp_count_${key}`).innerText = tempProducts[key];
}

function confirmProductModal() {
    let textArr = []; let totalAmount = 0;
    for(let [key, count] of Object.entries(tempProducts)) {
        if(count > 0) {
            textArr.push(`${key}×${count}`);
            const prod = productList.find(p => p.name === key);
            if(prod) totalAmount += prod.price * count;
        }
    }
    document.getElementById(`product_raw_${currentProductDestIdx}`).value = textArr.join('、');
    document.getElementById(`item_total_${currentProductDestIdx}`).value = totalAmount;
    updateDisplayFromRaw(currentProductDestIdx); closeProductModal();
}
function closeProductModal() { document.getElementById('productModal').style.display = 'none'; currentProductDestIdx = null; }

function clearProduct(idx) {
    document.getElementById(`product_raw_${idx}`).value = ''; document.getElementById(`item_total_${idx}`).value = 0; updateDisplayFromRaw(idx);
}

function updateDisplayFromRaw(idx) {
    const rawStr = document.getElementById(`product_raw_${idx}`).value;
    const displayEl = document.getElementById(`product_display_${idx}`);
    if(rawStr) { displayEl.innerText = rawStr; displayEl.style.color = '#333'; } else { displayEl.innerText = '未選択'; displayEl.style.color = '#d32f2f'; }
    const itemTotal = parseInt(document.getElementById(`item_total_${idx}`).value) || 0;
    document.getElementById(`item_total_display_${idx}`).innerText = itemTotal.toLocaleString();
    calcTotal(idx);
}

function openShippingSettingsView() {
    document.getElementById('rate_Hokkaido').value = shippingRates['北海道']; document.getElementById('rate_Tohoku').value = shippingRates['東北'];
    document.getElementById('rate_Kanto').value = shippingRates['関東']; document.getElementById('rate_Tokai').value = shippingRates['東海'];
    document.getElementById('rate_Kinki').value = shippingRates['近畿']; document.getElementById('rate_Chugoku').value = shippingRates['中国'];
    document.getElementById('rate_Kyushu').value = shippingRates['九州']; document.getElementById('rate_Okinawa').value = shippingRates['沖縄'];
    document.getElementById('rate_size80').value = shippingRates['size80Add']; document.getElementById('rate_cool').value = shippingRates['coolAdd'];
}

function saveShippingRates() {
    shippingRates['北海道'] = parseInt(document.getElementById('rate_Hokkaido').value) || 0; shippingRates['東北'] = parseInt(document.getElementById('rate_Tohoku').value) || 0;
    shippingRates['関東'] = parseInt(document.getElementById('rate_Kanto').value) || 0; shippingRates['東海'] = parseInt(document.getElementById('rate_Tokai').value) || 0;
    shippingRates['近畿'] = parseInt(document.getElementById('rate_Kinki').value) || 0; shippingRates['中国'] = parseInt(document.getElementById('rate_Chugoku').value) || 0;
    shippingRates['九州'] = parseInt(document.getElementById('rate_Kyushu').value) || 0; shippingRates['沖縄'] = parseInt(document.getElementById('rate_Okinawa').value) || 0;
    shippingRates['size80Add'] = parseInt(document.getElementById('rate_size80').value) || 0; shippingRates['coolAdd'] = parseInt(document.getElementById('rate_cool').value) || 0;
    localStorage.setItem('nkShippingRates', JSON.stringify(shippingRates));
    if(db) db.collection('system').doc('shipping_settings_v2').set({ rates: shippingRates }, { merge: true });
    alert('運賃表を保存しました！');
}

function updateShippingHint(idx) {
    const addr = document.getElementById(`rec_addr_${idx}`).value;
    let pref = '';
    for(let p in prefRegions) { if(addr.startsWith(p)) { pref = p; break; } }
    const rateEl = document.getElementById(`rate_hint_${idx}`); const estEl = document.getElementById(`delivery_est_${idx}`);
    
    if(pref) {
        const region = prefRegions[pref]; const base = shippingRates[region] || 0; const s80 = base + shippingRates.size80Add;
        if (rateEl) rateEl.innerHTML = `(60:¥${base} / 80:¥${s80})`;
        if (estEl) {
            let deliveryEst = "翌日 午後";
            if(['関東', '東海', '近畿', '北陸'].includes(region)) { deliveryEst = "翌日 午前中"; } 
            else if (region === '北海道' || region === '沖縄') { deliveryEst = "翌々日 (2日後)"; } 
            else if (region === '九州') { deliveryEst = "翌日夕方 〜 翌々日"; } 
            else if (region === '東北' || region === '中国' || region === '四国') { deliveryEst = "翌日 午後"; }
            estEl.innerHTML = `🚚目安: ${deliveryEst}`;
        }
    } else {
        if (rateEl) rateEl.innerHTML = ''; if (estEl) estEl.innerHTML = '';
    }
}

function calcTotal(idx) {
    const itemTotal = parseInt(document.getElementById(`item_total_${idx}`).value) || 0;
    const shipFee = parseInt(document.getElementById(`shipping_fee_${idx}`).value) || 0;
    const codFee = parseInt(document.getElementById(`cod_fee_${idx}`).value) || 0; 
    const total = itemTotal + shipFee + codFee;
    document.getElementById(`total_amount_display_${idx}`).innerText = total.toLocaleString();
    updateGrandTotal();
}

// ▼ここから置き換え▼
// ▼ここから置き換え▼
function updateGrandTotal() {
    let grandTotal = 0;
    let breakdownHtml = ""; // 明細用のHTMLを組み立てる箱を用意

    for(let i=1; i<=destIndexCount; i++) {
        if(document.getElementById(`destBlock_${i}`)) {
            const slipTotal = parseInt(document.getElementById(`total_amount_display_${i}`).innerText.replace(/,/g, '')) || 0;
            grandTotal += slipTotal;
            
            // 伝票の金額が0円以上の時だけ、明細の行を追加する
            if(slipTotal > 0) {
                breakdownHtml += `<div style="display:flex; justify-content:space-between; border-bottom:1px dashed #ccc; padding:4px 0;">
                    <span>伝票 ${i}</span>
                    <span style="font-weight:bold;">¥${slipTotal.toLocaleString()}</span>
                </div>`;
            }
        }
    }
    
    // 合計金額の表示を更新
    const displayEl = document.getElementById('orderGrandTotalDisplay');
    if(displayEl) displayEl.innerText = `¥${grandTotal.toLocaleString()}`;

    // 組み立てた明細の文字を、画面の空箱に流し込む
    const breakdownEl = document.getElementById('orderGrandTotalBreakdown');
    if(breakdownEl) breakdownEl.innerHTML = breakdownHtml;
}
// ▼これに置き換えます
function setPaymentMethod(method) {
    const hiddenInput = document.getElementById('order_payment_method');
    if(hiddenInput) hiddenInput.value = method;
    
    ['btnPayBank', 'btnPayStore', 'btnPayCod'].forEach(id => {
        const btn = document.getElementById(id);
        if(btn) btn.classList.remove('active');
    });
    
    if(method === '振込' && document.getElementById('btnPayBank')) document.getElementById('btnPayBank').classList.add('active');
    if(method === '店頭払い' && document.getElementById('btnPayStore')) document.getElementById('btnPayStore').classList.add('active');
    if(method === '代引き' && document.getElementById('btnPayCod')) document.getElementById('btnPayCod').classList.add('active');
}
// ▲ここまで置き換え▲
function formatTelValue(val) {
    let v = val.replace(/[^\d]/g, '');
    if (v.length === 10) return v.slice(0,2) + '-' + v.slice(2,6) + '-' + v.slice(6);
    if (v.length === 11) return v.slice(0,3) + '-' + v.slice(3,7) + '-' + v.slice(7);
    return val;
}
function onTelBlur(el) { el.value = formatTelValue(el.value); }

function onZipInput(el, addrId, idx) {
    let v = el.value.replace(/[^\d]/g, '');
    if (v.length > 3) el.value = v.slice(0,3) + '-' + v.slice(3,7); else el.value = v;
    if (v.length === 7) autoFillDynamicRaw(v, addrId, idx);
}

async function autoFillDynamicRaw(zip, addrId, idx) {
    try {
        const res = await fetch(`https://zipcloud.ibsnet.co.jp/api/search?zipcode=${zip}`);
        const data = await res.json();
        if(data.results) { document.getElementById(addrId).value = data.results[0].address1 + data.results[0].address2 + data.results[0].address3; if(idx) updateShippingHint(idx); }
    } catch(e) {}
}

function addDestination() {
    destIndexCount++; const idx = destIndexCount; const container = document.getElementById('destinationsWrapper');
    const html = `
    <div class="dest-item" id="destBlock_${idx}">
        <div class="dest-header">
            <span class="dest-title" style="color:var(--primary-color);">📄 伝票 ${idx}</span>
            <div style="display:flex; gap:10px;">${idx > 1 ? `<button class="copy-btn" style="color:#d32f2f; border-color:#d32f2f; background:white; font-size:1em; padding:4px 12px;" onclick="removeDestination(${idx})">🗑 削除</button>` : ''}</div>
        </div>
        <div class="slip-grid">
            <div style="background: #e3f2fd; border: 2px solid #90caf9; border-radius: 8px; padding: 10px;">
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom: 2px solid #90caf9; padding-bottom: 5px; margin-bottom: 8px;">
                    <div style="font-weight:bold; color:#1565c0; font-size:1.1em;">🎁 お届け先</div>
                    <div style="display:flex; gap:5px;"><button class="copy-btn" style="padding:4px 8px; font-size:0.8em; background:#fff;" onclick="copyFromOrderer('rec', ${idx})" title="注文主の情報をコピー">👤 注文主</button><button class="copy-btn" style="padding:4px 8px; font-size:0.8em; background:#fff;" onclick="openDestHistoryModal('rec', ${idx})" title="過去の履歴から選ぶ">🕒 履歴</button></div>
                </div>
                <div style="display:flex; gap:10px; margin-bottom:8px;">
                    <div class="form-group" style="width: 140px; margin-bottom:0;"><label class="label-badge" style="background:#bbdefb; color:#0D47A1;">☎ 電話番号</label><input type="tel" id="rec_tel_${idx}" oninput="this.value = this.value.replace(/[^0-9-]/g, '')" onblur="onTelBlur(this); checkMasterMatch('rec_${idx}');"></div>
                    <div class="form-group" style="flex: 1; margin-bottom:0;"><label class="label-badge">氏名</label><input type="text" id="rec_name_${idx}"></div>
                    <div class="form-group" style="flex: 1; margin-bottom:0;"><label class="label-badge">フリガナ</label><input type="text" id="rec_kana_${idx}" class="kana-target" onblur="checkMasterMatch('rec_${idx}')"></div>
                </div>
                <div style="display: flex; gap: 10px;">
                    <div class="form-group" style="width: 100px; margin-bottom:0;"><label class="label-badge">郵便番号</label><input type="tel" id="rec_zip_${idx}" oninput="onZipInput(this, 'rec_addr_${idx}', ${idx})"></div>
                    <div class="form-group" style="flex: 2; margin-bottom:0;"><label class="label-badge">住所</label><input type="text" id="rec_addr_${idx}" onblur="updateShippingHint(${idx})"></div>
                </div>
            </div>
            <div style="background: #fff3e0; border: 2px solid #ffcc80; border-radius: 8px; padding: 10px;">
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom: 2px solid #ffcc80; padding-bottom: 5px; margin-bottom: 8px;">
                    <div style="font-weight:bold; color:#e65100; font-size:1.1em;">📤 送り主</div>
                    <div style="display:flex; gap:5px;"><button class="copy-btn" style="padding:4px 8px; font-size:0.8em; background:#fff;" onclick="copyFromOrderer('sender', ${idx})" title="注文主の情報をコピー">👤 注文主</button><button class="copy-btn" style="padding:4px 8px; font-size:0.8em; background:#fff;" onclick="openDestHistoryModal('sender', ${idx})" title="過去の履歴から選ぶ">🕒 履歴</button></div>
                </div>
                <div style="display:flex; gap:10px; margin-bottom:8px;">
                    <div class="form-group" style="width: 140px; margin-bottom:0;"><label class="label-badge" style="background:#bbdefb; color:#0D47A1;">☎ 電話番号</label><input type="tel" id="sender_tel_${idx}" oninput="this.value = this.value.replace(/[^0-9-]/g, '')" onblur="onTelBlur(this); checkMasterMatch('sender_${idx}');"></div>
                    <div class="form-group" style="flex: 1; margin-bottom:0;"><label class="label-badge">氏名</label><input type="text" id="sender_name_${idx}"></div>
                    <div class="form-group" style="flex: 1; margin-bottom:0;"><label class="label-badge">フリガナ</label><input type="text" id="sender_kana_${idx}" class="kana-target" onblur="checkMasterMatch('sender_${idx}')"></div>
                </div>
                <div style="display: flex; gap: 10px;">
                    <div class="form-group" style="width: 100px; margin-bottom:0;"><label class="label-badge">郵便番号</label><input type="tel" id="sender_zip_${idx}" oninput="onZipInput(this, 'sender_addr_${idx}', null)"></div>
                    <div class="form-group" style="flex: 2; margin-bottom:0;"><label class="label-badge">住所</label><input type="text" id="sender_addr_${idx}"></div>
                </div>
            </div>
        </div>
        <div style="background: #f9f9f9; border: 1px solid #ddd; border-radius: 8px; padding: 10px; display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
            <div>
                <div class="form-group" style="margin-bottom:10px;">
                    <label class="label-badge">商品内容</label>
                    <div style="display:flex; gap:5px; align-items:center;">
                        <button type="button" class="btn-select-product" style="flex:1; padding:6px;" onclick="openProductModal(${idx})">🛒 選択</button>
                        <button type="button" class="copy-btn" style="padding:6px 10px; margin:0;" onclick="clearProduct(${idx})" title="商品クリア">✖ クリア</button>
                        <div id="product_display_${idx}" style="flex:2; padding:6px; background:#fff; border:1px solid #ccc; border-radius:4px; font-weight:bold; color:#d32f2f; text-align:center;">未選択</div>
                        <input type="hidden" id="product_raw_${idx}"><input type="hidden" id="item_total_${idx}" value="0">
                    </div>
                </div>
                <div style="display:flex; gap:10px; align-items:flex-end;">
                    <div class="form-group" style="width:140px; margin-bottom:0;"><label class="label-badge">発送日</label><input type="text" id="ship_date_${idx}" class="date-input-placeholder" placeholder="順次発送" onfocus="this.type='date'; this.classList.remove('date-input-placeholder')" onblur="if(!this.value){this.type='text'; this.classList.add('date-input-placeholder')}"></div>
                    <div class="form-group" style="width:130px; margin-bottom:0;">
                        <label class="label-badge">お届け時間帯</label>
                        <select id="ship_time_${idx}">
                            <option value="指定なし">指定なし</option><option value="午前中">午前中</option><option value="14時〜16時">14時〜16時</option><option value="16時〜18時">16時〜18時</option><option value="18時〜20時">18時〜20時</option><option value="19時〜21時">19時〜21時</option>
                        </select>
                    </div>
                    <div id="delivery_est_${idx}" style="flex:1; font-size:0.9em; color:#E65100; font-weight:bold; padding-bottom:8px;"></div>
                </div>
                <div class="form-group" style="margin-top:10px; margin-bottom:0;"><label class="label-badge">備考</label><input type="text" id="remarks_${idx}" placeholder="例: 領収書同梱"></div>
            </div>
            <div class="accounting-area" id="accounting_area_${idx}" style="margin-top:0; border-color:#bbb; display: block;">
                
<div style="font-weight:bold; color:#555; font-size:1em; margin-bottom:8px; border-bottom:1px solid #ddd; padding-bottom:4px;">💰 お会計</div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;"><span style="font-weight:bold; color:#555; font-size:0.9em;">商品代金:</span><span style="font-size:1.1em; font-weight:bold;">¥<span id="item_total_display_${idx}">0</span></span></div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;"><span style="font-weight:bold; color:#555; font-size:0.9em;">送料:</span><div style="display:flex; align-items:center; gap:5px;"><span id="rate_hint_${idx}" style="font-size:0.8em; color:#1976D2;"></span><input type="number" id="shipping_fee_${idx}" style="width:80px; text-align:right; font-size:1em; padding:4px;" oninput="calcTotal(${idx})"></div></div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;"><span style="font-weight:bold; color:#555; font-size:0.9em;">代引き手数料:</span><input type="number" id="cod_fee_${idx}" style="width:80px; text-align:right; font-size:1em; padding:4px;" oninput="calcTotal(${idx})"></div>
                <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px dashed #ccc; padding-top:6px; margin-top:6px;"><span style="color:#d32f2f; font-weight:bold; font-size:1em;">小計:</span><span style="font-size:1.3em; font-weight:bold; color:#d32f2f;">¥<span id="total_amount_display_${idx}">0</span></span></div>
            </div>
        </div>
    </div>
    `;
    container.insertAdjacentHTML('beforeend', html);

    setTimeout(() => {
        bindAutoKana(`rec_name_${idx}`, `rec_kana_${idx}`);
        bindAutoKana(`sender_name_${idx}`, `sender_kana_${idx}`);
    }, 100);
    updateGrandTotal();
}

function removeDestination(idx) { if(confirm('この伝票を削除しますか？')) { document.getElementById(`destBlock_${idx}`).remove(); updateGrandTotal(); } }

function clearForm() {
    document.getElementById('orderer_name').value = ''; document.getElementById('orderer_kana').value = '';
    document.getElementById('orderer_tel').value = ''; document.getElementById('orderer_zip').value = ''; document.getElementById('orderer_addr').value = '';
    document.getElementById('btnOrdererHistory').style.display = 'none';
    document.getElementById('destinationsWrapper').innerHTML = '';
    destIndexCount = 0; addDestination(); updateGrandTotal(); lastCheckedValues = {};
    
    const delBtn = document.getElementById('btnDeleteOrder');
    if(delBtn) { delBtn.style.display = 'none'; delBtn.disabled = false; delBtn.innerText = "🗑️ 伝票を削除"; }
if(typeof setPaymentMethod === 'function') setPaymentMethod('振込');
}

// ▼変更後
function clearAllForm() { 
    if(confirm('現在の入力内容をリセットして、新しく作成しますか？')) { 
        clearForm(); 
        
        // 検索画面に戻る処理（backToSearch）を削除し、代わりに「新規作成モード」にリセットする処理を追加します
        currentEditGroupId = null; 
        document.getElementById('btnSubmitForm').innerText = "決定する";
        document.getElementById('btnBackForm').setAttribute('onclick', 'backToSearch()'); 
        document.getElementById('btnBackForm').innerText = "◀ 検索画面に戻る";
        
        window.scrollTo({ top: 0, behavior: 'smooth' }); 
    } 
}
async function deleteCurrentOrder() {
    if(!currentEditGroupId) return;
    if(!confirm('本当にこの伝票データを完全に削除しますか？\n（※元には戻せません）')) return;

    const delBtn = document.getElementById('btnDeleteOrder');
    // ▼ 削除後に履歴を再表示するため、注文主の電話番号を記憶しておく
    const savedOrdererTel = document.getElementById('orderer_tel').value;

    try {
        delBtn.disabled = true; delBtn.innerText = "⏳ 削除中...";
        if (db) {
            const snapshot = await db.collection('shipping_orders').where('orderGroupId', '==', currentEditGroupId).get();
            const batch = db.batch();
            snapshot.docs.forEach(doc => { batch.delete(doc.ref); });
            await batch.commit();
        }
        alert('🗑️ 伝票データを削除しました。');
        
        // ▼ リストに戻るのではなく、同じ人の情報をセットし直して履歴を開く
        const telNum = savedOrdererTel.replace(/[^\d]/g, '');
        const customer = customerMaster.find(c => c.tel && c.tel.replace(/[^\d]/g, '') === telNum);
        
        if (customer) {
            // ここで一度、新規作成状態にする（この関数の中で画面上部にスクロール＆表示切替をしています）
            openEntryWithCustomer(customer);
            
            // 少しだけ待ってから（データが反映されるのを待ってから）履歴ポップアップを開く
            setTimeout(() => {
                const remainingOrders = allShippingOrders.filter(o => o.orderer && o.orderer.tel && o.orderer.tel.replace(/[^\d]/g, '') === telNum);
                if (remainingOrders.length > 0) {
                    openOrdererHistoryModal();
                }
            }, 300); // 0.3秒だけ待つ
            
        } else {
            // 万が一データが見つからなかった場合は検索画面に戻る
            clearForm();
            backToSearch();
        }
    } catch(e) {
        alert('削除に失敗しました：' + e); 
        delBtn.disabled = false; delBtn.innerText = "🗑️ 伝票を削除";
    }
}

// ▼ここから置き換え▼
async function submitOrder() {
    const ordererName = document.getElementById('orderer_name').value;
    if(!ordererName) { alert('【エラー】注文主（支払人）の氏名を入力してください。'); return; }

    const destBlocks = document.querySelectorAll('#destinationsWrapper .dest-item');
    if(destBlocks.length === 0) { alert('【エラー】お届け先が追加されていません。'); return; }

    const btnSubmit = document.getElementById('btnSubmitForm');
    btnSubmit.disabled = true;
    const originalText = btnSubmit.innerText;
    btnSubmit.innerText = "⏳ 保存中...";

    let orderBatch = [];
    const orderGroupId = currentEditGroupId || Date.now().toString();

    const ordererInfo = {
        name: ordererName, kana: document.getElementById('orderer_kana').value,
        tel: document.getElementById('orderer_tel').value, zip: document.getElementById('orderer_zip').value, addr: document.getElementById('orderer_addr').value
    };
    updateCustomerMaster(ordererInfo);

    // ★ 支払い方法とステータスをループの前に1回だけ決定する
    const payMethod = document.getElementById('order_payment_method').value;
    const statusPay = (payMethod === '店頭払い' || payMethod === '代引き') ? '済' : '未入金';

    for(let i=0; i<destBlocks.length; i++) {
        const block = destBlocks[i];
        const idxStr = block.id.split('_')[1];
        const rName = document.getElementById(`rec_name_${idxStr}`).value;
        const pText = document.getElementById(`product_raw_${idxStr}`).value;
        const sDateInput = document.getElementById(`ship_date_${idxStr}`);
        const sDate = (sDateInput && sDateInput.type === 'date') ? sDateInput.value : '';
        
        if(!rName) {
            alert(`【エラー】伝票 ${i+1} 件目 の「お届け先氏名」は必須です。`); 
            btnSubmit.disabled = false; btnSubmit.innerText = originalText; return;
        }
        
        const recipientInfo = {
            name: rName, kana: document.getElementById(`rec_kana_${idxStr}`).value,
            tel: document.getElementById(`rec_tel_${idxStr}`).value, zip: document.getElementById(`rec_zip_${idxStr}`).value, addr: document.getElementById(`rec_addr_${idxStr}`).value
        };
        const senderInfo = {
            name: document.getElementById(`sender_name_${idxStr}`).value, kana: document.getElementById(`sender_kana_${idxStr}`).value,
            tel: document.getElementById(`sender_tel_${idxStr}`).value, zip: document.getElementById(`sender_zip_${idxStr}`).value, addr: document.getElementById(`sender_addr_${idxStr}`).value
        };
        updateCustomerMaster(recipientInfo); updateCustomerMaster(senderInfo);

        const itemTotal = parseInt(document.getElementById(`item_total_${idxStr}`).value) || 0;
        const shippingFee = parseInt(document.getElementById(`shipping_fee_${idxStr}`).value) || 0;
        const codFee = parseInt(document.getElementById(`cod_fee_${idxStr}`).value) || 0;
        const totalAmount = itemTotal + shippingFee + codFee;

        orderBatch.push({
            orderGroupId: orderGroupId, channel: '一般', status_ship: '未発送', status_payment: statusPay, payment_method: payMethod, orderDate: new Date().toISOString().split('T')[0],
            orderer: ordererInfo, recipient: recipientInfo, sender: senderInfo,
            ship_date: sDate, ship_time: document.getElementById(`ship_time_${idxStr}`).value, product: pText, remarks: document.getElementById(`remarks_${idxStr}`).value,
            item_total: itemTotal, shipping_fee: shippingFee, cod_fee: codFee, total_amount: totalAmount,
            createdAt: (currentEditGroupId && currentEditCreatedAt) ? currentEditCreatedAt : firebase.firestore.FieldValue.serverTimestamp()
        });
    }

    try {
        if (currentEditGroupId && db) {
            const snapshot = await db.collection('shipping_orders').where('orderGroupId', '==', currentEditGroupId).get();
            const batch = db.batch();
            snapshot.docs.forEach(doc => { batch.delete(doc.ref); });
            await batch.commit();
        }
        if(db) {
            const promises = orderBatch.map(data => db.collection('shipping_orders').add(data));
            await Promise.all(promises);
        }
        localStorage.setItem('nkShippingCustomers', JSON.stringify(customerMaster));
        alert(currentEditGroupId ? `✅ 内容を更新しました！` : `✅ ${orderBatch.length} 件の伝票データを一括登録しました！`);
        if (currentEditGroupId) { backToList(); } else { clearForm(); backToSearch(); }
    } catch(e) { 
        alert('保存に失敗しました：' + e); 
    } finally {
        btnSubmit.disabled = false; btnSubmit.innerText = originalText;
    }
}
// ▲ここまで置き換え▲
// ▼ここから置き換え▼
function exportCSV(type) {
    // 1. チェックされた注文のIDを取得
    const checked = document.querySelectorAll('.order-chk:checked');
    if(checked.length === 0) { 
        alert('出力する注文（一番左のチェックボックス）を選択してください。'); 
        return; 
    }
    const selectedGids = Array.from(checked).map(chk => chk.value);

    // 2. 全データの中から、チェックされた注文だけに絞り込む！
    const targetOrders = allShippingOrders.filter(o => selectedGids.includes(o.orderGroupId));

    // 3. CSVデータを作成
    let csvContent = "";
    
    if (type === 'yupack') {
        // ※郵便局のソフト（ゆうパックプリントR）を導入した際、ここの並び順を完璧に合わせます。今は仮の形です。
        csvContent += "お届け先郵便番号,お届け先住所,お届け先氏名,お届け先電話番号,ご依頼主郵便番号,ご依頼主住所,ご依頼主氏名,ご依頼主電話番号,品名\n";
        
        targetOrders.forEach(o => {
            const r = o.recipient || {};
            const s = o.sender || {};
            csvContent += `"${r.zip || ''}","${r.addr || ''}","${r.name || ''}","${r.tel || ''}","${s.zip || ''}","${s.addr || ''}","${s.name || ''}","${s.tel || ''}","${o.product || ''}"\n`;
        });
    }

    // 4. ダウンロード処理
    const bom = new Uint8Array([0xEF, 0xBB, 0xBF]); // 文字化け防止の魔法
    const blob = new Blob([bom, csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    
    // 今日の日付をファイル名にする
    const dateStr = new Date().toISOString().slice(0,10).replace(/-/g, '');
    a.download = `ゆうパック伝票データ_${dateStr}.csv`;
    
    a.click();
    URL.revokeObjectURL(url);
}
// ▲ここまで置き換え▲

function setupShippingListeners() {
    const listBody = document.getElementById('orderListBody');
    if(!db) return;
    db.collection('shipping_orders').orderBy('createdAt', 'desc').limit(1000).onSnapshot(snapshot => {
        allShippingOrders = []; snapshot.forEach(doc => { const data = doc.data(); data.id = doc.id; allShippingOrders.push(data); });
        renderOrderList();
    });
}

// ▼ここから置き換え▼
function renderOrderList() {
    const listBody = document.getElementById('orderListBody'); listBody.innerHTML = ''; 
    if(allShippingOrders.length === 0) { listBody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:20px; color:#888;">登録されたデータはありません</td></tr>'; return; }

    const fOrderer = document.getElementById('filter_orderer').value.trim().replace(/[　\s]+/g, '');
    const fRecipient = document.getElementById('filter_recipient').value.trim().replace(/[　\s]+/g, '');
    const fShip = document.getElementById('filter_ship').value; 
    const fPayment = document.getElementById('filter_payment').value;
    const fOrdererKana = toKatakana(fOrderer); 
    const fRecipientKana = toKatakana(fRecipient); 

    let filtered = allShippingOrders.filter(data => {
        const createdDate = data.createdAt ? new Date(data.createdAt.toDate()) : new Date();
        const targetDateYMD = `${createdDate.getFullYear()}-${String(createdDate.getMonth() + 1).padStart(2, '0')}-${String(createdDate.getDate()).padStart(2, '0')}`;
        const shipStatusStr = data.status_ship === '未発送' ? '発送待ち' : '発送済み';

        if (selectedFilterDate && targetDateYMD !== selectedFilterDate) return false;
        if (fOrderer && !(data.orderer.name.includes(fOrderer) || (data.orderer.kana && data.orderer.kana.includes(fOrdererKana)))) return false;
        if (fRecipient && !(data.recipient.name.includes(fRecipient) || (data.recipient.kana && data.recipient.kana.includes(fRecipientKana)))) return false;
        if (fShip && shipStatusStr !== fShip) return false;
        if (fPayment && data.status_payment !== fPayment) return false;
        return true;
    });

    currentFilteredOrders = filtered;
    if(filtered.length === 0) { listBody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:20px; color:#888;">条件に一致するデータがありません</td></tr>'; return; }

    const groups = {};
    filtered.forEach(o => { if(!groups[o.orderGroupId]) groups[o.orderGroupId] = []; groups[o.orderGroupId].push(o); });

    for (const [gid, orders] of Object.entries(groups)) {
        const firstO = orders[0]; const createdDate = firstO.createdAt ? new Date(firstO.createdAt.toDate()) : new Date();
        const dateStr = `${createdDate.getMonth()+1}/${createdDate.getDate()} ${createdDate.getHours()}:${String(createdDate.getMinutes()).padStart(2,'0')}`;
        let payBadge = firstO.status_payment === '未入金' ? 'red' : 'green';
        const groupTotal = orders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
        const totalStr = `¥${groupTotal.toLocaleString()}`;

      // ▼ここから置き換え▼
        orders.forEach((o, i) => {
            // ★ 発送状態の色と文字を判定（3段階）
            let shipBadge = 'red'; let shipDisplayStr = '発送待ち';
            if (o.status_ship === '印刷済') { shipBadge = 'orange'; shipDisplayStr = '印刷済み'; } 
            else if (o.status_ship === '発送済' || o.status_ship === '発送済み') { shipBadge = 'green'; shipDisplayStr = '発送済み'; }

            const tr = document.createElement('tr');
            tr.className = 'clickable-row';

            tr.ondblclick = (e) => {
                if(!e.target.closest('select') && !e.target.closest('button') && !e.target.closest('input')) editOrderGroup(gid);
            };
            let lastTap = 0;
            tr.addEventListener('touchend', (e) => {
                if(e.target.closest('select') || e.target.closest('button') || e.target.closest('input')) return;
                const currentTime = new Date().getTime();
                const tapLength = currentTime - lastTap;
                if (tapLength < 500 && tapLength > 0) {
                    editOrderGroup(gid); e.preventDefault();
                }
                lastTap = currentTime;
            });

            if (i === 0) {
                tr.innerHTML += `<td rowspan="${orders.length}" style="text-align:center; vertical-align:middle;"><input type="checkbox" class="order-chk" value="${gid}" onclick="event.stopPropagation()" style="transform: scale(1.5);"></td>`;
                tr.innerHTML += `<td rowspan="${orders.length}" style="color:#555; font-size:1.1em; font-weight:bold; text-align:center;">${dateStr}</td>`;
                tr.innerHTML += `<td rowspan="${orders.length}"><span style="font-weight:bold; font-size:1.1em; color:#C62828;">${firstO.orderer.name}</span><br><span style="font-size:1em; font-weight:bold; color:#d32f2f;">${totalStr}</span></td>`;
            }

            const isSameSender = (o.sender.name === firstO.orderer.name && o.sender.tel === firstO.orderer.tel && o.sender.addr === firstO.orderer.addr);
            const recipientBg = isSameSender ? "" : "background-color: #fff3e0;";
            const shipDateStr = o.ship_date ? o.ship_date.replace(/-/g, '/') : '未定';
            const shipTimeStr = o.ship_time || '指定なし';
            const individualCheck = `<input type="checkbox" class="item-chk" value="${o.id}" onclick="event.stopPropagation()" style="transform: scale(1.5);">`;

            const remarksHtml = o.remarks ? `<span style="margin-left:8px; padding:2px 6px; background:#fff9c4; color:#f57f17; border-radius:4px; font-size:0.85em; font-weight:bold; vertical-align:middle;">📝${o.remarks}</span>` : '';

            tr.innerHTML += `<td style="border-left: 1px solid #eee; ${recipientBg}"><span style="color:#1976D2; font-weight:bold;">${o.recipient.name}</span>${remarksHtml}<br><small style="color:#666;">${o.recipient.addr}</small></td><td style="font-size:0.9em; font-weight:bold; color:#555;">${o.product || '-'}</td><td style="font-size:0.9em; color:#333; text-align:center; font-weight:bold;">${shipDateStr}</td><td style="font-size:0.9em; color:#333; text-align:center;">${shipTimeStr}</td><td style="text-align:center; vertical-align:middle;">${individualCheck}</td>`;

            // ★ 発送状態を「タップできるボタン」に変更（オレンジ色の設定も追加）
            const orangeStyle = shipBadge === 'orange' ? 'background-color:#FF9800;' : '';
            tr.innerHTML += `<td style="text-align:center;"><button class="status-badge ${shipBadge}" style="border:none; cursor:pointer; font-family:inherit; padding:6px 10px; ${orangeStyle}" onclick="toggleShipStatus('${o.id}', '${o.status_ship || '未発送'}'); event.stopPropagation();">${shipDisplayStr}</button></td>`;
            
            if (i === 0) {
                // ★ 入金状態も「タップできるボタン」に変更
                let slipPayBadge = firstO.status_payment === '済' ? 'green' : 'red';
                let payMethodHtml = (firstO.payment_method === '店頭払い' || firstO.payment_method === '代引き') ? `<br><small style="color:#666; font-weight:bold;">${firstO.payment_method}</small>` : '';
                tr.innerHTML += `<td rowspan="${orders.length}" style="text-align:center; vertical-align:middle;"><button class="status-badge ${slipPayBadge}" style="border:none; cursor:pointer; font-family:inherit; width:100%; padding:8px 0; font-size:1em;" onclick="togglePaymentStatus('${gid}', '${firstO.status_payment}'); event.stopPropagation();">${firstO.status_payment || '未入金'}</button>${payMethodHtml}</td>`;
            }

            if (i === orders.length - 1) { tr.style.borderBottom = '3px solid #ccc'; }
            listBody.appendChild(tr);
// ▲ここまで置き換え▲
        });
    }
}

function updateCustomerMaster(customerData) {
    if (typeof customerMaster === 'undefined') {
        window.customerMaster = [];
    }
    const existingIndex = customerMaster.findIndex(c => c.tel === customerData.tel);
    if (existingIndex >= 0) {
        customerMaster[existingIndex] = Object.assign(customerMaster[existingIndex], customerData);
    } else {
        customerMaster.push(customerData);
    }
}

function toggleAllOrders(source) {
    const checkboxes = document.querySelectorAll('.order-chk');
    checkboxes.forEach(chk => chk.checked = source.checked);
}
// ▲ここまで置き換え▲
// ▼ここから追加（一番下へ）▼
// ▼ここから置き換え▼
function printSelectedInvoices() {
    const checked = document.querySelectorAll('.order-chk:checked');
    if(checked.length === 0) { alert('印刷する注文（一番左のチェックボックス）を選択してください。'); return; }

    const selectedGids = Array.from(checked).map(chk => chk.value);
    let printHtml = '';
    const batch = db ? db.batch() : null; // ★状態を自動更新する準備

    selectedGids.forEach(gid => {
        const orders = allShippingOrders.filter(o => o.orderGroupId === gid);
        if(orders.length === 0) return;

        const firstO = orders[0];
        const orderer = firstO.orderer;
        const createdDate = firstO.createdAt ? new Date(firstO.createdAt.toDate()) : new Date();
        const dateYMD = `${createdDate.getFullYear()}/${String(createdDate.getMonth()+1).padStart(2,'0')}/${String(createdDate.getDate()).padStart(2,'0')}`;

        let totalItemPrice = 0; let totalShipping = 0; let totalCod = 0;
        let rowsHtml = '';

        orders.forEach((o, i) => {
            totalItemPrice += (o.item_total || 0);
            totalShipping += (o.shipping_fee || 0);
            totalCod += (o.cod_fee || 0);

            rowsHtml += `
                <tr>
                    <td>${String(i+1).padStart(2,'0')}</td>
                    <td>${o.sender.name}</td>
                    <td>${o.recipient.name}</td>
                    <td style="text-align:left; padding-left:10px;">${o.product || ''}</td>
                    <td style="text-align:right; padding-right:10px;">${(o.item_total || 0).toLocaleString()}</td>
                    <td style="text-align:right; padding-right:10px;">${(o.shipping_fee || 0).toLocaleString()}</td>
                </tr>
            `;

            // ★ まだ印刷されていないものだけ「印刷済」に変更する命令をセット
            if (batch && (!o.status_ship || o.status_ship === '未発送')) {
                batch.update(db.collection('shipping_orders').doc(o.id), { status_ship: '印刷済' });
            }
        });

        const subTotal = totalItemPrice + totalShipping + totalCod;

        printHtml += `
        <div class="print-page">
            <div class="inv-header">
                <div style="font-size: 15px; line-height: 1.6; padding-top: 10px;">
                    <div style="font-size: 16px;">〒${orderer.zip ? orderer.zip.slice(0,3)+'-'+orderer.zip.slice(3) : '---'}</div>
                    <div style="font-size: 16px;">${orderer.addr}</div>
                    <div style="font-size: 22px; font-weight: bold; margin-top: 10px; letter-spacing: 2px;">${orderer.name} 様</div>
                    <div style="margin-top: 5px; color: #333;">(お客様電話: ${orderer.tel})</div>
                </div>
                <div style="text-align: left; font-size: 14px; line-height: 1.6;">
                    <div style="font-size: 20px; font-weight: bold; margin-bottom: 5px; letter-spacing: 2px;">ナカセ農園</div>
                    <div>〒470-2102</div>
                    <div>愛知県知多郡東浦町緒川字昭和一区３９</div>
                    <div>Tel 0562-84-0015</div>
                </div>
            </div>

            <div class="inv-title">お買上明細書</div>

            <div class="inv-info-flex">
                <table class="inv-table" style="width: 35%;">
                    <tr><th style="width:40%;">発行日</th><td>${dateYMD}</td></tr>
                    <tr><th>伝票番号</th><td>${gid.slice(-5)}</td></tr>
                    <tr><th>明細行数</th><td>${orders.length}</td></tr>
                </table>

                <div style="width: 55%; display: flex; align-items: flex-end; gap: 15px;">
                    <table class="inv-table" style="width: 55%;">
                        <tr><th style="width:50%;">本体価格</th><td style="text-align:right; padding-right:10px;">${totalItemPrice.toLocaleString()}</td></tr>
                        <tr><th>送料・手数料</th><td style="text-align:right; padding-right:10px;">${(totalShipping + totalCod).toLocaleString()}</td></tr>
                        <tr><th>小計</th><td style="text-align:right; padding-right:10px;">${subTotal.toLocaleString()}</td></tr>
                    </table>
                    <div style="width: 45%; border: 2px solid #000; padding: 10px; text-align: center; border-radius: 4px;">
                        <div style="font-size:13px; margin-bottom:5px;">ご請求額</div>
                        <div style="font-size:22px; font-weight:bold; letter-spacing:1px;">¥${subTotal.toLocaleString()}-</div>
                    </div>
                </div>
            </div>

            <div style="font-weight:bold; font-size:15px; margin-bottom:5px;">■ お届け先明細</div>
            <table class="inv-table">
                <thead>
                    <tr>
                        <th style="width:5%;">No</th>
                        <th style="width:18%;">送元名</th>
                        <th style="width:18%;">送先名</th>
                        <th style="width:35%;">品名・内容</th>
                        <th style="width:12%;">商品代金</th>
                        <th style="width:12%;">送料</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                </tbody>
            </table>

            <div class="inv-message">
                <div style="font-weight:bold; border-bottom:1px solid #000; display:inline-block; margin-bottom:10px; padding-bottom:2px;">通信欄</div>
                <p style="margin:0;">このたびは当園をご利用いただきまして有難うございました。<br>今後とも一生懸命、美味しいトマトを提供していく所存です。<br>これからもよろしくお願い申し上げます。<br><br><span style="margin-left: 20px;">ナカセ農園　園主</span></p>
            </div>
        </div>
        `;
    });

    const printArea = document.getElementById('printArea');
    printArea.innerHTML = printHtml;
    
    setTimeout(async () => {
        window.print();
        printArea.innerHTML = '';
        // ★ 印刷画面が閉じたら、データベースを一気に「印刷済み」へ更新！
        if (batch) {
            try { await batch.commit(); } catch(e) { console.error("ステータス更新エラー", e); }
        }
    }, 300);
}
// ▲ここまで置き換え▲
// ▼ここから追加（一番下へ）▼
// タップで発送状態を切り替える（発送待ち → 印刷済み → 発送済み → 発送待ち...）
async function toggleShipStatus(orderId, currentStatus) {
    if(!db) return;
    let nextStatus = '未発送';
    if (currentStatus === '未発送' || !currentStatus) nextStatus = '印刷済';
    else if (currentStatus === '印刷済') nextStatus = '発送済';
    
    try {
        await db.collection('shipping_orders').doc(orderId).update({ status_ship: nextStatus });
    } catch(e) { alert('更新エラー：通信環境を確認してください。'); }
}

// タップで入金状態を切り替える（未入金 ⇔ 済）
async function togglePaymentStatus(groupId, currentStatus) {
    if(!db) return;
    const nextStatus = currentStatus === '未入金' ? '済' : '未入金';
    try {
        const snapshot = await db.collection('shipping_orders').where('orderGroupId', '==', groupId).get();
        const batch = db.batch();
        snapshot.docs.forEach(doc => { batch.update(doc.ref, { status_payment: nextStatus }); });
        await batch.commit();
    } catch(e) { alert('更新エラー：通信環境を確認してください。'); }
}
// ▲ここまで追加▲