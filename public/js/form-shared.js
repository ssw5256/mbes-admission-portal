// Shared between form.html and print.html so the document list / category
// labels never drift out of sync between the two.

const ADMISSION_CATEGORIES = {
  be_btech_hsc: {
    label: 'B.Tech — First Year Admission (through HSC)'
  },
  be_btech_diploma_2nd_year: {
    label: 'B.Tech — Direct Second Year Admission (through Diploma)'
  },
  me_mtech: {
    label: 'ME / M.Tech Admission (through Degree)'
  }
};

const COURSES_BTECH = [
  'Computer Science Engineering',
  'Artificial Intelligence Engineering',
  'Data Science Engineering',
  'Civil Engineering',
  'Mechanical Engineering',
  'Electronics and Telecommunication Engineering',
  'Electrical Engineering'
];

const COURSES_MTECH = [
  'Control System Engineering',
  'Manufacturing Process Engineering',
  'Computer Science Information Technology Engineering',
  'Computer Aided Structural Engineering',
  'Digital Communication Engineering'
];

function getCourseOptions(category) {
  return category === 'me_mtech' ? COURSES_MTECH : COURSES_BTECH;
}

function renderCourseOptions(category, selectedValue) {
  const opts = ['<option value="">-- Select Course --</option>'];
  for (const c of getCourseOptions(category)) {
    const sel = c === selectedValue ? ' selected' : '';
    opts.push(`<option value="${c}"${sel}>${c}</option>`);
  }
  return opts.join('');
}

const GENDER_OPTIONS = ['Male', 'Female', 'Others'];
const CATEGORY_OPTIONS = ['OPEN', 'OBC', 'SC', 'ST', 'VJNT-A', 'NT-B', 'NT-C', 'NT-D', 'SEBC', 'SBC', 'EWS'];

function renderSimpleOptions(values, selectedValue) {
  const opts = ['<option value="">-- Select --</option>'];
  for (const v of values) {
    const sel = v === selectedValue ? ' selected' : '';
    opts.push(`<option value="${v}"${sel}>${v}</option>`);
  }
  return opts.join('');
}

const DOCUMENTS_BY_CATEGORY = {
  be_btech_hsc: [
    'Application Form',
    'Receipt cum Acknowledgement',
    'Allotment Letter',
    'Seat Acceptance',
    'SSC Marksheet',
    'HSC Marksheet',
    'TC / LC',
    'Nationality Certificate',
    'Domicile Certificate',
    'Caste Certificate',
    'Caste Validity Certificate',
    'Non Creamy Layer Certificate',
    'Income Certificate',
    'EWS Certificate of State Govt.',
    'CET / JEE Score Card',
    'Defence Certificate',
    'Parents Domicile Certificate',
    'Others'
  ],
  be_btech_diploma_2nd_year: [
    'Application Form',
    'Receipt cum Acknowledgement',
    'Allotment Letter',
    'Seat Acceptance',
    'SSC Marksheet',
    'Diploma Marksheet',
    'TC / LC',
    'Nationality Certificate',
    'Domicile Certificate',
    'Caste Certificate',
    'Caste Validity Certificate',
    'Non Creamy Layer Certificate',
    'EWS Certificate of State Govt.',
    'Defence Certificate',
    'Parents Domicile Certificate',
    'Others'
  ],
  me_mtech: [
    'Application Form',
    'Receipt cum Acknowledgement',
    'Allotment Letter',
    'Seat Acceptance',
    'SSC Marksheet',
    'HSC Marksheet',
    'TC / LC',
    'Degree Marksheet',
    'Nationality Certificate',
    'Domicile Certificate',
    'Caste Certificate',
    'Caste Validity Certificate',
    'Non Creamy Layer Certificate',
    'Income Certificate',
    'EWS Certificate of State Govt.',
    'GATE Score Card',
    'Proforma P & Q',
    'Proforma S',
    'Defence Certificate',
    'Parents Domicile Certificate',
    'Others'
  ]
};

function getDocumentList(category) {
  return DOCUMENTS_BY_CATEGORY[category] || DOCUMENTS_BY_CATEGORY.be_btech_hsc;
}

