const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const User = require('../models/User');
const Message = require('../models/Message');

// ✅ Get all users (accessible to all logged-in users)
router.get('/', auth, async (req, res) => {
  try {
    const users = await User.find({}, '-password'); // exclude password
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Search for users
router.get('/search', auth, async (req, res) => {
  const { query } = req.query;
  if (!query) {
    return res.status(400).json({ message: 'Query is required' });
  }

  try {
    const users = await User.find({
      $or: [
        { name: { $regex: query, $options: 'i' } },
        { email: { $regex: query, $options: 'i' } },
      ],
      _id: { $ne: req.user.id }, // Exclude self
    }).select('-password');
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Send a friend request
router.post('/friend-request', auth, async (req, res) => {
  const { recipientId } = req.body;
  try {
    const recipient = await User.findById(recipientId);
    if (!recipient) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (recipient.friendRequests.includes(req.user.id)) {
      return res.status(400).json({ message: 'Friend request already sent' });
    }

    recipient.friendRequests.push(req.user.id);
    await recipient.save();
    res.json({ message: 'Friend request sent' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Accept a friend request
router.post('/friend-request/accept', auth, async (req, res) => {
  const { senderId } = req.body;
  try {
    const sender = await User.findById(senderId);
    const me = await User.findById(req.user.id);

    if (!sender) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (!me.friendRequests.includes(senderId)) {
      return res.status(400).json({ message: 'No friend request from this user' });
    }

    me.friendRequests = me.friendRequests.filter(id => id.toString() !== senderId);
    me.friends.push(senderId);
    sender.friends.push(req.user.id);

    await me.save();
    await sender.save();

    res.json({ message: 'Friend request accepted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Decline a friend request
router.post('/friend-request/decline', auth, async (req, res) => {
  const { senderId } = req.body;
  try {
    const me = await User.findById(req.user.id);

    if (!me.friendRequests.includes(senderId)) {
      return res.status(400).json({ message: 'No friend request from this user' });
    }

    me.friendRequests = me.friendRequests.filter(id => id.toString() !== senderId);
    await me.save();

    res.json({ message: 'Friend request declined' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get friends
router.get('/friends', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).populate('friends', '-password');
    res.json(user.friends);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get friend requests
router.get('/friend-requests', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).populate('friendRequests', '-password');
    res.json(user.friendRequests);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ✅ Get my profile
router.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ✅ Update my profile (avatar and status)
router.put('/me', auth, async (req, res) => {
  try {
    const { name, bio, profilePic } = req.body;
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: { name, bio, profilePic } },
      { new: true, runValidators: true }
    ).select('-password');
    res.json(user);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// ✅ Delete a user (Admin only)
router.delete('/:id', auth, async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Forbidden' });
  }
  try {
    await User.findByIdAndDelete(req.params.id);
    // soft-delete related messages for auditability
    try {
      await Message.updateMany({ $or: [ { from: req.params.id }, { to: req.params.id } ] }, { $set: { isDeleted: true, deletedBy: req.user.id, deletedAt: new Date() } });
    } catch (e) {
      console.warn('Could not mark messages deleted for removed user', e.message || e);
    }
    res.json({ message: 'User deleted' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
