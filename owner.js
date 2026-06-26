const express = require('express');
const pool = require('./db');
const { authenticate, authorize } = require('./middleware');

const router = express.Router();

router.use(authenticate, authorize('store_owner'));

// Dashboard: store ka average rating + raters list
router.get('/dashboard', async (req, res) => {
  try {
    const ownerId = req.user.id;

    const storeResult = await pool.query(
      'SELECT id, name FROM stores WHERE owner_id = $1',
      [ownerId]
    );

    if (storeResult.rows.length === 0) {
      return res.status(404).json({ error: 'No store found for this owner' });
    }

    const store = storeResult.rows[0];

    const avgResult = await pool.query(
      'SELECT COALESCE(ROUND(AVG(rating), 1), 0) as average_rating FROM ratings WHERE store_id = $1',
      [store.id]
    );

    const ratersResult = await pool.query(
      `SELECT u.id, u.name, u.email, r.rating, r.created_at
       FROM ratings r
       JOIN users u ON r.user_id = u.id
       WHERE r.store_id = $1
       ORDER BY r.created_at DESC`,
      [store.id]
    );

    res.json({
      store: store.name,
      averageRating: avgResult.rows[0].average_rating,
      raters: ratersResult.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;