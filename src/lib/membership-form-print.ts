export type SocietyFormId = "membership" | "loan" | "deposit";

export type MembershipFormValues = {
  applicationNo?: string;
  date?: string;
  fullName?: string;
  dob?: string;
  guardianName?: string;
  occupation?: string;
  address?: string;
  cityDistrictPin?: string;
  mobile?: string;
  mobile2?: string;
  aadhaar?: string;
  pan?: string;
  nomineeName?: string;
  nomineeRelationship?: string;
  nomineeAddress?: string;
  nomineeAge?: string;
  nomineeMobile?: string;
  shareAmount?: string;
  sharesApplied?: string;
  introducedByName?: string;
  introducedByMemberNo?: string;
};

function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"]/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;",
  );
}

const FORM_CSS = `
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body {
    margin: 0;
    padding: 0;
    background: #eef1f5;
    font-family: Arial, Helvetica, sans-serif;
    color: #111111;
  }
  .pages {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    padding: 16px 0;
  }
  .a4-page {
    width: 794px;
    height: 1123px;
    background: #ffffff;
    padding: 34px 44px 28px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.12);
    page-break-after: always;
    break-after: page;
  }
  .a4-page:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  @media print {
    html, body { background: #ffffff; }
    .pages { padding: 0; gap: 0; }
    .a4-page { box-shadow: none; margin: 0; }
  }

  /* Header */
  .top-header {
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }
  .logo {
    width: 76px;
    height: 76px;
    object-fit: contain;
    flex: 0 0 auto;
    border-radius: 50%;
  }
  .header-text {
    flex: 1;
    text-align: center;
  }
  .soc-title {
    font-size: 16px;
    font-weight: 800;
    letter-spacing: 0.01em;
    color: #111111;
    line-height: 1.2;
  }
  .soc-reg {
    font-size: 9.5px;
    font-weight: 700;
    color: #111111;
    margin-top: 2px;
  }
  .soc-addr {
    font-size: 9.5px;
    font-weight: 700;
    color: #111111;
    margin-top: 2px;
  }
  .form-title {
    font-size: 14px;
    font-weight: 800;
    margin-top: 6px;
    color: #111111;
  }
  .form-sub {
    font-size: 9.5px;
    font-style: italic;
    color: #222222;
    margin-top: 2px;
  }

  .app-meta-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    margin-top: 4px;
    gap: 16px;
  }
  .app-meta-fields {
    flex: 1;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 10.5px;
    padding-bottom: 10px;
    gap: 16px;
  }
  .inline-fill {
    display: inline-flex;
    align-items: baseline;
    gap: 4px;
    flex: 1;
  }
  .inline-fill span.line {
    flex: 1;
    border-bottom: 1px solid #111111;
    min-width: 110px;
    padding: 0 4px 1px;
    font-size: 10.5px;
  }
  .photo-box {
    width: 118px;
    height: 92px;
    border: 1px solid #111111;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    font-size: 10.5px;
    line-height: 1.3;
    flex: 0 0 auto;
  }

  /* Main Form Table */
  .form-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 8px;
  }
  .form-table td {
    border: 1px solid #111111;
    padding: 7px 8px;
    font-size: 10.5px;
    vertical-align: middle;
    width: 50%;
  }
  .cell-line {
    display: flex;
    align-items: baseline;
    gap: 5px;
    width: 100%;
  }
  .cell-line .lbl {
    white-space: nowrap;
    color: #111111;
  }
  .cell-line .uline {
    flex: 1;
    border-bottom: 1px solid #111111;
    min-height: 14px;
    padding: 0 3px;
    font-weight: 600;
  }
  .stack-cell {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .dob-fill {
    display: inline-block;
    min-width: 120px;
    font-weight: 600;
  }

  /* Declaration */
  .section-hd {
    font-size: 11.5px;
    font-weight: 800;
    margin-top: 14px;
    margin-bottom: 5px;
    text-transform: uppercase;
  }
  .decl-text {
    font-size: 10.5px;
    line-height: 1.45;
    margin: 0;
  }
  .sig-row {
    display: flex;
    justify-content: space-between;
    gap: 18px;
    margin-top: 38px;
  }
  .sig-col {
    flex: 1;
    font-size: 10px;
    line-height: 1.3;
  }
  .sig-line {
    border-top: 1px solid #111111;
    padding-top: 4px;
  }

  /* Office Use Only */
  .office-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 4px;
  }
  .office-table td {
    border: 1px solid #111111;
    padding: 8px 8px;
    font-size: 10.5px;
    width: 50%;
    vertical-align: middle;
  }

  .page-footer {
    text-align: center;
    font-size: 9.5px;
    font-style: italic;
    color: #222222;
    margin-top: 12px;
  }

  /* Page 2 */
  .p2-title {
    text-align: center;
    font-size: 13px;
    font-weight: 800;
    text-transform: uppercase;
    margin-top: 18px;
  }
  .p2-sub {
    text-align: center;
    font-size: 9.5px;
    font-style: italic;
    margin-top: 3px;
    margin-bottom: 22px;
  }
  .terms-list {
    margin: 0;
    padding-left: 22px;
    font-size: 10.5px;
    line-height: 1.55;
  }
  .terms-list li {
    margin-bottom: 8px;
  }
  .ack-block {
    margin-top: 28px;
    font-size: 10.5px;
    line-height: 1.5;
  }
  .ack-row {
    display: flex;
    gap: 18px;
    margin-top: 22px;
    font-size: 10.5px;
  }
  .important-note {
    margin-top: 26px;
    font-size: 10px;
    line-height: 1.5;
  }
`;

