const jwt = require('jsonwebtoken');
const dotenv = require('dotenv');
dotenv.config();
const User = require('../models/User');

module.exports = async function(req, res, next){
  const token = req.header('Authorization') && req.header('Authorization').split(' ')[1];
  if(!token) return res.status(401).json({ message: 'No token' });
  try{
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'change_this_secret');
    // optional: check if user is banned
    try {
      const dbUser = await User.findById(payload.id).select('banned');
      if (dbUser && dbUser.banned) return res.status(403).json({ message: 'User banned' });
    } catch (e) {
      // ignore DB errors here and proceed with payload
    }
    req.user = payload;
    next();
  }catch(err){
    res.status(401).json({ message: 'Invalid token' });
  }
};
