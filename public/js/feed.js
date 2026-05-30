let currentTab = 'feed';
let openComments = new Set();

function renderPost(post) {
  const user = getUser();
  const isOwn = user && post.user_id === user.id;
  return `
    <div class="post-card" id="post-${post.id}">
      <div class="post-header">
        ${createAvatar(post.author_username, post.author_color, 'md')}
        <div class="post-author">
          <div class="post-author-name"><a href="/profile.html?u=${post.author_username}">${post.author_username}</a></div>
          <div class="post-time">${timeAgo(post.created_at)}</div>
        </div>
        ${isOwn ? `<button class="delete-post-btn" onclick="deletePost(${post.id})" title="Delete post"><i class="fas fa-trash"></i></button>` : ''}
      </div>
      <div class="post-content">${escapeHtml(post.content)}</div>
      <div class="post-actions">
        <button class="post-action-btn ${post.liked ? 'liked' : ''}" onclick="toggleLike(${post.id}, this)">
          <i class="${post.liked ? 'fas' : 'far'} fa-heart"></i>
          <span class="like-count">${post.likes}</span>
        </button>
        <button class="post-action-btn" onclick="toggleComments(${post.id}, this)">
          <i class="far fa-comment"></i>
          <span>${post.commentCount}</span>
        </button>
      </div>
      <div class="comments-section hidden" id="comments-${post.id}"></div>
    </div>`;
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

async function loadPosts() {
  const container = document.getElementById('posts-container');
  container.innerHTML = '<div class="loading"><div class="spinner"></div><br>Loading posts...</div>';

  const user = getUser();
  let endpoint = '/api/posts';
  if (currentTab === 'feed' && isLoggedIn()) endpoint = '/api/posts/feed';

  const res = await authFetch(endpoint);
  const posts = await res.json();

  if (!posts.length) {
    container.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-newspaper"></i>
        <h3>${currentTab === 'feed' ? 'Your feed is empty' : 'No posts yet'}</h3>
        <p>${currentTab === 'feed' ? 'Follow people to see their posts here, or be the first to post!' : 'Be the first to share something!'}</p>
      </div>`;
    return;
  }

  container.innerHTML = posts.map(renderPost).join('');
}

async function createPost() {
  if (!isLoggedIn()) { showToast('Please login to post', 'error'); return; }
  const textarea = document.getElementById('post-content');
  const content = textarea.value.trim();
  if (!content) { showToast('Write something first!', 'error'); return; }
  if (content.length > 500) { showToast('Post is too long (max 500 characters)', 'error'); return; }

  const btn = document.getElementById('post-btn');
  btn.disabled = true; btn.textContent = 'Posting...';

  const res = await authFetch('/api/posts', { method: 'POST', body: JSON.stringify({ content }) });
  const post = await res.json();

  if (res.ok) {
    textarea.value = '';
    updateCharCount();
    const container = document.getElementById('posts-container');
    const emptyState = container.querySelector('.empty-state');
    if (emptyState) container.innerHTML = '';
    container.insertAdjacentHTML('afterbegin', renderPost(post));
    showToast('Posted!', 'success');
  } else {
    showToast(post.error || 'Failed to post', 'error');
  }
  btn.disabled = false; btn.textContent = 'Post';
}

async function deletePost(postId) {
  if (!confirm('Delete this post?')) return;
  const res = await authFetch(`/api/posts/${postId}`, { method: 'DELETE' });
  if (res.ok) {
    document.getElementById(`post-${postId}`)?.remove();
    showToast('Post deleted', 'info');
  }
}

async function toggleLike(postId, btn) {
  if (!isLoggedIn()) { showToast('Login to like posts', 'error'); return; }
  const res = await authFetch(`/api/posts/${postId}/like`, { method: 'POST' });
  const data = await res.json();
  if (res.ok) {
    btn.classList.toggle('liked', data.liked);
    const icon = btn.querySelector('i');
    icon.className = data.liked ? 'fas fa-heart' : 'far fa-heart';
    const count = btn.querySelector('.like-count');
    count.textContent = parseInt(count.textContent) + (data.liked ? 1 : -1);
  }
}

async function toggleComments(postId, btn) {
  const section = document.getElementById(`comments-${postId}`);
  if (section.classList.contains('hidden')) {
    section.classList.remove('hidden');
    await loadComments(postId);
    openComments.add(postId);
  } else {
    section.classList.add('hidden');
    openComments.delete(postId);
  }
}

async function loadComments(postId) {
  const section = document.getElementById(`comments-${postId}`);
  section.innerHTML = '<div style="text-align:center;padding:12px;color:var(--text-muted);font-size:0.85rem">Loading...</div>';

  const res = await authFetch(`/api/posts/${postId}/comments`);
  const comments = await res.json();
  const user = getUser();

  const commentsHtml = comments.length
    ? comments.map(c => `
        <div class="comment-item">
          ${createAvatar(c.username, c.avatar_color, 'sm')}
          <div class="comment-body">
            <div class="comment-author"><a href="/profile.html?u=${c.username}">${c.username}</a></div>
            <div class="comment-text">${escapeHtml(c.content)}</div>
            <div class="comment-time">${timeAgo(c.created_at)}</div>
          </div>
        </div>`).join('')
    : '<p style="color:var(--text-muted);font-size:0.85rem;text-align:center;padding:8px">No comments yet. Be the first!</p>';

  const inputHtml = isLoggedIn() ? `
    <div class="comment-input-row">
      ${createAvatar(user?.username, user?.avatar_color, 'sm')}
      <input type="text" placeholder="Add a comment..." id="comment-input-${postId}" onkeydown="if(event.key==='Enter')submitComment(${postId})">
      <button onclick="submitComment(${postId})"><i class="fas fa-paper-plane"></i></button>
    </div>` : '';

  section.innerHTML = commentsHtml + inputHtml;
}

async function submitComment(postId) {
  const input = document.getElementById(`comment-input-${postId}`);
  const content = input.value.trim();
  if (!content) return;

  const res = await authFetch(`/api/posts/${postId}/comments`, { method: 'POST', body: JSON.stringify({ content }) });
  const comment = await res.json();
  if (res.ok) {
    input.value = '';
    await loadComments(postId);
    // update comment count
    const postCard = document.getElementById(`post-${postId}`);
    const countEl = postCard?.querySelectorAll('.post-action-btn')[1]?.querySelector('span');
    if (countEl) countEl.textContent = parseInt(countEl.textContent) + 1;
  } else {
    showToast(comment.error || 'Failed to comment', 'error');
  }
}

function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  loadPosts();
}

function updateCharCount() {
  const textarea = document.getElementById('post-content');
  const countEl = document.getElementById('char-count');
  if (textarea && countEl) {
    const len = textarea.value.length;
    countEl.textContent = `${len}/500`;
    countEl.style.color = len > 450 ? 'var(--error)' : 'var(--text-muted)';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const composer = document.getElementById('composer');
  if (!isLoggedIn() && composer) composer.classList.add('hidden');
  loadPosts();
  document.getElementById('post-content')?.addEventListener('input', updateCharCount);
});
