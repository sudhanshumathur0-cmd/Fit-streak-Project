// ===== LEADERBOARD JS =====
import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import { collection, getDocs, doc, getDoc, orderBy, query } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";

let allUsers = [], currentUID = null;

onAuthStateChanged(auth, async (user) => {
    if (!user) { window.location.href = '/login'; return; }
    currentUID = user.uid;

    const snap = await getDoc(doc(db, 'users', user.uid));
    const profile = snap.data();
    const el = document.getElementById('nav-username');
    if (el) el.innerText = (profile?.name || 'User').split(' ')[0];
    document.querySelectorAll('.sidebar a').forEach(l =>
        l.classList.toggle('active', l.getAttribute('href') === window.location.pathname));

    await loadLeaderboard();
});

async function loadLeaderboard() {
    const snap = await getDocs(query(collection(db, 'users'), orderBy('points', 'desc')));
    allUsers = snap.docs.map(d => ({ uid: d.id, ...d.data() }));
    renderPodium(allUsers.slice(0, 3));
    renderBoard(allUsers);
}

function renderPodium(top3) {
    const p = document.getElementById('podium');
    if (!top3.length) { p.style.display = 'none'; return; }
    const medals = ['🥇','🥈','🥉'], order = [1,0,2];
    p.innerHTML = order.filter(i => top3[i]).map(i => `
        <div class="podium-slot ${i===0?'top':''}">
            <div class="podium-medal">${medals[i]}</div>
            <div class="podium-name">${top3[i].name.split(' ')[0]}</div>
            <div class="podium-pts">${top3[i].points || 0} pts</div>
            <div class="podium-base rank-${i+1}">#${i+1}</div>
        </div>`).join('');
}

function renderBoard(users) {
    const tbody = document.getElementById('lb-body');
    tbody.innerHTML = users.map((u, i) => `
        <tr class="${u.uid === currentUID ? 'my-row' : ''}">
            <td>${i===0?'🥇':i===1?'🥈':i===2?'🥉':'#'+(i+1)}</td>
            <td><strong>${u.name}</strong>${u.uid===currentUID?' <span style="color:#FF4500;font-size:12px;">(You)</span>':''}</td>
            <td>${u.streak || 0} 🔥</td>
            <td><strong>${u.points || 0}</strong></td>
        </tr>`).join('');
}

window.searchUser = function () {
    const q = document.getElementById('searchBox').value.toLowerCase();
    renderBoard(allUsers.filter(u => u.name.toLowerCase().includes(q) || u.username?.toLowerCase().includes(q)));
};
