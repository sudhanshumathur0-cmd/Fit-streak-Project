// ===== AUTH GUARD - Include on every protected page =====
import { auth, db } from './firebase-config.js';
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";

// Redirect to login if not authenticated
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = '/login';
        return;
    }

    // Fetch user profile from Firestore
    const userRef  = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists()) {
        // New Google user — create profile
        await setDoc(userRef, {
            uid      : user.uid,
            name     : user.displayName || 'FitStreak User',
            email    : user.email,
            username : user.email.split('@')[0],
            bio      : '💪 FitStreak User',
            location : 'India',
            photoURL : user.photoURL || '',
            streak   : 0,
            points   : 0,
            workouts : 0,
            lastActive: null,
            joined   : serverTimestamp()
        });
    }

    const profile = userSnap.exists() ? userSnap.data() : (await getDoc(userRef)).data();

    // Make globally available
    window.currentUser    = { uid: user.uid, email: user.email, ...profile };
    window.firebaseUser   = user;

    // ── Streak logic (Duolingo-style) ──────────────────────
    // Streak increments only once per day. Resets if >1 day missed.
    window.updateStreak = async function () {
        const ref  = doc(db, 'users', user.uid);
        const snap = await getDoc(ref);
        const data = snap.data();

        const today     = new Date();
        today.setHours(0, 0, 0, 0);
        const todayMs   = today.getTime();

        const lastMs    = data.lastActive ? data.lastActive.toDate().setHours(0,0,0,0) : 0;
        const diffDays  = Math.round((todayMs - lastMs) / 86400000);

        let newStreak = data.streak || 0;
        if (diffDays === 0) return newStreak;          // already active today
        if (diffDays === 1) newStreak += 1;            // consecutive day
        else                newStreak  = 1;            // missed day(s) — reset

        await setDoc(ref, {
            streak     : newStreak,
            lastActive : serverTimestamp()
        }, { merge: true });

        window.currentUser.streak = newStreak;
        return newStreak;
    };

    // ── Helpers ─────────────────────────────────────────────
    window.addUserPoints = async function (pts) {
        const ref  = doc(db, 'users', user.uid);
        const snap = await getDoc(ref);
        const newPts = (snap.data().points || 0) + pts;
        await setDoc(ref, { points: newPts }, { merge: true });
        window.currentUser.points = newPts;
        const el = document.getElementById('points-count');
        if (el) el.innerText = newPts;
        return newPts;
    };

    window.logoutUser = async function () {
        if (confirm('Are you sure you want to logout?')) {
            await signOut(auth);
            window.location.href = '/login';
        }
    };

    window.showToast = function (msg, duration = 3500) {
        const t = document.getElementById('upload-toast') || document.getElementById('toast');
        if (!t) return;
        t.innerText = msg;
        t.style.display = 'block';
        clearTimeout(t._timer);
        t._timer = setTimeout(() => { t.style.display = 'none'; }, duration);
    };

    window.highlightSidebar = function () {
        const path = window.location.pathname;
        document.querySelectorAll('.sidebar a').forEach(link => {
            link.classList.remove('active');
            if (link.getAttribute('href') === path) link.classList.add('active');
        });
    };

    // Set navbar name
    document.addEventListener('DOMContentLoaded', () => {
        const el = document.getElementById('nav-username');
        if (el) el.innerText = (profile.name || user.displayName || 'User').split(' ')[0];
        highlightSidebar();
    });
});
