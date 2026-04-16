// ===== CHALLENGES JS =====
import { auth, db, storage } from './firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import { doc, getDoc, setDoc, collection, getDocs, serverTimestamp }
    from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-storage.js";

const CHALLENGES = [
    { id:'c1', name:'100 Squats Challenge',  desc:'Complete 100 squats in one go!',             reward:50, icon:'💎', category:'strength', duration:'20-30 min' },
    { id:'c2', name:'50 Push-Ups',           desc:'Complete 50 push-ups in a single set.',       reward:45, icon:'💪', category:'strength', duration:'10-15 min' },
    { id:'c3', name:'1km Morning Run',       desc:'Run 1km without stopping.',                   reward:40, icon:'🏃', category:'cardio',   duration:'10-15 min' },
    { id:'c4', name:'2km Cycling',           desc:'Ride your bicycle for 2km.',                  reward:35, icon:'🚴', category:'cardio',   duration:'10-15 min' },
    { id:'c5', name:'30 Min Yoga',           desc:'Complete a full 30-minute yoga session.',     reward:40, icon:'🧘', category:'yoga',     duration:'30 min'    },
];

let currentUID = null, currentFilter = 'all', proofFile = null;

onAuthStateChanged(auth, async (user) => {
    if (!user) { window.location.href = '/login'; return; }
    currentUID = user.uid;

    const snap = await getDoc(doc(db, 'users', user.uid));
    const p = snap.data();
    const el = document.getElementById('nav-username');
    if (el) el.innerText = (p?.name || 'User').split(' ')[0];
    document.querySelectorAll('.sidebar a').forEach(l =>
        l.classList.toggle('active', l.getAttribute('href') === window.location.pathname));

    document.getElementById('streak-count').innerText = p?.streak  || 0;
    document.getElementById('points-count').innerText = p?.points  || 0;

    await renderChallenges();
});

async function getMyStatus() {
    const snap = await getDocs(collection(db, 'users', currentUID, 'challenges'));
    const map  = {};
    snap.forEach(d => { map[d.id] = d.data().status; });
    return map;
}

async function renderChallenges() {
    const statusMap = await getMyStatus();
    const done      = Object.values(statusMap).filter(s => s === 'completed').length;
    document.getElementById('challenges-done').innerText = done;

    const filtered = currentFilter === 'all' ? CHALLENGES : CHALLENGES.filter(c => c.category === currentFilter);
    const grid     = document.getElementById('challenges-grid');
    grid.innerHTML = filtered.map(c => {
        const status = statusMap[c.id] || 'none';
        return buildCard(c, status);
    }).join('');
}

function buildCard(c, status) {
    let btnHtml = '';
    if (status === 'completed') {
        btnHtml = `<button class="ch-btn completed" disabled>✅ Completed!</button>`;
    } else if (status === 'inprogress') {
        btnHtml = `
            <div class="inprogress-banner">⏳ In Progress</div>
            <button class="ch-btn submit-btn-ch" onclick="openProofModal('${c.id}','${c.name.replace(/'/g,"\\'")}',${c.reward})">📸 Submit Proof</button>
            <button class="ch-btn cancel-btn" onclick="cancelChallenge('${c.id}')">✖ Cancel</button>`;
    } else {
        btnHtml = `<button class="ch-btn accept-btn" onclick="acceptChallenge('${c.id}')">Accept Challenge</button>`;
    }

    return `
    <div class="ch-card ${status}" data-cat="${c.category}">
        <div class="ch-icon">${c.icon}</div>
        <h3 class="ch-name">${c.name}</h3>
        <p class="ch-desc">${c.desc}</p>
        <div class="ch-meta">
            <span>⏱️ ${c.duration}</span>
            <span class="ch-pts">+${c.reward} pts</span>
        </div>
        <div class="ch-actions">${btnHtml}</div>
    </div>`;
}

// ── Accept Challenge → sets status to "inprogress" ───────────
window.acceptChallenge = async function (id) {
    await setDoc(doc(db, 'users', currentUID, 'challenges', id), {
        status: 'inprogress', acceptedAt: serverTimestamp()
    });
    showToast('⏳ Challenge accepted! Complete it and submit proof.');
    renderChallenges();
};

// ── Cancel ───────────────────────────────────────────────────
window.cancelChallenge = async function (id) {
    if (!confirm('Cancel this challenge?')) return;
    await setDoc(doc(db, 'users', currentUID, 'challenges', id), { status: 'none' });
    renderChallenges();
};

// ── Proof Modal ───────────────────────────────────────────────
window.openProofModal = function (id, name, reward) {
    document.getElementById('proof-challenge-id').value     = id;
    document.getElementById('proof-challenge-reward').value = reward;
    document.getElementById('proof-title').innerText = '📸 Complete: ' + name;
    document.getElementById('proof-overlay').style.display  = 'flex';
    document.body.style.overflow = 'hidden';
    proofFile = null;
    document.getElementById('proof-file-name').innerText = '';
    document.getElementById('proof-preview').style.display = 'none';
    document.getElementById('proof-file').value = '';
};

window.closeProofModal = function () {
    document.getElementById('proof-overlay').style.display = 'none';
    document.body.style.overflow = '';
};

document.addEventListener('DOMContentLoaded', () => {
    const fi = document.getElementById('proof-file');
    if (fi) fi.addEventListener('change', e => {
        proofFile = e.target.files[0];
        if (!proofFile) return;
        document.getElementById('proof-file-name').innerText = '📎 ' + proofFile.name;
        if (proofFile.type.startsWith('image/')) {
            const img = document.getElementById('proof-preview');
            img.src = URL.createObjectURL(proofFile);
            img.style.display = 'block';
        }
    });
});

// ── Submit Proof → marks as completed ────────────────────────
window.submitProof = async function () {
    const id     = document.getElementById('proof-challenge-id').value;
    const reward = parseInt(document.getElementById('proof-challenge-reward').value);

    if (!proofFile) { showToast('⚠️ Please upload a photo or video as proof!'); return; }

    const btn = document.querySelector('#proof-overlay .upload-submit-btn');
    btn.disabled = true; btn.innerText = 'Submitting...';

    // Upload proof to Storage
    const storageRef = ref(storage, `proofs/${currentUID}/${id}_${Date.now()}`);
    const result     = await uploadBytes(storageRef, proofFile);
    const proofURL   = await getDownloadURL(result.ref);

    // Mark complete
    await setDoc(doc(db, 'users', currentUID, 'challenges', id), {
        status: 'completed', completedAt: serverTimestamp(), proofURL
    });

    // Add points + update streak
    const userRef  = doc(db, 'users', currentUID);
    const userSnap = await getDoc(userRef);
    const data     = userSnap.data();
    const newPts   = (data.points || 0) + reward;

    await setDoc(userRef, { points: newPts }, { merge: true });
    document.getElementById('points-count').innerText = newPts;

    closeProofModal();
    renderChallenges();
    showToast(`🎉 Challenge Completed! +${reward} Points 🔥`);
    btn.disabled = false; btn.innerText = '✅ Mark as Complete';
};

// ── Filter ────────────────────────────────────────────────────
window.filterChallenges = function (cat, btn) {
    currentFilter = cat;
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderChallenges();
};

// ── Toast ─────────────────────────────────────────────────────
function showToast(msg) {
    const t = document.getElementById('upload-toast');
    if (!t) return;
    t.innerText = msg; t.style.display = 'block';
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.style.display = 'none'; }, 3500);
}
