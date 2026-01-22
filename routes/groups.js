const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Group = require('../models/Group');
const User = require('../models/User');

// Create a group
router.post('/', auth, async (req, res) => {
  // Debug: log incoming request briefly to aid troubleshooting
  try { console.log('Incoming /api/groups POST - headers:', { auth: req.header('Authorization') ? 'present' : 'missing' }); } catch(e){}
  try { console.log('Incoming /api/groups POST - body keys:', Object.keys(req.body || {})); } catch(e){}
  const { name, members } = req.body;
  if (!name || !Array.isArray(members)) return res.status(400).json({ message: 'Invalid payload' });
  try {
    // Defensive: only accept 24-char hex strings as ObjectId candidates
    const candidateIds = members.filter(m => typeof m === 'string' && /^[a-fA-F0-9]{24}$/.test(m));

    // Find valid users
    const validMembers = await User.find({ _id: { $in: candidateIds } }).select('_id');
    const memberIds = validMembers.map(m => m._id.toString());

    // Always include the creator as a member
    if (!memberIds.includes(req.user.id)) {
      memberIds.push(req.user.id);
    }

    if (memberIds.length === 0) return res.status(400).json({ message: 'No valid members provided' });

    const group = new Group({
      name,
      members: memberIds,
      createdBy: req.user.id
    });
    await group.save();
    res.json(group);
  } catch (err) {
    console.error('Create group error', err);
    // Return error message to client for easier debugging (trimmed)
    res.status(500).json({ message: err.message || 'Server error' });
  }
});

// Get groups for current user
router.get('/', auth, async (req, res) => {
  try {
    const groups = await Group.find({ members: req.user.id }).populate('members', 'name email avatar');
    res.json(groups);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
