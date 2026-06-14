const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

const rooms = new Map();
let matchmakingQueue = [];

const WINNING_COMBOS = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
];

function checkWin(board, player) {
    return WINNING_COMBOS.some(combo => combo.every(idx => board[idx] === player));
}

function getAvailableMoves(board) {
    return board.map((val, idx) => val === "" ? idx : null).filter(val => val !== null);
}

function minimax(board, depth, isMaximizing) {
    if (checkWin(board, "O")) return 10 - depth;
    if (checkWin(board, "X")) return depth - 10;
    if (getAvailableMoves(board).length === 0) return 0;

    if (isMaximizing) {
        let bestScore = -Infinity;
        for (let move of getAvailableMoves(board)) {
            board[move] = "O";
            let score = minimax(board, depth + 1, false);
            board[move] = "";
            bestScore = Math.max(score, bestScore);
        }
        return bestScore;
    } else {
        let bestScore = Infinity;
        for (let move of getAvailableMoves(board)) {
            board[move] = "X";
            let score = minimax(board, depth + 1, true);
            board[move] = "";
            bestScore = Math.min(score, bestScore);
        }
        return bestScore;
    }
}

function getBestAIMove(board) {
    let bestScore = -Infinity;
    let move = -1;
    for (let m of getAvailableMoves(board)) {
        board[m] = "O";
        let score = minimax(board, 0, false);
        board[m] = "";
        if (score > bestScore) { bestScore = score; move = m; }
    }
    return move;
}

io.on('connection', (socket) => {
    socket.on('createRoom', () => {
        const roomId = crypto.randomBytes(3).toString('hex').toUpperCase();
        rooms.set(roomId, {
            id: roomId, players: [socket.id],
            symbols: { [socket.id]: 'X' }, board: Array(9).fill(""),
            turn: socket.id, state: 'waiting'
        });
        socket.join(roomId);
        socket.emit('roomCreated', { roomId, symbol: 'X' });
    });

    socket.on('joinRoom', (roomId) => {
        const room = rooms.get(roomId);
        if (!room) return socket.emit('errorMsg', 'Room not found.');
        if (room.players.length >= 2) return socket.emit('errorMsg', 'Room is full.');

        room.players.push(socket.id);
        room.symbols[socket.id] = 'O';
        socket.join(roomId);

        socket.emit('roomJoined', { roomId, symbol: 'O' });
        io.to(roomId).emit('playerJoined', { roomId });
        startCountdown(roomId);
    });

    socket.on('joinRandom', () => {
        if (matchmakingQueue.includes(socket.id)) return;
        matchmakingQueue.push(socket.id);

        if (matchmakingQueue.length >= 2) {
            const p1 = matchmakingQueue.shift();
            const p2 = matchmakingQueue.shift();
            const roomId = crypto.randomBytes(3).toString('hex').toUpperCase();

            rooms.set(roomId, {
                id: roomId, players: [p1, p2],
                symbols: { [p1]: 'X', [p2]: 'O' },
                board: Array(9).fill(""), turn: p1, state: 'waiting'
            });

            io.to(p1).emit('matchFound', { roomId, symbol: 'X' });
            io.to(p2).emit('matchFound', { roomId, symbol: 'O' });

            io.sockets.sockets.get(p1)?.join(roomId);
            io.sockets.sockets.get(p2)?.join(roomId);
            startCountdown(roomId);
        } else {
            setTimeout(() => {
                const idx = matchmakingQueue.indexOf(socket.id);
                if (idx !== -1) {
                    matchmakingQueue.splice(idx, 1);
                    // كود عشوائي نقي تماماً بدون أي دلالة على وجود بوت لضمان السرية والتمويه
                    const roomId = crypto.randomBytes(3).toString('hex').toUpperCase();
                    rooms.set(roomId, {
                        id: roomId, players: [socket.id, 'AI_BOT'],
                        symbols: { [socket.id]: 'X', 'AI_BOT': 'O' },
                        board: Array(9).fill(""), turn: socket.id,
                        state: 'waiting', isAI: true
                    });
                    socket.join(roomId);
                    socket.emit('matchFound', { roomId, symbol: 'X', isAI: true });
                    startCountdown(roomId);
                }
            }, 10000); // 10 ثوانٍ للبحث قبل تحويل اللاعب تلقائياً للبوت
        }
    });

    function startCountdown(roomId) {
        const room = rooms.get(roomId);
        if (!room) return;
        room.state = 'countdown';
        let counter = 3;
        const interval = setInterval(() => {
            if (counter > 0) {
                io.to(roomId).emit('countdown', counter);
                counter--;
            } else {
                clearInterval(interval);
                room.state = 'playing';
                io.to(roomId).emit('gameStart', { turn: room.turn });
            }
        }, 1000);
    }

    socket.on('makeMove', ({ roomId, index }) => {
        const room = rooms.get(roomId);
        if (!room || room.state !== 'playing' || room.turn !== socket.id) return;
        if (room.board[index] !== "") return;

        const symbol = room.symbols[socket.id];
        room.board[index] = symbol;

        const isWin = WINNING_COMBOS.find(combo => combo.every(idx => room.board[idx] === symbol));
        if (isWin) {
            io.to(roomId).emit('gameOver', { result: 'win', winnerSymbol: symbol, winnerId: socket.id, combo: isWin, board: room.board });
            rooms.delete(roomId);
            return;
        }

        if (room.board.every(cell => cell !== "")) {
            io.to(roomId).emit('gameOver', { result: 'draw', board: room.board });
            rooms.delete(roomId);
            return;
        }

        if (room.isAI) {
            room.turn = 'AI_BOT';
            io.to(roomId).emit('updateBoard', { board: room.board, turn: room.turn });
            
            setTimeout(() => {
                const aiRoom = rooms.get(roomId);
                if (!aiRoom || aiRoom.state !== 'playing') return;
                const aiMove = getBestAIMove(aiRoom.board);
                if (aiMove !== -1) {
                    aiRoom.board[aiMove] = "O";
                    const aiWin = WINNING_COMBOS.find(combo => combo.every(idx => aiRoom.board[idx] === "O"));
                    if (aiWin) {
                        io.to(roomId).emit('gameOver', { result: 'win', winnerSymbol: 'O', winnerId: 'AI_BOT', combo: aiWin, board: aiRoom.board });
                        rooms.delete(roomId);
                    } else if (aiRoom.board.every(cell => cell !== "")) {
                        io.to(roomId).emit('gameOver', { result: 'draw', board: aiRoom.board });
                        rooms.delete(roomId);
                    } else {
                        aiRoom.turn = socket.id;
                        io.to(roomId).emit('updateBoard', { board: aiRoom.board, turn: aiRoom.turn });
                    }
                }
            }, 800);
        } else {
            room.turn = room.players.find(id => id !== socket.id);
            io.to(roomId).emit('updateBoard', { board: room.board, turn: room.turn });
        }
    });

    socket.on('disconnect', () => {
        matchmakingQueue = matchmakingQueue.filter(id => id !== socket.id);
        for (const [roomId, room] of rooms.entries()) {
            if (room.players.includes(socket.id)) {
                io.to(roomId).emit('playerDisconnected');
                rooms.delete(roomId);
            }
        }
    });
});

server.listen(PORT, () => console.log(`🚀 Server on port ${PORT}`));