const express = require("express");
const bcrypt = require("bcryptjs");
const pool = require("../db/connection");

const router = express.Router();

/**
 * LOGIN
 */
router.post("/login", async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                error: "Username and password are required"
            });
        }

        const result = await pool.query(
            "SELECT * FROM users WHERE username = $1",
            [username]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                error: "Invalid username or password"
            });
        }

        const user = result.rows[0];

        // If you have an "active" column
        if (user.active !== undefined && user.active === false) {
            return res.status(403).json({
                error: "This account has been disabled. Contact the administrator."
            });
        }

        const validPassword = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!validPassword) {
            return res.status(401).json({
                error: "Invalid username or password"
            });
        }

        req.session.user = {
            id: user.id,
            username: user.username,
            role: user.role,
            full_name: user.full_name
        };

        res.json({
            success: true,
            message: "Login Successful",
            user: req.session.user
        });

    } catch (err) {
        console.error("Login Error:", err);

        res.status(500).json({
            error: "Internal Server Error"
        });
    }
});

/**
 * LOGOUT
 */
router.post("/logout", (req, res) => {

    req.session.destroy(err => {

        if (err) {
            return res.status(500).json({
                error: "Logout failed"
            });
        }

        res.clearCookie("connect.sid");

        res.json({
            success: true,
            message: "Logged out successfully"
        });

    });

});

/**
 * CURRENT USER
 */
router.get("/me", (req, res) => {

    if (!req.session.user) {

        return res.status(401).json({
            error: "Not logged in"
        });

    }

    res.json({
        user: req.session.user
    });

});

module.exports = router;