function fieldCell(label: string, value?: string): string {
  return `<div class="cell-line"><span class="lbl">${esc(label)}</span><span class="uline">${esc(value ?? "")}</span></div>`;
}

function buildPagesHtml(values: MembershipFormValues = {}): string {
  const logoSrc = typeof window !== "undefined" ? `${window.location.origin}/Cslogo.jpeg` : "/Cslogo.jpeg";
  const dobDisplay = values.dob ? esc(values.dob) : "_____ / _____ / _______";

  return `
  <div class="pages">
    <!-- PAGE 1 -->
    <section class="a4-page">
      <div>
        <div class="top-header">
          <img class="logo" src="${esc(logoSrc)}" alt="Unity Society Logo" />
          <div class="header-text">
            <div class="soc-title">UNITY MUTUALLY AIDED THRIFT &amp; CREDIT CO-OPERATIVE SOCIETY LTD</div>
            <div class="soc-reg">Registered # TG/ADB/MACS/2026-10/CRDT Under Telangana Mutually Aided Co-operative Thrift &amp; Credit Societies Act,1995</div>
            <div class="soc-addr">Head Office: # 2-3-99, Bokkalguda, Adilabad 504-001, Telangana. &nbsp;Website : www.unitycredit.in</div>
            <div class="form-title">MEMBERSHIP APPLICATION FORM</div>
            <div class="form-sub">(Specimen format — customize to your society's bye-laws and applicable KYC requirements)</div>
          </div>
        </div>

        <div class="app-meta-row">
          <div class="app-meta-fields">
            <div class="inline-fill"><span>APPLICATION NO :</span><span class="line">${esc(values.applicationNo ?? "")}</span></div>
            <div class="inline-fill"><span>DATE :</span><span class="line">${esc(values.date ?? "")}</span></div>
          </div>
          <div class="photo-box">PASSPORT SIZE<br/>PHOTO</div>
        </div>

        <table class="form-table">
          <tr>
            <td>${fieldCell("Full name (as per ID):", values.fullName)}</td>
            <td><div class="cell-line"><span class="lbl">Date of birth:</span><span class="dob-fill">${dobDisplay}</span></div></td>
          </tr>
          <tr>
            <td>${fieldCell("Father's / spouse's name:", values.guardianName)}</td>
            <td>${fieldCell("Occupation:", values.occupation)}</td>
          </tr>
          <tr>
            <td>${fieldCell("Residential address:", values.address)}</td>
            <td>${fieldCell("City / District / PIN:", values.cityDistrictPin)}</td>
          </tr>
          <tr>
            <td>${fieldCell("Mobile number:", values.mobile)}</td>
            <td>${fieldCell("Mobile No 2 (if any):", values.mobile2)}</td>
          </tr>
          <tr>
            <td>${fieldCell("Aadhaar / officially valid document type & last 4 digits:", values.aadhaar)}</td>
            <td>${fieldCell("PAN (if applicable):", values.pan)}</td>
          </tr>
          <tr>
            <td>
              <div class="stack-cell">
                ${fieldCell("Nominee name:", values.nomineeName)}
                ${fieldCell("Address :", values.nomineeAddress)}
                ${fieldCell("Mobile number :", values.nomineeMobile)}
              </div>
            </td>
            <td>
              <div class="stack-cell">
                ${fieldCell("Nominee relationship", values.nomineeRelationship)}
                ${fieldCell("Age:", values.nomineeAge)}
                <div class="cell-line"><span class="lbl">Membership Fee :</span><span class="uline">100/- (One Hundred Rupees )</span></div>
              </div>
            </td>
          </tr>
          <tr>
            <td>${fieldCell("Share Amount :", values.shareAmount)}</td>
            <td>${fieldCell("Number of shares applied for:", values.sharesApplied)}</td>
          </tr>
          <tr>
            <td>${fieldCell("Introduced by (name):", values.introducedByName)}</td>
            <td>${fieldCell("Introduced by (member no):", values.introducedByMemberNo)}</td>
          </tr>
        </table>

        <div class="section-hd">DECLARATION</div>
        <p class="decl-text">
          I request admission as a member of the Society. I have read and agree to abide by the Society's registered bye-laws, policies and lawful decisions. The information furnished above is true to the best of my knowledge. I authorize verification of the documents submitted, as permitted by law.
        </p>

        <div class="sig-row">
          <div class="sig-col"><div class="sig-line">Applicant's signature / thumb impression</div></div>
          <div class="sig-col"><div class="sig-line">Introducer's signature</div></div>
          <div class="sig-col"><div class="sig-line">For office use: Secretary / authorized officer</div></div>
        </div>

        <div class="section-hd">OFFICE USE ONLY</div>
        <table class="office-table">
          <tr>
            <td rowspan="2">${fieldCell("Approval date:")}</td>
            <td>${fieldCell("Membership No.:")}</td>
          </tr>
          <tr>
            <td></td>
          </tr>
          <tr>
            <td>${fieldCell("Share certificate No.:")}</td>
            <td>${fieldCell("Remarks:")}</td>
          </tr>
        </table>
      </div>

      <div class="page-footer">Specimen only • Confirm legal, regulatory, KYC, deposit and lending requirements before use</div>
    </section>

    <!-- PAGE 2 -->
    <section class="a4-page">
      <div>
        <div class="p2-title">GENERAL TERMS &amp; CONDITIONS — MEMBERSHIP</div>
        <div class="p2-sub">Attach this page to the corresponding application/form.</div>

        <ol class="terms-list">
          <li>Admission to membership is subject to eligibility, the Society's registered bye-laws, applicable law and approval by the competent authority/committee.</li>
          <li>The applicant must provide true, complete and current information and promptly notify the Society of changes to address, contact details, nominee or other material particulars.</li>
          <li>Membership rights, voting rights, share transfers, refunds and liability (if any) are governed by the registered bye-laws and applicable law; submission of this form alone does not confirm admission.</li>
          <li>Share capital is not a bank deposit. Any transfer, withdrawal or refund of shares is subject to the bye-laws and applicable legal restrictions.</li>
          <li>Nomination, where permitted, will be recorded in accordance with applicable law and Society procedures. The nominee details should be kept up to date.</li>
          <li>The Society may request additional documents and verify information as legally permitted. False declarations or material omissions may result in rejection or action under the bye-laws and law.</li>
        </ol>

        <div class="ack-block">
          <strong>Applicant / account holder acknowledgment:</strong> I have read and understood the terms above and the applicable scheme/contract documents.
        </div>

        <div class="ack-row">
          <div class="inline-fill" style="flex: 1.1"><span>Name:</span><span class="line">${esc(values.fullName ?? "")}</span></div>
          <div class="inline-fill" style="flex: 1.3"><span>Signature / thumb impression:</span><span class="line"></span></div>
        </div>
        <div class="ack-row" style="margin-top: 16px;">
          <div class="inline-fill" style="flex: 0.7"><span>Date:</span><span class="line">${esc(values.date ?? "____ / ____ / ______")}</span></div>
          <div class="inline-fill" style="flex: 1.7"><span>Staff witness / verifier:</span><span class="line"></span></div>
        </div>

        <div class="important-note">
          <strong>Important:</strong> These are specimen clauses, not legal advice. Adapt them to the Society's registration, licence, registered bye-laws, approved policies and current applicable law. Have the final wording reviewed by the Society's legal/compliance adviser before use.
        </div>
      </div>

      <div class="page-footer">Specimen only • Confirm legal, regulatory, KYC, deposit and lending requirements before use</div>
    </section>
  </div>`;
}

