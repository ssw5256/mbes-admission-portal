require("dotenv").config();
const pool = require("./db/connection");

async function test() {
    try {
        const result = await pool.query("SELECT NOW()");
        console.log("✅ PostgreSQL Connected");
        console.log(result.rows[0]);
    } catch (err) {
        console.error(err);
    } finally {
        await pool.end();
    }
}

test();