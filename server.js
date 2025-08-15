const express = require('express');
const http = require('http');
const { Server } = require("socket.io");
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*", // In production, restrict this to your app's domain
    methods: ["GET", "POST"]
  }
});

// This will store the socket IDs for connected users
const userSockets = {};

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  // Event to allow a user to register their ID
  socket.on('register', (userId) => {
    userSockets[userId] = socket.id;
    socket.userId = userId; // Store userId on the socket for easy access
    console.log(`User registered: ${userId} with socket ID: ${socket.id}`);
    // Let the client know registration was successful
    socket.emit('register-success');
  });

  // Main signaling logic
  socket.on('call-user', (data) => {
    const { calleeId, offer } = data;
    const calleeSocketId = userSockets[calleeId];

    if (calleeSocketId) {
      console.log(`Forwarding call from ${socket.userId} to ${calleeId}`);
      io.to(calleeSocketId).emit('call-incoming', {
        callerId: socket.userId,
        offer: offer
      });
    } else {
        // Inform caller that the user is not available
        socket.emit('call-failed', { message: 'User is not online.' });
    }
  });

  socket.on('make-answer', (data) => {
    const { callerId, answer } = data;
    const callerSocketId = userSockets[callerId];
    if (callerSocketId) {
      console.log(`Forwarding answer from ${socket.userId} to ${callerId}`);
      io.to(callerSocketId).emit('answer-made', {
        calleeId: socket.userId,
        answer: answer
      });
    }
  });

  socket.on('ice-candidate', (data) => {
    const { targetId, candidate } = data;
    const targetSocketId = userSockets[targetId];
    if (targetSocketId) {
        // Forward the ICE candidate to the other peer
        io.to(targetSocketId).emit('ice-candidate', {
            senderId: socket.userId,
            candidate: candidate
        });
    }
  });
  
  socket.on('hang-up', (data) => {
    const { targetId } = data;
    const targetSocketId = userSockets[targetId];
    if (targetSocketId) {
      io.to(targetSocketId).emit('hang-up');
    }
  });


  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
    if (socket.userId) {
      // Remove the user from our mapping on disconnect
      delete userSockets[socket.userId];
    }
  });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => console.log(`Signaling server is running on port ${PORT}`));