function buildHeaderHtml(title: string, subtitle: string): string {
  const logoSrc = typeof window !== "undefined" ? `${window.location.origin}/Cslogo.jpeg` : "/Cslogo.jpeg";
  return `
    <div class="top-header">
      <img class="logo" src="${esc(logoSrc)}" alt="Unity Society Logo" />
      <div class="header-text">
        <div class="soc-title">UNITY MUTUALLY AIDED THRIFT &amp; CREDIT CO-OPERATIVE SOCIETY LTD</div>
        <div class="soc-reg">Registered # TG/ADB/MACS/2026-10/CRDT Under Telangana Mutually Aided Co-operative Thrift &amp; Credit Societies Act,1995</div>
        <div class="soc-addr">Head Office: # 2-3-99, Bokkalguda, Adilabad 504-001, Telangana. &nbsp;Website : www.unitycredit.in</div>
        <div class="form-title">${esc(title)}</div>
        <div class="form-sub">${esc(subtitle)}</div>
      </div>
    </div>
  `;
}

function buildLoanPageHtml(): string {
  return `
  <div class="pages">
    <section class="a4-page">
      <div>
        ${buildHeaderHtml(
          "LOAN APPLICATION FORM",
          "(Specimen format — customize to your society's bye-laws and lending policies)",
        )}

        <div class="app-meta-row">
          <div class="app-meta-fields">
            <div class="inline-fill"><span>APPLICATION NO :</span><span class="line"></span></div>
            <div class="inline-fill"><span>DATE :</span><span class="line"></span></div>
          </div>
          <div class="photo-box">PASSPORT SIZE<br/>PHOTO</div>
        </div>

        <table class="form-table">
          <tr>
            <td>${fieldCell("Member Name:")}</td>
            <td>${fieldCell("Membership No.:")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Father's / Spouse's Name:")}</td>
            <td>${fieldCell("Mobile Number:")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Residential Address:")}</td>
            <td>${fieldCell("Occupation / Income:")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Loan Product / Type:")}</td>
            <td>${fieldCell("Requested Amount (₹):")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Tenure (Months):")}</td>
            <td>${fieldCell("Repayment Mode (M / W / D):")}</td>
          </tr>
          <tr>
            <td colspan="2">${fieldCell("Purpose of Loan:")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Security / Collateral:")}</td>
            <td>${fieldCell("Estimated Value (₹):")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Guarantor 1 Name &amp; Member No.:")}</td>
            <td>${fieldCell("Guarantor 1 Mobile &amp; Signature:")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Guarantor 2 Name &amp; Member No.:")}</td>
            <td>${fieldCell("Guarantor 2 Mobile &amp; Signature:")}</td>
          </tr>
        </table>

        <div class="section-hd">DECLARATION</div>
        <p class="decl-text">
          I/We declare that the particulars furnished above are true and correct to the best of my/our knowledge. I/We undertake to repay the sanctioned loan amount together with applicable interest and charges as per the Society's repayment schedule and bye-laws.
        </p>

        <div class="sig-row">
          <div class="sig-col"><div class="sig-line">Applicant's signature / thumb impression</div></div>
          <div class="sig-col"><div class="sig-line">Guarantor 1 signature</div></div>
          <div class="sig-col"><div class="sig-line">Guarantor 2 signature</div></div>
        </div>

        <div class="section-hd">OFFICE USE ONLY (SANCTION &amp; DISBURSEMENT)</div>
        <table class="office-table">
          <tr>
            <td>${fieldCell("Sanctioned Amount (₹):")}</td>
            <td>${fieldCell("Interest Rate (% p.a.):")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Loan Account No.:")}</td>
            <td>${fieldCell("Sanction Date &amp; Authority:")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Disbursement Mode (Cash / Bank):")}</td>
            <td>${fieldCell("Remarks:")}</td>
          </tr>
        </table>
      </div>
      <div class="page-footer">Specimen only • Confirm legal, regulatory, KYC, deposit and lending requirements before use</div>
    </section>
  </div>`;
}

