// ===== LOGIN PAGE JS =====
import { auth, db, googleProvider } from './firebase-config.js';
import {
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signInWithPopup,
    sendEmailVerification,
    onAuthStateChanged,
    fetchSignInMethodsForEmail
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import { doc, setDoc, getDoc, query, collection, where, getDocs, serverTimestamp }
    from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";

// Already logged in → redirect
onAuthStateChanged(auth, (user) => {
    if (user && user.emailVerified) window.location.href = '/';
});

// ── Tab Switch ──────────────────────────────────────────────
function switchTab(tab) {
    const isLogin = tab === 'login';
    document.querySelectorAll('.tab-btn').forEach((b, i) =>
        b.classList.toggle('active', isLogin ? i === 0 : i === 1));
    document.getElementById('login-section').classList.toggle('active', isLogin);
    document.getElementById('signup-section').classList.toggle('active', !isLogin);
    hideMessages();
}
window.switchTab = switchTab;

function showError(msg) {
    const b = document.getElementById('error-box');
    b.innerText = msg; b.style.display = 'block';
    document.getElementById('success-box').style.display = 'none';
}
function showSuccess(msg) {
    const b = document.getElementById('success-box');
    b.innerText = msg; b.style.display = 'block';
    document.getElementById('error-box').style.display = 'none';
}
function hideMessages() {
    document.getElementById('error-box').style.display   = 'none';
    document.getElementById('success-box').style.display = 'none';
}
function setLoading(btnId, loading) {
    const btn = document.getElementById(btnId);
    btn.disabled = loading;
    btn.style.opacity = loading ? '0.6' : '1';
}

// ── Check if username already taken ────────────────────────
async function isUsernameTaken(username) {
    const q    = query(collection(db, 'users'), where('username', '==', username));
    const snap = await getDocs(q);
    return !snap.empty;
}

// ── LOGIN ───────────────────────────────────────────────────
async function handleLogin() {
    const identifier = document.getElementById('login-identifier').value.trim();
    const password   = document.getElementById('login-password').value;

    if (!identifier || !password) { showError('⚠️ Please fill in all fields!'); return; }

    setLoading('login-btn', true);
    try {
        let email = identifier;

        // If not an email, look up by username
        if (!identifier.includes('@')) {
            const q    = query(collection(db, 'users'), where('username', '==', identifier));
            const snap = await getDocs(q);
            if (snap.empty) { showError('❌ Username not found!'); setLoading('login-btn', false); return; }
            email = snap.docs[0].data().email;
        }

        const cred = await signInWithEmailAndPassword(auth, email, password);

        if (!cred.user.emailVerified) {
            showError('⚠️ Please verify your email first. Check your inbox!');
            await auth.signOut();
            setLoading('login-btn', false);
            return;
        }
        window.location.href = '/';
    } catch (e) {
        const msgs = {
            'auth/user-not-found'  : '❌ No account with this email!',
            'auth/wrong-password'  : '❌ Incorrect password!',
            'auth/too-many-requests': '⚠️ Too many attempts. Try again later.',
            'auth/invalid-email'   : '❌ Invalid email address!'
        };
        showError(msgs[e.code] || '❌ Login failed: ' + e.message);
        setLoading('login-btn', false);
    }
}
window.handleLogin = handleLogin;

// ── SIGNUP ──────────────────────────────────────────────────
async function handleSignup() {
    const name     = document.getElementById('signup-name').value.trim();
    const email    = document.getElementById('signup-email').value.trim().toLowerCase();
    const username = document.getElementById('signup-username').value.trim().toLowerCase();
    const password = document.getElementById('signup-password').value;
    const confirm  = document.getElementById('signup-confirm').value;

    if (!name || !email || !username || !password || !confirm) {
        showError('⚠️ All fields are required!'); return;
    }
    if (username.length < 3) { showError('⚠️ Username must be at least 3 characters!'); return; }
    if (!/^[a-z0-9._]+$/.test(username)) { showError('⚠️ Username: only letters, numbers, . and _ allowed!'); return; }
    if (password.length < 6) { showError('⚠️ Password must be at least 6 characters!'); return; }
    if (password !== confirm) { showError('❌ Passwords do not match!'); return; }

    setLoading('signup-btn', true);
    try {
        if (await isUsernameTaken(username)) {
            showError('❌ Username already taken! Try another.'); setLoading('signup-btn', false); return;
        }

        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await sendEmailVerification(cred.user);

        // Create Firestore profile
        await setDoc(doc(db, 'users', cred.user.uid), {
            uid      : cred.user.uid,
            name, email, username,
            bio      : '💪 FitStreak User',
            location : 'India',
            photoURL : '',
            streak   : 0,
            points   : 0,
            workouts : 0,
            lastActive: null,
            joined   : serverTimestamp()
        });

        await auth.signOut();
        showSuccess('✅ Account created! A verification link has been sent to ' + email + '. Please verify to login.');
        setLoading('signup-btn', false);
    } catch (e) {
        const msgs = {
            'auth/email-already-in-use': '❌ This email is already registered!',
            'auth/invalid-email'        : '❌ Invalid email address!',
            'auth/weak-password'        : '⚠️ Password is too weak!'
        };
        showError(msgs[e.code] || '❌ ' + e.message);
        setLoading('signup-btn', false);
    }
}
window.handleSignup = handleSignup;

// ── GOOGLE LOGIN ────────────────────────────────────────────
async function handleGoogleLogin() {
    try {
        const result = await signInWithPopup(auth, googleProvider);
        const user   = result.user;

        // Create profile if first time
        const userRef  = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
            const username = user.email.split('@')[0].replace(/[^a-z0-9._]/gi, '').toLowerCase();
            await setDoc(userRef, {
                uid      : user.uid,
                name     : user.displayName || 'FitStreak User',
                email    : user.email,
                username,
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
        window.location.href = '/';
    } catch (e) {
        if (e.code !== 'auth/popup-closed-by-user') showError('❌ Google login failed: ' + e.message);
    }
}
window.handleGoogleLogin = handleGoogleLogin;

// Enter key support
document.addEventListener('keypress', (e) => {
    if (e.key !== 'Enter') return;
    if (document.getElementById('login-section').classList.contains('active')) handleLogin();
    else handleSignup();
});
