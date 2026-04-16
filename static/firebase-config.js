// ===== FIREBASE CONFIG =====
import { initializeApp }             from "https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import { getFirestore }              from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { getStorage }                from "https://www.gstatic.com/firebasejs/10.13.2/firebase-storage.js";

const firebaseConfig = {
  apiKey           : "AIzaSyDNZHE1HyhgjnHtsHpGSGpBwA95lUectAc",
  authDomain       : "fitstreak-ed4f7.firebaseapp.com",
  projectId        : "fitstreak-ed4f7",
  storageBucket    : "fitstreak-ed4f7.firebasestorage.app",
  messagingSenderId: "97036401117",
  appId            : "1:97036401117:web:85cfcc28b2cff383b3de34",
  measurementId    : "G-N75XJ97ZX1"
};

const app            = initializeApp(firebaseConfig);
const auth           = getAuth(app);
const db             = getFirestore(app);
const storage        = getStorage(app);
const googleProvider = new GoogleAuthProvider();

export { auth, db, storage, googleProvider };