function buildDepositPageHtml(): string {
  return `
  <div class="pages">
    <section class="a4-page">
      <div>
        ${buildHeaderHtml(
          "SAVINGS / DEPOSIT OPENING FORM",
          "(Savings Account (SB) / Daily Deposit (DD) / Fixed Deposit (FD) / Recurring Deposit (RD))",
        )}

        <div class="app-meta-row">
          <div class="app-meta-fields">
            <div class="inline-fill"><span>ACCOUNT NO :</span><span class="line"></span></div>
            <div class="inline-fill"><span>DATE :</span><span class="line"></span></div>
          </div>
          <div class="photo-box">PASSPORT SIZE<br/>PHOTO</div>
        </div>

        <table class="form-table">
          <tr>
            <td colspan="2">${fieldCell("Account Type (Tick One):   [  ] Savings (SB)   [  ] Daily Deposit (DD)   [  ] Fixed Deposit (FD)   [  ] Recurring Deposit (RD)")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Applicant Name:")}</td>
            <td>${fieldCell("Membership No.:")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Father's / Spouse's Name:")}</td>
            <td>${fieldCell("Date of Birth:")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Residential Address:")}</td>
            <td>${fieldCell("Mobile Number:")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Deposit / Installment Amount (₹):")}</td>
            <td>${fieldCell("Tenure (Months / Days):")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Payment Mode (Cash / Bank / UPI):")}</td>
            <td>${fieldCell("Maturity Instruction (Renew / SB):")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Joint Holder Name (if any):")}</td>
            <td>${fieldCell("Operating Mode (Single / E or S):")}</td>
          </tr>
          <tr>
            <td>
              <div class="stack-cell">
                ${fieldCell("Nominee Name:")}
                ${fieldCell("Nominee Address:")}
              </div>
            </td>
            <td>
              <div class="stack-cell">
                ${fieldCell("Nominee Relationship:")}
                ${fieldCell("Nominee Age &amp; Mobile:")}
              </div>
            </td>
          </tr>
        </table>

        <div class="section-hd">DECLARATION</div>
        <p class="decl-text">
          I/We request the Society to open the deposit account specified above and agree to abide by the Society's rules, interest rate terms, and premature withdrawal conditions in force from time to time.
        </p>

        <div class="sig-row">
          <div class="sig-col"><div class="sig-line">First applicant signature</div></div>
          <div class="sig-col"><div class="sig-line">Joint applicant signature (if any)</div></div>
          <div class="sig-col"><div class="sig-line">For office use: Authorized officer</div></div>
        </div>

        <div class="section-hd">OFFICE USE ONLY</div>
        <table class="office-table">
          <tr>
            <td>${fieldCell("Receipt / Voucher No.:")}</td>
            <td>${fieldCell("Interest Rate (% p.a.):")}</td>
          </tr>
          <tr>
            <td>${fieldCell("Maturity Date:")}</td>
            <td>${fieldCell("Remarks:")}</td>
          </tr>
        </table>
      </div>
      <div class="page-footer">Specimen only • Confirm legal, regulatory, KYC, deposit and lending requirements before use</div>
    </section>
  </div>`;
}

