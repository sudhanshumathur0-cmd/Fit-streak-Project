// ===== HOME PAGE JS =====
import { auth, db, storage } from './firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import {
    collection, addDoc, getDocs, doc, updateDoc, deleteDoc,
    query, orderBy, serverTimestamp, getDoc, setDoc, arrayUnion, arrayRemove
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-storage.js";

let currentUID = null;
let selectedFile = null;

// ── Wait for auth ────────────────────────────────────────────
onAuthStateChanged(auth, async (user) => {
    if (!user) { window.location.href = '/login'; return; }
    currentUID = user.uid;

    const userRef  = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);
    const profile  = userSnap.data();

    // UI name
    const el = document.getElementById('nav-username');
    if (el) el.innerText = (profile?.name || 'User').split(' ')[0];

    // Streak update
    const newStreak = await updateStreak(user.uid, profile);
    document.getElementById('streak-count').innerText   = newStreak;
    document.getElementById('points-count').innerText   = profile?.points   || 0;
    document.getElementById('workouts-count').innerText = profile?.workouts || 0;

    setDailyTask();
    renderFeed();

    // Sidebar
    document.querySelectorAll('.sidebar a').forEach(l => {
        l.classList.toggle('active', l.getAttribute('href') === window.location.pathname);
    });
});

// ── Streak Logic (Duolingo-style) ───────────────────────────
async function updateStreak(uid, profile) { 
    const today    = new Date(); today.setHours(0,0,0,0);
    const todayMs  = today.getTime();
    const lastMs   = profile?.lastActive?.toDate
        ? new Date(profile.lastActive.toDate()).setHours(0,0,0,0)
        : 0;
    const diff = Math.round((todayMs - lastMs) / 86400000);

    let streak = profile?.streak || 0;
    if (diff === 0) return streak;              // Already active today
    if (diff === 1) streak += 1;               // Consecutive day ✅
    else streak = 1;                           // Missed → reset to 1

    await setDoc(doc(db, 'users', uid), { streak, lastActive: serverTimestamp() }, { merge: true });
    return streak;
}

// ── Daily Task ───────────────────────────────────────────────
const DAILY_TASKS = [
    'Complete 50 Push-Ups!', 'Do 100 Squats!', 'Run for 20 minutes!',
    'Hold Plank 3x 1 Min', '30 Min Yoga Flow', '15 Pull-Ups!',
    'Jump Rope 10 Minutes', '2km Morning Walk'
];

function setDailyTask() {
    const day = new Date().getDay();
    document.getElementById('daily-task-text').innerText = DAILY_TASKS[day];
}

window.completeDailyTask = async function () {
    const today = new Date().toDateString();
    const key   = 'fsDailyDone_' + currentUID;
    if (localStorage.getItem(key) === today) {
        showToast('✅ Already completed today\'s task!'); return;
    }
    localStorage.setItem(key, today);
    await addUserPoints(25);
    const snap = await getDoc(doc(db, 'users', currentUID));
    const streak = await updateStreak(currentUID, snap.data());
    document.getElementById('streak-count').innerText = streak;
    showToast('🔥 Daily Task Complete! +25 Points | Streak: ' + streak + ' days!');
};

