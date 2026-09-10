import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { 
    getFirestore, collection, doc, addDoc, getDocs, deleteDoc, updateDoc
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyChmKCc7vZhIWnDHRfWA0srPnftYw2tzR0",
    authDomain: "flashcard-8fa52.firebaseapp.com",
    projectId: "flashcard-8fa52",
    storageBucket: "flashcard-8fa52.firebasestorage.app",
    messagingSenderId: "434379874259",
    appId: "1:434379874259:web:9e61b5436aa9e7600b9926",
    measurementId: "G-VPT5QK5G7M"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

let vocabulary = [];
let topics = [];
let addTopic = 'all';      // Chủ đề đang thêm từ ở page 1
let studyTopic = 'all';    // Chủ đề đang học ở page 2
let quizTopic = 'all';     // Chủ đề đang kiểm tra ở page 3
let currentIndex = 0;

// Quiz state
let quizQuestions = [];     // Danh sách câu hỏi của lượt hiện tại
let quizIndex = 0;
let quizWrong = [];         // Từ sai trong lượt hiện tại
let quizCorrectCount = 0;
let isRetryMode = false;    // Đang ở chế độ kiểm tra lại từ sai

// ============ ĐIỀU HƯỚNG PAGE ============
function showPage(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(pageId).classList.add('active');
    event.target.classList.add('active');

    if (pageId === 'page-study') renderFlashcard();
    if (pageId === 'page-quiz') resetQuizView();
}

// ============ TẢI DỮ LIỆU ============
async function loadData() {
    const snapshot = await getDocs(collection(db, "vocabulary"));
    vocabulary = [];
    snapshot.forEach(docSnap => {
        vocabulary.push({ id: docSnap.id, ...docSnap.data() });
    });
    topics = [...new Set(vocabulary.map(v => v.topic))].filter(Boolean);

    renderAddTopicChips();
    renderStudyTopicChips();
    renderQuizTopicChips();
    renderWordList();
    renderFlashcard();
}

// ============ TẠO CHỦ ĐỀ ============
function createTopic() {
    const input = document.getElementById('newTopicInput');
    const t = input.value.trim();
    if (!t) return;
    if (!topics.includes(t)) topics.push(t);
    addTopic = t;
    input.value = '';
    renderAddTopicChips();
    renderStudyTopicChips();
    renderQuizTopicChips();
}

// ============ THÊM TỪ ============
async function addWord() {
    const word = document.getElementById('wordInput').value.trim();
    const meaning = document.getElementById('meaningInput').value.trim();
    const example = document.getElementById('exampleInput').value.trim();
    if (!word || !meaning) return;

    let topicToUse = addTopic;
    if (topicToUse === 'all') {
        topicToUse = 'Chung';
        if (!topics.includes('Chung')) topics.push('Chung');
    }

    await addDoc(collection(db, "vocabulary"), {
        word, meaning, example,
        topic: topicToUse,
        interval: 0,
        nextReview: Date.now(),
        correctCount: 0,
        ease: 2.5,
        createdAt: Date.now()
    });

    document.getElementById('wordInput').value = '';
    document.getElementById('meaningInput').value = '';
    document.getElementById('exampleInput').value = '';

    await loadData();
}

// ============ XÓA 1 TỪ ============
async function deleteWord(id) {
    if (!confirm('Xóa từ này?')) return;
    await deleteDoc(doc(db, "vocabulary", id));
    await loadData();
}

// ============ DANH SÁCH TỪ ============
function renderWordList() {
    const container = document.getElementById('wordList');
    if (vocabulary.length === 0) {
        container.innerHTML = '<div style="padding:10px;color:#888;">Chưa có từ nào</div>';
        return;
    }
    const sorted = [...vocabulary].sort((a, b) => b.createdAt - a.createdAt);
    container.innerHTML = sorted.map(v => `
        <div class="word-item">
            <div class="word-info">
                <span class="word-en">${v.word}</span>
                <span class="word-vi">${v.meaning}</span>
                <span class="word-topic">${v.topic}</span>
            </div>
            <button class="delete-btn" onclick="deleteWord('${v.id}')">Xóa</button>
        </div>
    `).join('');
}

// ============ CHỦ ĐỀ CHIPS ============
function renderTopicChips(containerId, activeTopic, clickFn) {
    const container = document.getElementById(containerId);
    let html = `<div class="topic-chip ${activeTopic === 'all' ? 'active' : ''}" onclick="${clickFn}('all')">Tất cả</div>`;
    topics.forEach(t => {
        html += `<div class="topic-chip ${activeTopic === t ? 'active' : ''}" onclick="${clickFn}('${t.replace(/'/g, "\\'")}')">${t}</div>`;
    });
    container.innerHTML = html;
}

function renderAddTopicChips() {
    renderTopicChips('addTopicChips', addTopic, 'selectAddTopic');
}
function renderStudyTopicChips() {
    renderTopicChips('studyTopicChips', studyTopic, 'selectStudyTopic');
}
function renderQuizTopicChips() {
    renderTopicChips('quizTopicChips', quizTopic, 'selectQuizTopic');
}

function selectAddTopic(t) {
    addTopic = t;
    renderAddTopicChips();
}
function selectStudyTopic(t) {
    studyTopic = t;
    currentIndex = 0;
    renderStudyTopicChips();
    renderFlashcard();
}
function selectQuizTopic(t) {
    quizTopic = t;
    renderQuizTopicChips();
    resetQuizView();
}

// ============ LỌC TỪ ============
function getFilteredWords(topic) {
    if (topic === 'all') return vocabulary;
    return vocabulary.filter(v => v.topic === topic);
}

// ============ FLASHCARD ============
function renderFlashcard() {
    const words = getFilteredWords(studyTopic);
    if (words.length === 0) {
        document.getElementById('cardWord').textContent = 'Chưa có từ nào';
        document.getElementById('cardMeaning').textContent = 'Hãy thêm từ mới';
        document.getElementById('cardExample').textContent = '';
        document.getElementById('cardCounter').textContent = '0 / 0';
        return;
    }
    if (currentIndex >= words.length) currentIndex = 0;
    if (currentIndex < 0) currentIndex = 0;
    const card = words[currentIndex];
    document.getElementById('cardWord').textContent = card.word;
    document.getElementById('cardMeaning').textContent = card.meaning;
    document.getElementById('cardExample').textContent = card.example ? 'Ví dụ: ' + card.example : '';
    document.getElementById('cardCounter').textContent = `${currentIndex + 1} / ${words.length}`;
    document.querySelector('.flashcard').classList.remove('flipped');
}

function flipCard() {
    document.querySelector('.flashcard').classList.toggle('flipped');
}

function nextCard() {
    const words = getFilteredWords(studyTopic);
    if (words.length === 0) return;
    currentIndex = (currentIndex + 1) % words.length;
    renderFlashcard();
}

function prevCard() {
    const words = getFilteredWords(studyTopic);
    if (words.length === 0) return;
    currentIndex = (currentIndex - 1 + words.length) % words.length;
    renderFlashcard();
}

// ============ PHÁT ÂM ============
function speakWord() {
    const words = getFilteredWords(studyTopic);
    if (words.length === 0) return;
    speakText(words[currentIndex].word);
}
function speakQuizWord() {
    if (quizQuestions.length === 0) return;
    speakText(quizQuestions[quizIndex].word);
}
function speakText(text) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = 0.9;
    const voices = window.speechSynthesis.getVoices();
    const en = voices.find(v => v.lang === 'en-US' && v.name.includes('Google'))
            || voices.find(v => v.lang === 'en-US')
            || voices.find(v => v.lang.startsWith('en'));
    if (en) u.voice = en;
    window.speechSynthesis.speak(u);
}
window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();