function renderDocChecklist(category, documents = []) {
  const items = getDocumentList(category);
  const statusMap = Object.fromEntries((documents || []).map(d => [d.document_name, d]));
  const cells = items.map((doc, i) => {
    const item = statusMap[doc] || {};
    const verified = item.verification_status === 'verified';
    const na = item.verification_status === 'not_applicable';
    const mark = verified ? '✓' : (na ? 'N/A' : '');
    const cls = verified ? ' verified' : (na ? ' not-applicable' : '');
    return `<div class="doc-item${cls}"><span class="box">${mark}</span><span>${i + 1}. ${doc}</span>${item.remark ? `<small class="doc-print-remark">${item.remark}</small>` : ''}</div>`;
  }).join('');
  return `
    <div class="doc-section">
      <div class="doc-title">List of Documents Submitted for Admission
        <span class="doc-note">(green tick = verified)</span>
      </div>
      <div class="doc-grid">${cells}</div>
    </div>
  `;
}

function categoryLabel(category) {
  return (ADMISSION_CATEGORIES[category] && ADMISSION_CATEGORIES[category].label) || '—';
}

// Short label used only on the printed form header, per request: just "B.Tech" or "M.Tech"
function shortCategoryLabel(category) {
  return category === 'me_mtech' ? 'M.Tech' : 'B.Tech';
}

function renderUndertakingPage() {
  return `
    <div class="page2-divider no-print"><hr>Page 2 — prints on the reverse side of the form<hr></div>
    <div class="sheet page-break">
      <div class="undertaking-title">UNDERTAKING</div>
      <div class="undertaking-body">
        <p>I have read all the Rules of Admission and after understanding these rules thoroughly, I have filled the application form for admission for the current year. The information given by me in my application is true to the best of my knowledge and belief. I understand that if any of the statements is later on at any time found to be false or incorrect, my admission will be cancelled, fees forfeited and may be expelled from the college by the Principal.</p>
        <ol type="a">
          <li>I have not been debarred from appearing at any examination held by any Government constituted or statutory examination authority in India.</li>
          <li>I fully understand that the allotment of a course will be made to me depending on my interse merit, order of Preference given by me and the number of seats available at that point of time in a stage.</li>
          <li>I understand that no document after the last date of submission will be entertained for the purpose of claims or concessions etc. in connection with my admission unless otherwise mentioned in the rules.</li>
          <li>I am fully aware that the Competent Authority or its representative will not make any correspondence with me. I am also aware that it is entirely my responsibility to see the notification in the newspaper and notices on the notice boards.</li>
          <li>I am aware that any rule imposed by the University such as 'imposing limits on the number of attempts permissible to pass any examination' shall be binding on me.</li>
          <li>I hereby agree to conform to any Rules, Acts and Laws enforced by Governments and I hereby undertake that I will do nothing either inside or outside the college which may result in disciplinary action against me under these rules, acts and laws referred to.</li>
          <li>I fully understand that the Principal of the college has right to expel me from the college for any infringement of the rules of conduct and discipline prescribed by the college or University or Government and the undertaking given above.</li>
          <li>Condition of minimum attendance: I am fully aware that I will not be allowed to appear for the examination if I do not attend minimum 80 percent classes of theory and practical. I am also aware that I will not be allowed to appear for the examination if I fail to submit satisfactorily all the assignments, jobs, journals, drawings, reports as specified by the University within the stipulated time limit.</li>
          <li>I will accept the fee structure as decided by 'Shikshan Shulk Samiti' and College and abide to any fees accordingly.</li>
        </ol>

        <div class="undertaking-subtitle">Action against ragging</div>
        <p>Maharashtra Prohibition of Ragging Act 1999, which is in effect from 15th May 1999, has the following provisions for Action against Ragging.</p>
        <ol type="a">
          <li>Ragging within or outside of any educational institution is prohibited.</li>
          <li>Whosoever directly or indirectly commits, participates in, abets, or propagates ragging within or outside any educational institution shall, on conviction, be punished with imprisonment for a term up to 2 years and / or penalty which may extend to ten thousand rupees.</li>
          <li>Any student convicted of an offence of ragging shall be dismissed from the educational institution and such student shall not be admitted in any other educational institution for a period of five years from the date of order of such dismissal.</li>
        </ol>
      </div>

      <div class="undertaking-date-row">
        <label><b>Date:</b></label>
        <input type="text" id="undertakingDate" placeholder="DD/MM/YYYY">
      </div>

      <div class="footer-sign" style="margin-top:50px;">
        <div class="sign-col"><div class="sign-space"></div><div class="sign-col-label">Signature of Candidate</div></div>
        <div class="sign-col"><div class="sign-space"></div><div class="sign-col-label">Signature of Parents / Guardian</div></div>
      </div>
    </div>
  `;
}
