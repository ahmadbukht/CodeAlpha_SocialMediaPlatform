function getToken() { return localStorage.getItem('ca_token'); }
function getUser() { return JSON.parse(localStorage.getItem('ca_user') || 'null'); }
function isLoggedIn() { return !!getToken(); }

function logout() {
  localStorage.removeItem('ca_token');
  localStorage.removeItem('ca_user');
  window.location.href = '/login.html';
}

function authFetch(url, options = {}) {
  const token = getToken();
  return fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers }
  });
}

function getInitials(username) { return username ? username.slice(0, 2).toUpperCase() : '?'; }

function createAvatar(username, color, size = 'sm') {
  return `<div class="avatar avatar-${size}" style="background:${color || '#7c3aed'}">${getInitials(username)}</div>`;
}

function updateNavbar() {
  const user = getUser();
  const loggedIn = isLoggedIn();
  document.getElementById('auth-btn')?.classList.toggle('hidden', loggedIn);
  document.getElementById('logout-btn')?.classList.toggle('hidden', !loggedIn);
  const profileLink = document.getElementById('profile-link');
  if (profileLink) {
    profileLink.classList.toggle('hidden', !loggedIn);
    if (user) profileLink.href = `/profile.html?u=${user.username}`;
  }
  const userAvatar = document.getElementById('user-avatar');
  if (userAvatar && user) {
    userAvatar.innerHTML = createAvatar(user.username, user.avatar_color, 'sm');
    userAvatar.classList.toggle('hidden', !loggedIn);
  }
}

function showToast(msg, type = 'info') {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.className = `toast ${type} show`;
  setTimeout(() => t.classList.remove('show'), 3200);
}

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

document.addEventListener('DOMContentLoaded', () => { updateNavbar(); setupSearch(); });

function setupSearch() {
  const input = document.getElementById('search-input');
  const results = document.getElementById('search-results');
  if (!input || !results) return;
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (!q) { results.classList.add('hidden'); return; }
    timer = setTimeout(async () => {
      const res = await fetch(`/api/users?q=${encodeURIComponent(q)}`);
      const users = await res.json();
      if (!users.length) { results.classList.add('hidden'); return; }
      results.innerHTML = users.map(u => `
        <div class="search-result-item" onclick="location.href='/profile.html?u=${u.username}'">
          ${createAvatar(u.username, u.avatar_color, 'sm')}
          <span style="font-weight:600">${u.username}</span>
        </div>`).join('');
      results.classList.remove('hidden');
    }, 300);
  });
  document.addEventListener('click', e => { if (!input.contains(e.target) && !results.contains(e.target)) results.classList.add('hidden'); });
}