// ── Feed ─────────────────────────────────────────────────────
async function renderFeed() {
    const feed  = document.getElementById('posts-feed');
    const empty = document.getElementById('empty-feed');
    const q     = query(collection(db, 'posts'), orderBy('createdAt', 'desc'));
    const snap  = await getDocs(q);

    if (snap.empty) { empty.style.display = 'block'; feed.style.display = 'none'; return; }
    empty.style.display = 'none'; feed.style.display = 'block';
    feed.innerHTML = '';

    const typeLabel = { gym:'🏋️ Gym', running:'🏃 Running', yoga:'🧘 Yoga', sports:'⚽ Sports', cycling:'🚴 Cycling', other:'💪 Other' };

    snap.forEach(postDoc => {
        const p    = postDoc.data();
        const pid  = postDoc.id;
        const isMe = p.uid === currentUID;
        const liked = (p.likedBy || []).includes(currentUID);
        const time  = p.createdAt?.toDate ? p.createdAt.toDate().toLocaleString('en-IN') : 'Just now';

        const card = document.createElement('div');
        card.className = 'post-card';
        card.id = 'post-' + pid;
        card.innerHTML = `
            <div class="post-user">
                <div class="avatar">${p.userInitial || '💪'}</div>
                <div>
                    <strong>${p.userName || 'FitUser'}</strong>
                    <span class="post-meta"> • ${typeLabel[p.type] || '💪'}</span>
                    <br><small style="color:#888;">${time}${p.duration && p.duration !== 'N/A' ? ' • ⏱️ ' + p.duration : ''}</small>
                </div>
                ${isMe ? `<div class="post-menu">
                    <button onclick="openEditPost('${pid}','${escapeHtml(p.caption)}')" title="Edit">✏️</button>
                    <button onclick="deletePost('${pid}')" title="Delete">🗑️</button>
                </div>` : ''}
            </div>
            ${p.mediaURL
                ? (p.mediaType === 'video'
                    ? `<video src="${p.mediaURL}" controls class="post-media"></video>`
                    : `<img src="${p.mediaURL}" class="post-media" alt="workout">`)
                : `<div class="video-placeholder"><span>${typeLabel[p.type] || '💪'} ${escapeHtml(p.caption)}</span></div>`}
            <p class="post-caption">${escapeHtml(p.caption)}</p>
            <div class="post-actions">
                <button onclick="likePost('${pid}')" class="btn-icon ${liked ? 'liked' : ''}">
                    ${liked ? '❤️' : '🤍'} <span id="likes-${pid}">${(p.likedBy||[]).length}</span>
                </button>
                <button onclick="toggleComments('${pid}')" class="btn-icon">💬 ${(p.comments||[]).length}</button>
                <button onclick="sharePost()" class="btn-icon">🔗 Share</button>
            </div>
            <div id="comments-${pid}" style="display:none;margin-top:12px;">
                <div id="comments-list-${pid}">
                    ${(p.comments||[]).map((c,ci) => `
                        <div class="comment-item" id="cmt-${pid}-${ci}">
                            <strong>${escapeHtml(c.user)}:</strong>
                            <span id="cmt-text-${pid}-${ci}">${escapeHtml(c.text)}</span>
                            ${c.uid === currentUID ? `
                                <button onclick="editComment('${pid}',${ci})" style="background:none;border:none;color:#888;cursor:pointer;font-size:12px;">✏️</button>
                                <button onclick="deleteComment('${pid}',${ci})" style="background:none;border:none;color:#888;cursor:pointer;font-size:12px;">🗑️</button>
                            ` : ''}
                        </div>`).join('')}
                </div>
                <div class="comment-section">
                    <input type="text" id="cmt-input-${pid}" placeholder="Write a comment..." onkeypress="if(event.key==='Enter')postComment('${pid}')">
                    <button onclick="postComment('${pid}')">Post</button>
                </div>
            </div>`;
        feed.appendChild(card);
    });
}