// ============ QUIZ ============
function resetQuizView() {
    document.getElementById('quizStart').style.display = 'block';
    document.getElementById('quizRunning').style.display = 'none';
    document.getElementById('quizDone').style.display = 'none';
    isRetryMode = false;
}

function startQuiz() {
    const words = getFilteredWords(quizTopic);
    if (words.length === 0) {
        alert('Chưa có từ nào trong chủ đề này!');
        return;
    }

    // Xáo trộn
    quizQuestions = [...words].sort(() => Math.random() - 0.5);
    quizIndex = 0;
    quizWrong = [];
    quizCorrectCount = 0;
    isRetryMode = false;

    document.getElementById('quizStart').style.display = 'none';
    document.getElementById('quizRunning').style.display = 'block';
    document.getElementById('quizDone').style.display = 'none';

    showQuizQuestion();
}

function showQuizQuestion() {
    const q = quizQuestions[quizIndex];
    document.getElementById('quizProgress').textContent = `Câu ${quizIndex + 1} / ${quizQuestions.length}`;
    document.getElementById('quizWord').textContent = q.word;
    document.getElementById('quizInput').value = '';
    document.getElementById('quizInput').disabled = false;
    document.getElementById('quizResult').textContent = '';
    document.getElementById('nextQuizBtn').style.display = 'none';
}

