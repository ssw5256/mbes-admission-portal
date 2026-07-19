const express = require('express');
const crypto = require('crypto');
const path = require('path');
const multer = require('multer');
const QRCode = require('qrcode');
const PDFDocument = require('pdfkit');

const db = require('../db/connection');

const {
  requireLogin,
  requireRole
} = require('../middleware/auth');


const router = express.Router();

const signatureStorage = multer.diskStorage({
  destination: path.join(__dirname, '..', 'uploads'),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '.png');
    const name = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, name);
  }
});

const uploadSignature = multer({
  storage: signatureStorage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype?.startsWith('image/')) {
      return cb(new Error('Only image files are allowed'));
    }
    cb(null, true);
  }
});


/* =========================================================
   COLLEGE SETTINGS
========================================================= */

const WEBSITE = 'www.coea.ac.in';
const EMAIL = '2133.engg@gmail.com';
const MAROON = '#8b1e3f';

const CARD_WIDTH = 242.65;
const CARD_HEIGHT = 153.01;


/* =========================================================
   HELPER FUNCTIONS
========================================================= */

function fullName(a) {
  return [
    a.first_name,
    a.father_name,
    a.surname
  ]
    .filter(Boolean)
    .join(' ')
    .trim();
}


function dates(year) {

  const match = String(year || '')
    .match(/^(\d{4})-(\d{2})$/);

  const start = match
    ? Number(match[1])
    : new Date().getFullYear();

  return {
    valid_from: `07/${start}`,
    valid_until: `06/${start + 4}`
  };
}


async function ensureToken(id) {

  const result = await db.query(`
    SELECT id_verification_token
    FROM admissions
    WHERE id = $1
  `, [id]);

  const row = result.rows[0];

  if (!row?.id_verification_token) {

    const token = crypto
      .randomBytes(24)
      .toString('hex');


    await db.query(`
      UPDATE admissions
      SET id_verification_token = $1
      WHERE id = $2
    `, [token, id]);


    return token;
  }


  return row.id_verification_token;
}


async function setting(key, fallback = '') {

  const result = await db.query(`
    SELECT setting_value
    FROM portal_settings
    WHERE setting_key = $1
  `, [key]);

  const row = result.rows[0];

  return row?.setting_value || fallback;
}


async function student(id) {

  const result = await db.query(`
    SELECT
      *,
      TO_CHAR(dob, 'YYYY-MM-DD') AS dob
    FROM admissions
    WHERE id = $1
  `, [id]);

  const a = result.rows[0];

  if (!a) {
    return null;
  }

  const token = await ensureToken(a.id);

  const validity = dates(a.academic_year);

  return {
    ...a,
    id_verification_token: token,
    student_name: fullName(a),
    ...validity,
    college_emergency_number: await setting(
      'college_emergency_number',
      '02446-230102'
    ),
    principal_signature_path: await setting(
      'principal_signature_path',
      ''
    )
  };
}


function verificationUrl(req, token) {

  return (
    `${req.protocol}://${req.get('host')}` +
    `/verify-id.html?token=${encodeURIComponent(token)}`
  );
}



/* =========================================================
   PUBLIC QR VERIFICATION API
========================================================= */

router.get('/verify/:token', async (req, res) => {

  const result = await db.query(`
    SELECT
      id,
      first_name,
      father_name,
      surname,
      reg_no,
      course,
      academic_year,
      photo_path,
      status,
      id_verification_token

    FROM admissions

    WHERE id_verification_token = $1
  `, [req.params.token]);

  const a = result.rows[0];

  if (!a || a.status !== 'approved') {

    return res.status(404).json({

      valid: false,

      error: 'Identity card not valid'

    });

  }


  res.json({

    valid: true,

    student: {

      name: fullName(a),

      prn: a.reg_no || `ADM-${a.id}`,

      department: a.course,

      academic_year: a.academic_year,

      photo_path: a.photo_path,

      ...dates(a.academic_year),

      status: 'ACTIVE'

    }

  });

});



/* =========================================================
   EMERGENCY CONTACT SETTINGS
========================================================= */

router.get(
  '/settings',

  requireLogin,

  requireRole('admin'),

  async (req, res) => {

    res.json({

      college_emergency_number: await setting(
        'college_emergency_number',
        '02446-230102'
      ),
      principal_signature_path: await setting(
        'principal_signature_path',
        ''
      )

    });

  }
);