function buildHtmlDocument(values: MembershipFormValues = {}, autoPrint = false): string {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Membership Application Form</title>
  <style>${FORM_CSS}</style>
</head>
<body>
  ${buildPagesHtml(values)}
  ${autoPrint ? "<script>window.onload=()=>window.print();</script>" : ""}
</body>
</html>`;
}

export function buildMembershipFormPreviewHtml(values: MembershipFormValues = {}): string {
  return buildHtmlDocument(values, false);
}

export function printMembershipForm(values: MembershipFormValues = {}): void {
  const html = buildHtmlDocument(values, true);
  const w = window.open("", "_blank", "width=1024,height=820");
  if (!w) return;
  w.document.write(html);
  w.document.close();
}

export async function downloadMembershipFormPdf(values: MembershipFormValues = {}): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-10000px";
  iframe.style.top = "0";
  iframe.style.width = "794px";
  iframe.style.height = "2300px";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument;
    if (!doc) throw new Error("Unable to initialize PDF renderer");

    doc.open();
    doc.write(buildHtmlDocument(values, false));
    doc.close();

    await new Promise<void>((resolve) => setTimeout(resolve, 120));
    const imgs = Array.from(doc.images);
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((res) => {
              img.addEventListener("load", () => res(), { once: true });
              img.addEventListener("error", () => res(), { once: true });
            }),
      ),
    );

    const pages = Array.from(doc.querySelectorAll<HTMLElement>(".a4-page"));
    if (pages.length === 0) throw new Error("No form pages found to render");

    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });

    for (let i = 0; i < pages.length; i += 1) {
      const page = pages[i];
      if (!page) continue;
      if (i > 0) pdf.addPage();
      const canvas = await html2canvas(page, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        width: 794,
        height: 1123,
        windowWidth: 794,
      });
      const imgData = canvas.toDataURL("image/png");
      pdf.addImage(imgData, "PNG", 0, 0, 210, 297, undefined, "FAST");
    }

    const suffix = values.applicationNo ? `-${values.applicationNo.replace(/[^a-zA-Z0-9_-]+/g, "-")}` : "";
    pdf.save(`membership-application-form${suffix}.pdf`);
  } finally {
    document.body.removeChild(iframe);
  }
}

function buildFormHtmlById(formId: SocietyFormId, autoPrint = false): string {
  if (formId === "membership") return buildHtmlDocument({}, autoPrint);
  const title = formId === "loan" ? "Loan Application Form" : "Savings / Deposit Opening Form";
  const body = formId === "loan" ? buildLoanPageHtml() : buildDepositPageHtml();
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>${FORM_CSS}</style>
</head>
<body>
  ${body}
  ${autoPrint ? "<script>window.onload=()=>window.print();</script>" : ""}
</body>
</html>`;
}

