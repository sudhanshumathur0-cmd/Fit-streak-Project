// ===== PROFILE JS =====
import { auth, db, storage } from './firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import { doc, getDoc, setDoc, collection, getDocs } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-storage.js";

let currentUID = null;

onAuthStateChanged(auth, async (user) => {
    if (!user) { window.location.href = '/login'; return; }
    currentUID = user.uid;

    document.querySelectorAll('.sidebar a').forEach(l =>
        l.classList.toggle('active', l.getAttribute('href') === window.location.pathname));

    await loadAll();
});

async function loadAll() {
    const snap = await getDoc(doc(db, 'users', currentUID));
    const p    = snap.data();

    // Navbar
    const navEl = document.getElementById('nav-username');
    if (navEl) navEl.innerText = (p?.name || 'User').split(' ')[0];

    // Profile card
    document.getElementById('display-name').innerText     = p?.name     || 'User';
    document.getElementById('display-bio').innerText      = p?.bio      || '💪 FitStreak User';
    document.getElementById('display-location').innerText = p?.location ? '📍 ' + p.location : '';
    document.getElementById('display-joined').innerText   = p?.joined
        ? (p.joined.toDate ? p.joined.toDate().toLocaleDateString('en-IN') : p.joined)
        : 'Recently';

    if (p?.photoURL) document.getElementById('profile-img').src = p.photoURL;

    // Stats
    document.getElementById('profile-streak').innerText   = p?.streak   || 0;
    document.getElementById('profile-points').innerText   = p?.points   || 0;
    document.getElementById('profile-workouts').innerText = p?.workouts || 0;

    const frSnap = await getDocs(collection(db, 'users', currentUID, 'friends'));
    document.getElementById('profile-friends').innerText = frSnap.size;

    renderBadges(p);
}

// ── Badges ────────────────────────────────────────────────────
const ALL_BADGES = [
    { icon:'🏃', name:'First Workout',  check:(p) => (p.workouts||0) >= 1,   tip:'Uploaded your first workout!' },
    { icon:'🔥', name:'7 Day Streak',   check:(p) => (p.streak||0)   >= 7,   tip:'7 day streak achieved!' },
    { icon:'⚡', name:'30 Day Streak',  check:(p) => (p.streak||0)   >= 30,  tip:'30 days strong!' },
    { icon:'🏆', name:'100 Points',     check:(p) => (p.points||0)   >= 100, tip:'Earned 100 points!' },
    { icon:'💎', name:'500 Points',     check:(p) => (p.points||0)   >= 500, tip:'500 points — Legend!' },
    { icon:'👑', name:'1000 Points',    check:(p) => (p.points||0)   >= 1000,tip:'1000 points — Champion!' },
    { icon:'📸', name:'5 Workouts',     check:(p) => (p.workouts||0) >= 5,   tip:'5 workouts uploaded!' },
    { icon:'🌟', name:'10 Workouts',    check:(p) => (p.workouts||0) >= 10,  tip:'10 workouts done!' },
];

function renderBadges(profile) {
    const grid = document.getElementById('badges-grid');
    grid.innerHTML = ALL_BADGES.map(b => {
        const earned = b.check(profile);
        return `<div class="badge-item ${earned ? '' : 'locked'}" title="${earned ? b.tip : '🔒 Not earned yet'}">
            <span class="badge-icon">${earned ? b.icon : '🔒'}</span>
            <span class="badge-name">${b.name}</span>
        </div>`;
    }).join('');
}

// ── Edit Profile ──────────────────────────────────────────────
window.openEditModal = async function () {
    const snap = await getDoc(doc(db, 'users', currentUID));
    const p    = snap.data();
    document.getElementById('edit-name').value     = p?.name     || '';
    document.getElementById('edit-bio').value      = p?.bio      || '';
    document.getElementById('edit-location').value = p?.location || '';
    document.getElementById('edit-overlay').classList.add('active');
    document.body.style.overflow = 'hidden';
};

window.closeEditModal = function () {
    document.getElementById('edit-overlay').classList.remove('active');
    document.body.style.overflow = '';
};

window.saveProfile = async function () {
    const name = document.getElementById('edit-name').value.trim();
    if (!name) { showToast('⚠️ Name is required!'); return; }

    await setDoc(doc(db, 'users', currentUID), {
        name,
        bio      : document.getElementById('edit-bio').value.trim()      || '💪 FitStreak User',
        location : document.getElementById('edit-location').value.trim() || 'India',
    }, { merge: true });

    closeEditModal();
    await loadAll();
    showToast('✅ Profile updated!');
};

// ── Change Photo ──────────────────────────────────────────────
window.changeProfilePhoto = async function (event) {
    const file = event.target.files[0];
    if (!file) return;

    showToast('⏳ Uploading photo...');
    const storageRef = ref(storage, `profilePhotos/${currentUID}`);
    const result     = await uploadBytes(storageRef, file);
    const url        = await getDownloadURL(result.ref);

    await setDoc(doc(db, 'users', currentUID), { photoURL: url }, { merge: true });
    document.getElementById('profile-img').src = url;
    showToast('📷 Profile photo updated!');
};

// ── Toast ─────────────────────────────────────────────────────
function showToast(msg) {
    const t = document.getElementById('upload-toast');
    if (!t) return;
    t.innerText = msg; t.style.display = 'block';
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.style.display = 'none'; }, 3500);
}
