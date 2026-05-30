let profileData = null;

async function loadProfile() {
  const username = new URLSearchParams(location.search).get('u');
  if (!username) { location.href = '/'; return; }

  const res = await authFetch(`/api/users/${username}`);
  if (!res.ok) { document.getElementById('profile-container').innerHTML = '<div class="empty-state"><i class="fas fa-user-slash"></i><h3>User not found</h3></div>'; return; }

  profileData = await res.json();
  document.title = `${profileData.username} - ConnectAlpha`;
  renderProfile();
  loadUserPosts();
}

function renderProfile() {
  const p = profileData;
  const currentUser = getUser();

  document.getElementById('profile-container').innerHTML = `
    <div class="profile-header">
      <div class="profile-header-top">
        ${createAvatar(p.username, p.avatar_color, 'xl')}
        <div class="profile-info">
          <h1>${p.username}</h1>
          <p class="profile-bio" id="bio-display">${p.bio || '<em style="color:var(--text-muted)">No bio yet</em>'}</p>
          ${p.isOwn ? `
            <div class="profile-bio-form" id="bio-form" style="display:none">
              <input type="text" id="bio-input" placeholder="Write your bio..." value="${p.bio || ''}" maxlength="150">
              <button class="btn btn-primary btn-sm" onclick="saveBio()">Save</button>
              <button class="btn btn-outline btn-sm" onclick="toggleBioEdit(false)">Cancel</button>
            </div>
            <button class="btn btn-outline btn-sm" id="edit-bio-btn" onclick="toggleBioEdit(true)" style="margin-top:8px">
              <i class="fas fa-pencil-alt"></i> Edit Bio
            </button>
          ` : ''}
          <div class="profile-stats" style="margin-top:14px">
            <div class="stat"><span class="stat-count">${p.postCount}</span><span class="stat-label">Posts</span></div>
            <div class="stat"><span class="stat-count">${p.followerCount}</span><span class="stat-label">Followers</span></div>
            <div class="stat"><span class="stat-count">${p.followingCount}</span><span class="stat-label">Following</span></div>
          </div>
        </div>
        ${!p.isOwn && isLoggedIn() ? `
          <button class="btn-follow ${p.isFollowing ? 'following' : ''}" id="follow-btn" onclick="toggleFollow()">
            ${p.isFollowing ? 'Following' : 'Follow'}
          </button>
        ` : ''}
      </div>
    </div>`;
}

async function toggleFollow() {
  const btn = document.getElementById('follow-btn');
  const res = await authFetch(`/api/users/${profileData.username}/follow`, { method: 'POST' });
  const data = await res.json();
  if (res.ok) {
    const wasFollowing = profileData.isFollowing;
    profileData.isFollowing = data.following;
    profileData.followerCount += data.following ? 1 : -1;
    btn.className = `btn-follow ${data.following ? 'following' : ''}`;
    btn.textContent = data.following ? 'Following' : 'Follow';
    // update stats
    const statCounts = document.querySelectorAll('.stat-count');
    if (statCounts[1]) statCounts[1].textContent = profileData.followerCount;
    showToast(data.following ? `Following ${profileData.username}` : `Unfollowed ${profileData.username}`, 'info');
  }
}

function toggleBioEdit(show) {
  document.getElementById('bio-form').style.display = show ? 'flex' : 'none';
  document.getElementById('edit-bio-btn').style.display = show ? 'none' : 'inline-flex';
  document.getElementById('bio-display').style.display = show ? 'none' : '';
  if (show) document.getElementById('bio-input').focus();
}

async function saveBio() {
  const bio = document.getElementById('bio-input').value.trim();
  const res = await authFetch('/api/users/me/bio', { method: 'PUT', body: JSON.stringify({ bio }) });
  if (res.ok) {
    profileData.bio = bio;
    document.getElementById('bio-display').innerHTML = bio || '<em style="color:var(--text-muted)">No bio yet</em>';
    toggleBioEdit(false);
    showToast('Bio updated!', 'success');
  }
}

async function loadUserPosts() {
  const container = document.getElementById('user-posts');
  const res = await authFetch(`/api/users/${profileData.username}/posts`);
  const posts = await res.json();

  if (!posts.length) {
    container.innerHTML = '<div class="empty-state"><i class="fas fa-feather"></i><h3>No posts yet</h3><p>Nothing shared here yet.</p></div>';
    return;
  }

  container.innerHTML = posts.map(post => `
    <div class="post-card" id="post-${post.id}">
      <div class="post-header">
        ${createAvatar(post.author_username, post.author_color, 'md')}
        <div class="post-author">
          <div class="post-author-name">${post.author_username}</div>
          <div class="post-time">${timeAgo(post.created_at)}</div>
        </div>
        ${profileData.isOwn ? `<button class="delete-post-btn" onclick="deleteProfilePost(${post.id})" title="Delete"><i class="fas fa-trash"></i></button>` : ''}
      </div>
      <div class="post-content">${escapeHtml(post.content)}</div>
      <div class="post-actions">
        <button class="post-action-btn ${post.liked ? 'liked' : ''}" onclick="toggleProfileLike(${post.id}, this)">
          <i class="${post.liked ? 'fas' : 'far'} fa-heart"></i>
          <span class="like-count">${post.likes}</span>
        </button>
        <button class="post-action-btn"><i class="far fa-comment"></i> <span>${post.commentCount}</span></button>
      </div>
    </div>`).join('');
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

async function deleteProfilePost(postId) {
  if (!confirm('Delete this post?')) return;
  const res = await authFetch(`/api/posts/${postId}`, { method: 'DELETE' });
  if (res.ok) { document.getElementById(`post-${postId}`)?.remove(); showToast('Post deleted', 'info'); }
}

async function toggleProfileLike(postId, btn) {
  if (!isLoggedIn()) { showToast('Login to like posts', 'error'); return; }
  const res = await authFetch(`/api/posts/${postId}/like`, { method: 'POST' });
  const data = await res.json();
  if (res.ok) {
    btn.classList.toggle('liked', data.liked);
    btn.querySelector('i').className = data.liked ? 'fas fa-heart' : 'far fa-heart';
    const count = btn.querySelector('.like-count');
    count.textContent = parseInt(count.textContent) + (data.liked ? 1 : -1);
  }
}

document.addEventListener('DOMContentLoaded', loadProfile);