router.put(
  '/settings',

  requireLogin,

  requireRole('admin'),

  async (req, res) => {

    const number = String(
      req.body.college_emergency_number || ''
    ).trim();


    if (!/^[0-9+()\-\s]{7,20}$/.test(number)) {

      return res.status(400).json({

        error: 'Enter a valid emergency number'

      });

    }


    await db.query(`

      INSERT INTO portal_settings
      (
        setting_key,
        setting_value,
        updated_at
      )

      VALUES
      (
        'college_emergency_number',
        $1,
        NOW()
      )

      ON CONFLICT(setting_key)

      DO UPDATE SET

        setting_value = excluded.setting_value,

        updated_at = NOW()

    `, [number]);


    res.json({
      ok: true
    });

  }
);


router.post(
  '/signature',

  requireLogin,

  requireRole('admin'),

  uploadSignature.single('signature'),

  async (req, res) => {

    if (!req.file) {
      return res.status(400).json({
        error: 'Please choose an image file.'
      });
    }

    const signaturePath = `/uploads/${req.file.filename}`;

    await db.query(`

      INSERT INTO portal_settings
      (
        setting_key,
        setting_value,
        updated_at
      )

      VALUES
      (
        'principal_signature_path',
        $1,
        NOW()
      )

      ON CONFLICT(setting_key)

      DO UPDATE SET

        setting_value = excluded.setting_value,

        updated_at = NOW()

    `, [signaturePath]);

    res.json({
      ok: true,
      principal_signature_path: signaturePath
    });

  }
);


/* =========================================================
   APPROVED STUDENT LIST
========================================================= */

