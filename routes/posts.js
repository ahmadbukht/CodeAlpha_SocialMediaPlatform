const express = require('express');
const { db } = require('../database');
const { authenticateToken, optionalAuth } = require('../middleware/auth');
const router = express.Router();

function enrichPosts(posts, userId) {
  return posts.map(p => {
    const likes = db.prepare('SELECT COUNT(*) as c FROM likes WHERE post_id = ?').get(p.id)?.c ?? 0;
    const liked = userId ? !!db.prepare('SELECT 1 FROM likes WHERE post_id = ? AND user_id = ?').get(p.id, userId) : false;
    const commentCount = db.prepare('SELECT COUNT(*) as c FROM comments WHERE post_id = ?').get(p.id)?.c ?? 0;
    const author = db.prepare('SELECT username, avatar_color FROM users WHERE id = ?').get(p.user_id);
    return { ...p, likes, liked, commentCount, author_username: author?.username, author_color: author?.avatar_color };
  });
}

// All posts (explore)
router.get('/', optionalAuth, (req, res) => {
  const posts = db.prepare('SELECT * FROM posts ORDER BY created_at DESC LIMIT 50').all();
  res.json(enrichPosts(posts, req.user?.id));
});

// Feed: own posts + followed users
router.get('/feed', authenticateToken, (req, res) => {
  const userId = req.user.id;
  const posts = db.prepare(`
    SELECT p.* FROM posts p
    WHERE p.user_id = ? OR p.user_id IN (SELECT following_id FROM followers WHERE follower_id = ?)
    ORDER BY p.created_at DESC LIMIT 50
  `).all(userId, userId);
  res.json(enrichPosts(posts, userId));
});

// Create post
router.post('/', authenticateToken, (req, res) => {
  const { content } = req.body;
  if (!content?.trim()) return res.status(400).json({ error: 'Content is required' });
  const r = db.prepare('INSERT INTO posts (user_id, content) VALUES (?, ?)').run(req.user.id, content.trim());
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(r.lastInsertRowid);
  res.status(201).json(enrichPosts([post], req.user.id)[0]);
});

// Delete post
router.delete('/:id', authenticateToken, (req, res) => {
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  if (post.user_id !== req.user.id) return res.status(403).json({ error: 'Unauthorized' });
  db.prepare('DELETE FROM comments WHERE post_id = ?').run(req.params.id);
  db.prepare('DELETE FROM likes WHERE post_id = ?').run(req.params.id);
  db.prepare('DELETE FROM posts WHERE id = ?').run(req.params.id);
  res.json({ message: 'Post deleted' });
});

// Like / unlike
router.post('/:id/like', authenticateToken, (req, res) => {
  const postId = req.params.id;
  const userId = req.user.id;
  const existing = db.prepare('SELECT 1 FROM likes WHERE post_id = ? AND user_id = ?').get(postId, userId);
  if (existing) {
    db.prepare('DELETE FROM likes WHERE post_id = ? AND user_id = ?').run(postId, userId);
    res.json({ liked: false });
  } else {
    db.prepare('INSERT INTO likes (post_id, user_id) VALUES (?, ?)').run(postId, userId);
    res.json({ liked: true });
  }
});

// Get comments
router.get('/:id/comments', optionalAuth, (req, res) => {
  const comments = db.prepare(`
    SELECT c.*, u.username, u.avatar_color FROM comments c
    JOIN users u ON c.user_id = u.id WHERE c.post_id = ? ORDER BY c.created_at ASC
  `).all(req.params.id);
  res.json(comments);
});

// Add comment
router.post('/:id/comments', authenticateToken, (req, res) => {
  const { content } = req.body;
  if (!content?.trim()) return res.status(400).json({ error: 'Comment cannot be empty' });
  const r = db.prepare('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)').run(req.params.id, req.user.id, content.trim());
  const comment = db.prepare('SELECT c.*, u.username, u.avatar_color FROM comments c JOIN users u ON c.user_id = u.id WHERE c.id = ?').get(r.lastInsertRowid);
  res.status(201).json(comment);
});

// Delete comment
router.delete('/:postId/comments/:commentId', authenticateToken, (req, res) => {
  const c = db.prepare('SELECT * FROM comments WHERE id = ?').get(req.params.commentId);
  if (!c) return res.status(404).json({ error: 'Comment not found' });
  if (c.user_id !== req.user.id) return res.status(403).json({ error: 'Unauthorized' });
  db.prepare('DELETE FROM comments WHERE id = ?').run(req.params.commentId);
  res.json({ message: 'Deleted' });
});

module.exports = router;
