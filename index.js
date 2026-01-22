const express = require('express');
const http = require('http');
const cors = require('cors');
const mongoose = require('mongoose');
const socketio = require('socket.io');
const dotenv = require('dotenv');
const authRoutes = require('./routes/auth');
const msgRoutes = require('./routes/messages');
const userRoutes = require('./routes/users');
const { authorizeSocket } = require('./utils/auth-socket');
const adminRoutes = require('./routes/admin');
const groupsRoutes = require('./routes/groups');

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());
app.use('/api/admin', adminRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/messages', msgRoutes);
app.use('/api/users', userRoutes);
app.use('/api/groups', groupsRoutes);

const server = http.createServer(app);
const io = new socketio.Server(server, { cors: { origin: '*' } });
app.locals.io = io;

// make Message model available for socket handlers
const Message = require('./models/Message');

const onlineUsers = new Map();

io.use(async (socket, next) => {
  try {
    await authorizeSocket(socket);
    next();
  } catch (err) {
    next(new Error('Authentication error'));
  }
});

io.on('connection', (socket) => {
  const userId = socket.userId;
  onlineUsers.set(userId, socket.id);
  console.log('User connected', userId);

  socket.on('private_message', ({ to, content }) => {
    // persist message and emit saved document (so it has _id and timestamps)
    (async () => {
      try {
        const saved = await Message.create({ from: userId, to, content });
        const payload = {
          _id: saved._id,
          from: saved.from,
          to: saved.to,
          content: saved.content,
          createdAt: saved.createdAt,
          isDeleted: saved.isDeleted || false
        };
        const toSocket = onlineUsers.get(to);
        if (toSocket) io.to(toSocket).emit('private_message', payload);
        socket.emit('private_message', payload);
      } catch (err) {
        console.error('Socket message save error', err);
      }
    })();
  });

  socket.on('disconnect', () => {
    onlineUsers.delete(userId);
    console.log('User disconnected', userId);
  });
});

const PORT = process.env.PORT || 5000;
const MONGO = process.env.MONGO_URI || 'mongodb://localhost:27017/chatdb';

mongoose.connect(MONGO)
  .then(() => {
    console.log('MongoDB connected');
    server.listen(PORT, () => {
      console.log('Server running on', PORT);
    });
  })
  .catch(err => console.error(err));
