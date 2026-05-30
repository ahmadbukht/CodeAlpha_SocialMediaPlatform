const express = require('express');
const path = require('path');
const { initDb } = require('./database');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/posts', require('./routes/posts'));
app.use('/api/users', require('./routes/users'));

const PORT = process.env.PORT || 3001;

initDb().then(() => {
  app.listen(PORT, () => console.log(`ConnectAlpha running at http://localhost:${PORT}`));
}).catch(err => { console.error('DB init failed:', err); process.exit(1); });
