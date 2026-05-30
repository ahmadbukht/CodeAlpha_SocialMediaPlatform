const express = require('express');
const { db } = require('../database');
const { authenticateToken, optionalAuth } = require('../middleware/auth');
const router = express.Router();

// Get user profile by username
router.get('/:username', optionalAuth, (req, res) => {
  const user = db.prepare('SELECT id, username, bio, avatar_color, created_at FROM users WHERE username = ?').get(req.params.username);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const viewerId = req.user?.id;
  const postCount = db.prepare('SELECT COUNT(*) as c FROM posts WHERE user_id = ?').get(user.id)?.c ?? 0;
  const followerCount = db.prepare('SELECT COUNT(*) as c FROM followers WHERE following_id = ?').get(user.id)?.c ?? 0;
  const followingCount = db.prepare('SELECT COUNT(*) as c FROM followers WHERE follower_id = ?').get(user.id)?.c ?? 0;
  const isFollowing = viewerId ? !!db.prepare('SELECT 1 FROM followers WHERE follower_id = ? AND following_id = ?').get(viewerId, user.id) : false;
  const isOwn = viewerId === user.id;

  res.json({ ...user, postCount, followerCount, followingCount, isFollowing, isOwn });
});

// Get user's posts
router.get('/:username/posts', optionalAuth, (req, res) => {
  const user = db.prepare('SELECT id FROM users WHERE username = ?').get(req.params.username);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const posts = db.prepare('SELECT * FROM posts WHERE user_id = ? ORDER BY created_at DESC').all(user.id);
  const viewerId = req.user?.id;
  const enriched = posts.map(p => {
    const likes = db.prepare('SELECT COUNT(*) as c FROM likes WHERE post_id = ?').get(p.id)?.c ?? 0;
    const liked = viewerId ? !!db.prepare('SELECT 1 FROM likes WHERE post_id = ? AND user_id = ?').get(p.id, viewerId) : false;
    const commentCount = db.prepare('SELECT COUNT(*) as c FROM comments WHERE post_id = ?').get(p.id)?.c ?? 0;
    return { ...p, likes, liked, commentCount, author_username: req.params.username, author_color: user.avatar_color };
  });
  res.json(enriched);
});

// Follow / unfollow
router.post('/:username/follow', authenticateToken, (req, res) => {
  const target = db.prepare('SELECT id FROM users WHERE username = ?').get(req.params.username);
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.id === req.user.id) return res.status(400).json({ error: 'Cannot follow yourself' });

  const existing = db.prepare('SELECT 1 FROM followers WHERE follower_id = ? AND following_id = ?').get(req.user.id, target.id);
  if (existing) {
    db.prepare('DELETE FROM followers WHERE follower_id = ? AND following_id = ?').run(req.user.id, target.id);
    res.json({ following: false });
  } else {
    db.prepare('INSERT INTO followers (follower_id, following_id) VALUES (?, ?)').run(req.user.id, target.id);
    res.json({ following: true });
  }
});

// Update bio
router.put('/me/bio', authenticateToken, (req, res) => {
  const { bio } = req.body;
  db.prepare('UPDATE users SET bio = ? WHERE id = ?').run(bio || '', req.user.id);
  res.json({ message: 'Bio updated' });
});

// Search users
router.get('/', optionalAuth, (req, res) => {
  const { q } = req.query;
  if (!q) return res.json([]);
  const users = db.prepare('SELECT id, username, avatar_color FROM users WHERE username LIKE ? LIMIT 10').all(`%${q}%`);
  res.json(users);
});

module.exports = router;
