const jwt = require('jsonwebtoken');
const dotenv = require('dotenv');
dotenv.config();

function authorizeSocket(socket) {
  return new Promise((resolve, reject) => {
    const token = (socket.handshake && socket.handshake.auth && socket.handshake.auth.token) || null;
    if (!token) return reject(new Error('No token'));
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET || 'change_this_secret');
      socket.userId = payload.id;
      resolve();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = { authorizeSocket };
