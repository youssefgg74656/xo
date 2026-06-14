// ================= SOCKET SAFE =================
let socket = null;
if (typeof io !== "undefined") {
    socket = io();
}

// ================= SOUND =================
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playSound(type) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === 'click') {
        osc.frequency.setValueAtTime(400, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.1);
    } else if (type === 'win') {
        osc.frequency.setValueAtTime(550, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1100, audioCtx.currentTime + 0.3);
        gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.4);
    }
}

function triggerVibrate() {
    if (navigator.vibrate) navigator.vibrate(120);
}

// ================= ELEMENTS =================
const splashScreen = document.getElementById('splash-screen');
const mainMenu = document.getElementById('main-menu');
const aiDifficultyMenu = document.getElementById('ai-difficulty-menu');
const onlineHub = document.getElementById('online-hub');
const statusPanel = document.getElementById('status-panel');
const gameArena = document.getElementById('game-arena');
const countdownLayer = document.getElementById('countdown-layer');
const countdownNumber = document.getElementById('countdown-number');
const endScreen = document.getElementById('end-screen');
const btnCopyCode = document.getElementById('btn-copy-code');

// ================= STATE =================
let currentMode = '';
let aiDifficulty = 'hard';
let currentTurn = 'X';
let localBoard = Array(9).fill("");

// ================= START =================
window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        splashScreen.style.opacity = '0';
        setTimeout(() => {
            splashScreen.classList.add('hidden');
            showScreen(mainMenu); // ✅ مهم جدًا
        }, 500);
    }, 2500);
});

// ================= SCREEN =================
function showScreen(screenToShow) {
    [mainMenu, aiDifficultyMenu, onlineHub, statusPanel, gameArena, endScreen, countdownLayer].forEach(s => {
        if (s) s.classList.add('hidden');
    });

    if (btnCopyCode) btnCopyCode.classList.add('hidden');

    if (screenToShow) screenToShow.classList.remove('hidden');
}

// ================= BUTTONS =================
document.getElementById('btn-ai-mode').onclick = () => {
    playSound('click');
    showScreen(aiDifficultyMenu);
};

document.getElementById('btn-one-device').onclick = () => {
    playSound('click');
    currentMode = 'local';
    startGame();
};

document.getElementById('btn-online-hub').onclick = () => {
    playSound('click');
    showScreen(onlineHub);
};

document.getElementById('btn-back-to-menu').onclick = () => {
    playSound('click');
    showScreen(mainMenu);
};

document.getElementById('btn-back-from-ai').onclick = () => {
    playSound('click');
    showScreen(mainMenu);
};

document.getElementById('btn-easy').onclick = () => {
    currentMode = 'ai';
    aiDifficulty = 'easy';
    startGame();
};

document.getElementById('btn-medium').onclick = () => {
    currentMode = 'ai';
    aiDifficulty = 'medium';
    startGame();
};

document.getElementById('btn-hard').onclick = () => {
    currentMode = 'ai';
    aiDifficulty = 'hard';
    startGame();
};

// ================= GAME =================
function startGame() {
    localBoard = Array(9).fill("");
    currentTurn = 'X';
    resetGridUI();

    showScreen(countdownLayer);

    let count = 3;
    countdownNumber.innerText = count;

    let timer = setInterval(() => {
        count--;
        if (count > 0) countdownNumber.innerText = count;
        else if (count === 0) countdownNumber.innerText = "GO!";
        else {
            clearInterval(timer);
            showScreen(gameArena);
        }
    }, 600);
}

// ================= GRID =================
document.querySelectorAll('.cell').forEach(cell => {
    cell.onclick = (e) => {
        const idx = parseInt(e.target.dataset.index);

        if (localBoard[idx] !== "") return;

        playSound('click');

        if (currentMode === 'ai' && currentTurn === 'O') return;

        makeMove(idx, currentTurn);

        if (checkWinner(currentTurn)) return;

        currentTurn = currentTurn === 'X' ? 'O' : 'X';

        if (currentMode === 'ai' && currentTurn === 'O') {
            setTimeout(aiMove, 300);
        }
    };
});

function makeMove(idx, symbol) {
    localBoard[idx] = symbol;

    const c = document.querySelector(`.cell[data-index="${idx}"]`);

    c.innerText = symbol;

    // ✅ أهم إصلاح (الألوان)
    c.className = `cell ${symbol}`;
}

// ================= WIN =================
function checkWinner(symbol) {
    const combos = [
        [0,1,2],[3,4,5],[6,7,8],
        [0,4,8],[2,4,6],
        [0,3,6],[1,4,7],[2,5,8]
    ];

    for (let combo of combos) {
        if (combo.every(i => localBoard[i] === symbol)) {

            combo.forEach(i => {
                document.querySelector(`.cell[data-index="${i}"]`)
                .classList.add('winner');
            });

            setTimeout(() => {
                showEnd(symbol + " WINS!");
            }, 400);

            return true;
        }
    }

    if (localBoard.every(c => c !== "")) {
        setTimeout(() => showEnd("DRAW"), 400);
        return true;
    }

    return false;
}

// ================= AI =================
function aiMove() {
    let empty = localBoard.map((v,i)=>v===""?i:null).filter(v=>v!==null);

    let move = empty[Math.floor(Math.random()*empty.length)];

    makeMove(move, "O");

    if (checkWinner("O")) return;

    currentTurn = 'X';
}

// ================= RESET =================
function resetGridUI() {
    document.querySelectorAll('.cell').forEach(c => {
        c.innerText = "";
        c.className = "cell"; // ✅ مهم للألوان
    });
}

// ================= END =================
function showEnd(msg) {
    const endStatus = document.getElementById('end-status');

    endStatus.innerText = msg;

    endScreen.classList.remove('hidden');
}

document.getElementById('btn-rematch').onclick = () => {
    showScreen(mainMenu);
};