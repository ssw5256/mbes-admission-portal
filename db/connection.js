require("dotenv").config();

const { Pool } = require("pg");

const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
});

pool.connect()
    .then(() => {
        console.log("✅ PostgreSQL Connected");

        // Show which database is actually being used
        return pool.query(`
            SELECT
                current_database(),
                current_schema(),
                version();
        `);
    })
    .then(result => {
        console.log("📌 Database Information:");
        console.log(result.rows[0]);
    })
    .catch(err => {
        console.error("❌ PostgreSQL Connection Error:", err);
        process.exit(1);
    });

module.exports = pool;