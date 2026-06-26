const { Pool } = require('pg');

const pool = new Pool({
  user: 'postgres',
  host: 'localhost',
  database: 'roxiler_db',
  password: 'tiger',   // jo password pgAdmin/PostgreSQL install ke time set kiya tha
  port: 5432,
});

module.exports = pool;