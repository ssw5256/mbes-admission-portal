const pool = require("./connection");

async function initDatabase() {
    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                username VARCHAR(100) UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role VARCHAR(20) NOT NULL CHECK(role IN ('admin','clerk')),
                full_name VARCHAR(255),
                active BOOLEAN DEFAULT true,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        await pool.query(`
            CREATE TABLE IF NOT EXISTS admissions (
                id SERIAL PRIMARY KEY,
                status VARCHAR(20) DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
                admission_category VARCHAR(100) NOT NULL DEFAULT 'be_btech_hsc',
                
                reg_no VARCHAR(100),
                course VARCHAR(100),
                admission_type VARCHAR(100),
                receipt_no VARCHAR(100),
                academic_year VARCHAR(20),
                
                surname VARCHAR(100),
                first_name VARCHAR(100),
                father_name VARCHAR(100),
                mother_name VARCHAR(100),
                gender VARCHAR(20),
                dob DATE,
                category VARCHAR(50),
                blood_group VARCHAR(10),
                insurance_guardian_name VARCHAR(255),
                insurance_guardian_relationship VARCHAR(100),
                emergency_contact_name VARCHAR(255),
                emergency_contact_number VARCHAR(20),
                id_verification_token TEXT,
                
                place VARCHAR(100),
                taluka VARCHAR(100),
                district VARCHAR(100),
                state VARCHAR(100),
                pincode VARCHAR(10),
                aadhar VARCHAR(20),
                email VARCHAR(255),
                abc_id VARCHAR(20),
                student_mobile VARCHAR(20),
                whatsapp VARCHAR(20),
                parents_mobile VARCHAR(20),
                parents_whatsapp VARCHAR(20),
                
                photo_path TEXT,
                remark TEXT,
                
                created_by INTEGER NOT NULL REFERENCES users(id),
                approved_by INTEGER REFERENCES users(id),
                approved_at TIMESTAMP,
                
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        await pool.query(`
            CREATE TABLE IF NOT EXISTS document_verification (
                id SERIAL PRIMARY KEY,
                admission_id INTEGER NOT NULL REFERENCES admissions(id),
                document_name VARCHAR(255) NOT NULL,
                verification_status VARCHAR(50) DEFAULT 'pending',
                remark TEXT,
                verified_by INTEGER REFERENCES users(id),
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(admission_id, document_name)
            );
        `);

        await pool.query(`
            CREATE TABLE IF NOT EXISTS seat_intake (
                id SERIAL PRIMARY KEY,
                academic_year VARCHAR(20) NOT NULL,
                admission_category VARCHAR(100) NOT NULL,
                course VARCHAR(100) NOT NULL,
                intake INTEGER NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(academic_year, admission_category, course)
            );
        `);

        await pool.query(`
            CREATE TABLE IF NOT EXISTS audit_logs (
                id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id),
                username VARCHAR(100),
                action VARCHAR(100),
                admission_id INTEGER REFERENCES admissions(id),
                details TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        await pool.query(`
            CREATE TABLE IF NOT EXISTS notification_history (
                id SERIAL PRIMARY KEY,
                admission_id INTEGER REFERENCES admissions(id),
                student_name VARCHAR(255),
                event_type VARCHAR(100),
                channel VARCHAR(50),
                recipient VARCHAR(255),
                subject TEXT,
                status VARCHAR(50) DEFAULT 'queued',
                payload_json TEXT,
                provider_message_id VARCHAR(255),
                error_details TEXT,
                sent_at TIMESTAMP,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        await pool.query(`
            CREATE TABLE IF NOT EXISTS portal_settings (
                id SERIAL PRIMARY KEY,
                setting_key VARCHAR(100) UNIQUE NOT NULL,
                setting_value TEXT,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        // Migration safety: add columns that may be missing in older installations
        await pool.query(`ALTER TABLE admissions ADD COLUMN IF NOT EXISTS academic_year VARCHAR(20);`);
        await pool.query(`ALTER TABLE admissions ADD COLUMN IF NOT EXISTS photo_path TEXT;`);
        await pool.query(`ALTER TABLE admissions ADD COLUMN IF NOT EXISTS id_verification_token TEXT;`);
        await pool.query(`ALTER TABLE admissions ADD COLUMN IF NOT EXISTS remark TEXT;`);

        console.log("✅ PostgreSQL tables initialized.");

    } catch (err) {
        console.error("❌ Database initialization error:", err);
    }
}

module.exports = initDatabase;