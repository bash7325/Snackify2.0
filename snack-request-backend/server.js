const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const bcrypt = require('bcrypt'); // For password hashing
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { db, isProduction } = require('./db-config');

const app = express();
const port = process.env.PORT || 3000;

// ----- Auth -----
// Logins are signed with JWT_SECRET. Without it, a random secret is used,
// which works but logs everyone out whenever the server restarts.
const JWT_SECRET = process.env.JWT_SECRET || (() => {
    console.warn('JWT_SECRET is not set: using a temporary secret. Everyone will be logged out when the server restarts.');
    return crypto.randomBytes(32).toString('hex');
})();
const TOKEN_LIFETIME = '30d';

const findUserById = (id) => new Promise((resolve, reject) => {
    db.get('SELECT id, username, name, role FROM users WHERE id = ?', [id], (err, row) => {
        if (err) reject(err);
        else resolve(row);
    });
});

const isAdmin = (user) => !!user && user.role === 'Admin';

// Promise versions of the db helpers
const dbGet = (sql, params = []) => new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => err ? reject(err) : resolve(row));
});
const dbRun = (sql, params = []) => new Promise((resolve, reject) => {
    db.run(sql, params, function (err) { err ? reject(err) : resolve(this); });
});

// Columns added to request rows: how many "Me too" votes it has, and
// whether the current user (first ? param) voted for it
const VOTE_COLUMNS = `
    CAST((SELECT COUNT(*) FROM request_votes v WHERE v.request_id = sr.id) AS INTEGER) AS vote_count,
    CAST((SELECT COUNT(*) FROM request_votes v WHERE v.request_id = sr.id AND v.user_id = ?) AS INTEGER) AS voted_by_me
`;

const voteSummary = async (requestId, userId) => {
    const row = await dbGet(
        `SELECT CAST(COUNT(*) AS INTEGER) AS vote_count,
                CAST(COALESCE(SUM(CASE WHEN user_id = ? THEN 1 ELSE 0 END), 0) AS INTEGER) AS voted_by_me
         FROM request_votes WHERE request_id = ?`,
        [userId, requestId]
    );
    return { vote_count: Number(row.vote_count), voted_by_me: Number(row.voted_by_me) };
};

