// ===== FRIENDS JS =====
import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import {
    collection, doc, getDoc, getDocs, setDoc, deleteDoc,
    query, where, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";

let currentUID = null, currentProfile = null, activeTab = 'friends', searchVal = '';

onAuthStateChanged(auth, async (user) => {
    if (!user) { window.location.href = '/login'; return; }
    currentUID = user.uid;

    const snap = await getDoc(doc(db, 'users', user.uid));
    currentProfile = snap.data();

    const el = document.getElementById('nav-username');
    if (el) el.innerText = (currentProfile?.name || 'User').split(' ')[0];

    document.querySelectorAll('.sidebar a').forEach(l =>
        l.classList.toggle('active', l.getAttribute('href') === window.location.pathname));

    document.getElementById('streak-count').innerText = currentProfile?.streak || 0;
    document.getElementById('points-count').innerText = currentProfile?.points || 0;

    await renderAll();
});

// ── Load all data and render current tab ─────────────────────
async function renderAll() {
    await renderFriends();
    await renderRequests();
    await renderDiscover();
}

// ── MY FRIENDS ───────────────────────────────────────────────
async function renderFriends() {
    const snap = await getDocs(collection(db, 'users', currentUID, 'friends'));
    const friends = [];
    for (const d of snap.docs) {
        const uSnap = await getDoc(doc(db, 'users', d.id));
        if (uSnap.exists()) friends.push({ uid: d.id, ...uSnap.data() });
    }

    const badge = document.getElementById('friends-count');
    if (badge) badge.innerText = friends.length || '';

    const filtered = friends.filter(f =>
        !searchVal || f.name.toLowerCase().includes(searchVal) || f.username?.toLowerCase().includes(searchVal));

    const el = document.getElementById('tab-friends');
    if (!filtered.length) {
        el.innerHTML = `<div class="empty-state">No friends yet. Discover people from the Discover tab! 🔍</div>`;
        return;
    }
    el.innerHTML = filtered.map(f => `
        <div class="friend-card">
            <div class="friend-avatar">${f.name.charAt(0).toUpperCase()}</div>
            <div class="friend-info">
                <strong>${f.name}</strong>
                <span>@${f.username || 'user'}</span>
                <span class="friend-stats">🔥 ${f.streak||0} streak &nbsp;|&nbsp; 🏆 ${f.points||0} pts</span>
            </div>
            <button class="fr-btn remove-btn" onclick="removeFriend('${f.uid}','${f.name}')">Remove</button>
        </div>`).join('');
}

// ── FRIEND REQUESTS ──────────────────────────────────────────
async function renderRequests() {
    // Requests sent TO me (where toUID == currentUID and status == 'pending')
    const q    = query(collection(db, 'friendRequests'),
                       where('toUID', '==', currentUID),
                       where('status', '==', 'pending'));
    const snap = await getDocs(q);

    const badge = document.getElementById('req-count');
    if (badge) badge.innerText = snap.size || '';

    const el = document.getElementById('tab-requests');
    if (snap.empty) {
        el.innerHTML = `<div class="empty-state">No pending requests. 🎉</div>`;
        return;
    }

    let html = '';
    for (const d of snap.docs) {
        const req     = d.data();
        const uSnap   = await getDoc(doc(db, 'users', req.fromUID));
        const sender  = uSnap.data();
        html += `
        <div class="friend-card">
            <div class="friend-avatar">${sender?.name?.charAt(0).toUpperCase() || '?'}</div>
            <div class="friend-info">
                <strong>${sender?.name || 'User'}</strong>
                <span>@${sender?.username || 'user'}</span>
                <span class="friend-stats">🔥 ${sender?.streak||0} &nbsp;|&nbsp; 🏆 ${sender?.points||0} pts</span>
            </div>
            <div style="display:flex;gap:8px;">
                <button class="fr-btn accept-btn" onclick="acceptRequest('${d.id}','${req.fromUID}')">✅ Accept</button>
                <button class="fr-btn reject-btn" onclick="rejectRequest('${d.id}')">✖ Reject</button>
            </div>
        </div>`;
    }
    el.innerHTML = html;
}

// ── DISCOVER ─────────────────────────────────────────────────
async function renderDiscover() {
    // All users except self
    const allSnap    = await getDocs(collection(db, 'users'));
    const myFrSnap   = await getDocs(collection(db, 'users', currentUID, 'friends'));
    const myFriends  = new Set(myFrSnap.docs.map(d => d.id));

    // Pending requests I already sent
    const sentQ    = query(collection(db, 'friendRequests'),
                           where('fromUID', '==', currentUID),
                           where('status',  '==', 'pending'));
    const sentSnap = await getDocs(sentQ);
    const sentTo   = new Set(sentSnap.docs.map(d => d.data().toUID));

    let users = [];
    allSnap.forEach(d => {
        if (d.id !== currentUID && !myFriends.has(d.id)) {
            users.push({ uid: d.id, ...d.data() });
        }
    });

    const filtered = users.filter(u =>
        !searchVal || u.name.toLowerCase().includes(searchVal) || u.username?.toLowerCase().includes(searchVal));

    const el = document.getElementById('tab-discover');
    if (!filtered.length) {
        el.innerHTML = `<div class="empty-state">No users to discover right now.</div>`;
        return;
    }

    el.innerHTML = filtered.map(u => {
        const pending = sentTo.has(u.uid);
        return `
        <div class="friend-card">
            <div class="friend-avatar">${u.name.charAt(0).toUpperCase()}</div>
            <div class="friend-info">
                <strong>${u.name}</strong>
                <span>@${u.username || 'user'}</span>
                <span class="friend-stats">🔥 ${u.streak||0} &nbsp;|&nbsp; 🏆 ${u.points||0} pts</span>
            </div>
            ${pending
                ? `<button class="fr-btn pending-btn" disabled>Requested</button>`
                : `<button class="fr-btn add-btn" onclick="sendRequest('${u.uid}','${u.name}')">➕ Add</button>`}
        </div>`;
    }).join('');
}

// ── SEND FRIEND REQUEST ───────────────────────────────────────
window.sendRequest = async function (toUID, name) {
    // Check if request already exists
    const q    = query(collection(db, 'friendRequests'),
                       where('fromUID', '==', currentUID),
                       where('toUID',   '==', toUID));
    const snap = await getDocs(q);
    if (!snap.empty) { showToast('Request already sent!'); return; }

    await setDoc(doc(collection(db, 'friendRequests')), {
        fromUID   : currentUID,
        fromName  : currentProfile.name,
        toUID,
        status    : 'pending',
        createdAt : serverTimestamp()
    });

    showToast(`✅ Friend request sent to ${name}!`);
    renderDiscover();
};

// ── ACCEPT REQUEST ────────────────────────────────────────────
window.acceptRequest = async function (reqId, fromUID) {
    // Add each other as friends
    await setDoc(doc(db, 'users', currentUID, 'friends', fromUID), { since: serverTimestamp() });
    await setDoc(doc(db, 'users', fromUID,    'friends', currentUID), { since: serverTimestamp() });

    // Mark request accepted
    await setDoc(doc(db, 'friendRequests', reqId), { status: 'accepted' }, { merge: true });

    showToast('✅ Friend added!');
    await renderAll();
};

// ── REJECT REQUEST ────────────────────────────────────────────
window.rejectRequest = async function (reqId) {
    await deleteDoc(doc(db, 'friendRequests', reqId));
    showToast('Request rejected.');
    await renderRequests();
};

// ── REMOVE FRIEND ─────────────────────────────────────────────
window.removeFriend = async function (uid, name) {
    if (!confirm(`Remove ${name} from friends?`)) return;
    await deleteDoc(doc(db, 'users', currentUID, 'friends', uid));
    await deleteDoc(doc(db, 'users', uid, 'friends', currentUID));
    showToast(`${name} removed from friends.`);
    await renderAll();
};

// ── TAB SWITCH ────────────────────────────────────────────────
window.showTab = function (tab, btn) {
    activeTab = tab;
    ['friends','requests','discover'].forEach(t => {
        document.getElementById('tab-' + t).style.display = t === tab ? 'block' : 'none';
    });
    document.querySelectorAll('.tab-pill').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('friend-search').value = '';
    searchVal = '';
};

// ── SEARCH ────────────────────────────────────────────────────
window.onSearch = function () {
    searchVal = document.getElementById('friend-search').value.toLowerCase();
    if (activeTab === 'friends')   renderFriends();
    else if (activeTab === 'discover') renderDiscover();
};

// ── TOAST ─────────────────────────────────────────────────────
function showToast(msg) {
    const t = document.getElementById('upload-toast');
    if (!t) return;
    t.innerText = msg; t.style.display = 'block';
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.style.display = 'none'; }, 3500);
}