router.get(
  '/students',

  requireLogin,

  requireRole('admin'),

  async (req, res) => {

    const year = String(
      req.query.academic_year || ''
    ).trim();


    const course = String(
      req.query.course || ''
    ).trim();


    const q = String(
      req.query.q || ''
    )
      .trim()
      .toLowerCase();


    const result = await db.query(`

      SELECT *

      FROM admissions

      WHERE status = 'approved'

      ORDER BY
        course,
        surname,
        first_name

    `);

    let rows = result.rows;


    if (year) {

      rows = rows.filter(
        a => a.academic_year === year
      );

    }


    if (course) {

      rows = rows.filter(
        a => a.course === course
      );

    }


    if (q) {

      rows = rows.filter(a => {

        const searchText = [

          fullName(a),

          a.reg_no,

          a.student_mobile,

          a.course

        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();


        return searchText.includes(q);

      });

    }


    const out = [];


    for (const a of rows) {

      const x = await student(a.id);


      const url = verificationUrl(
        req,
        x.id_verification_token
      );


      const qrDataUrl = await QRCode.toDataURL(

        url,

        {
          margin: 1,
          width: 220
        }

      );


      out.push({

        ...x,

        verification_url: url,

        qr_data_url: qrDataUrl

      });

    }


    res.json({
      students: out
    });

  }
);



/* =========================================================
   SINGLE STUDENT DETAILS
========================================================= */

router.get(
  '/student/:id',

  requireLogin,

  requireRole('admin'),

  async (req, res) => {

    const a = await student(req.params.id);


    if (!a || a.status !== 'approved') {

      return res.status(404).json({

        error: 'Approved student not found'

      });

    }


    const url = verificationUrl(
      req,
      a.id_verification_token
    );


    const qrDataUrl = await QRCode.toDataURL(

      url,

      {
        margin: 1,
        width: 240
      }

    );


    res.json({

      student: {

        ...a,

        verification_url: url,

        qr_data_url: qrDataUrl

      }

    });

  }
);



/* =========================================================
   DRAW PVC / CR80 ID CARD
   SIZE: 85.60 MM × 53.98 MM
========================================================= */

function drawCard(
  doc,
  a,
  qrBuffer,
  x = 0,
  y = 0
) {

  const W = CARD_WIDTH;

  const H = CARD_HEIGHT;

  const HEADER_HEIGHT = 39;


  /* CARD BORDER */

  doc
    .roundedRect(
      x + 0.5,
      y + 0.5,
      W - 1,
      H - 1,
      6
    )
    .lineWidth(0.8)
    .strokeColor(MAROON)
    .stroke();



  /* MAROON HEADER */

  doc
    .roundedRect(
      x + 0.5,
      y + 0.5,
      W - 1,
      HEADER_HEIGHT,
      6
    )
    .fill(MAROON);


  doc
    .rect(
      x + 0.5,
      y + HEADER_HEIGHT - 6,
      W - 1,
      6
    )
    .fill(MAROON);



  /* COLLEGE LOGO */

  const logo = path.join(

    __dirname,

    '..',

    'public',

    'images',

    'college-logo.png'

  );


  try {

    doc.image(

      logo,

      x + 6,

      y + 6,

      {
        fit: [35, 35],
        align: 'center',
        valign: 'center'
      }

    );

  } catch (err) {

    console.error(
      'College logo error:',
      err.message
    );

  }



  /* COLLEGE NAME */

  doc
    .fillColor('white')
    .font('Helvetica-Bold')
    .fontSize(5.5)
    .text(

      "Mahatma Basaweshar Education Society's",

      x + 39,

      y + 7,

      {
        width: 155,
        lineBreak: false
      }

    );


  doc
    .fontSize(8)
    .text(

      'College of Engineering, Ambajogai',

      x + 39,

      y + 17,

      {
        width: 155,
        lineBreak: false
      }

    );


  doc
    .fontSize(5)
    .text(

      'Dist. Beed-431517 Email : 2133.engg@gmail.com',

      x + 39,

      y + 29

    );



  /* STUDENT ID CARD TEXT */

  doc
    .font('Helvetica-Bold')
    .fontSize(5.5)
    .text(

      'STUDENT\nID CARD',

      x + 198,

      y + 12,

      {

        width: 37,

        align: 'center'

      }

    );



  /* STUDENT PHOTO */

  let photo = null;


  if (a.photo_path) {

    photo = path.join(

      __dirname,

      '..',

      String(a.photo_path)
        .replace(/^\//, '')

    );

  }


  if (photo) {

    try {

      doc.image(

        photo,

        x + 8,

        y + 49,

        {

          fit: [45, 55],

          align: 'center',

          valign: 'center'

        }

      );

    } catch (err) {

      drawPhotoPlaceholder(
        doc,
        x,
        y
      );

    }

  } else {

    drawPhotoPlaceholder(
      doc,
      x,
      y
    );

  }



  /* STUDENT NAME */

  doc
    .fillColor('#111')
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .text(

      String(
        a.student_name || ''
      ).toUpperCase(),

      x + 59,

      y + 48,

      {

        width: 172,

        height: 14,

        ellipsis: true

      }

    );



  /* STUDENT DETAILS */

  const details = [

  [
    'Dept.',
    a.course || '—'
  ],

  [
    'DOB',
    formatDOB(a.dob)
  ],

  [
    'Contact',
    a.student_mobile || '—'
  ],

  [
    'Blood Grp',
    a.blood_group || '—'
  ],

  [
    'Parents No.',
    a.parents_mobile || '—'
  ]

];

  let detailY = y + 65;


  for (const [label, value] of details) {

    doc
      .fillColor('#555')
      .font('Helvetica')
      .fontSize(6)
      .text(

        label,

        x + 59,

        detailY,

        {
          width: 37
        }

      );


    doc
      .fillColor('#111')
      .font('Helvetica')
      .fontSize(5.2)
      .text(

        String(value || '—'),

        x + 98,

        detailY,

        {

          width: 132,

          height: 7,

          ellipsis: true

        }

      );


    detailY += 8;

  }



  /* DIVIDER */

  doc
    .moveTo(
      x + 1,
      y + 111
    )
    .lineTo(
      x + W - 1,
      y + 111
    )
    .strokeColor('#dddddd')
    .dash(
      1,
      {
        space: 1
      }
    )
    .stroke()
    .undash();



  /* VALIDITY */

  doc
    .fillColor('#555')
    .font('Helvetica')
    .fontSize(5)
    .text(

      `Valid From: ${a.valid_from}`,

      x + 7,

      y + 116

    );


  doc
    .text(

      `Valid Until: ${a.valid_until}`,

      x + 151,

      y + 116,

      {

        width: 83,

        align: 'right'

      }

    );



  /* WEBSITE */

  doc
    .fillColor('#222')
    .font('Helvetica')
    .fontSize(6)
    .text(

      WEBSITE,

      x + 62,

      y + 130,

      {
        width: 100
      }

    );



  

  /* COLLEGE EMERGENCY NUMBER */

  doc
    .fontSize(6)
    .text(

      `College Helpline: ${a.college_emergency_number}`,

      x + 7,

      y + 137,

      {

        width: 70,

        ellipsis: true

      }

    );



  /* PRINCIPAL SIGNATURE */

  if (a.principal_signature_path) {

    const signaturePath = path.join(

      __dirname,

      '..',

      String(a.principal_signature_path)
        .replace(/^\//, '')

    );

    try {

  doc.image(signaturePath, x + 135, y + 115, {
    width: 65
});
  doc
    .fillColor('#333')
    .font('Helvetica-Bold')
    .fontSize(4.8)
    .text(
        'Principal',
        x + 145,
        y + 145,
        {
            width: 58,
            align: 'center'
        }
    );
    } catch (err) {

      console.error(
        'Principal signature error:',
        err.message
      );

    }

  }


  /* QR CODE */

  doc.image(

    qrBuffer,

    x + 203,

    y + 120,

    {

      fit: [28, 28]

    }

  );

}


/* =========================================================
   PHOTO PLACEHOLDER
========================================================= */

function drawPhotoPlaceholder(
  doc,
  x,
  y
) {

  doc
    .rect(
      x + 8,
      y + 49,
      45,
      55
    )
    .strokeColor('#aaaaaa')
    .stroke();


  doc
    .fillColor('#777777')
    .font('Helvetica')
    .fontSize(5)
    .text(

      'PHOTO',

      x + 8,

      y + 74,

      {

        width: 45,

        align: 'center'

      }

    );

}



/* =========================================================
   FORMAT DOB
========================================================= */

function formatDOB(value) {
    if (!value) return "—";

    const [year, month, day] = value.split("-");

    return `${day}-${month}-${year}`;
}

/* =========================================================
   SINGLE STUDENT ID CARD PDF
========================================================= */

router.get(
  '/pdf/:id',

  requireLogin,

  requireRole('admin'),

  async (req, res) => {

    try {

      const a = await student(req.params.id);


      if (
        !a ||
        a.status !== 'approved'
      ) {

        return res.status(404).json({

          error:
            'Approved student not found'

        });

      }


      const verificationURL =
        verificationUrl(

          req,

          a.id_verification_token

        );


      const qr = await QRCode.toBuffer(

        verificationURL,

        {

          margin: 1,

          width: 300,

          errorCorrectionLevel: 'M'

        }

      );


      const doc = new PDFDocument({

        size: [
          CARD_WIDTH,
          CARD_HEIGHT
        ],

        margin: 0,

        autoFirstPage: true

      });


      const safeFileName = String(

        a.reg_no || a.id

      )
        .replace(
          /[^a-zA-Z0-9_-]/g,
          '-'
        );


      res.setHeader(

        'Content-Type',

        'application/pdf'

      );


      res.setHeader(

        'Content-Disposition',

        `attachment; filename="ID-${safeFileName}.pdf"`

      );


      doc.pipe(res);


      drawCard(
        doc,
        a,
        qr,
        0,
        0
      );


      doc.end();


    } catch (err) {

      console.error(

        'Single ID PDF error:',

        err

      );


      if (!res.headersSent) {

        return res.status(500).json({

          error:
            'Failed to generate ID card PDF'

        });

      }

    }

  }
);



/* =========================================================
   BULK ID CARD PDF
   ONE PVC CARD PER PDF PAGE
========================================================= */

router.post(
  '/bulk-pdf',

  requireLogin,

  requireRole('admin'),

  async (req, res) => {

    try {

      const ids = Array.isArray(
        req.body.ids
      )

        ? req.body.ids
            .map(Number)
            .filter(Boolean)

        : [];


      let rows;


      /* SELECTED STUDENTS */

      if (ids.length) {

        rows = (await Promise.all(
          ids.map(id => student(id))
        ))

          .filter(

            a =>
              a &&
              a.status === 'approved'

          );

      }


      /* DEPARTMENT / YEAR FILTER */

      else {

        const course = String(

          req.body.course || ''

        ).trim();


        const year = String(

          req.body.academic_year || ''

        ).trim();


        const result = await db.query(`

          SELECT id

          FROM admissions

          WHERE status = 'approved'

          AND (
            $1 = ''
            OR course = $1
          )

          AND (
            $2 = ''
            OR academic_year = $2
          )

          ORDER BY
            course,
            surname,
            first_name

        `, [course, year]);


        rows = (await Promise.all(
          result.rows.map(
            row => student(row.id)
          )
        ))

          .filter(Boolean);

      }



      /* NO STUDENTS */

      if (!rows.length) {

        return res.status(400).json({

          error:
            'No approved students selected'

        });

      }



      /* CREATE CR80 PDF */

      const doc = new PDFDocument({

        size: [
          CARD_WIDTH,
          CARD_HEIGHT
        ],

        margin: 0,

        autoFirstPage: false

      });


      res.setHeader(

        'Content-Type',

        'application/pdf'

      );


      res.setHeader(

        'Content-Disposition',

        'attachment; filename="MBES-ID-Cards.pdf"'

      );


      doc.pipe(res);



      /* GENERATE EACH ID CARD */

      for (const a of rows) {

        doc.addPage({

          size: [
            CARD_WIDTH,
            CARD_HEIGHT
          ],

          margin: 0

        });


        const verificationURL =
          verificationUrl(

            req,

            a.id_verification_token

          );


        const qr = await QRCode.toBuffer(

          verificationURL,

          {

            margin: 1,

            width: 300,

            errorCorrectionLevel: 'M'

          }

        );


        drawCard(

          doc,

          a,

          qr,

          0,

          0

        );

      }


      doc.end();


    } catch (err) {

      console.error(

        'Bulk ID PDF error:',

        err

      );


      if (!res.headersSent) {

        return res.status(500).json({

          error:
            'Failed to generate ID card PDF'

        });

      }

    }

  }
);



module.exports = router;