// Requires a valid login token. Loads the user fresh from the database so
// role changes and deleted accounts take effect immediately.
const requireAuth = async (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
        return res.status(401).json({ error: 'Please log in' });
    }

    let payload;
    try {
        payload = jwt.verify(token, JWT_SECRET);
    } catch (err) {
        return res.status(401).json({ error: 'Your session has expired, please log in again' });
    }

    try {
        const user = await findUserById(Number(payload.sub));
        if (!user) {
            return res.status(401).json({ error: 'Please log in' });
        }
        req.user = user;
        next();
    } catch (err) {
        console.error('Error checking login:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// Use after requireAuth on admin-only routes
const requireAdmin = (req, res, next) => {
    if (!isAdmin(req.user)) {
        return res.status(403).json({ error: 'Admins only' });
    }
    next();
};

// Middleware
const corsOptions = {
    origin: function (origin, callback) {
        // Allow requests with no origin (like mobile apps or curl requests)
        if (!origin) return callback(null, true);
        
        // Allow localhost for development
        if (origin && origin.includes('localhost')) return callback(null, true);
        
        // Allow all Netlify domains
        if (origin && origin.endsWith('.netlify.app')) return callback(null, true);
        
        // Allow AWS Amplify domains (if still using it)
        if (origin && origin.includes('amplifyapp.com')) return callback(null, true);
        
        // For development/testing, allow all origins (remove this in production if you want strict CORS)
        callback(null, true);
    },
    credentials: true,
    optionsSuccessStatus: 200
};
app.use(cors(corsOptions));

// Handle preflight requests explicitly
app.options('*', cors(corsOptions));

app.use(bodyParser.json());

// Health check endpoint for Heroku
app.get('/', (req, res) => {
    res.json({ status: 'ok', message: 'Snackify Backend API is running' });
});

// Routes
// Registration Route
app.post('/api/register', async (req, res) => {
    try {
      const { username, password, name } = req.body;
      console.log("Received registration request for username:", username);

      if (!username || !password || !name) {
        return res.status(400).json({ error: 'Username, password and name are required' });
      }

      // Check if username already exists (using await to ensure query completes)
      const existingUser = await new Promise((resolve, reject) => {
        db.get('SELECT * FROM users WHERE username = ?', [username], (err, row) => {
          if (err) reject(err);
          else resolve(row);
        });
      });
  
      console.log("Existing user query result:", existingUser); // Log the query result
  
      if (existingUser) {
        return res.status(409).json({ error: 'Username already exists' });
      }
  
      // Hash the password
      const saltRounds = 10;
      const hashedPassword = await bcrypt.hash(password, saltRounds);
  
      // Insert user into the database. New accounts are always regular users;
      // an admin can promote them from the dashboard.
      db.run(
        'INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)',
        [username, hashedPassword, 'user', name],
        function (err) {
          if (err) {
            console.error('Error inserting user:', err.message);
            return res.status(500).json({ error: 'Registration failed' });
          }
          console.log('User registered successfully', this.lastID);
          res.status(201).json({ message: 'User registered successfully', userId: this.lastID });
        }
      );
  
    } catch (err) {
      console.error(err.message);
      res.status(500).json({ error: 'Registration failed' });
    }
  });
  
app.get('/api/requests', requireAuth, (req, res) => {
  db.all(`
  SELECT sr.*, u.name AS user_name, ${VOTE_COLUMNS}
  FROM snack_requests sr
  JOIN users u ON sr.user_id = u.id
  ORDER BY
    CASE WHEN sr.ordered_flag = 1 THEN sr.ordered_at ELSE sr.created_at END DESC
  `, [req.user.id], (err, rows) => {
    if (err) {
      console.error('Error fetching requests:', err.message);
      res.status(500).json({ error: 'Failed to fetch snack requests' });
    } else {
      res.json(rows);
    }
  });
});

app.get('/api/requests/user/:userId', requireAuth, (req, res) => {
  const userId = Number(req.params.userId);
  if (userId !== req.user.id && !isAdmin(req.user)) {
    return res.status(403).json({ error: 'You can only view your own requests' });
  }

  db.all(`SELECT sr.*, ${VOTE_COLUMNS} FROM snack_requests sr WHERE sr.user_id = ? ORDER BY sr.created_at DESC`, [req.user.id, userId], (err, rows) => {
    if (err) {
      console.error('Error fetching user requests:', err.message);
      res.status(500).json({ error: 'Failed to fetch snack requests' });
    } else {
      res.json(rows);
    }
  });
});

  
app.post('/api/requests', requireAuth, async (req, res) => {
  try {
      // Requests are always created for the logged-in user
      const user_id = req.user.id;
      const { snack, drink, misc, link } = req.body;
      console.log('Received snack request:', req.body);

        const isProduction = process.env.DATABASE_URL !== undefined;
        const dateSql = isProduction ? 'NOW()' : 'datetime("now", "localtime")';
        const result = await db.run(
        `INSERT INTO snack_requests (user_id, snack, drink, misc, link, created_at) VALUES (?, ?, ?, ?, ?, ${dateSql})`,
          [user_id, snack, drink, misc, link],
          function (err) {
            if (err) {
              console.error('Error creating request:', err.message);
              res.status(500).json({ error: 'Failed to create snack request' });
            } else {
              res.status(201).json({
                id: this.lastID, 
                user_id,
                snack, 
                drink, 
                misc, 
                link 
              });
            }
          }
        );
  } catch (err) {
      console.error(err.message);
      res.status(500).json({ error: 'Failed to create snack request' });
  }
});


  app.put('/api/requests/:id/order', requireAuth, requireAdmin, (req, res) => {
    const requestId = req.params.id;
    const newOrderedStatus = req.body.ordered ? 1 : 0; // Convert boolean to 1 or 0
  
    // Update the table column name
    const isProduction = process.env.DATABASE_URL !== undefined;
    const dateSql = isProduction ? 'NOW()' : 'datetime("now", "localtime")';
    db.run(`UPDATE snack_requests SET ordered_flag = ?, ordered_at = ${dateSql} WHERE id = ?`, [newOrderedStatus, requestId], function(err) {
      if (err) {
        console.error('Error updating request:', err.message);
        res.status(500).json({ error: 'Failed to update snack request' });
      } else {
        res.json({ message: 'Snack request updated successfully' });
      }
    });
  });

  app.put('/api/requests/:id/keep', requireAuth, requireAdmin, (req, res) => {
    const requestId = req.params.id;
    const keepOnHand = req.body.keep_on_hand ? 1 : 0;
  
    db.run('UPDATE snack_requests SET keep_on_hand = ? WHERE id = ?', [keepOnHand, requestId], function(err) {
      if (err) {
        console.error('Error updating request:', err.message);
        res.status(500).json({ error: 'Failed to update snack request' });
      } else {
        res.json({ message: 'Snack request updated successfully' });
      }
    });
  });
  

  // Admins can delete any request; users can cancel their own pending ones
  app.delete('/api/requests/:id', requireAuth, (req, res) => {
    const requestId = req.params.id;

    db.get('SELECT user_id, ordered_flag FROM snack_requests WHERE id = ?', [requestId], (err, request) => {
      if (err) {
        console.error('Error finding request:', err.message);
        return res.status(500).json({ error: 'Failed to delete snack request' });
      }
      if (!request) {
        return res.status(404).json({ error: 'Request not found' });
      }
      const ownPending = request.user_id === req.user.id && Number(request.ordered_flag) === 0;
      if (!isAdmin(req.user) && !ownPending) {
        return res.status(403).json({ error: 'You can only cancel your own pending requests' });
      }

      dbRun('DELETE FROM request_votes WHERE request_id = ?', [requestId])
        .then(() => dbRun('DELETE FROM snack_requests WHERE id = ?', [requestId]))
        .then(() => res.json({ message: 'Snack request deleted successfully' }))
        .catch(err => {
          console.error('Error deleting request:', err.message);
          res.status(500).json({ error: 'Failed to delete snack request' });
        });
    });
  });

  // "Me too": vote for someone else's pending request
  app.post('/api/requests/:id/vote', requireAuth, async (req, res) => {
    try {
      const requestId = Number(req.params.id);
      const request = await dbGet('SELECT user_id, ordered_flag FROM snack_requests WHERE id = ?', [requestId]);
      if (!request) {
        return res.status(404).json({ error: 'Request not found' });
      }
      if (request.user_id === req.user.id) {
        return res.status(400).json({ error: "That's your own request" });
      }
      if (Number(request.ordered_flag) === 1) {
        return res.status(400).json({ error: 'That one has already been ordered' });
      }

      await dbRun(
        'INSERT INTO request_votes (request_id, user_id) VALUES (?, ?) ON CONFLICT (request_id, user_id) DO NOTHING',
        [requestId, req.user.id]
      );
      res.json(await voteSummary(requestId, req.user.id));
    } catch (err) {
      console.error('Error adding vote:', err.message);
      res.status(500).json({ error: 'Failed to add vote' });
    }
  });

  // Take back a "Me too" vote
  app.delete('/api/requests/:id/vote', requireAuth, async (req, res) => {
    try {
      const requestId = Number(req.params.id);
      await dbRun('DELETE FROM request_votes WHERE request_id = ? AND user_id = ?', [requestId, req.user.id]);
      res.json(await voteSummary(requestId, req.user.id));
    } catch (err) {
      console.error('Error removing vote:', err.message);
      res.status(500).json({ error: 'Failed to remove vote' });
    }
  });

  // Get pending request count
  app.get('/api/requests/pending/count', requireAuth, requireAdmin, (req, res) => {
    db.get('SELECT COUNT(*) as count FROM snack_requests WHERE ordered_flag = 0', (err, row) => {
      if (err) {
        console.error('Error fetching pending count:', err.message);
        res.status(500).json({ error: 'Failed to fetch pending count' });
      } else {
        res.json({ count: row.count });
      }
    });
  });
  
  

// Login Route (with async/await and password comparison)
app.post('/api/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        const row = await new Promise((resolve, reject) => { // Promisify db.get
            db.get('SELECT * FROM users WHERE username = ?', [username], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });
        
        if (!row) {
            return res.status(401).json({ error: 'Invalid username or password' });
        }
        
        const passwordMatch = await bcrypt.compare(password, row.password); 
        if (passwordMatch) {
            // Login successful - send relevant user data, excluding the password hash
            const { password: _passwordHash, ...user } = row;
            const token = jwt.sign({ sub: String(user.id) }, JWT_SECRET, { expiresIn: TOKEN_LIFETIME });
            res.json({ ...user, token });
        } else {
            res.status(401).json({ error: 'Invalid username or password' });
        }
    } catch (err) {
        console.error(err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});


// User Management Routes (Admin only)
// Get all users
app.get('/api/users', requireAuth, requireAdmin, async (req, res) => {
    console.log('GET /api/users endpoint hit');
    try {
        const users = await new Promise((resolve, reject) => {
            console.log('Executing query: SELECT id, username, name, role FROM users ORDER BY name');
            db.all('SELECT id, username, name, role FROM users ORDER BY name', (err, rows) => {
                if (err) {
                    console.error('Query error:', err);
                    reject(err);
                } else {
                    console.log('Query returned rows:', rows);
                    resolve(rows);
                }
            });
        });
        console.log('Sending response with users:', users);
        res.json(users);
    } catch (err) {
        console.error('Error fetching users:', err.message);
        res.status(500).json({ error: 'Failed to fetch users' });
    }
});

// Update user details (name, role)
app.put('/api/users/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        const userId = req.params.id;
        const { name, role } = req.body;

        await new Promise((resolve, reject) => {
            db.run('UPDATE users SET name = ?, role = ? WHERE id = ?', [name, role, userId], function(err) {
                if (err) reject(err);
                else resolve(this.changes);
            });
        });

        res.json({ message: 'User updated successfully' });
    } catch (err) {
        console.error('Error updating user:', err.message);
        res.status(500).json({ error: 'Failed to update user' });
    }
});

