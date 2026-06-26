const express = require('express');
const bcrypt = require('bcrypt');
const pool = require('./db');
const { authenticate, authorize } = require('./middleware');

const router = express.Router();

router.use(authenticate, authorize('normal_user'));

router.get('/stores', async (req, res) => {
  try {
    const { name, address } = req.query;
    const userId = req.user.id;
    let query = `
      SELECT s.id, s.name, s.address,
        COALESCE(ROUND(AVG(r.rating), 1), 0) as overall_rating,
        (SELECT rating FROM ratings WHERE user_id = $1 AND store_id = s.id) as user_rating
      FROM stores s
      LEFT JOIN ratings r ON s.id = r.store_id
      WHERE 1=1
    `;
    const params = [userId];

    if (name) {
      params.push(`%${name}%`);
      query += ` AND s.name ILIKE $${params.length}`;
    }
    if (address) {
      params.push(`%${address}%`);
      query += ` AND s.address ILIKE $${params.length}`;
    }

    query += ' GROUP BY s.id';
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/ratings', async (req, res) => {
  try {
    const { store_id, rating } = req.body;
    const userId = req.user.id;

    if (rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be between 1 and 5' });
    }

    const result = await pool.query(
      `INSERT INTO ratings (user_id, store_id, rating)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, store_id)
       DO UPDATE SET rating = $3
       RETURNING *`,
      [userId, store_id, rating]
    );

    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/password', async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    const userId = req.user.id;

    if (newPassword.length < 8 || newPassword.length > 16) {
      return res.status(400).json({ error: 'Password must be 8-16 characters' });
    }

    const userResult = await pool.query('SELECT password FROM users WHERE id = $1', [userId]);
    const match = await bcrypt.compare(oldPassword, userResult.rows[0].password);
    if (!match) {
      return res.status(401).json({ error: 'Old password is incorrect' });
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password = $1 WHERE id = $2', [hashed, userId]);

    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;