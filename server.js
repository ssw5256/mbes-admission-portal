require("dotenv").config();

const path = require("path");
const express = require("express");
const session = require("express-session");

const initDatabase = require("./db/init-postgres");

// Routes
const authRoutes = require("./routes/auth");
const formsRoutes = require("./routes/forms");
const adminRoutes = require("./routes/admin");
const v2Routes = require("./routes/v2");
const notificationRoutes = require("./routes/notifications");
const identityRoutes = require("./routes/identity");
const insuranceRoutes = require("./routes/insurance");

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize PostgreSQL Database
initDatabase();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.set("trust proxy", 1);

// Session
app.use(
    session({
        secret: process.env.SESSION_SECRET || "dev-secret-change-me",
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            maxAge: 8 * 60 * 60 * 1000, // 8 Hours
            // secure: true
        }
    })
);

// Uploads
app.use(
    "/uploads",
    express.static(path.join(__dirname, "uploads"))
);

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/forms", formsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/v2", v2Routes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/insurance", insuranceRoutes);
app.use("/api/identity", identityRoutes);

// Static Files
app.use(express.static(path.join(__dirname, "public")));

// 404
app.use((req, res) => {
    res.status(404).sendFile(
        path.join(__dirname, "public", "login.html")
    );
});

// Start Server
app.listen(PORT, () => {
    console.log("==================================");
    console.log("🚀 Admission Portal Started");
    console.log(`🌐 URL : http://localhost:${PORT}`);
    console.log("🗄️ Database : PostgreSQL");
    console.log("==================================");
});