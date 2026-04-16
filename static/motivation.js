// ===== MOTIVATION JS =====
import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";

const QUOTES = [
    { text: "Don't stop when you're tired. Stop when you're done!", author: "Unknown" },
    { text: "Your body can stand almost anything. It's your mind you have to convince.", author: "Unknown" },
    { text: "The only bad workout is the one that didn't happen.", author: "Unknown" },
    { text: "Success starts with self-discipline.", author: "Unknown" },
    { text: "Consistency is the key to progress.", author: "Unknown" },
    { text: "Push harder than yesterday if you want a different tomorrow.", author: "Unknown" },
    { text: "Wake up. Work out. Be better.", author: "Unknown" },
    { text: "Train insane or remain the same.", author: "Unknown" },
    { text: "The pain you feel today will be the strength you feel tomorrow.", author: "Arnold Schwarzenegger" },
    { text: "Strength does not come from the body. It comes from the will.", author: "Unknown" },
    { text: "No pain, no gain. Shut up and train.", author: "Unknown" },
    { text: "A one-hour workout is 4% of your day. No excuses.", author: "Unknown" },
];

const TIPS = [
    { icon:'💧', title:'Hydration', tip:'Drink at least 2-3 liters of water per day. Drink before and after every workout.' },
    { icon:'😴', title:'Rest Matters', tip:'8 hours of sleep is just as important as your workout. Muscles grow while you rest.' },
    { icon:'🥗', title:'Protein Intake', tip:'Eat protein within 30 minutes after workout — eggs, paneer, chicken, or a protein shake.' },
    { icon:'🔥', title:'Always Warm Up', tip:'Do a 5-minute warmup before every workout to avoid injury and improve performance.' },
    { icon:'📅', title:'Stay Consistent', tip:'Missing once is okay — missing twice becomes a habit. Build your routine and stick to it.' },
    { icon:'🧘', title:'Flexibility', tip:'Stretch or do yoga twice a week. A flexible body performs better and recovers faster.' },
];

// YouTube workout videos (embed IDs)
const VIDEOS = [
    { title:'Full Body HIIT Workout',    duration:'20 min', level:'Beginner',     youtubeId:'ml6cT4AZdqI', desc:'No equipment needed. Great for home workouts.' },
    { title:'Morning Yoga Flow',          duration:'15 min', level:'All Levels',   youtubeId:'v7AYKMP6rOE', desc:'Start your morning with an energizing yoga session.' },
    { title:'Leg Day Workout',            duration:'35 min', level:'Intermediate', youtubeId:'igkRp1_UGCE', desc:'Squats, lunges, deadlifts — complete leg blast.' },
    { title:'Upper Body Strength',        duration:'30 min', level:'Intermediate', youtubeId:'eMjyvIQbn9M', desc:'Chest, shoulders, arms — complete upper body session.' },
    { title:'10 Min Ab Workout',          duration:'10 min', level:'Beginner',     youtubeId:'DHD1-2P94DI', desc:'Core workout — no equipment, anywhere, anytime.' },
];

let quoteIndex = 0;

onAuthStateChanged(auth, async (user) => {
    if (!user) { window.location.href = '/login'; return; }

    const snap = await getDoc(doc(db, 'users', user.uid));
    const p = snap.data();
    const el = document.getElementById('nav-username');
    if (el) el.innerText = (p?.name || 'User').split(' ')[0];

    document.querySelectorAll('.sidebar a').forEach(l =>
        l.classList.toggle('active', l.getAttribute('href') === window.location.pathname));

    // Show today's quote based on day
    quoteIndex = new Date().getDay() % QUOTES.length;
    showQuote(quoteIndex);
    renderTips();
    renderVideos();
});

function showQuote(i) {
    const q = QUOTES[i];
    document.getElementById('daily-quote').innerText  = `"${q.text}"`;
    document.getElementById('quote-author').innerText = `— ${q.author}`;
}

window.newQuote = function () {
    quoteIndex = (quoteIndex + 1) % QUOTES.length;
    const card = document.querySelector('.quote-hero');
    card.style.opacity = '0';
    setTimeout(() => {
        showQuote(quoteIndex);
        card.style.opacity = '1';
    }, 200);
};

function renderTips() {
    document.getElementById('tips-list').innerHTML = TIPS.map(t => `
        <div class="tip-card">
            <div class="tip-icon">${t.icon}</div>
            <div class="tip-body">
                <strong>${t.title}</strong>
                <p>${t.tip}</p>
            </div>
        </div>`).join('');
}

function renderVideos() {
    document.getElementById('videos-list').innerHTML = VIDEOS.map(v => `
        <div class="video-card">
            <div class="video-meta">
                <div>
                    <h4>${v.title}</h4>
                    <p>${v.desc}</p>
                    <span class="video-tags">⏱️ ${v.duration} &nbsp;|&nbsp; 📊 ${v.level}</span>
                </div>
            </div>
            <div class="video-embed">
                <iframe
                    src="https://www.youtube.com/embed/${v.youtubeId}?rel=0&modestbranding=1"
                    title="${v.title}"
                    frameborder="0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowfullscreen>
                </iframe>
            </div>
        </div>`).join('');
}