async function checkAnswer() {
    const q = quizQuestions[quizIndex];
    const userAnswer = document.getElementById('quizInput').value.trim().toLowerCase();
    const correctAnswer = q.meaning.toLowerCase();
    const resultEl = document.getElementById('quizResult');

    document.getElementById('quizInput').disabled = true;

    if (userAnswer === correctAnswer) {
        resultEl.textContent = '✅ Chính xác!';
        resultEl.style.color = '#27ae60';
        quizCorrectCount++;
        await updateReviewSchedule(q, true);
    } else {
        resultEl.textContent = `❌ Sai! Đáp án: ${q.meaning}`;
        resultEl.style.color = '#e74c3c';
        quizWrong.push(q);
        await updateReviewSchedule(q, false);
    }

    document.getElementById('nextQuizBtn').style.display = 'inline-block';
}

function nextQuizQuestion() {
    quizIndex++;
    if (quizIndex >= quizQuestions.length) {
        finishQuiz();
    } else {
        showQuizQuestion();
    }
}

function finishQuiz() {
    document.getElementById('quizRunning').style.display = 'none';
    document.getElementById('quizDone').style.display = 'block';

    const total = quizQuestions.length;
    document.getElementById('quizSummary').textContent = 
        `Bạn đúng ${quizCorrectCount} / ${total} câu. Sai ${quizWrong.length} câu.`;

    if (quizWrong.length > 0) {
        let html = `<h4>❌ Các từ sai cần ôn lại:</h4>`;
        quizWrong.forEach(w => {
            html += `<div class="wrong-item"><strong>${w.word}</strong> — ${w.meaning}</div>`;
        });
        document.getElementById('wrongList').innerHTML = html;
        document.getElementById('retryWrongBtn').style.display = 'inline-block';
    } else {
        document.getElementById('wrongList').innerHTML = '<p style="color:#27ae60;font-weight:bold;">🎉 Tuyệt vời! Không có từ nào sai!</p>';
        document.getElementById('retryWrongBtn').style.display = 'none';
    }
}

function retryWrong() {
    // Chuyển danh sách từ sai thành danh sách câu hỏi mới
    if (quizWrong.length === 0) return;
    quizQuestions = [...quizWrong].sort(() => Math.random() - 0.5);
    quizIndex = 0;
    quizWrong = [];
    quizCorrectCount = 0;
    isRetryMode = true;

    document.getElementById('quizStart').style.display = 'none';
    document.getElementById('quizDone').style.display = 'none';
    document.getElementById('quizRunning').style.display = 'block';
    showQuizQuestion();
}

// ============ LỊCH ÔN TẬP ============
async function updateReviewSchedule(word, isCorrect) {
    let interval, correctCount, ease;
    if (isCorrect) {
        correctCount = (word.correctCount || 0) + 1;
        ease = word.ease || 2.5;
        if (correctCount === 1) interval = 1;
        else if (correctCount === 2) interval = 3;
        else if (correctCount === 3) interval = 7;
        else if (correctCount === 4) interval = 14;
        else interval = Math.round((word.interval || 1) * ease);
    } else {
        interval = 1;
        correctCount = 0;
        ease = Math.max(1.3, (word.ease || 2.5) - 0.2);
    }
    const nextReview = Date.now() + interval * 24 * 60 * 60 * 1000;
    await updateDoc(doc(db, "vocabulary", word.id), { interval, correctCount, ease, nextReview });
    const local = vocabulary.find(v => v.id === word.id);
    if (local) Object.assign(local, { interval, correctCount, ease, nextReview });
}

// ============ XÓA TẤT CẢ ============
async function resetData() {
    if (!confirm('Xóa TẤT CẢ từ vựng? Không thể hoàn tác!')) return;
    const snapshot = await getDocs(collection(db, "vocabulary"));
    const dels = [];
    snapshot.forEach(d => dels.push(deleteDoc(doc(db, "vocabulary", d.id))));
    await Promise.all(dels);
    vocabulary = [];
    topics = [];
    await loadData();
}

// ============ KHỞI TẠO ============
loadData();

window.showPage = showPage;
window.createTopic = createTopic;
window.addWord = addWord;
window.deleteWord = deleteWord;
window.selectAddTopic = selectAddTopic;
window.selectStudyTopic = selectStudyTopic;
window.selectQuizTopic = selectQuizTopic;
window.flipCard = flipCard;
window.nextCard = nextCard;
window.prevCard = prevCard;
window.speakWord = speakWord;
window.speakQuizWord = speakQuizWord;
window.startQuiz = startQuiz;
window.checkAnswer = checkAnswer;
window.nextQuizQuestion = nextQuizQuestion;
window.retryWrong = retryWrong;
window.resetData = resetData;