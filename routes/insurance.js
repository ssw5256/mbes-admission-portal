const express = require('express');
const db = require('../db/connection');
const { requireLogin, requireRole } = require('../middleware/auth');

const router = express.Router();

/* =========================================================
   GET ADMISSIONS TABLE COLUMNS
========================================================= */

async function admissionColumns() {
  const result = await db.query(`
    SELECT column_name 
    FROM information_schema.columns 
    WHERE table_name = 'admissions' AND table_schema = 'public'
  `);
  return new Set(result.rows.map(row => row.column_name));
}


/* =========================================================
   SAFE COLUMN EXPRESSION
========================================================= */

function colExpr(cols, preferred, fallbacks = [], alias) {

  const found = [preferred, ...fallbacks]
    .find(column => cols.has(column));

  if (found) {
    return `a.${found} AS ${alias}`;
  }

  return `'' AS ${alias}`;
}


/* =========================================================
   ACADEMIC YEARS
========================================================= */

router.get(
  '/years',
  requireLogin,
  requireRole('admin'),
  async (req, res) => {

    try {

      const cols = await admissionColumns();

      console.log(
        'Admission columns:',
        Array.from(cols)
      );

      /*
       * First try academic_year from admissions.
       */

      let years = [];

      if (cols.has('academic_year')) {

        const result = await db.query(`
          SELECT DISTINCT TRIM(academic_year) AS academic_year
          FROM admissions
          WHERE academic_year IS NOT NULL
          AND TRIM(academic_year) <> ''
          ORDER BY academic_year DESC
        `);

        years = result.rows
          .map(row => row.academic_year)
          .filter(Boolean);
      }


      /*
       * If no academic years exist in admissions,
       * try academic_years table.
       */

      if (!years.length) {

        const tableResult = await db.query(`
          SELECT table_name
          FROM information_schema.tables
          WHERE table_schema = 'public'
          AND table_name = 'academic_years'
        `);

        if (tableResult.rows.length > 0) {

          const academicYearColumns = await db.query(`
            SELECT column_name
            FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'academic_years'
          `);

          const columnSet = new Set(
            academicYearColumns.rows.map(col => col.column_name)
          );

          let yearColumn = null;

          if (columnSet.has('academic_year')) {
            yearColumn = 'academic_year';
          }
          else if (columnSet.has('year')) {
            yearColumn = 'year';
          }
          else if (columnSet.has('year_name')) {
            yearColumn = 'year_name';
          }
          else if (columnSet.has('name')) {
            yearColumn = 'name';
          }

          if (yearColumn) {

            const result = await db.query(`
              SELECT DISTINCT TRIM(${yearColumn}) AS academic_year
              FROM academic_years
              WHERE ${yearColumn} IS NOT NULL
              AND TRIM(${yearColumn}) <> ''
              ORDER BY ${yearColumn} DESC
            `);

            years = result.rows
              .map(row => row.academic_year)
              .filter(Boolean);
          }

        }

      }


      /*
       * FALLBACK YEARS
       *
       * This prevents the dropdown from becoming empty.
       */

      if (!years.length) {

        const currentYear = new Date().getFullYear();

        years = [
          `${currentYear}-${String(currentYear + 1).slice(-2)}`,
          `${currentYear - 1}-${String(currentYear).slice(-2)}`,
          `${currentYear - 2}-${String(currentYear - 1).slice(-2)}`,
          `${currentYear - 3}-${String(currentYear - 2).slice(-2)}`
        ];

      }


      console.log(
        'Insurance academic years:',
        years
      );

      res.json({
        years
      });

    }
    catch (error) {

      console.error(
        'Insurance years error:',
        error
      );

      res.status(500).json({
        error: error.message
      });

    }

  }
);


/* =========================================================
   GET STUDENTS FOR INSURANCE FORM
========================================================= */

router.get(
  '/students',
  requireLogin,
  requireRole('admin'),
  async (req, res) => {

    try {

      const year = String(
        req.query.academic_year || ''
      ).trim();

      if (!year) {

        return res.status(400).json({
          error: 'Academic year is required'
        });

      }


      const cols = await admissionColumns();


      /* =====================================================
         GUARDIAN NAME
      ===================================================== */

      const guardianName = colExpr(
        cols,
        'insurance_guardian_name',
        [
          'guardian_name',
          'father_name'
        ],
        'guardian_name'
      );


      /* =====================================================
         GUARDIAN RELATIONSHIP
      ===================================================== */

      const relationship = colExpr(
        cols,
        'insurance_guardian_relationship',
        [
          'guardian_relationship',
          'relationship'
        ],
        'guardian_relationship'
      );


      /* =====================================================
         BUILD STATUS CONDITION
      ===================================================== */

      let statusCondition = '';

      if (cols.has('status')) {

        statusCondition = `
          AND LOWER(
            TRIM(
              COALESCE(a.status, '')
            )
          ) = 'approved'
        `;

      }


      /* =====================================================
         FETCH STUDENTS
      ===================================================== */

      const result = await db.query(`
        SELECT

          a.id,

          a.surname,

          a.first_name,

          a.father_name,

          a.dob,

          a.course,

          a.academic_year,

          ${guardianName},

          ${relationship}

        FROM admissions a

        WHERE TRIM(a.academic_year) = TRIM($1)

        ${statusCondition}

        ORDER BY

          a.course,

          a.surname,

          a.first_name,

          a.father_name,

          a.id

      `, [year]);

      const rows = result.rows;

      /* =====================================================
         FORMAT STUDENTS
      ===================================================== */

      const students = rows.map(
        (admission, index) => {

          const studentName = [

            admission.surname,

            admission.first_name,

            admission.father_name

          ]
            .filter(Boolean)
            .join(' ')
            .trim();


          return {

            id: admission.id,

            sr_no: index + 1,

            student_name: studentName,

            dob: admission.dob || '',

            guardian_name:
              admission.guardian_name ||
              admission.father_name ||
              '',

            guardian_relationship:
              admission.guardian_relationship ||
              (
                admission.father_name
                  ? 'Father'
                  : ''
              ),

            course:
              admission.course || '',

            academic_year:
              admission.academic_year || ''

          };

        }
      );


      console.log(
        `Insurance students for ${year}:`,
        students.length
      );


      res.json({

        academic_year: year,

        total: students.length,

        students

      });

    }
    catch (error) {

      console.error(
        'Insurance students error:',
        error
      );

      res.status(500).json({
        error: error.message
      });

    }

  }
);


module.exports = router;