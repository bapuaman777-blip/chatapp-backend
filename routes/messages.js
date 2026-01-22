const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Message = require('../models/Message');

router.get('/history/:userId', auth, async (req, res) => {
  const other = req.params.userId;
  const mine = req.user.id;
  const msgs = await Message.find({ $or: [ { from: mine, to: other }, { from: other, to: mine } ] }).sort('createdAt');
  res.json(msgs);
});

router.post('/', auth, async (req, res) => {
  const { to, content } = req.body;
  const msg = new Message({ from: req.user.id, to, content });
  await msg.save();
  res.json(msg);
});

// soft-delete a message (only sender or admin). marks isDeleted and emits event via sockets
router.delete('/:id', auth, async (req, res) => {
  try {
    const id = req.params.id;
    const msg = await Message.findById(id);
    if (!msg) return res.status(404).json({ message: 'Message not found' });
    if (msg.from.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not allowed to delete this message' });
    }
    msg.isDeleted = true;
    msg.deletedBy = req.user.id;
    msg.deletedAt = new Date();
    await msg.save();

    // emit socket event so other clients can update in real-time
    try {
      const io = req.app && (req.app.locals && req.app.locals.io);
      if (io) {
        io.emit('message_deleted', { id: msg._id, deletedBy: msg.deletedBy, deletedAt: msg.deletedAt });
      }
    } catch (e) {
      console.warn('Could not emit message_deleted', e.message || e);
    }

    return res.json({ success: true, id });
  } catch (err) {
    console.error('Delete message error', err);
    return res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