function escapeHtml(s = '') {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── Like ─────────────────────────────────────────────────────
window.likePost = async function (pid) {
    const ref  = doc(db, 'posts', pid);
    const snap = await getDoc(ref);
    const data = snap.data();
    const liked = (data.likedBy||[]).includes(currentUID);

    if (liked) {
        await updateDoc(ref, { likedBy: arrayRemove(currentUID) });
    } else {
        await updateDoc(ref, { likedBy: arrayUnion(currentUID) });
        await addUserPoints(5);
        showToast('❤️ Liked! +5 Points');
    }
    renderFeed();
};

// ── Comments ─────────────────────────────────────────────────
window.toggleComments = function (pid) {
    const s = document.getElementById('comments-' + pid);
    s.style.display = s.style.display === 'none' ? 'block' : 'none';
};

window.postComment = async function (pid) {
    const input = document.getElementById('cmt-input-' + pid);
    const text  = input.value.trim();
    if (!text) return;

    const snap    = await getDoc(doc(db, 'users', currentUID));
    const profile = snap.data();
    const ref     = doc(db, 'posts', pid);
    const postSnap = await getDoc(ref);
    const comments = postSnap.data().comments || [];

    comments.push({ uid: currentUID, user: profile.name.split(' ')[0], text, time: new Date().toISOString() });
    await updateDoc(ref, { comments });
    await addUserPoints(10);
    input.value = '';
    renderFeed();
    showToast('💬 Comment posted! +10 Points');
    setTimeout(() => {
        const s = document.getElementById('comments-' + pid);
        if (s) s.style.display = 'block';
    }, 100);
};

window.editComment = async function (pid, ci) {
    const span = document.getElementById(`cmt-text-${pid}-${ci}`);
    const orig = span.innerText;
    const input = document.createElement('input');
    input.type = 'text'; input.value = orig; input.style.cssText = 'flex:1;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);border-radius:6px;padding:4px 8px;color:white;';
    span.replaceWith(input);
    input.focus();
    input.onblur = async () => {
        const newText = input.value.trim();
        if (!newText || newText === orig) { input.replaceWith(span); return; }
        const ref   = doc(db, 'posts', pid);
        const snap  = await getDoc(ref);
        const comments = snap.data().comments || [];
        if (comments[ci]?.uid === currentUID) {
            comments[ci].text = newText;
            await updateDoc(ref, { comments });
            showToast('✅ Comment updated!');
        }
        renderFeed();
    };
};

window.deleteComment = async function (pid, ci) {
    if (!confirm('Delete this comment?')) return;
    const ref   = doc(db, 'posts', pid);
    const snap  = await getDoc(ref);
    const comments = (snap.data().comments || []).filter((_, i) => i !== ci);
    await updateDoc(ref, { comments });
    renderFeed();
    showToast('🗑️ Comment deleted.');
};

// ── Edit / Delete Post ───────────────────────────────────────
window.openEditPost = function (pid, caption) {
    document.getElementById('edit-post-id').value = pid;
    document.getElementById('edit-caption').value = caption;
    document.getElementById('edit-post-overlay').classList.add('active');
    document.body.style.overflow = 'hidden';
};

window.closeEditPost = function () {
    document.getElementById('edit-post-overlay').classList.remove('active');
    document.body.style.overflow = '';
};

window.saveEditPost = async function () {
    const pid     = document.getElementById('edit-post-id').value;
    const caption = document.getElementById('edit-caption').value.trim();
    if (!caption) { showToast('⚠️ Caption cannot be empty!'); return; }
    await updateDoc(doc(db, 'posts', pid), { caption });
    closeEditPost();
    renderFeed();
    showToast('✅ Post updated!');
};

window.deletePost = async function (pid) {
    if (!confirm('Are you sure you want to delete this post?')) return;
    await deleteDoc(doc(db, 'posts', pid));
    const snap = await getDoc(doc(db, 'users', currentUID));
    const w = Math.max(0, (snap.data().workouts || 1) - 1);
    await setDoc(doc(db, 'users', currentUID), { workouts: w }, { merge: true });
    document.getElementById('workouts-count').innerText = w;
    renderFeed();
    showToast('🗑️ Post deleted.');
};

// ── Share ─────────────────────────────────────────────────────
window.sharePost = function () {
    navigator.clipboard.writeText(window.location.href).catch(() => {});
    showToast('🔗 Link copied!');
};

// ── Upload Modal ─────────────────────────────────────────────
window.openUploadModal = function () {
    document.getElementById('upload-overlay').classList.add('active');
    document.body.style.overflow = 'hidden';
};
window.closeUploadModal = function () {
    document.getElementById('upload-overlay').classList.remove('active');
    document.body.style.overflow = '';
    resetForm();
};
function resetForm() {
    document.getElementById('upload-caption').value = '';
    document.getElementById('workout-type').selectedIndex = 0;
    document.getElementById('workout-duration').value = '';
    document.getElementById('upload-preview').style.display = 'none';
    document.getElementById('upload-preview-video').style.display = 'none';
    document.getElementById('drop-zone-text').style.display = 'block';
    document.getElementById('file-name-display').innerText = '';
    document.getElementById('upload-file-input').value = '';
    selectedFile = null;
}

window.triggerFileInput = function () { document.getElementById('upload-file-input').click(); };

document.addEventListener('DOMContentLoaded', () => {
    const fi = document.getElementById('upload-file-input');
    if (fi) fi.addEventListener('change', e => handleFile(e.target.files[0]));

    const dz = document.getElementById('upload-drop-zone');
    if (dz) {
        dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('dragover'); });
        dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
        dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('dragover'); handleFile(e.dataTransfer.files[0]); });
    }
    document.getElementById('upload-overlay').addEventListener('click', e => { if (e.target.id === 'upload-overlay') closeUploadModal(); });
    document.getElementById('edit-post-overlay').addEventListener('click', e => { if (e.target.id === 'edit-post-overlay') closeEditPost(); });
});