export function printSocietyForm(formId: SocietyFormId): void {
  const html = buildFormHtmlById(formId, true);
  const w = window.open("", "_blank", "width=1024,height=820");
  if (!w) return;
  w.document.write(html);
  w.document.close();
}

export async function downloadSocietyFormPdf(formId: SocietyFormId): Promise<void> {
  if (formId === "membership") {
    await downloadMembershipFormPdf();
    return;
  }

  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-10000px";
  iframe.style.top = "0";
  iframe.style.width = "794px";
  iframe.style.height = "1200px";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument;
    if (!doc) throw new Error("Unable to initialize PDF renderer");

    doc.open();
    doc.write(buildFormHtmlById(formId, false));
    doc.close();

    await new Promise<void>((resolve) => setTimeout(resolve, 120));
    const imgs = Array.from(doc.images);
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((res) => {
              img.addEventListener("load", () => res(), { once: true });
              img.addEventListener("error", () => res(), { once: true });
            }),
      ),
    );

    const pages = Array.from(doc.querySelectorAll<HTMLElement>(".a4-page"));
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });

    for (let i = 0; i < pages.length; i += 1) {
      const page = pages[i];
      if (!page) continue;
      if (i > 0) pdf.addPage();
      const canvas = await html2canvas(page, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        width: 794,
        height: 1123,
        windowWidth: 794,
      });
      pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, 210, 297, undefined, "FAST");
    }

    const filenames: Record<SocietyFormId, string> = {
      membership: "membership-application-form.pdf",
      loan: "loan-application-form.pdf",
      deposit: "savings-deposit-opening-form.pdf",
    };
    pdf.save(filenames[formId]);
  } finally {
    document.body.removeChild(iframe);
  }
}
