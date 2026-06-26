const express = require('express');
const bcrypt = require('bcrypt');
const pool = require('./db');
const { authenticate, authorize } = require('./middleware');

const router = express.Router();

router.use(authenticate, authorize('admin'));

router.get('/dashboard', async (req, res) => {
  try {
    const usersCount = await pool.query('SELECT COUNT(*) FROM users');
    const storesCount = await pool.query('SELECT COUNT(*) FROM stores');
    const ratingsCount = await pool.query('SELECT COUNT(*) FROM ratings');

    res.json({
      totalUsers: parseInt(usersCount.rows[0].count),
      totalStores: parseInt(storesCount.rows[0].count),
      totalRatings: parseInt(ratingsCount.rows[0].count),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/users', async (req, res) => {
  try {
    const { name, email, password, address, role } = req.body;
    if (name.length < 20 || name.length > 60) {
      return res.status(400).json({ error: 'Name must be 20-60 characters' });
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO users (name, email, password, address, role) VALUES ($1, $2, $3, $4, $5) RETURNING id, name, email, role',
      [name, email, hashedPassword, address, role || 'normal_user']
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/stores', async (req, res) => {
  try {
    const { name, email, address, owner_id } = req.body;
    const result = await pool.query(
      'INSERT INTO stores (name, email, address, owner_id) VALUES ($1, $2, $3, $4) RETURNING *',
      [name, email, address, owner_id || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/stores', async (req, res) => {
  try {
    const { name, email, address } = req.query;
    let query = `
      SELECT s.id, s.name, s.email, s.address,
        COALESCE(ROUND(AVG(r.rating), 1), 0) as rating
      FROM stores s
      LEFT JOIN ratings r ON s.id = r.store_id
      WHERE 1=1
    `;
    const params = [];
    if (name) { params.push(`%${name}%`); query += ` AND s.name ILIKE $${params.length}`; }
    if (email) { params.push(`%${email}%`); query += ` AND s.email ILIKE $${params.length}`; }
    if (address) { params.push(`%${address}%`); query += ` AND s.address ILIKE $${params.length}`; }
    query += ' GROUP BY s.id';
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/users', async (req, res) => {
  try {
    const { name, email, address, role } = req.query;
    let query = 'SELECT id, name, email, address, role FROM users WHERE 1=1';
    const params = [];
    if (name) { params.push(`%${name}%`); query += ` AND name ILIKE $${params.length}`; }
    if (email) { params.push(`%${email}%`); query += ` AND email ILIKE $${params.length}`; }
    if (address) { params.push(`%${address}%`); query += ` AND address ILIKE $${params.length}`; }
    if (role) { params.push(role); query += ` AND role = $${params.length}`; }
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const userResult = await pool.query(
      'SELECT id, name, email, address, role FROM users WHERE id = $1',
      [id]
    );
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const user = userResult.rows[0];
    if (user.role === 'store_owner') {
      const ratingResult = await pool.query(
        `SELECT COALESCE(ROUND(AVG(r.rating), 1), 0) as rating
         FROM stores s LEFT JOIN ratings r ON s.id = r.store_id
         WHERE s.owner_id = $1`,
        [id]
      );
      user.rating = ratingResult.rows[0].rating;
    }
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;