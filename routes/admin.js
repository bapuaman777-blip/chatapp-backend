const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Message = require('../models/Message');
const User = require('../models/User');

// Get all messages (admin only)
router.get('/messages', auth, async (req, res) => {
  if (req.user.role !== 'admin')
    return res.status(403).json({ message: 'Forbidden' });

  try {
    const { userA, userB } = req.query;
    const filter = {};
    if (userA && userB) {
      filter.$or = [
        { from: userA, to: userB },
        { from: userB, to: userA }
      ];
    }
    const msgs = await Message.find(filter)
      .populate('from', 'name email')
      .populate('to', 'name email')
      .sort({ createdAt: -1 });
    res.json(msgs);
  } catch (err) {
    console.error('Admin get messages error', err);
    res.status(500).json({ message: 'Server error' });
  }
});


// Delete a message (admin only)
// soft-delete a message (admin)
router.delete('/messages/:id', auth, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ message: 'Forbidden' });
  try {
    const msg = await Message.findById(req.params.id);
    if (!msg) return res.status(404).json({ message: 'Message not found' });
    msg.isDeleted = true;
    msg.deletedBy = req.user.id;
    msg.deletedAt = new Date();
    await msg.save();
    // emit deletion
    try {
      const io = req.app && req.app.locals && req.app.locals.io;
      if (io) io.emit('message_deleted', { id: msg._id, deletedBy: msg.deletedBy, deletedAt: msg.deletedAt });
    } catch (e) { console.warn('Could not emit admin message_deleted', e.message || e); }
    res.json({ message: 'Message soft-deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).send('Server Error');
  }
});

// soft-delete entire conversation between two users (admin)
router.delete('/conversations/:a/:b', auth, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ message: 'Forbidden' });
  try {
    const { a, b } = req.params;
    const msgs = await Message.find({ $or: [ { from: a, to: b }, { from: b, to: a } ] });
    const now = new Date();
    const ids = [];
    for (const m of msgs) {
      if (!m.isDeleted) {
        m.isDeleted = true;
        m.deletedBy = req.user.id;
        m.deletedAt = now;
        await m.save();
        ids.push(m._id);
      }
    }
    // emit deletion events for each message
    try {
      const io = req.app && req.app.locals && req.app.locals.io;
      if (io) {
        ids.forEach(id => io.emit('message_deleted', { id, deletedBy: req.user.id, deletedAt: now }));
      }
    } catch (e) { console.warn('Could not emit conversation deletions', e.message || e); }

    res.json({ message: 'Conversation soft-deleted', deletedCount: ids.length });
  } catch (err) {
    console.error('Error deleting conversation', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// Promote a user to admin
router.post('/promote/:id', auth, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ message: 'Forbidden' });
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    user.role = 'admin';
    await user.save();
    res.json({ message: 'User promoted to admin', user: { id: user._id, role: user.role } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
});

// Demote a user to regular user
router.post('/demote/:id', auth, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ message: 'Forbidden' });
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    user.role = 'user';
    await user.save();
    res.json({ message: 'User demoted to user', user: { id: user._id, role: user.role } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
});

// Ban a user
router.post('/ban/:id', auth, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ message: 'Forbidden' });
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    user.banned = true;
    await user.save();
    res.json({ message: 'User banned' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
});

// Unban a user
router.post('/unban/:id', auth, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ message: 'Forbidden' });
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    user.banned = false;
    await user.save();
    res.json({ message: 'User unbanned' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;