// Reset user password (Admin only)
app.put('/api/users/:id/reset-password', requireAuth, requireAdmin, async (req, res) => {
    try {
        const userId = req.params.id;
        const { newPassword } = req.body;

        if (!newPassword || newPassword.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters' });
        }

        const saltRounds = 10;
        const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

        await new Promise((resolve, reject) => {
            db.run('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, userId], function(err) {
                if (err) reject(err);
                else resolve(this.changes);
            });
        });

        res.json({ message: 'Password reset successfully' });
    } catch (err) {
        console.error('Error resetting password:', err.message);
        res.status(500).json({ error: 'Failed to reset password' });
    }
});

// Delete user
app.delete('/api/users/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        const userId = req.params.id;

        // Remove their votes, and votes on their requests
        await dbRun(
            'DELETE FROM request_votes WHERE user_id = ? OR request_id IN (SELECT id FROM snack_requests WHERE user_id = ?)',
            [userId, userId]
        );

        // Then delete all snack requests by this user
        await new Promise((resolve, reject) => {
            db.run('DELETE FROM snack_requests WHERE user_id = ?', [userId], function(err) {
                if (err) reject(err);
                else resolve(this.changes);
            });
        });

        // Then delete the user
        await new Promise((resolve, reject) => {
            db.run('DELETE FROM users WHERE id = ?', [userId], function(err) {
                if (err) reject(err);
                else resolve(this.changes);
            });
        });

        res.json({ message: 'User deleted successfully' });
    } catch (err) {
        console.error('Error deleting user:', err.message);
        res.status(500).json({ error: 'Failed to delete user' });
    }
});

app.listen(port, () => {
    console.log(`Server listening at http://localhost:${port}`);
});