function handleFile(file) {
    if (!file) return;
    selectedFile = file;
    document.getElementById('file-name-display').innerText = '📎 ' + file.name;
    document.getElementById('drop-zone-text').style.display = 'none';
    const img = document.getElementById('upload-preview');
    const vid = document.getElementById('upload-preview-video');
    const url = URL.createObjectURL(file);
    if (file.type.startsWith('image/')) { img.src = url; img.style.display = 'block'; vid.style.display = 'none'; }
    else if (file.type.startsWith('video/')) { vid.src = url; vid.style.display = 'block'; img.style.display = 'none'; }
    else { showToast('❌ Only image or video files!'); resetForm(); }
}

window.submitWorkout = async function () {
    const caption = document.getElementById('upload-caption').value.trim();
    const type    = document.getElementById('workout-type').value;
    const duration= document.getElementById('workout-duration').value.trim();

    if (!caption)  { showToast('⚠️ Please write a caption!'); return; }
    if (!type)     { showToast('⚠️ Please choose a workout type!'); return; }

    const btn = document.getElementById('post-btn');
    btn.disabled = true; btn.innerText = 'Posting...';

    const snap    = await getDoc(doc(db, 'users', currentUID));
    const profile = snap.data();

    let mediaURL = null, mediaType = null;
    if (selectedFile) {
        const storageRef = ref(storage, `posts/${currentUID}/${Date.now()}_${selectedFile.name}`);
        const result = await uploadBytes(storageRef, selectedFile);
        mediaURL  = await getDownloadURL(result.ref);
        mediaType = selectedFile.type.startsWith('video') ? 'video' : 'image';
    }

    const pointsMap = { gym:50, running:40, yoga:30, sports:35, cycling:40, other:25 };
    const pts = pointsMap[type] || 25;

    await addDoc(collection(db, 'posts'), {
        uid: currentUID, userName: profile.name,
        userInitial: profile.name.charAt(0).toUpperCase(),
        caption, type, duration: duration || 'N/A',
        mediaURL, mediaType,
        likedBy: [], comments: [],
        createdAt: serverTimestamp()
    });

    const newPts = (profile.points || 0) + pts;
    const newW   = (profile.workouts || 0) + 1;
    const streak = await updateStreak(currentUID, profile);
    await setDoc(doc(db, 'users', currentUID), { points: newPts, workouts: newW, streak }, { merge: true });

    document.getElementById('points-count').innerText   = newPts;
    document.getElementById('workouts-count').innerText = newW;
    document.getElementById('streak-count').innerText   = streak;

    closeUploadModal();
    renderFeed();
    showToast(`🔥 Posted! +${pts} Points | Streak: ${streak} days 🔥`);
    btn.disabled = false; btn.innerText = '🚀 Post Workout';
};

// ── Points helper ─────────────────────────────────────────────
async function addUserPoints(pts) {
    const snap = await getDoc(doc(db, 'users', currentUID));
    const newP = (snap.data().points || 0) + pts;
    await setDoc(doc(db, 'users', currentUID), { points: newP }, { merge: true });
    document.getElementById('points-count').innerText = newP;
}

// ── Toast ─────────────────────────────────────────────────────
function showToast(msg) {
    const t = document.getElementById('upload-toast');
    if (!t) return;
    t.innerText = msg; t.style.display = 'block';
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.style.display = 'none'; }, 3500);
}
